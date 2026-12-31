'use strict';
const test = require('node:test'),
    assert = require('node:assert/strict'),
    http = require('node:http');
const C = require('../lib/core');
const rows = [
    { id: 'living', name: 'Living', host: '192.168.77.238', port: 8765, groups: ['home'] },
    { id: 'office', name: 'Office', host: '10.0.0.2', port: 8765, groups: ['work'], allowActions: false },
    { id: 'bed', name: 'Bedroom', host: '192.168.77.239', port: 8765, groups: ['home'], enabled: false },
];
const clients = C.credentials(
    { clients: rows },
    JSON.stringify({ living: 'example-token', office: 'secret', bed: 'xyz' }),
);
const config = {
    targets: 'all',
    mediaType: 'text',
    title: 'Home',
    messageSource: 'payload',
    seconds: 20,
    icon: 'info',
    actionMode: 'dynamic',
    confirm: true,
};
test('credentials and private address limits', () => {
    assert.equal(clients[0].token, 'example-token');
    assert.equal(clients[1].allowActions, false);
    assert.equal(clients[2].enabled, false);
    for (const host of ['8.8.8.8', '127.0.0.1', '169.254.169.254', 'localhost', '::1'])
        assert.throws(() => C.credentials({ clients: [{ ...rows[0], host }] }, '{}'));
    assert.throws(() => C.credentials({ clients: [rows[0], rows[0]] }, '{}'));
    assert.throws(() => C.credentials({ clients: [rows[0], { ...rows[0], name: 'x', id: 'x' }] }, '{}'));
    assert.throws(() => C.credentials({ clients: rows }, '{"living":"bad\\nheader"}'));
});
test('all, explicit, groups, dynamic and disabled targeting', () => {
    assert.deepEqual(
        C.choose(clients, { targets: 'all' }, {}).map((c) => c.id),
        ['living', 'office'],
    );
    assert.deepEqual(
        C.choose(clients, { targets: 'group', group: 'home' }, {}).map((c) => c.id),
        ['living'],
    );
    assert.deepEqual(
        C.choose(clients, { targets: 'selected', selected: 'Office' }, {}).map((c) => c.id),
        ['office'],
    );
    assert.deepEqual(
        C.choose(clients, { targets: 'dynamic' }, { clients: ['living', 'office'] }).map((c) => c.id),
        ['living', 'office'],
    );
    assert.deepEqual(
        C.choose(clients, { targets: 'dynamic' }, { topic: 'living' }).map((c) => c.id),
        ['living'],
    );
    assert.deepEqual(
        C.choose(clients, { targets: 'dynamic' }, { group: 'work' }).map((c) => c.id),
        ['office'],
    );
    for (const key of ['bed', 'unknown'])
        assert.throws(() => C.choose(clients, { targets: 'dynamic' }, { clients: [key] }));
    assert.throws(() => C.choose(clients, { targets: 'group', group: 'bad' }, {}));
});
test('static text, dynamic fields and action permissions', async () => {
    let x = await C.eventFrom(config, { payload: 'Wash finished' });
    assert.equal(x.event.message, 'Wash finished');
    assert.equal(x.event.api, 2);
    assert.equal(x.event.kind, 'popup');
    assert.ok(C.popupId(x.event.popupId));
    assert.deepEqual(x.actions, []);
    x = await C.eventFrom(
        { ...config, actionMode: 'static', actions: '[{"id":"yes","label":"OK"}]' },
        {
            payload: {
                title: 'Gate',
                message: 'Ring',
                status: 'Closed',
                icon: 'doorbell',
                seconds: 30,
                popupId: 'gate-1',
                confirm: false,
            },
        },
    );
    assert.equal(x.event.status, 'Closed');
    assert.equal(x.event.confirm, true);
    assert.equal(x.event.popupId, 'gate-1');
    assert.equal(x.actions[0].id, 'yes');
    x = await C.eventFrom(
        { ...config, actionMode: 'none' },
        { payload: { actions: [{ id: 'no', label: 'No' }] } },
    );
    assert.deepEqual(x.actions, []);
    await assert.rejects(C.eventFrom(config, { payload: { seconds: 999 } }));
    await assert.rejects(C.eventFrom(config, { payload: { icon: 'fake' } }));
    await assert.rejects(C.eventFrom(config, { payload: { popupId: '../bad' } }));
    await assert.rejects(C.eventFrom(config, { payload: { actions: [{ id: 'x/y', label: 'Bad' }] } }));
});
test('image/video configuration, fallback image and validation', async () => {
    const image = Buffer.from('abc');
    let x = await C.eventFrom({ ...config, mediaType: 'image' }, { payload: image });
    assert.equal(x.event.image, 'YWJj');
    x = await C.eventFrom(
        { ...config, mediaType: 'dynamic' },
        { payload: { stream: 'rtsp://192.168.0.1/live', audio: true, aspect: '4:3', image: 'YWJj' } },
    );
    assert.equal(x.event.stream, 'rtsp://192.168.0.1/live');
    assert.equal(x.event.audio, true);
    assert.equal(x.event.width, 4);
    assert.equal(x.event.height, 3);
    assert.equal(x.event.image, 'YWJj');
    x = await C.eventFrom(
        { ...config, mediaType: 'image', imageUrl: 'http://192.168.77.1/a.jpg' },
        {},
        async (url) => {
            assert.equal(url, 'http://192.168.77.1/a.jpg');
            return 'YWJj';
        },
    );
    assert.equal(x.event.image, 'YWJj');
    await assert.rejects(
        C.eventFrom({ ...config, mediaType: 'video' }, { payload: { stream: 'file:///etc/passwd' } }),
    );
    assert.throws(() => C.imageURL('http://8.8.8.8/pic'));
    assert.throws(() => C.imageURL('http://user:pass@192.168.77.1/pic'));
    assert.throws(() => C.mediaImage('bad!'));
    assert.throws(() => C.mediaImage(Buffer.alloc(400000)));
});
test('update and close fields', () => {
    assert.deepEqual(C.updateFrom({ popupId: 'p1', payload: { status: 'open' } }), {
        event: { api: 2, kind: 'update', popupId: 'p1', status: 'open' },
        actions: [],
    });
    assert.deepEqual(C.updateFrom({ payload: { popupId: 'p1', kind: 'close' } }), {
        event: { api: 2, kind: 'close', popupId: 'p1' },
        actions: [],
    });
    assert.throws(() => C.updateFrom({}));
    assert.throws(() => C.updateFrom({ popupId: 'p1', payload: { kind: 'popup' } }));
    assert.throws(() => C.actions([1, 2, 3, 4]));
    assert.throws(() =>
        C.actions([
            { id: 'a', label: 'A' },
            { id: 'a', label: 'B' },
        ]),
    );
});
test('one action across all clients, wrong source / action / id, expiration', () => {
    let now = 1000;
    const g = new C.Sessions(() => now);
    const a = [{ id: 'open', label: 'Open' }],
        c1 = clients[0],
        c2 = { ...clients[1], allowActions: true };
    let s = g.begin('cfg', 'p1', [c1, c2], 20, true, { rev: 3 }, 'node');
    const t = g.grant(s, c1, a),
        u = g.grant(s, c2, a);
    assert.ok(C.ticket(t));
    assert.notEqual(t, u);
    assert.equal(g.take(t, c2.host, 'open', 'p1'), null);
    assert.equal(g.take(t, c1.host, 'close', 'p1'), null);
    assert.equal(g.take(t, c1.host, 'open', 'p2'), null);
    assert.equal(g.take(t, c1.host, 'open', 'p1').client.id, c1.id);
    assert.equal(g.take(u, c2.host, 'open', 'p1'), null);
    assert.equal(g.grant(s, c2, a), null);
    s = g.begin('cfg', 'p2', [c1], 2, true);
    const v = g.grant(s, c1, a);
    now += 2000;
    assert.equal(g.take(v, c1.host, 'open', 'p2'), null);
    assert.equal(g.get('cfg', 'p2'), undefined);
});
test('superseding, partial audience and deployment revocation', () => {
    const g = new C.Sessions();
    const a = [{ id: 'ok', label: 'OK' }],
        c1 = clients[0],
        c2 = { ...clients[1], allowActions: true };
    const s = g.begin('cfg', 'p1', [c1, c2], 20, true, null, 'owner');
    const t = g.grant(s, c1, a),
        u = g.grant(s, c2, a);
    const q = g.begin('cfg2', 'p2', [{ ...c1, id: 'other' }], 20, true, null, 'owner2');
    assert.equal(g.take(t, c1.host, 'ok', 'p1'), null);
    assert.equal(s.clients.length, 1);
    assert.equal(g.take(u, c2.host, 'ok', 'p1').action, 'ok');
    const v = g.grant(q, { ...c1, id: 'other' }, a);
    g.clearOwner('owner2');
    assert.equal(g.take(v, c1.host, 'ok', 'p2'), null);
    g.clearConfig('cfg');
    assert.equal(g.sessions.size, 0);
});
test('authenticated transport does not follow redirects or leak auth in result', async () => {
    let seen = [];
    const server = http.createServer((req, res) => {
        seen.push({ path: req.url, auth: req.headers.authorization, method: req.method });
        req.resume();
        res.statusCode = req.url === '/event' ? 200 : req.url === '/health' ? 200 : 302;
        res.setHeader('Location', '/secret');
        res.end();
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    try {
        const c = { host: '127.0.0.1', port: server.address().port, token: 'test-token' };
        assert.deepEqual(await C.post(c, { message: 'hello' }), { ok: true, code: 200 });
        assert.deepEqual(await C.post(c, null, '/health'), { ok: true, code: 200 });
        assert.deepEqual(await C.post(c, null, '/redirect'), { ok: false, code: 302 });
        assert.deepEqual(
            seen.map((x) => x.path),
            ['/event', '/health', '/redirect'],
        );
        assert.ok(seen.every((x) => x.auth === 'Bearer test-token'));
        assert.equal(seen[1].method, 'GET');
    } finally {
        await new Promise((r) => server.close(r));
    }
});

test('A target name cannot also select another client by ID', () => {
    for (const clients of [
        [rows[0], { ...rows[1], name: rows[0].id }],
        [{ ...rows[0], name: rows[1].id }, rows[1]],
    ]) assert.throws(() => C.credentials({ clients }, '{}'), /ambiguous/);
});
test('An invalid action string never appears in the error message', () => {
    assert.throws(() => C.actions('private-sample'), { message: 'Invalid actions JSON' });
});
