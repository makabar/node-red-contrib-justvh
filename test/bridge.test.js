'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { Bridge, privateIP } = require('../bridge');
const tv = '192.168.77.15',
    config = { tv, gate: true, house: true, side: true };
const open = { state: 'open', ready: true, confirmed: true };
function reply(b, p, action = 'gate_close', extra = {}, headers = {}, ip = tv) {
    return b.accept(
        {
            socket: { remoteAddress: '::ffff:' + ip },
            method: 'POST',
            headers: {
                authorization: 'Bearer ' + p.actionTicket,
                'content-type': 'application/json',
                ...headers,
            },
        },
        { popupId: p.popupId, action, ...extra },
    );
}
test('Only private IPv4 endpoints and configured cameras', () => {
    for (const ip of [tv, '10.0.0.1', '172.31.0.1']) assert.ok(privateIP(ip));
    for (const ip of ['127.0.0.1', '172.32.0.1', 'example.org', '::1'])
        assert.throws(() => new Bridge({ tv: ip }));
    for (const camera of ['file:///tmp/x', 'https://example.org', 'rtsp://x:y@10.0.0.3/'])
        assert.throws(() => new Bridge({ tv, camera }));
});
test('Default mode accepts exactly once and has no output', () => {
    const b = new Bridge(config);
    b.observe(open);
    const p = b.ring();
    assert.equal(p.actions.length, 3);
    assert.equal(p.confirm, false);
    assert.deepEqual(reply(b, p), [204]);
    assert.deepEqual(reply(b, p), [403]);
});
test('Untrusted input cannot set actions, camera or destination', () => {
    const b = new Bridge({ tv });
    assert.equal(b.ring().actions, undefined);
    let p = b.event({ topic: 'justvh/notify', payload: { message: 'Hello', stream: 'bad', actions: [{}] } });
    assert.equal(p.stream, undefined);
    assert.equal(p.actions, undefined);
    assert.equal(b.event({ topic: 'justvh/ring', retain: true }), null);
    assert.throws(() => b.event({ topic: 'random' }));
});
test('Reject wrong IP, ticket, popup ID, action, media type and extra fields', () => {
    const b = new Bridge(config);
    b.observe(open);
    const p = b.ring();
    assert.deepEqual(reply(b, p, undefined, {}, {}, '10.3.2.1'), [403]);
    assert.deepEqual(reply(b, p, undefined, {}, { authorization: 'Bearer bad' }), [403]);
    assert.deepEqual(reply(b, p, undefined, { popupId: 'xx' }), [400]);
    assert.deepEqual(reply(b, p, 'gate_open'), [400]);
    assert.deepEqual(reply(b, p, undefined, {}, { 'content-type': 'text/plain' }), [415]);
    assert.deepEqual(reply(b, p, undefined, { target: 'test' }), [400]);
    assert.deepEqual(reply(b, p), [204]);
});
test('Basic plus ticket, approved output contains no credentials', () => {
    const b = new Bridge({ ...config, test: false, confirm: true });
    const p = b.ring();
    assert.ok(p.confirm);
    assert.deepEqual(
        reply(
            b,
            p,
            'house_open',
            {},
            { authorization: 'Basic ZGVtbw==', 'x-justvh-action-ticket': p.actionTicket },
        ),
        [202, { topic: 'justvh/approved', payload: { action: 'house_open', popupId: p.popupId } }],
    );
    assert.deepEqual(reply(b, p, 'house_open'), [403]);
});
test('Timeout and stale sensor deny even previously offered action', () => {
    let time = 0;
    const b = new Bridge({ ...config, test: false }, () => time);
    b.observe(open);
    let p = b.ring();
    time = 20000;
    assert.deepEqual(reply(b, p), [403]);
    p = b.ring();
    time = 30000;
    assert.deepEqual(reply(b, p), [409]);
    assert.ok(!b.ring().actions.some((a) => a.id.startsWith('gate_')));
});
test('Replacement, close, restart and motion revoke pending tickets', () => {
    const b = new Bridge(config);
    b.observe(open);
    let p = b.ring(),
        q = b.ring();
    assert.deepEqual(reply(b, p), [403]);
    assert.equal(b.event({ topic: 'justvh/close' }).popupId, q.popupId);
    assert.deepEqual(reply(b, q), [403]);
    p = b.ring();
    assert.deepEqual(b.observe({ state: 'closing' }).actions, []);
    assert.deepEqual(reply(b, p), [403]);
    p = b.ring();
    b.reset();
    assert.deepEqual(reply(b, p, 'pforte_open'), [403]);
});
test('Stable transition, suppression of duplicates and restored state', () => {
    const b = new Bridge({ ...config, camera: 'rtsp://10.0.0.5:7447/demo' });
    const p = b.observe({ ...open, notice: 'open' });
    assert.equal(p.width, 1280);
    assert.equal(p.height, 720);
    assert.equal(b.observe({ ...open, notice: 'open' }), null);
    assert.equal(
        b.observe({ state: 'closed', ready: true, confirmed: true, notice: 'closed' }).stream,
        undefined,
    );
    b.observe({ ...open, phase: 'restore' });
    assert.equal(b.ring().actions.length, 2);
});
test('Gate approval consumed before dispatch and requires next observation', () => {
    const b = new Bridge({ ...config, test: false });
    b.observe({ state: 'closed', ready: true, confirmed: true });
    const p = b.ring();
    assert.equal(reply(b, p, 'gate_open')[0], 202);
    assert.equal(b.ring().actions.length, 2);
});
test('Blink inference and stale observations are display-only', () => {
    const b = new Bridge(config);
    b.observe({ state: 'open', ready: true });
    assert.equal(b.ring().actions.length, 2);
    b.observe(open);
    const p = b.ring();
    b.event({ topic: 'justvh/gate-observed', payload: { ...open, at: Date.now() - 40000 } });
    assert.deepEqual(reply(b, p), [403]);
    assert.equal(b.ring().actions.length, 2);
});
test('Close is also available on read-only doorbell popups', () => {
    const b = new Bridge({ tv });
    assert.equal(b.event({ topic: 'justvh/ring' }).popupId, b.event({ topic: 'justvh/close' }).popupId);
    assert.equal(b.event({ topic: 'justvh/close' }), null);
});

test('A delayed observation gets only the remainder of its 30 second lifetime', () => {
    let ms = 100;
    const b = new Bridge(config, () => ms, () => 100000 + ms);
    const msg = { topic: 'justvh/gate-observed', payload: { ...open, at: 71100 } };
    b.event(msg);
    const p = b.ring();
    assert.equal(p.actions[0].id, 'gate_close');
    ms += 900;
    b.event(msg); // duplicate observation, no extra time
    ms += 100;
    assert.deepEqual(reply(b, p), [409]);
    assert.equal(b.ring().actions.length, 2);
    b.event(msg);
    assert.equal(b.ring().actions.length, 2);
});
test('Out of order, invalid and future stamps invalidate the previous approval', () => {
    for (const invalid of [99000, '100000', 103001, 70000]) {
        const b = new Bridge(config, () => 0, () => 100000);
        const observe = (at) => b.event({ topic: 'justvh/gate-observed', payload: { ...open, at } });
        observe(100000);
        const p = b.ring();
        observe(invalid);
        assert.equal(reply(b, p)[0], 403);
        assert.equal(b.ring().actions.length, 2);
    }
});

test('Only a newer timestamp can rearm a consumed gate action', () => {
    const b = new Bridge({ ...config, test: false }, () => 0, () => 100000);
    const observe = (at) => b.event({ topic: 'justvh/gate-observed', payload: { ...open, at } });
    observe(99000);
    assert.equal(reply(b, b.ring())[0], 202);
    observe(99000);
    assert.equal(b.ring().actions.length, 2);
    observe(100000);
    assert.equal(b.ring().actions[0].id, 'gate_close');
});

test('Laundry notifications preserve line breaks without admitting other control characters', () => {
    const b = new Bridge(config);
    const notify = (message) => b.event({ topic: 'justvh/notify', payload: { icon: 'laundry', message } });
    assert.equal(notify('Started\r\nCotton\0· 40 °C\nReady at 19:45').message, 'Started\nCotton · 40 °C\nReady at 19:45');
    assert.equal(notify('A'.repeat(300)).message.length, 240);
    assert.throws(() => notify('\r\n\t'));
});
