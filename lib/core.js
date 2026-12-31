'use strict';
const http = require('node:http'),
    https = require('node:https'),
    crypto = require('node:crypto'),
    net = require('node:net');
const MAX_BODY = 524288,
    MAX_IMAGE = 375000,
    MAX_CLIENTS = 128,
    MAX_SESSIONS = 256,
    MAX_ACTIONS = 3;
const ICONS = [
    'doorbell',
    'laundry',
    'garage',
    'door',
    'water',
    'alarm',
    'dishwasher',
    'thermometer',
    'battery',
    'car',
    'package',
    'weather',
    'light',
    'energy',
    'server',
    'info',
];
const private4 = (x) =>
    typeof x === 'string' &&
    net.isIPv4(x) &&
    (/^10\./.test(x) || /^192\.168\./.test(x) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(x));
const validId = (x) => typeof x === 'string' && /^[a-z][a-z0-9_]{0,31}$/.test(x);
const popupId = (x) => typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x);
const ticket = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const port = (x) => Number.isInteger(Number(x)) && Number(x) >= 1 && Number(x) <= 65535;
const pathOK = (x) =>
    typeof x === 'string' && x.length <= 128 && /^(?:\/[A-Za-z0-9_-]+)*\/justvh\/v2\/action$/.test(x);
const list = (x) =>
    Array.isArray(x)
        ? x
        : typeof x === 'string'
          ? x
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
          : [];
const has = (x, k) => Object.prototype.hasOwnProperty.call(x, k);
const str = (x, n, what) => {
    if (typeof x !== 'string' || x.length > n) throw Error('Invalid ' + what);
    return x;
};
const idCheck = (x, fn, what) => {
    if (!fn(x)) throw Error('Invalid ' + what);
    return x;
};
function credentials(config, raw) {
    let tokens;
    try {
        tokens = typeof raw === 'string' && raw ? JSON.parse(raw) : {};
    } catch {
        throw Error('Invalid credential map');
    }
    if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) throw Error('Invalid token map');
    const rows = Array.isArray(config.clients) ? config.clients : [];
    if (rows.length > MAX_CLIENTS) throw Error('Too many clients');
    const ids = new Set(),
        names = new Set(),
        endpoints = new Set();
    return rows.map((c) => {
        const id = idCheck(c.id, validId, 'client ID'),
            name = str(c.name, 80, 'client name').trim();
        if (!name || ids.has(id) || names.has(name) || ids.has(name) || names.has(id))
            throw Error('Duplicate, ambiguous or empty client ID/name');
        ids.add(id);
        names.add(name);
        if (!c.host && c.enabled === false) {
            // An unconfigured demonstration client is never a network destination.
            return Object.freeze({id,name,host:'',port:8765,token:'',enabled:false,allowActions:false,groups:[]});
        }
        if (!private4(c.host) || !port(c.port ?? 8765))
            throw Error('Client must use a private IPv4 address and valid port');
        const endpoint = c.host + ':' + Number(c.port || 8765);
        if (endpoints.has(endpoint)) throw Error('Duplicate client endpoint');
        endpoints.add(endpoint);
        const entry = has(tokens, id) ? tokens[id] : '';
        // Read legacy string maps until rotated. New credentials belong to a specific endpoint.
        const key = entry && typeof entry === 'object'
            ? (entry.host === c.host && entry.port === Number(c.port ?? 8765) ? entry.token : '')
            : entry;
        if (typeof key !== 'string' || key.length > 256 || !/^[!-~]*$/.test(key))
            throw Error('Invalid token');
        return Object.freeze({
            id,
            name,
            host: c.host,
            port: Number(c.port || 8765),
            token: key,
            enabled: c.enabled !== false,
            allowActions: c.allowActions !== false,
            groups: list(c.groups).map((s) => str(s, 64, 'group')),
        });
    });
}
function choose(clients, cfg, msg) {
    const active = clients.filter((c) => c.enabled);
    const mode = cfg.targets || 'all';
    let selected;
    if (mode === 'all') selected = active;
    else if (mode === 'group') {
        const group = String(cfg.group || '');
        selected = active.filter((c) => c.groups.includes(group));
    } else if (mode === 'selected' || mode === 'dynamic') {
        if (mode === 'dynamic' && msg.clients === undefined && typeof msg.group === 'string') {
            selected = active.filter((c) => c.groups.includes(msg.group));
            if (!selected.length) throw Error('Unknown or empty client group');
            return selected;
        }
        const val = mode === 'dynamic' ? (msg.clients ?? msg.topic) : cfg.selected;
        const keys = list(val);
        if (!keys.length) throw Error('No target clients selected');
        selected = active.filter((c) => keys.includes(c.id) || keys.includes(c.name));
        if (keys.some((k) => !selected.some((c) => c.id === k || c.name === k)))
            throw Error('Unknown or disabled target client');
    } else throw Error('Invalid targeting mode');
    if (!selected.length) throw Error('No enabled target clients');
    return selected;
}
function actions(a) {
    if (a == null || a === '') return [];
    if (typeof a === 'string') {
        try {
            a = JSON.parse(a);
        } catch {
            throw Error('Invalid actions JSON');
        }
    }
    if (!Array.isArray(a) || a.length > MAX_ACTIONS) throw Error('Expected at most 3 actions');
    const ids = new Set();
    return a.map((c) => {
        if (!c || typeof c !== 'object' || !validId(c.id) || ids.has(c.id))
            throw Error('Invalid or duplicate action ID');
        ids.add(c.id);
        const label = str(c.label, 42, 'action label').trim();
        if (!label) throw Error('Empty action label');
        return { id: c.id, label };
    });
}
function mediaImage(v) {
    if (Buffer.isBuffer(v)) {
        if (!v.length || v.length > MAX_IMAGE) throw Error('Image too large');
        return v.toString('base64');
    }
    if (typeof v !== 'string') throw Error('Expected Buffer or base64 image');
    v = v.replace(/^data:image\/(?:png|jpeg|webp);base64,/, '');
    if (
        v.length > (MAX_IMAGE * 4) / 3 + 4 ||
        !/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(v) ||
        Buffer.from(v, 'base64').length > MAX_IMAGE ||
        !v.length
    )
        throw Error('Invalid or oversized base64 image');
    return v;
}
function stream(v) {
    v = str(v, 2048, 'stream');
    let u;
    try {
        u = new URL(v);
    } catch {
        throw Error('Invalid stream URL');
    }
    if (
        !['rtsp:', 'rtsps:', 'http:', 'https:'].includes(u.protocol) ||
        !u.hostname ||
        u.username ||
        u.password ||
        u.hash
    )
        throw Error('Invalid stream URL');
    return v;
}
function imageURL(v) {
    let u;
    try {
        u = new URL(str(v, 2048, 'image URL'));
    } catch {
        throw Error('Invalid image URL');
    }
    if (
        !['http:', 'https:'].includes(u.protocol) ||
        !private4(u.hostname) ||
        u.username ||
        u.password ||
        u.hash
    )
        throw Error('Image URL must be a private IPv4 HTTP(S) URL without credentials');
    return u;
}
function getImage(url) {
    const u = imageURL(url);
    return new Promise((resolve, reject) => {
        let r = (u.protocol === 'https:' ? https : http).get(u, { agent: false, timeout: 3000 }, (res) => {
            if (
                res.statusCode !== 200 ||
                !/^image\/(?:png|jpeg|webp)(?:;|$)/i.test(res.headers['content-type'] || '')
            ) {
                res.destroy();
                reject(Error('Image request rejected'));
                return;
            }
            let n = 0,
                parts = [];
            res.on('data', (b) => {
                n += b.length;
                if (n > MAX_IMAGE) {
                    res.destroy(Error('Image too large'));
                    return;
                }
                parts.push(b);
            });
            res.on('end', () => {
                try {
                    resolve(mediaImage(Buffer.concat(parts)));
                } catch {
                    reject(Error('Invalid image'));
                }
            });
            res.on('error', () => reject(Error('Image request failed')));
        });
        const timer = setTimeout(() => { reject(Error('Image request timed out')); r.destroy(); }, 4000);
        r.on('close', () => clearTimeout(timer));
        r.on('error', () => reject(Error('Image request failed')));
        r.on('timeout', () => { reject(Error('Image request timed out')); r.destroy(); });
    });
}
function duration(v) {
    const n = Number(v);
    if (!Number.isInteger(n) || n < 2 || n > 300) throw Error('Duration must be 2–300 seconds');
    return n;
}
function priority(v) {
    if (!['info', 'warning', 'critical'].includes(v)) throw Error('Invalid priority');
    return v;
}
function boolean(v, name) {
    if (typeof v !== 'boolean') throw Error('Invalid ' + name);
    return v;
}
function aspect(v) {
    if (v === 'auto' || v == null) return {};
    if (v === '4:3') return { width: 4, height: 3 };
    if (v === '16:9') return { width: 16, height: 9 };
    throw Error('Invalid aspect');
}
async function eventFrom(cfg, msg, imageFetch = getImage) {
    const p =
        msg.payload &&
        typeof msg.payload === 'object' &&
        !Buffer.isBuffer(msg.payload) &&
        !Array.isArray(msg.payload)
            ? msg.payload
            : {};
    const get = (k, def) => (has(p, k) ? p[k] : has(msg, k) ? msg[k] : def);
    const id = get('popupId', crypto.randomBytes(16).toString('hex'));
    idCheck(id, popupId, 'popupId');
    let type = get('mediaType', cfg.mediaType || 'text');
    if (type === 'dynamic')
        type = get('stream', cfg.stream)
            ? 'video'
            : get('image', null) || get('imageUrl', cfg.imageUrl) || Buffer.isBuffer(msg.payload)
              ? 'image'
              : 'text';
    if (!['text', 'image', 'video'].includes(type)) throw Error('Invalid media type');
    const icon = get('icon', cfg.icon || 'info');
    if (!ICONS.includes(icon) && icon !== '') throw Error('Unknown icon');
    const defaultMessage =
        typeof msg.payload === 'string' && cfg.messageSource === 'payload' ? msg.payload : cfg.message || '';
    const e = {
        api: 2,
        kind: 'popup',
        popupId: id,
        title: str(get('title', cfg.title || 'Smart Home'), 80, 'title'),
        message: str(get('message', defaultMessage), 240, 'message'),
        status: str(get('status', cfg.status || ''), 120, 'status'),
        icon,
        severity: priority(get('severity', cfg.severity || 'info')),
        seconds: duration(get('seconds', Number(cfg.seconds) || 20)),
        // A static action configured with a second confirmation must keep it.
        confirm: (cfg.actionMode === 'static' && cfg.confirm !== false) ||
            boolean(get('confirm', cfg.confirm !== false), 'confirm'),
    };
    if (type === 'video') {
        e.stream = stream(get('stream', cfg.stream));
        e.audio = boolean(get('audio', cfg.audio === true), 'audio');
        Object.assign(e, aspect(get('aspect', cfg.aspect || 'auto')));
    }
    if (type === 'image' || type === 'video') {
        const v = get('image', Buffer.isBuffer(msg.payload) ? msg.payload : undefined),
            url = get('imageUrl', cfg.imageUrl || '');
        if (v != null) e.image = mediaImage(v);
        else if (url) e.image = await imageFetch(url);
        else if (type === 'image') throw Error('Image source missing');
    }
    let a = [];
    if (cfg.actionMode === 'static') a = actions(cfg.actions);
    else if (cfg.actionMode === 'dynamic') a = actions(get('actions', []));
    // Keep configured static action IDs independent of dynamic input.
    if (cfg.actionMode === 'none') a = [];
    return { event: e, actions: a };
}
function updateFrom(msg) {
    const p =
        msg.payload && typeof msg.payload === 'object' && !Array.isArray(msg.payload) ? msg.payload : {};
    const get = (k, d) => (has(p, k) ? p[k] : has(msg, k) ? msg[k] : d);
    const id = idCheck(get('popupId', null), popupId, 'popupId');
    const kind = get('kind', 'update');
    if (!['update', 'close'].includes(kind)) throw Error('Invalid update kind');
    const e = { api: 2, kind, popupId: id };
    if (kind === 'close') return { event: e, actions: [] };
    for (const [k, n] of [
        ['message', 240],
        ['status', 120],
    ])
        if (get(k, undefined) !== undefined) e[k] = str(get(k), n, k);
    if (get('confirm', undefined) !== undefined) e.confirm = boolean(get('confirm'), 'confirm');
    return { event: e, actions: actions(get('actions', [])) };
}
function post(c, event, path = '/event') {
    const body = event === null ? null : Buffer.from(JSON.stringify(event));
    if (!c.token) return Promise.resolve({ ok: false, code: 0, error: 'Token missing' });
    if (body && body.length > MAX_BODY)
        return Promise.resolve({ ok: false, code: 0, error: 'Payload too large' });
    return new Promise((resolve) => {
        let settled = false;
        const finish = (x) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolve(x);
        };
        const opts = {
            hostname: c.host,
            port: c.port,
            path,
            method: body ? 'POST' : 'GET',
            agent: false,
            headers: {
                Authorization: 'Bearer ' + c.token,
                Connection: 'close',
                ...(body ? { 'Content-Type': 'application/json', 'Content-Length': body.length } : {}),
            },
            timeout: 3000,
        };
        const req = http.request(opts, (res) => {
            // The TV only signals success through the status code.
            res.destroy();
            finish({ ok: res.statusCode === 200, code: res.statusCode });
        });
        const timer = setTimeout(() => {
            req.destroy();
            finish({ ok: false, code: 0, error: 'Timeout' });
        }, 4000);
        req.on('timeout', () => req.destroy());
        req.on('error', () => finish({ ok: false, code: 0, error: 'Connection failed' }));
        req.end(body || undefined);
    });
}
class Sessions {
    constructor(clock = () => require('node:perf_hooks').performance.now()) {
        this.clock = clock;
        this.sessions = new Map();
        this.byTicket = new Map();
        this.byClient = new Map();
    }
    key(config, id) {
        return config + '\0' + id;
    }
    clientKey(c) {
        return c.host + ':' + c.port;
    }
    prune() {
        for (const s of this.sessions.values()) if (s.expires <= this.clock()) this.remove(s);
    }
    revoke(s) {
        for (const x of s.grants) {
            this.byTicket.delete(x.ticket);
        }
        s.grants = [];
    }
    remove(s) {
        this.revoke(s);
        this.sessions.delete(s.key);
        for (const c of s.clients) {
            const k = this.clientKey(c);
            if (this.byClient.get(k) === s) this.byClient.delete(k);
        }
    }
    dropClient(s, id) {
        const c = s.clients.find((x) => x.id === id);
        if (!c) return;
        for (const x of s.grants.filter((g) => g.client.id === id)) this.byTicket.delete(x.ticket);
        s.grants = s.grants.filter((g) => g.client.id !== id);
        s.clients = s.clients.filter((c) => c.id !== id);
        const k = this.clientKey(c);
        if (this.byClient.get(k) === s) this.byClient.delete(k);
        if (!s.clients.length) this.remove(s);
    }
    begin(config, id, clients, seconds, confirm, context, owner) {
        this.prune();
        const key = this.key(config, id),
            old = this.sessions.get(key);
        if (old) this.remove(old);
        if (this.sessions.size >= MAX_SESSIONS) throw Error('Too many active popups');
        for (const c of clients) {
            const former = this.byClient.get(this.clientKey(c));
            if (former) {
                const prior = former.clients.find((x) => this.clientKey(x) === this.clientKey(c));
                if (prior) this.dropClient(former, prior.id);
            }
        }
        const s = {
            key,
            config,
            popupId: id,
            clients: [...clients],
            expires: this.clock() + seconds * 1000,
            confirm,
            context,
            owner,
            grants: [],
            used: false,
        };
        this.sessions.set(key, s);
        for (const c of clients) this.byClient.set(this.clientKey(c), s);
        return s;
    }
    get(config, id) {
        this.prune();
        return this.sessions.get(this.key(config, id));
    }
    grant(s, c, a) {
        if (
            !c.allowActions ||
            !a.length ||
            s.used ||
            this.sessions.get(s.key) !== s ||
            !s.clients.some((x) => x.id === c.id)
        )
            return null;
        const t = crypto.randomBytes(32).toString('hex');
        const x = { ticket: t, client: c, actions: a.map((x) => x.id), session: s };
        s.grants.push(x);
        this.byTicket.set(t, x);
        return t;
    }
    take(t, peer, action, id) {
        this.prune();
        if (!ticket(t) || !validId(action) || !popupId(id)) return null;
        const x = this.byTicket.get(t);
        if (
            !x ||
            x.client.host !== peer ||
            x.session.used ||
            x.session.popupId !== id ||
            !x.actions.includes(action)
        )
            return null;
        const s = x.session;
        s.used = true;
        this.revoke(s);
        return { session: s, client: x.client, action };
    }
    clearOwner(owner) {
        for (const s of [...this.sessions.values()]) if (s.owner === owner) this.remove(s);
    }
    clearConfig(config) {
        for (const s of [...this.sessions.values()]) if (s.config === config) this.remove(s);
    }
}
module.exports = {
    MAX_BODY,
    ICONS,
    private4,
    validId,
    popupId,
    ticket,
    port,
    pathOK,
    credentials,
    choose,
    actions,
    eventFrom,
    updateFrom,
    post,
    Sessions,
    imageURL,
    mediaImage,
};
