# Installation and operation

[Requirements](REQUIREMENTS.md) · [Deutsch](ANLEITUNG-DE.md) · [Fields](NODE.md) · [HTTP contract](API.md)

## Updating to 0.5.2

Back up flows, credentials and the credential key before upgrading. Keep existing door and gate automations separate.

1. Use [example 06](../examples/06-multi-client.json) in a test instance. Open Clients from the pencil button, set a private IPv4 address, port 8765 and the raw TV token. Enable only one receiver, keep actions disabled, deploy and use Health check with Debug.
2. The editor does not retrieve saved passwords. Renaming a TV preserves them. **Replace all tokens** replaces the entire set. Re-enter every token you need. Leaving entries blank deletes those credentials. Changing a destination without replacements clears the entire set. On the separate Gate node re-enter the camera and token after changing the destination.
3. Legacy token maps still work. Save all tokens again to bind them to an address and port, rotating them at the TV first if exposure is suspected.
4. For [example 05](../examples/05-interactive-buttons.json), set up its separate client configuration with actions enabled on a test receiver. Keep the output connected solely to Debug. Static updates can only reuse the configured ID and label pairs and cannot disable a required second confirmation. The Update node clears buttons when actions are omitted. See the [wire protocol](API.md) for direct HTTP updates.

[Editor screenshots and eight flows](SCREENSHOTS.md)

## Install from a Git tag

Once `v0.5.2` has been pushed, install using Git and npm. Replace `GITHUB_OWNER` with the repository owner. Back up your flows, credentials and settings. Run as the Node-RED service account. Use the actual **User directory** from the startup log and adjust the example path as needed.

```bash
OWNER='GITHUB_OWNER'
cd "$HOME/.node-red" && npm install --save-exact "git+https://github.com/${OWNER}/node-red-contrib-justvh.git#v0.5.2"
```

Restart Node-RED and check the palette. Choose one installation method. A private repository requires read access for the service user. Keep credentials out of the URL.

## Alternatively build and install a local package

Run these commands in the extracted source tree as the account running Node-RED. The tests simulate actions without devices.

```bash
node --version
npm --version
npm test
npm pack
PACKAGE="$PWD/node-red-contrib-justvh-0.5.2.tgz"
```

Check **User directory** in the Node-RED startup log. Back up flows, credentials and settings. For the standard user directory use the following commands. Adjust the path for the real service account or a persistent container volume.

```bash
cd "$HOME/.node-red"
npm install "$PACKAGE"
```

Restart the correct runtime. Confirm that JusTVH appears under **JusTVH**.

## Multi-client installation

Import [justvh-demo.json](../examples/justvh-demo.json). Edit the shared Clients configuration from Popup. Set a unique client name, private IPv4, TV port 8765, token and optional comma-separated groups. Enable one receiver first with actions disabled. Deploy, inject Status and try Text / washer. Next enable the required action permissions. Keep Action wired only to Debug. Multi-client nodes have no Gate test switch.

Select all, individual clients, a group or dynamic recipients. Use the same configuration for Update, Action and Status. Keep the original popupId for changes. Update without actions clears buttons. Close does not reopen a popup. The first accepted selection consumes all grants for the group. Match exactly one Action node per action and prefix. Avoid using the same TV in two competing flows. See [message examples](NODE.md). Keep secrets out of static URL settings, exported flows and actionContext. Turn confirmation off for one OK after selection.

## Single-TV Gate alternative

1. Enable Smart Home on the TV. Its QR contains the private event token. Do not use the temporary setup QR.
2. Import [local-demo.json](../examples/local-demo.json) as a new flow. Avoid duplicate HTTP routes.
3. Enter the private TV IPv4 without scheme or port and the raw token without a Bearer prefix. The optional camera URL must have a private IPv4 host and no user credentials. The TV connects to it directly.
4. Leave **Test only** enabled. Choose Gate, Side gate or Front door as needed. Second OK is optional. By default select with a direction and press OK once.
5. POST `/justvh/v2/action` is registered by the module. Never add a duplicate HTTP In node. The two outputs carry TV results and approved actions.
6. If HTTP nodes use `httpNodeAuth`, enter the Node-RED host IPv4, HTTP username and actual password in the TV's Basic Auth screen. Do not enter a URL, a settings hash or editor credentials. Keep server authentication enabled.
7. Deploy. **TV health** should produce status 200. Try **Notification**. Inject **Open sensor**, then **Doorbell** immediately. Select an action and confirm within 20 seconds. Expect a test response of 204 and no output on port 2. Try **Closed sensor** and **Dismiss**. Dismiss addresses a tracked doorbell popup. Status notices expire on their own.

## Connect an existing installation

Keep original sensor and actuator flows separate. Feed only the `justvh/gate-observed` observation branch first. An inferred light pattern can support a display, never physical end-position confirmation. Do not force the confirmed flag. Avoid duplicate status senders. Existing `/justvh/action` flows use the legacy protocol. This example uses a separate v2 path.

Remove simulated inputs before operating real equipment. Route only approved IDs through a fixed allowlist and your own independent safety interlocks. Recheck the device state at dispatch. Never turn untrusted data into device URLs or commands. Disconnect unused actions. Disable the test mode only after inspecting all wiring. A 202 reply indicates dispatch. Verify the actual outcome via a sensor. Do not retry automatically.

See [HTTP responses](API.md) for troubleshooting. A 401 points to the HTTP authentication layer. Check the TV IP and ticket lifetime for a 403. A timeout is ambiguous. To uninstall, disconnect outputs, remove the flow, deploy, run `npm uninstall node-red-contrib-justvh` in the user directory and restart Node-RED.

## Laundry and gate observations

Use `icon` set to `laundry` with line breaks between details. Set `msg.topic` to `justvh/notify` on Gate. [Example and previews](NODE.md#laundry). A Gate notification replaces a pending popup and revokes its outstanding permission.

Use `at` in Unix milliseconds on timestamped sensor readings. Transit time is part of the 30-second budget. A repeated timestamp cannot rearm a gate action. Without a timestamp the receiver uses arrival time. Never feed cached readings as live sensor data.
