'use strict';
const test = require('node:test'),
    assert = require('node:assert/strict'),
    EventEmitter = require('node:events'),
    fs = require('node:fs'),
    vm = require('node:vm');
const C = require('../lib/core');
function harness() {
    const types = new Map(),
        nodes = new Map(),
        routes = new Map(),
        messages = [];
    const RED = {
        settings: { httpNodeRoot: '/automation' },
        httpNode: { post: (path, h) => routes.set(path, h) },
        nodes: {
            registerType: (t, ctor, opts) => types.set(t, { ctor, opts }),
            getNode: (id) => nodes.get(id),
            createNode: (n, c) => {
                const e = new EventEmitter();
                n.id = c.id;
                n.credentials = c.credentials;
                n.on = e.on.bind(e);
                n.emit = e.emit.bind(e);
                n.send = (x) => messages.push({ id: n.id, output: x });
                n.status = () => {};
                n.error = (x) => {
                    throw Error(x);
                };
                nodes.set(n.id, n);
            },
        },
    };
    require('../justvh')(RED);
    return {
        types,
        nodes,
        routes,
        messages,
        make: (t, c) => new (types.get(t).ctor)(c),
        input: (n, m) =>
            new Promise((resolve, reject) =>
                n.emit(
                    'input',
                    m,
                    (x) => messages.push({ id: n.id, output: x }),
                    (err) => (err ? reject(err) : resolve()),
                ),
            ),
        close: (n) => new Promise((r) => n.emit('close', true, r)),
    };
}
function response() {
    let resolve;
    const promise = new Promise((r) => (resolve = r));
    return {
        promise,
        headersSent: false,
        setHeader() {},
        status(n) {
            this.code = n;
            return this;
        },
        end() {
            this.headersSent = true;
            resolve(this.code);
        },
    };
}
const row = (id, ip) => ({ id, name: id, host: ip, port: 8765 });
test('editor registers the five multi-client node types and credentials separately', () => {
    const html = fs.readFileSync(require.resolve('../justvh.html'), 'utf8'),
        js = html.match(/<script type="text\/javascript">([\s\S]*?)<\/script>/)[1],
        defs = new Map();
    vm.runInNewContext(js, {
        RED: {
            nodes: { registerType: (name, def) => defs.set(name, def) },
            validators: { number: () => () => true },
        },
    });
    assert.deepEqual([...defs.keys()].sort(), [
        'justvh-action',
        'justvh-config',
        'justvh-popup',
        'justvh-status',
        'justvh-update',
    ]);
    assert.equal(defs.get('justvh-config').credentials.tokens.type, 'password');
    assert.equal(defs.get('justvh-popup').outputs, 2);
    assert.equal(typeof defs.get('justvh-popup').oneditsave, 'function');
    assert.equal(defs.get('justvh-action').inputs, 0);
    for (const name of defs.keys()) assert.ok(html.includes('data-template-name="' + name + '"'));
});
test('runtime: multi-client send, update, one-time callback, sibling revocation, filters, close and health', async () => {
    const original = C.post;
    const traffic = [];
    C.post = async (c, e, path) => {
        traffic.push({ c: c.id, e, path });
        return { ok: true, code: 200 };
    };
    try {
        const h = harness();
        h.make('justvh-config', {
            id: 'cfg',
            clients: [row('tv1', '192.168.77.21'), row('tv2', '192.168.77.22')],
            credentials: { tokens: '{"tv1":"a","tv2":"b"}' },
            callbackPort: 1881,
        });
        const pop = h.make('justvh-popup', {
            id: 'pop',
            config: 'cfg',
            targets: 'all',
            mediaType: 'text',
            icon: 'doorbell',
            title: 'Gate',
            seconds: 20,
            actionMode: 'dynamic',
            confirm: true,
        });
        const upd = h.make('justvh-update', { id: 'upd', config: 'cfg' });
        const listener = h.make('justvh-action', {
            id: 'action',
            config: 'cfg',
            prefix: 'gate_',
            actionIds: 'open',
        });
        const stat = h.make('justvh-status', { id: 'stat', config: 'cfg', targets: 'all' });
        const a = [{ id: 'open', label: 'Open' }];
        await h.input(pop, {
            popupId: 'gate_1',
            payload: { message: 'Ring', actions: a },
            actionContext: { rev: 1 },
        });
        assert.equal(traffic.length, 2);
        assert.equal(traffic[0].e.callbackPort, 1881);
        assert.equal(traffic[0].e.callbackPath, '/automation/justvh/v2/action');
        let old = traffic.map((t) => t.e.actionTicket);
        assert.notEqual(old[0], old[1]);
        assert.equal(h.messages.at(-1).output[0].payload.ok, true);
        await h.input(upd, {
            popupId: 'gate_1',
            payload: { status: 'Closed', actions: a },
            actionContext: { rev: 2 },
        });
        assert.equal(traffic.length, 4);
        let tickets = traffic.slice(2).map((t) => t.e.actionTicket);
        assert.notEqual(tickets[0], old[0]);
        const call = async (t, ip, action = 'open', popupId = 'gate_1') => {
            let res = response();
            await h.routes.get('/justvh/v2/action')(
                {
                    socket: { remoteAddress: ip },
                    headers: { authorization: 'Bearer ' + t, 'content-type': 'application/json' },
                    body: { action, popupId },
                },
                res,
            );
            return res.promise;
        };
        assert.equal(await call(old[0], '192.168.77.21'), 403);
        assert.equal(await call(tickets[0], '192.168.77.22'), 403);
        assert.equal(await call(tickets[0], '192.168.77.21', 'bad'), 403);
        assert.equal(await call(tickets[0], '192.168.77.21', 'open', 'wrong'), 403);
        assert.equal(await call(tickets[0], '::ffff:192.168.77.21'), 202);
        assert.equal(h.messages.at(-1).id, 'action');
        assert.deepEqual(h.messages.at(-1).output.actionContext, { rev: 2 });
        assert.equal(h.messages.at(-1).output.clientId, 'tv1');
        assert.equal(await call(tickets[1], '192.168.77.22'), 403);
        await new Promise((r) => setImmediate(r));
        assert.ok(traffic.some((t) => t.c === 'tv2' && t.e?.kind === 'update' && t.e.actions?.length === 0));
        await h.input(upd, { popupId: 'gate_1', payload: { kind: 'close' } });
        assert.equal(traffic.at(-1).e.kind, 'close');
        await h.input(stat, {});
        assert.equal(traffic.at(-1).path, '/health');
        await h.input(upd, { popupId: 'gate_1', payload: { status: 'new' } });
        assert.equal(h.messages.at(-1).output[1].payload.ok, false);
        // Overlapping action subscribers fail closed.
        await h.input(pop, { popupId: 'gate_2', payload: { actions: a } });
        const t = traffic.at(-2).e.actionTicket;
        const other = h.make('justvh-action', { id: 'other', config: 'cfg' });
        assert.equal(await call(t, '192.168.77.21', 'open', 'gate_2'), 409);
        await h.close(other);
        await h.close(listener);
        await h.close(pop);
    } finally {
        C.post = original;
    }
});
test('shared callback dispatches an authenticated Gate request once in test mode', async (t) => {
    const http = require('node:http');
    let p;
    t.mock.method(http, 'request', (opts, cb) => {
        const req = new EventEmitter();
        req.end = (data) => {
            p = JSON.parse(data);
            process.nextTick(() => cb({ statusCode: 200, resume() {} }));
        };
        return req;
    });
    const h = harness();
    const host = '192.168.77.15';
    const gate = h.make('justvh', {
        id: 'simple',
        tv: host,
        credentials: { token: 'X'.repeat(34) },
        house: true,
        test: true,
    });
    await h.input(gate, { topic: 'justvh/ring' });
    const request = async () => {
        const res = response();
        await h.routes.get('/justvh/v2/action')(
            {
                method: 'POST',
                socket: { remoteAddress: host },
                headers: {
                    authorization: 'Basic ZGVtbw==',
                    'x-justvh-action-ticket': p.actionTicket,
                    'content-type': 'application/json',
                },
                body: { popupId: p.popupId, action: 'house_open' },
            },
            res,
        );
        return res.promise;
    };
    assert.equal(await request(), 204);
    assert.equal(await request(), 403);
    assert.equal(h.messages.length, 1);
});
test('static actions stay fixed and empty images are rejected', async () => {
    const v = await C.eventFrom(
        { actionMode: 'static', actions: [{ id: 'one', label: 'One' }] },
        { payload: { actions: [{ id: 'two', label: 'Two' }] } },
    );
    assert.equal(v.actions[0].id, 'one');
    assert.throws(() => C.mediaImage(Buffer.alloc(0)));
});

test('stored tokens are tied to the configured endpoint and accept legacy maps', () => {
    const client = row('tv1', '192.168.77.21');
    const map = JSON.stringify({ tv1: { host: client.host, port: client.port, token: 'fixture' } });
    const read = (updates, tokens = map) => C.credentials({ clients: [{...client, ...updates}] }, tokens)[0].token;
    assert.equal(read({name: 'Renamed'}), 'fixture');
    assert.equal(read({host: '192.168.77.22'}), '');
    assert.equal(read({port: 8766}), '');
    assert.equal(read({}, '{"tv1":"old"}'), 'old');
    assert.equal(read({enabled: false, host: ''}), '');
    assert.throws(() => read({enabled: true, host: ''}));
    assert.equal(harness().types.get('justvh-config').opts.credentials.tokens.type, 'password');
});
for (const mode of ['static', 'none']) {
    test(mode + ' action policy survives popup updates', async (t) => {
        const h = harness(), traffic = [];
        t.mock.method(C, 'post', async (_client, body) => {
            traffic.push(body);
            return {ok: true, code: 200};
        });
        h.make('justvh-config', {id:'cfg', clients:[row('tv1','192.168.77.21')],
            credentials:{tokens:'{"tv1":"test"}'},callbackPort:1880});
        const actions = [{id:'one',label:'One'}];
        const popup = h.make('justvh-popup', {id:'pop',config:'cfg',targets:'all',mediaType:'text',
            title:'Demo',seconds:20,actionMode:mode,confirm:true,actions});
        const update = h.make('justvh-update', {id:'upd',config:'cfg'});
        await h.input(popup,{popupId:'demo',payload:{message:'Demo',confirm:false}});
        assert.equal(traffic.length, 1, JSON.stringify(h.messages));
        if (mode === 'static') assert.equal(traffic[0].confirm,true);
        for (const bad of [[{id:'two',label:'One'}],[{id:'one',label:'Other'}]]) {
            await h.input(update,{popupId:'demo',payload:{actions:bad,confirm:false}});
            assert.equal(traffic.length,1);
            assert.equal(h.messages.at(-1).output[1].payload.ok,false);
        }
        await h.input(update,{popupId:'demo',payload:{actions,confirm:false}});
        assert.equal(traffic.length,mode==='static'?2:1);
        if (mode === 'static') assert.equal(traffic[1].confirm,true);
        await h.close(popup);
    });
}
test('example flows are disjoint, manually activated and have no configured destinations', () => {
    const path = require('node:path');
    const dir = path.join(__dirname, '..', 'examples');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'));
    assert.equal(files.length,8);
    const ids = new Set();
    for (const name of files) {
        const entries = JSON.parse(fs.readFileSync(path.join(dir,name),'utf8'));
        const local = new Set(entries.map(n => n.id));
        for (const n of entries) {
            assert.ok(!ids.has(n.id), name);
            ids.add(n.id);
            for (const to of (n.wires || []).flat()) assert.ok(local.has(to),name);
            if (n.config && n.type.startsWith('justvh-')) assert.ok(local.has(n.config));
            if (n.type === 'inject') assert.ok(!n.once && !n.repeat && !n.crontab);
            if (n.type === 'justvh-config') {
                assert.ok(C.credentials(n).every(c => !c.enabled && !c.host && !c.token));
            }
            if (n.type === 'justvh') assert.ok(n.test === true && !n.tv);
            assert.ok(!n.credentials);
        }
    }
});
