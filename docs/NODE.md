# Node contract · 0.5.2

## Multi-client nodes

The original types are justvh-config, justvh-popup, justvh-update, justvh-action and justvh-status. Client IDs and action IDs use lowercase letters, digits and underscore, with a leading letter and a 32-character limit. Each configuration permits up to 128 clients. Default port 8765. The callback port defaults to 1880. Configure the HTTP root before starting Node-RED. Only paths matching the TV restrictions work.

| Node | Contract |
| --- | --- |
| Popup | Send to enabled receivers. Select all, list, group or dynamic. Dynamic uses msg.clients (array or comma-separated names/IDs), msg.group or msg.topic as a list. Invalid selections fail. |
| Update | msg.popupId identifies the original recipient group. Use payload.message, status, confirm and actions, or kind close. Missing actions clears the old list in this module. Direct HTTP v2 updates preserve the list when the field is omitted. Send an explicit empty array to remove buttons. The local TV countdown is unchanged. |
| Action | No input. Match configuration, optional popup prefix and optional comma-separated action IDs. Emits msg.topic = action ID, msg.popupId, msg.clientId, msg.client, msg.actionContext and payload with popupId, clientId, client, action and at (Unix ms). |
| Status | Same target selection as Popup. Sends authenticated GET /health. |
| Popup, Update and Status outputs | Output 1 all successful. Output 2 error or partial failure. payload.ok plus results with clientId, client, ok and code or an error. msg.popupId identifies the operation where applicable. |

Example Function before Popup with dynamic targeting, media and actions. Use only a Debug node after Action for the first tests.

```js
msg.group = 'home';
msg.popupId = 'demo_' + Date.now();
msg.actionContext = {revision: 1};
msg.payload = {
    title: 'Doorbell', message: 'Test', mediaType: 'text', icon: 'doorbell',
    seconds: 20, severity: 'info', confirm: false,
    actions: [{id: 'demo_ok', label: 'Seen'}]
};
return msg;
```

Set the Action filter to demo_ok or use a matching list. The bundled demo uses its own IDs. Pass the original msg.popupId to Update with payload {status: "Seen", actions: []} or {kind: "close"}. Action context must be JSON serializable and fit 4096 bytes. Do not include secrets.

Images accept a Buffer, base64 or private IPv4 HTTP(S) imageUrl without credentials or redirects (375000 raw bytes maximum). Video supports stream, aspect auto/4:3/16:9, audio and a fallback image. The TV can enforce mute. Use trusted sources only. Static action IDs can no longer be changed by input data. Use dynamic mode intentionally if needed. Up to 256 simultaneous popup sessions, 2–300 seconds each. Replacement, expiry, updates and redeploy revoke grants. A successful group selection revokes sibling tickets and requests visual removal. A missing or ambiguous Action listener returns 409 and consumes the grant.

## Single-TV Gate

One instance per TV. Uses the same callback handler, fixed to the default root and port 1880. The type is justvh. Keep separate sender flows for separate TVs. Only Gate implements Test only and sensor validation. The generic Action node emits user selections and is not an actuator safety check.

## Input messages

| msg.topic | msg.payload | Effect |
| --- | --- | --- |
| `justvh/health` | ignored | GET health |
| `justvh/notify` | String or object with message and optional title, icon, severity, integer seconds | Text notification |
| `justvh/ring` | ignored | Replace any outstanding grant, show a doorbell popup and optional configured actions |
| `justvh/gate-observed` | Object described below | Refresh or revoke a state. Optional completion message |
| `justvh/close` | ignored | Close a tracked doorbell popup and revoke the grant |

```json
{"topic":"justvh/gate-observed","payload":{"state":"open","ready":false,"confirmed":false,"notice":"open"}}
```

Supported states are open, closed, opening, closing, measuring, pending and unknown. Only open and closed can become actionable. Both `ready` and `confirmed` must be true, and `phase` must not be restore. Observations must be fresher than 30 s at grant and at dispatch. Optional `at` is a Unix millisecond timestamp. When provided, `at` must be a safe integer. Age at receipt counts against the 30-second budget. Age ≥ 30 s, a timestamp over 3 s in the future or an out-of-order reading invalidates the snapshot. A duplicate timestamp cannot extend a grant or rearm a consumed gate action. Conflicting state or readiness at the same timestamp invalidates the reading. Supply a newer, live sensor observation after an operation. Without `at` the receipt time counts. Never replay a buffered or simulated measurement as live sensor data.

Set `notice` to the new stable state to announce a transition. A newer observation with the same state and readiness updates freshness silently. The open notice uses the configured camera and stays for up to 20 s, the closed notice for 5 s. A change revokes the outstanding grant. Send another ring for fresh actions. Retained events with boolean `retain` or `retained` are ignored. Unknown topics fail.

## Gate outputs

1. `justvh/result` with `payload.status` (TV response or 0 on transport failure) and `payload.test`. No output for ignored observations. Each request has a 3.5 s timeout and no retry. Maximum eight in flight. Under overload, rejected gate observations invalidate readiness and pending approval. New ring, close or notification inputs revoke an outstanding grant even if delivery fails.
2. `justvh/approved` with `payload.action` and `payload.popupId` only when explicitly live and validated. IDs are `gate_close` from open, `gate_open` from closed, `pforte_open` and `house_open`. The module emits no MQTT or lock request.

```json
{"topic":"justvh/approved","payload":{"action":"gate_close","popupId":"example_only"}}
```

The node has no persistent grants. A restart or redeploy forgets gate readiness. There is no queue or guaranteed delivery. Callback status codes and the extended TV protocol are documented in [API](API.md). The module implements a deliberately smaller sender feature set than the TV receiver.

## Laundry

Pass this example to the Gate node with `justvh/notify`. For the multi-TV Popup use the inner payload and enable message fields. The sender supplies the text. In a text-only event, build 59 highlights the first non-empty line, preserves detail order and fits up to eight displayed lines including wrapping. Keep messages within 240 characters.

```json
{"topic":"justvh/notify","payload":{"title":"Waschmaschine","icon":"laundry","message":"Waschprogramm gestartet.\nBaumwolle · 40 °C\nDauer ca. 1 Std. 45 Min.\nFertig gegen 20:40 Uhr","seconds":15}}
```

![Laundry flow](images/editor/04-washing-machine.png)

## Updates in 0.5.2

Static action lists restrict ID and label pairs on subsequent Update messages, and required confirmation stays on. Disabled actions cannot be added by Update. Dynamic actions must only be sourced from trusted flows. See [migration notes](MANUAL-EN.md).
