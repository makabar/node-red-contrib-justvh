'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const http = require('node:http');
const tv = '192.168.77.15';

function adapter(options, credentials, routes = new Set()) {
    let ctor;
    require('../gate')(
        {
            nodes: {
                createNode(node) {
                    node.credentials = credentials;
                    node.status = () => {};
                    node.on = EventEmitter.prototype.on;
                    node.emit = EventEmitter.prototype.emit;
                    node.send = (x) => (node.outputs = x);
                },
                registerType(name, impl) {
                    assert.equal(name, 'justvh');
                    ctor = impl;
                },
            },
        },
        routes,
    );
    return new ctor(options);
}

function input(node, msg) {
    return new Promise((resolve, reject) => {
        let result;
        node.emit(
            'input',
            msg,
            (v) => (result = v),
            (err) => (err ? reject(err) : resolve(result)),
        );
    });
}

test('Runtime adapter uses fixed transport and separates HTTP replies from output actions', async (t) => {
    const token = 'X'.repeat(34);
    let p;
    t.mock.method(http, 'request', (options, callback) => {
        assert.equal(options.hostname, tv);
        assert.equal(options.port, 8765);
        assert.equal(options.headers.Authorization, 'Bearer ' + token);
        const req = new EventEmitter();
        req.end = (body) => {
            if (options.method === 'POST') {
                assert.equal(options.path, '/event');
                p = JSON.parse(body);
                assert.equal(options.headers['Content-Length'], Buffer.byteLength(body));
            } else assert.equal(options.path, '/health');
            process.nextTick(() => callback({ statusCode: 200, resume() {} }));
        };
        return req;
    });
    const routes = new Set();
    const node = adapter({ tv, house: true, test: false }, { token }, routes);
    assert.equal((await input(node, { topic: 'justvh/health' }))[0].payload.status, 200);
    const sent = await input(node, { topic: 'justvh/ring', url: 'ignored', payload: { test: true } });
    assert.ok(!JSON.stringify(sent).includes(token));
    assert.equal(p.api, 2);
    assert.equal(p.kind, 'popup');
    assert.equal(p.callbackPath, '/justvh/v2/action');
    const req = {
        method: 'POST',
        socket: { remoteAddress: tv },
        headers: {
            'content-type': 'application/json',
            authorization: 'Bearer ' + p.actionTicket,
        },
    };
    const msg = { req, res: {}, payload: { popupId: p.popupId, action: 'house_open' } };
    const route = [...routes][0];
    assert.ok(route.matches(p.popupId));
    assert.equal(route.receive(req, msg.payload), 202);
    assert.equal(node.outputs[1].payload.action, 'house_open');
    assert.ok(!JSON.stringify(node.outputs[1]).includes(p.actionTicket));
    assert.equal(route.receive(req, msg.payload), 403);
    node.emit('close');
    assert.equal(routes.size, 0);
});
test('Missing credentials fail closed', async () => {
    const node = adapter({ tv }, {});
    await assert.rejects(input(node, { topic: 'justvh/ring' }));
});

test('A sensor change revokes a gate ticket even when all eight request slots are full', async (t) => {
    const replies = [];
    let popup;
    t.mock.method(http, 'request', (_, cb) => {
        const req = new EventEmitter();
        req.end = (body) => {
            if (body) popup = JSON.parse(body);
            replies.push(() => cb({ statusCode: 200, resume() {} }));
        };
        return req;
    });
    const routes = new Set();
    const node = adapter({ tv, gate: true }, { token: 'X'.repeat(34) }, routes);
    const state = (state) => ({ topic: 'justvh/gate-observed', payload: { state, ready: true, confirmed: true } });
    await input(node, state('closed'));
    const pending = [input(node, { topic: 'justvh/ring' })];
    for (let i = 0; i < 7; i++) pending.push(input(node, { topic: 'justvh/health' }));
    const route = [...routes][0];
    assert.equal(route.matches(popup.popupId), true);
    await assert.rejects(input(node, state('opening')), /busy/);
    assert.equal(route.matches(popup.popupId), false);
    replies.forEach((reply) => reply());
    await Promise.all(pending);
    node.emit('close');
});
