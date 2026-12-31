'use strict';

const { randomBytes, timingSafeEqual } = require('node:crypto');
const { isIPv4 } = require('node:net');
const { performance } = require('node:perf_hooks');

function privateIP(s) {
    return typeof s === 'string' && isIPv4(s) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(s);
}

function cameraURL(value) {
    if (!value) return '';
    const u = new URL(value);
    if (
        !['rtsp:', 'rtsps:', 'http:', 'https:'].includes(u.protocol) ||
        !privateIP(u.hostname) ||
        u.username ||
        u.password ||
        u.hash ||
        value.length > 2048
    ) {
        throw Error('Invalid camera');
    }
    return value;
}

const states = {
    open: 'offen',
    closed: 'geschlossen',
    opening: 'öffnet',
    closing: 'schließt',
    unknown: 'unbekannt',
    measuring: 'Bewegung erkannt',
    pending: 'Schaltbefehl ausstehend',
};
const isStable = (s) => s === 'open' || s === 'closed';
const isReady = (state, input) =>
    isStable(state) && input?.ready === true && input?.confirmed === true && input?.phase !== 'restore';
const id = () => randomBytes(12).toString('hex');
const ticket = () => randomBytes(32).toString('hex');
const clean = (s, n) => (typeof s === 'string' ? s.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, n) : '');

class Bridge {
    constructor(config, now = () => performance.now(), wall = Date.now) {
        if (!privateIP(config.tv)) throw Error('Set a private IPv4 address');
        this.tv = config.tv;
        this.now = now;
        this.wall = wall;
        this.test = config.test !== false;
        this.camera = cameraURL(config.camera);
        this.gate = config.gate === true;
        this.house = config.house === true;
        this.side = config.side === true;
        this.confirm = config.confirm === true;
        this.reset();
    }

    reset() {
        this.state = 'unknown';
        this.ready = false;
        this.current = null;
        this.observed = -Infinity;
        this.lastStamp = -Infinity;
        this.revision = 0;
        this.grant = null;
    }

    media() {
        return this.camera ? { stream: this.camera, width: 1280, height: 720, audio: false } : {};
    }

    ring() {
        const actions = [];
        const fresh = this.now() - this.observed < 30000;
        if (this.gate && fresh && this.ready && isStable(this.state)) {
            actions.push(
                this.state === 'open'
                    ? { id: 'gate_close', label: 'Tor schließen' }
                    : { id: 'gate_open', label: 'Tor öffnen' },
            );
        }
        if (this.side) actions.push({ id: 'pforte_open', label: 'Pforte öffnen' });
        if (this.house) actions.push({ id: 'house_open', label: 'Haustür öffnen' });
        const popupId = id();
        this.current = popupId;
        const body = {
            api: 2,
            kind: 'popup',
            popupId,
            title: 'Pforte',
            message: 'Es hat geklingelt.',
            status: 'Tor: ' + (fresh ? states[this.state] : states.unknown),
            icon: 'doorbell',
            seconds: 20,
            ...this.media(),
        };
        this.grant = null;
        if (actions.length) {
            const actionTicket = ticket();
            this.grant = {
                popupId,
                actionTicket,
                expires: this.now() + 20000,
                actions: actions.map((a) => a.id),
                revision: this.revision,
            };
            Object.assign(body, {
                actions,
                actionTicket,
                confirm: this.confirm,
                callbackPort: 1880,
                callbackPath: '/justvh/v2/action',
            });
        }
        return body;
    }

    observe(input, age = 0) {
        const s = typeof input === 'string' ? input : input?.state;
        const state = typeof s === 'string' && Object.hasOwn(states, s) ? s : 'unknown';
        const ready = isReady(state, input);
        // Delivery time is already part of the freshness budget.
        this.observed = this.now() - age;
        if (this.state === state && this.ready === ready) return null;
        this.state = state;
        this.ready = ready;
        this.revision++;
        const old = this.grant;
        this.grant = null;
        if (isStable(state) && input?.notice === state && input?.phase !== 'restore') {
            this.current = null;
            const opened = state === 'open';
            return {
                kind: 'gate_completion',
                scope: 'gate',
                title: 'Einfahrtstor',
                icon: 'garage',
                message: opened ? 'Tor geöffnet' : 'Tor geschlossen',
                seconds: opened ? 20 : 5,
                ...(opened ? this.media() : {}),
            };
        }
        if (old && this.now() < old.expires)
            return {
                api: 2,
                kind: 'update',
                popupId: old.popupId,
                status: 'Tor: ' + states[state],
                actions: [],
            };
        return null;
    }

    event(msg) {
        if (msg.retain === true || msg.retained === true) return null;
        if (msg.topic === 'justvh/gate-observed' && msg.payload?.at !== undefined) {
            const stamp = msg.payload.at;
            if (!Number.isSafeInteger(stamp)) return this.observe(null);
            const age = this.wall() - stamp;
            if (age < -3000 || age >= 30000 || stamp < this.lastStamp) return this.observe(null);
            // The same sample must never grant a second operation or extend its deadline.
            if (stamp === this.lastStamp) {
                const ready = isReady(msg.payload.state, msg.payload);
                if (msg.payload.state !== this.state || ready !== this.ready) return this.observe(null);
                return null;
            }
            this.lastStamp = stamp;
            return this.observe(msg.payload, Math.max(0, age));
        }
        switch (msg.topic) {
            case 'justvh/gate-observed':
                return this.observe(msg.payload);
            case 'justvh/ring':
                return this.ring();
            case 'justvh/close': {
                const popupId = this.current;
                this.current = this.grant = null;
                return popupId ? { api: 2, kind: 'close', popupId } : null;
            }
            case 'justvh/notify': {
                const p = msg.payload;
                const raw = typeof p === 'string' ? p : p?.message;
                const message = p?.icon === 'laundry' && typeof raw === 'string'
                    ? raw.slice(0, 240).replace(/\r\n?/g, '\n').replace(/[\x00-\x09\x0b-\x1f\x7f]/g, ' ').trim()
                    : clean(raw, 240);
                if (!message) throw Error('Missing notification');
                this.current = this.grant = null;
                return {
                    title: clean(p.title, 80) || 'Smart Home',
                    message,
                    icon: clean(p.icon, 24) || 'info',
                    severity: ['warning', 'critical'].includes(p.severity) ? p.severity : 'info',
                    seconds: Number.isInteger(p.seconds) ? Math.max(2, Math.min(300, p.seconds)) : 8,
                };
            }
            default:
                throw Error('Unknown topic');
        }
    }

    // Synchronous validation and consumption. No async dispatch before consumption.
    accept(req, body) {
        const g = this.grant;
        const peer = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
        if (peer !== this.tv || req.method !== 'POST' || !g || this.now() >= g.expires) return [403];
        const h = req.headers || {};
        if (!/^application\/json(?:\s*;|$)/i.test(h['content-type'] || '')) return [415];
        const auth = h.authorization || '';
        const token = auth.startsWith('Bearer ')
            ? auth.slice(7)
            : auth.startsWith('Basic ')
              ? h['x-justvh-action-ticket']
              : null;
        if (
            typeof token !== 'string' ||
            !/^[a-f0-9]{64}$/.test(token) ||
            !timingSafeEqual(Buffer.from(token), Buffer.from(g.actionTicket))
        )
            return [403];
        if (
            !body ||
            typeof body !== 'object' ||
            Array.isArray(body) ||
            Object.keys(body).sort().join(',') !== 'action,popupId' ||
            body.popupId !== g.popupId ||
            !g.actions.includes(body.action)
        )
            return [400];
        this.grant = null;
        if (body.action.startsWith('gate_')) {
            if (
                !this.ready ||
                this.revision !== g.revision ||
                this.now() - this.observed >= 30000 ||
                this.state !== (body.action === 'gate_open' ? 'closed' : 'open')
            )
                return [409];
            if (!this.test) this.ready = false;
        }
        if (this.test) return [204];
        return [202, { topic: 'justvh/approved', payload: { action: body.action, popupId: g.popupId } }];
    }
}
module.exports = { Bridge, privateIP };
