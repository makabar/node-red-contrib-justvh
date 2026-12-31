'use strict';
const http = require('node:http');
const { Bridge } = require('./bridge');

module.exports = function (RED, routes = new Set(), cancelMulti = () => {}) {
    function JusTVH(config) {
        RED.nodes.createNode(this, config);
        const node = this;
        const token = node.credentials?.token;
        const requests = new Set();
        let bridge,
            closed = false;
        try {
            if (!/^[a-zA-Z0-9_-]{20,53}$/.test(token || '')) throw Error();
            bridge = new Bridge({ ...config, camera: node.credentials.camera });
        } catch {
            node.status({ fill: 'red', shape: 'ring', text: 'Check TV address, token and camera' });
        }

        const route = {
            matches: (popupId) => !closed && !!bridge?.grant && bridge.grant.popupId === popupId,
            revoke: (host) => {
                if (bridge?.tv === host) bridge.grant = null;
            },
            receive(req, body) {
                const [status, approved] = bridge.accept(req, body);
                if (approved) node.send([null, approved]);
                return status;
            },
        };
        routes.add(route);
        node.on('close', function () {
            routes.delete(route);
            closed = true;
            bridge?.reset();
            for (const req of requests) req.destroy();
            requests.clear();
        });

        node.on('input', function (msg, send, done) {
            if (!bridge || closed) {
                done(Error('JusTVH configuration required'));
                return;
            }
            if (msg.retain === true || msg.retained === true) {
                done();
                return;
            }
            if (requests.size >= 8) {
                // Capacity limits must never preserve a stale permission.
                if (msg.topic === 'justvh/gate-observed') bridge.observe(null);
                if (msg.topic !== 'justvh/health') {
                    bridge.grant = null;
                    if (msg.topic === 'justvh/close') bridge.current = null;
                }
                done(Error('JusTVH busy'));
                return;
            }
            let event;
            const health = msg.topic === 'justvh/health';
            try {
                if (!health) {
                    event = bridge.event(msg);
                    if (!event) {
                        done();
                        return;
                    }
                    if (event.kind !== 'close' && event.kind !== 'update') {
                        cancelMulti(bridge.tv);
                        for (const other of routes) if (other !== route) other.revoke(bridge.tv);
                    }
                }
            } catch {
                done(Error('Invalid JusTVH input'));
                return;
            }
            const body = health ? '' : JSON.stringify(event);
            let finished = false;
            const finish = (code) => {
                if (finished) return;
                finished = true;
                clearTimeout(timeout);
                requests.delete(req);
                if (!closed) {
                    if (code !== 200 && event?.popupId === bridge.grant?.popupId && event?.actionTicket)
                        bridge.grant = null;
                    node.status({
                        fill: code === 200 ? 'green' : 'red',
                        shape: 'dot',
                        text: code ? 'TV HTTP ' + code : 'TV unavailable',
                    });
                    send([{ topic: 'justvh/result', payload: { status: code, test: bridge.test } }, null]);
                }
                done();
            };
            const req = http.request(
                {
                    hostname: bridge.tv,
                    port: 8765,
                    method: health ? 'GET' : 'POST',
                    path: health ? '/health' : '/event',
                    agent: false,
                    headers: {
                        Authorization: 'Bearer ' + token,
                        'Content-Type': 'application/json',
                        'Content-Length': Buffer.byteLength(body),
                    },
                },
                (res) => {
                    res.resume();
                    finish(res.statusCode);
                },
            );
            requests.add(req);
            const timeout = setTimeout(() => {
                req.destroy();
                finish(0);
            }, 3500);
            req.on('error', () => finish(0));
            req.end(body);
        });
    }
    RED.nodes.registerType('justvh', JusTVH, {
        credentials: { token: { type: 'password' }, camera: { type: 'password' } },
    });
};
