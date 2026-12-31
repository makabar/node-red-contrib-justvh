# Changes

## 0.5.2

- Store the client token list as a password credential. Bind new entries to address and port and keep legacy maps readable.
- Enforce configured static buttons and confirmation on updates. Bound outbound requests and use monotonic expiry for multi-client grants.
- Start samples with empty TV destinations. Include six focused examples and two combined flows, editor screenshots and migration instructions.

## 0.5.1

- Count transport time in the gate observation window. Ignore duplicate samples for rearming and invalidate inconsistent readings.
- Revoke pending grants under load. Check recipient configuration again after an asynchronous image fetch. Reject ambiguous recipient names.
- Preserve laundry line breaks on Gate. Document tagged Git installation, test-only mode and the v2 callback.
- Regression tests for state, queue, routing and text formatting.

## 0.5.0 · preparation

Public source release based on 0.1.0. Keeps the five multi-client node types, German/English editor resources and original example. Adds fixed-route HTTP Basic plus one-time ticket support. Static actions no longer accept runtime overrides. Stream URLs containing embedded credentials must be replaced. Retained events are ignored. Adds a configurable palette node, non-actuating example, TV notifications, v2 confirmation and one-time actions. The site-specific actuator, camera credentials and blink-counting installation logic are excluded. Existing legacy HTTP endpoints can remain separate.
