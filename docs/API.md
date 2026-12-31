# JusTVH LAN interface · 0.5.1

This contract applies to the foreground JusTVH receiver. Logging the headers, a camera path, a setup QR or raw payloads can expose credentials. Use only a trusted, isolated network. **The following HTTP connections have no transport encryption.** No port forwarding. TV setup over ephemeral HTTPS uses a separate protocol.

## Sender → Android TV

- Private IPv4 unicast. TCP 8765, HTTP/1.1. Enable Smart Home on the TV. Send `Authorization: Bearer <TV_EVENT_TOKEN>` on **both** routes. This is the token shown under Smart Home. The setup QR is unrelated.
- `GET /health` returns 200 with an empty body if authenticated.
- `POST /event` expects a UTF-8 JSON object, `Content-Type: application/json` and an explicit byte `Content-Length` of 1–524288. No chunked transfer. Keep headers short. The receiver has a two-second inactivity timeout and a five-second read budget.
- 200 indicates acceptance by the receiver. An update can be ignored if the popup is gone. 400 indicates invalid JSON or v2 identity, 403 an unauthorised peer or token, 404 a different request line, 413 a missing or invalid body size. Some malformed requests cause disconnects.

### Minimal message

```json
{"title":"Waschküche","message":"Die Wäsche ist fertig.","icon":"laundry","seconds":8}
```

With `TV_IP` and `TV_TOKEN` set locally, test a harmless message. Avoid leaving real values in shell history. Keep verbose request logging off.

```bash
curl --http1.1 --max-time 5 --fail-with-body \
  -H "Authorization: Bearer $TV_TOKEN" "http://$TV_IP:8765/health"
curl --http1.1 --max-time 5 --fail-with-body \
  -H "Authorization: Bearer $TV_TOKEN" -H 'Content-Type: application/json' \
  --data-binary '{"title":"JusTVH","message":"Verbindung OK","seconds":5}' \
  "http://$TV_IP:8765/event"
```

| Field | Type and semantics |
| --- | --- |
| `title`, `message`, `status` | Strings truncated to 80, 240 and 120 UTF-16 code units. Title defaults to Smart Home. |
| `severity` | `info`, `warning` or `critical`. Affects heading colour. |
| `icon` | doorbell, door, laundry, water, alarm, garage, dishwasher, thermometer, battery, car, package, weather, light, energy, server or info |
| `seconds` | Integer, 2–300, default 30. The TV can apply a shorter cap. |
| `image` | Base64 image bytes, no data prefix. Maximum decoded dimensions 4096 × 4096. Encoded JSON must fit the body limit. |
| `stream` | URL playable by the TV. Receiver recognises rtsp, rtsps, http and https. Never forward untrusted URLs. Optional photo fallback. |
| `width`, `height` | Numeric aspect hint, e.g. 1280 and 720. Local display mode and aspect can override it. |
| `audio` | v2 boolean. False disables camera audio. True cannot override local mute. |
| `scope` | Legacy group identifier, e.g. `gate`. |

### Text-only laundry events

```json
{"title":"Waschmaschine","icon":"laundry","message":"Waschprogramm gestartet.\nBaumwolle · 40 °C\nDauer ca. 1 Std. 45 Min.\nFertig gegen 20:40 Uhr","seconds":15}
```

For the Android app from build 59, use `icon: "laundry"` without a photo, stream or buttons. The first non-empty line is prominent. Further lines retain sender order. Empty lines are skipped. The limit is eight displayed lines including wrapping. Keep the 240-character message limit and place important data first. A short completion message uses the same layout without reserving space for absent details. Other icons and media keep the usual layout.

### API v2 interactive events

Use integer `api: 2`, `kind` of `popup`, `update` or `close` and a unique `popupId` matching `[A-Za-z0-9_-]{1,64}`. An update or close must come from the same IP with the same ID before expiry. Only the active popup is matched.

```json
{
  "api": 2, "kind": "popup", "popupId": "demo_01",
  "title": "Pforte", "message": "Test", "status": "Tor: offen",
  "icon": "doorbell", "seconds": 20, "confirm": false,
  "callbackPort": 1880, "callbackPath": "/justvh/v2/action",
  "actionTicket": "<replace with 32 fresh random bytes encoded as lowercase hex>",
  "actions": [{"id":"gate_close","label":"Tor schließen"}]
}
```

The placeholder is deliberately invalid and produces no active action. A real grant uses 64 lowercase hex characters, freshly generated for each popup. Use one to three unique IDs matching `[a-z][a-z0-9_]{0,31}`, labels up to 42 characters. Invalid action metadata can result in a text-only popup. Navigation selects a button. OK acts once by default, explicit `confirm: true` requires another OK. A held key does not count as a fresh selection.

```json
{"api":2,"kind":"update","popupId":"demo_01","status":"Tor bewegt sich","actions":[]}
```

For direct HTTP requests, omitted message/status/actions/confirm keep their previous values. If present, `confirm` must be a boolean and `actions` an array. A changed confirmation setting disarms any pending first press. In contrast, the Node-RED Update node clears omitted actions because it revokes old tickets. With static buttons the module only accepts configured ID and label pairs and enforces a configured second confirmation. With action mode disabled it declines additions. An empty actions array removes all controls. A replacement action list needs its own valid ticket and callback settings. The original duration does not restart. Stream, icon and title do not change on update.

```json
{"api":2,"kind":"close","popupId":"demo_01"}
```

## TV → callback

The sender's source IP is the destination. Use a straight LAN route. The default v2 path is `POST http://<sender>:1880/justvh/v2/action`. Allowed alternative ports are 1–65535 and optional path prefixes consist of ASCII letters, digits, hyphens or underscores per segment. **Saved Basic credentials are allowed only at the configured matching IPv4 address, port 1880 and the exact fixed v1 or v2 path.** No credentials are forwarded to arbitrary prefixes or other ports. No redirects. No application-level retry. The callback has a 2 s connect and 2.5 s read timeout.

```json
{"action":"gate_close","popupId":"demo_01"}
```

- Without Basic auth, `Authorization: Bearer <one-time-ticket>`.
- With Node-RED `httpNodeAuth`, the HTTP server checks `Authorization: Basic …` and the module checks `X-JusTVH-Action-Ticket: <one-time-ticket>`. An HTTP Basic header alone never proves authorisation. Only the server can verify the Basic password. Configure the **HTTP node** user, not editor credentials. Do not send the TV event token back as the action ticket.
- In the separate 0.5.2 module, each Gate grant lasts at most 20 seconds, is held in memory and is consumed before dispatch. Gate actions need an explicit, fresh, stable observation. A state change, new popup or restart revokes the grant. Use a sensor to verify actual completion.

| Code | Meaning in the example integration |
| --- | --- |
| 202 | Approved ID sent to output 2. TV closes the popup. No proof of device movement. |
| 204 | Test mode, no action output. |
| 400 | Unexpected action, popup, body fields or content type. |
| 401 | Upstream Basic challenge. Check `httpNodeAuth` and TV settings. |
| 403 | Wrong TV IP, invalid, expired or consumed ticket, revoked grant. |
| 409 | Gate snapshot no longer safe or fresh. |
| 503 | A proxy or upstream service is unavailable. Invalid Gate credentials are indicated locally. |
| No reply | Unknown outcome. Check the sensor and operator logs before acting. |

## Legacy events

Existing plain notifications without `api` continue to work. A legacy action requires a valid `scope`, ticket and actions. Its callback is `POST /justvh/action` on port 1880 with just `{"action":"…"}`. Legacy `kind: "status_update"` can invalidate gate actions. `kind: "gate_completion"` displays one completion line using `message`. The multi-client nodes use the popup duration, one group grant, a single matching Action receiver and 409 for missing or overlapping receivers. The Gate test switch does not apply to them. The module registers the callback automatically. The new Node-RED example uses v2 for interactive callbacks. It does not replace existing legacy endpoints.

## TVHeadend client

A configured HTTP(S) base URL may include a prefix. Authentication uses the configured origin and a TVH Basic or Digest challenge. API calls use JSON responses, GET parameters or form-encoded POST fields. Playback prefers channel or DVR ticket playlists. Extracted stream paths are rebuilt against the configured server. The HTSP port is only checked with a TCP connection.

| Operation | Relative path / parameters |
| --- | --- |
| Channels, icons and groups | GET `api/channel/grid`, fallback `api/channel/list`, `api/channeltag/grid` or `list`, `api/bouquet/grid`, `api/profile/list`. Same-base `imagecache/<id>` or supported logo paths. |
| Guide | GET `api/epg/events/grid` (now, channel, fulltext, title, contentType, start, limit). GET or POST `api/epg/events/load` with eventId. |
| Streams | `playlist/ticket/channel/<uuid>` → `stream/channel/…`, `channelid` or `channelnumber` paths. Optional profile and ticket. |
| DVR | GET `api/dvr/config/grid` and `api/dvr/entry/grid_upcoming` or `grid_finished`. POST `api/dvr/entry/create` with conf, `api/dvr/entry/cancel` with uuid and `api/idnode/save` with node. |
| DVR video | `playlist/ticket/dvrid/<uuid>` or `play/ticket/dvrfile/<uuid>` → `dvrfile/<uuid>`. |
| AutoRec | GET `api/dvr/autorec/grid`. POST `api/dvr/autorec/create`, `api/idnode/save` and `api/idnode/delete`. JusTVH marks its rules with the comment `JusTVH / AutoRec`. |

The current-programme and DVR lists request at most 10,000 rows each, a channel schedule up to 2,500. Streaming grid responses are bounded to 16 MiB. Check the server’s result set when diagnosing missing entries.

With external catch-up enabled, ARTE matching can retrieve `https://api.arte.tv/api/player/v2/playlist/de/LIVE?platform=ARTE_NEXT` and the matching `https://api.arte.tv/api/player/v2/config/de/<programme>`. These are provider services and availability varies by region and programme.

External search uses HTTPS POST `https://mediathekviewweb.de/api/query` with programme and channel queries. TVH-supplied fields include restartUrl, catchupUrl, replayUrl, mediathekUrl, hbbtvUrl, videoUrl, url and episodeUri. Online content uses a separate client and a host allowlist. On supported Zidoo devices, system playback uses an Android intent and recording progress may query `127.0.0.1:9529` locally.

## Phone setup

The temporary HTTPS service binds the active private Wi-Fi or Ethernet IPv4 on a random port, valid ten minutes. TLS 1.2/1.3, self-signed certificate. A 128-bit random token lives in the URL fragment. GET `/` serves the static page only. POSTs require matching Host and Origin, `Authorization: Bearer <session-ticket>` and a 32-character lowercase hex `X-Client` bound by the first `/read`. No chunked encoding. Body limit 32768 bytes.

| POST | Response |
| --- | --- |
| `/read` | Localised groups, field descriptors, permitted ranges, options, current non-password values and a hasPassword flag |
| `/apply` | All model fields plus string pw and boolean keep. Returns review, invalid or busy. Reusing the stored password requires unchanged server, port and user. |
| `/status` | ready, review or checking while the session is live. Saving or leaving setup ends it. |

The request budget is 15 seconds including the TLS handshake, with a six-second socket idle timeout. After reading the fragment the page removes it from the visible URL. Leaving clears the form. Restart setup after a reload.

The browser handles backup import and export locally. Plain `JusTVH` JSON v1 contains settings. Encrypted `JusTVH-AES256-GCM` v1 includes the newly entered password. Files are limited to 65536 bytes on import. The TV operator confirms changes before they are stored.

The phone model indicates compatibility mode availability through `miTv`. It may show `playing` while a player is active. The engine choice indices are 0 for Media3 and 1 for LibVLC. Only use 2 for Automatic when the TV offers that option. Always use the options returned by the current session.

The phone form includes integer values `menuSec` and `epgSec`, each 0 (off) or 5–300 seconds in steps of five. Each defaults to 60 seconds since the last interaction. The channel list uses its existing independent `listSec`. When importing a version 1 backup without both newer fields, the browser keeps the TV's current timeout values before validating the complete model.
