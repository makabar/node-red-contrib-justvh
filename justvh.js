'use strict';
const C = require('./lib/core');
module.exports = function (RED) {
    const sessions = new C.Sessions(),
        configs = new Map(),
        listeners = new Map();
    const queues = new Map(),
        routes = new Set();
    require('./gate')(RED, routes, (host) => {
        const current = sessions.byClient.get(host + ':8765');
        const client = current?.clients.find((c) => c.host === host && c.port === 8765);
        if (client) sessions.dropClient(current, client.id);
    });
    function transmit(c, e, path) {
        const k = c.host + ':' + c.port;
        const prev = queues.get(k) || Promise.resolve();
        const next = prev.catch(() => {}).then(() => C.post(c, e, path));
        queues.set(k, next);
        next.finally(() => {
            if (queues.get(k) === next) queues.delete(k);
        }).catch(() => {});
        return next;
    }
    const cleanup = setInterval(() => sessions.prune(), 3000);
    cleanup.unref();
    const root =
        typeof RED.settings.httpNodeRoot === 'string' ? RED.settings.httpNodeRoot.replace(/\/$/, '') : '';
    const callbackPath = (root || '') + '/justvh/v2/action';
    const routeAvailable = RED.settings.httpNodeRoot !== false && RED.httpNode && C.pathOK(callbackPath);
    function fail(msg, send, error) {
        const text = error instanceof Error ? error.message : String(error);
        send([
            null,
            {
                _msgid: msg._msgid,
                popupId: msg.popupId,
                payload: { ok: false, error: text },
                topic: 'justvh/error',
            },
        ]);
    }
    function doneResult(msg, send, topic, id, results) {
        const ok = results.every((x) => x.ok);
        const ret = { _msgid: msg._msgid, popupId: id, topic, payload: { ok, popupId: id, results } };
        send(ok ? [ret, null] : [null, ret]);
    }
    const result = (c, r) => ({ clientId: c.id, client: c.name, ...r });
    function ctx(msg) {
        const x = msg.actionContext;
        if (x === undefined) return undefined;
        let raw;
        try {
            raw = JSON.stringify(x);
        } catch {
            throw Error('actionContext must be JSON serializable');
        }
        if (!raw || Buffer.byteLength(raw) > 4096) throw Error('actionContext too large');
        return JSON.parse(raw);
    }
    function shared(node, config) {
        const c = RED.nodes.getNode(config.config);
        if (!c || !c.available) throw Error('JusTVH client configuration unavailable');
        return c;
    }
    function register(name, handler) {
        RED.nodes.registerType(name, function (config) {
            RED.nodes.createNode(this, config);
            const node = this;
            let closed = false;
            node.on('close', (_removed, done) => {
                closed = true;
                if (name === 'justvh-popup') sessions.clearOwner(node.id);
                if (typeof done === 'function') done();
            });
            node.on('input', async (msg, send, done) => {
                send = send || node.send.bind(node);
                done = done || (() => {});
                if (closed || msg.retain === true || msg.retained === true) {
                    done();
                    return;
                }
                try {
                    await handler(node, config, msg, (outputs) => {
                        if (!closed) send(outputs);
                    });
                    done();
                } catch (e) {
                    if (!closed) {
                        node.status({ fill: 'red', shape: 'ring', text: 'error' });
                        fail(msg, send, e);
                    }
                    done();
                }
            });
        });
    }
    RED.nodes.registerType(
        'justvh-config',
        function (config) {
            RED.nodes.createNode(this, config);
            const node = this;
            try {
                node.clients = C.credentials(config, node.credentials && node.credentials.tokens);
                node.callbackPort = Number(config.callbackPort || 1880);
                if (!C.port(node.callbackPort)) throw Error('Invalid callback port');
                node.available = true;
                configs.set(node.id, node);
            } catch (e) {
                node.available = false;
                node.error('Check JusTVH clients and credentials');
            }
            node.on('close', (_removed, done) => {
                sessions.clearConfig(node.id);
                configs.delete(node.id);
                if (typeof done === 'function') done();
            });
        },
        { credentials: { tokens: { type: 'password' } } },
    );
    function makePayload(s, c, e, a, config) {
        const out = { ...e };
        if (a.length && c.allowActions && !s.used) {
            if (!routeAvailable) throw Error('Node-RED HTTP callback path unavailable');
            const t = sessions.grant(s, c, a);
            if (t) {
                out.actions = a;
                out.actionTicket = t;
                out.callbackPort = config.callbackPort;
                out.callbackPath = callbackPath;
            }
        }
        if (e.kind === 'update' && !out.actions) out.actions = [];
        return out;
    }
    register('justvh-popup', async (node, config, msg, send) => {
        const conf = shared(node, config),
            clients = C.choose(conf.clients, config, msg),
            { event, actions } = await C.eventFrom(config, msg);
        const context = ctx(msg);
        if (RED.nodes.getNode(node.id) !== node || configs.get(conf.id) !== conf)
            throw Error('Popup or client configuration redeployed');
        if (actions.length && clients.some((c) => c.allowActions) && !routeAvailable)
            throw Error('Node-RED HTTP callback path unavailable');
        for (const c of clients) if (c.port === 8765) for (const route of routes) route.revoke(c.host);
        const s = sessions.begin(
            conf.id,
            event.popupId,
            clients,
            event.seconds,
            event.confirm,
            context,
            node.id,
        );
        s.actionMode = config.actionMode || 'none';
        s.fixed = s.actionMode === 'static' ? actions : [];
        s.requireConfirm = s.actionMode === 'static' && config.confirm !== false;
        const replies = await Promise.all(
            clients.map(async (c) => {
                const r = await transmit(c, makePayload(s, c, event, actions, conf));
                if (!r.ok && sessions.get(conf.id, event.popupId) === s) sessions.dropClient(s, c.id);
                return result(c, r);
            }),
        );
        node.status({
            fill: replies.every((r) => r.ok) ? 'green' : 'yellow',
            shape: 'dot',
            text: replies.filter((r) => r.ok).length + '/' + clients.length + ' sent',
        });
        doneResult(msg, send, 'justvh/popup', event.popupId, replies);
    });
    register('justvh-update', async (node, config, msg, send) => {
        const conf = shared(node, config),
            { event, actions } = C.updateFrom(msg),
            s = sessions.get(conf.id, event.popupId);
        if (!s) throw Error('Unknown or expired popup (use its popupId)');
        const clients = [...s.clients];
        if (!clients.length) throw Error('No active recipients');
        // Updates may remove buttons, never expand the authority of a static popup.
        if (actions.length && s.actionMode !== 'dynamic' &&
            !actions.every(a => s.fixed.some(f => f.id === a.id && f.label === a.label)))
            throw Error('Actions outside the configured popup policy');
        if (s.requireConfirm && event.kind === 'update') event.confirm = true;
        if (msg.actionContext !== undefined) s.context = ctx(msg);
        sessions.revoke(s);
        if (event.kind === 'close') sessions.remove(s);
        else if (event.confirm === undefined) event.confirm = s.confirm;
        else s.confirm = event.confirm;
        const replies = await Promise.all(
            clients.map(async (c) => {
                const r = await transmit(
                    c,
                    event.kind === 'close' ? event : makePayload(s, c, event, actions, conf),
                );
                if (!r.ok && sessions.get(conf.id, event.popupId) === s) sessions.dropClient(s, c.id);
                return result(c, r);
            }),
        );
        node.status({
            fill: replies.every((r) => r.ok) ? 'green' : 'yellow',
            shape: 'dot',
            text: replies.filter((r) => r.ok).length + '/' + clients.length + ' updated',
        });
        doneResult(msg, send, 'justvh/' + event.kind, event.popupId, replies);
    });
    register('justvh-status', async (node, config, msg, send) => {
        const conf = shared(node, config),
            clients = C.choose(conf.clients, config, msg),
            replies = await Promise.all(
                clients.map(async (c) => result(c, await transmit(c, null, '/health'))),
            );
        node.status({
            fill: replies.every((r) => r.ok) ? 'green' : 'yellow',
            shape: 'dot',
            text: replies.filter((r) => r.ok).length + '/' + clients.length + ' online',
        });
        doneResult(msg, send, 'justvh/status', undefined, replies);
    });
    RED.nodes.registerType('justvh-action', function (config) {
        RED.nodes.createNode(this, config);
        const node = this;
        const ids = String(config.actionIds || '')
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
            prefix = String(config.prefix || '');
        if (ids.some((x) => !C.validId(x)) || (prefix && !/^[A-Za-z0-9_-]{1,64}$/.test(prefix))) {
            node.error('Invalid action filter');
            return;
        }
        listeners.set(node.id, { node, config: config.config, ids, prefix });
        node.on('close', (_removed, done) => {
            listeners.delete(node.id);
            if (typeof done === 'function') done();
        });
    });
    function body(req) {
        if (req.body !== undefined) {
            let p = req.body;
            if (Buffer.isBuffer(p) || typeof p === 'string') {
                if (Buffer.byteLength(p) > 1024) return Promise.reject(Error('Too large'));
                try {
                    p = JSON.parse(p.toString('utf8'));
                } catch {
                    return Promise.reject(Error('Invalid JSON'));
                }
            }
            if (!p || typeof p !== 'object' || Array.isArray(p)) return Promise.reject(Error('Invalid JSON'));
            return Promise.resolve(p);
        }
        return new Promise((resolve, reject) => {
            let n = 0,
                parts = [];
            const timer = setTimeout(() => {
                req.destroy();
                reject(Error('Timeout'));
            }, 2000);
            const finish = () => clearTimeout(timer);
            req.on('data', (b) => {
                if (typeof b === 'string') b = Buffer.from(b);
                n += b.length;
                if (n > 1024) {
                    finish();
                    req.destroy();
                    reject(Error('Too large'));
                } else parts.push(b);
            });
            req.on('end', () => {
                finish();
                try {
                    resolve(JSON.parse(Buffer.concat(parts).toString('utf8')));
                } catch {
                    reject(Error('Invalid JSON'));
                }
            });
            req.on('error', () => {
                finish();
                reject(Error('Request error'));
            });
            req.on('aborted', () => {
                finish();
                reject(Error('Aborted'));
            });
        });
    }
    if (routeAvailable)
        RED.httpNode.post('/justvh/v2/action', async (req, res) => {
            res.setHeader('Cache-Control', 'no-store');
            const reply = (n) => {
                if (!res.headersSent && !res.destroyed) {
                    res.status(n).end();
                }
            };
            const peer = String((req.socket && req.socket.remoteAddress) || '').replace(/^::ffff:/, '');
            const header = String(req.headers.authorization || '');
            const auth = header.startsWith('Basic ')
                ? 'Bearer ' + String(req.headers['x-justvh-action-ticket'] || '')
                : header;
            if (!C.private4(peer) || !/^Bearer [0-9a-f]{64}$/.test(auth)) return reply(403);
            if (
                !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '') ||
                Number(req.headers['content-length'] || 0) > 1024
            )
                return reply(400);
            let p;
            try {
                p = await body(req);
            } catch {
                return reply(400);
            }
            if (
                !p ||
                typeof p !== 'object' ||
                Array.isArray(p) ||
                Object.keys(p).length !== 2 ||
                !C.validId(p.action) ||
                !C.popupId(p.popupId)
            )
                return reply(400);
            const gateRoutes = [...routes].filter((route) => route.matches(p.popupId));
            if (gateRoutes.length > 1) return reply(409);
            if (gateRoutes.length === 1) return reply(gateRoutes[0].receive(req, p));
            const x = sessions.take(auth.slice(7), peer, p.action, p.popupId);
            if (!x) return reply(403);
            const s = x.session,
                match = [...listeners.values()].filter(
                    (l) =>
                        l.config === s.config &&
                        (!l.ids.length || l.ids.includes(x.action)) &&
                        (!l.prefix || s.popupId.startsWith(l.prefix)),
                );
            // Fail closed on overlapping or missing receivers, so a physical operation cannot fan out accidentally.
            if (match.length !== 1) return reply(409);
            const event = {
                popupId: s.popupId,
                clientId: x.client.id,
                client: x.client.name,
                action: x.action,
                at: Date.now(),
            };
            match[0].node.send({
                topic: x.action,
                popupId: s.popupId,
                clientId: x.client.id,
                client: x.client.name,
                actionContext: s.context,
                payload: event,
            });
            reply(202);
            // The sender already disables its controls; revoke siblings in the runtime and visually.
            for (const c of s.clients)
                if (c.id !== x.client.id)
                    transmit(c, { api: 2, kind: 'update', popupId: s.popupId, actions: [] }).catch(() => {});
        });
};
