# node-red-contrib-justvh

**0.5.2 · MIT · Node-RED 4+ · Node.js 20+**

Send notifications, doorbell video and gate status to JusTVH on Android TV. Optionally receive a validated one-time action ID. No cloud account, extra runtime dependencies, device-specific SDK or app binary.

Mit diesem eigenständigen Node sendest du Meldungen an JusTVH. Die Fernbedienung kann eine zeitlich begrenzte Aktion auswählen. **Der Gate-Testmodus ist standardmäßig aktiv.** Das Einzel-TV-Beispiel enthält keinen Aktor und keine privaten Zugangsdaten.

[Deutsch](README.de.md)

![Multi-TV example in the Node-RED editor](docs/images/editor/justvh-demo.png)

## Multi-TV nodes

The original 0.1.0 node types are retained. Use **Clients** to configure up to 128 receivers per configuration. **Popup** sends text, images or streams with static or dynamic actions. **Update** edits or dismisses a notification. **Action** receives one accepted selection across the group. **Status** reports per-TV reachability. Target all enabled clients, an explicit list, a named group or a dynamic set. Separate successful and partial/failed results. The configuration editor includes English and German resources.

Start with [the multi-client demo](examples/justvh-demo.json). Both receivers are disabled. The camera.invalid stream is an inactive placeholder. The action output leads only to Debug. This path has no Gate test switch. [Messages and migration](docs/NODE.md).

![Gate example](docs/images/editor/03-gate-control.png)

[Anleitung DE](docs/ANLEITUNG-DE.md) · [Manual EN](docs/MANUAL-EN.md) · [Requirements](docs/REQUIREMENTS.md) · [Node contract](docs/NODE.md) · [TV protocol](docs/API.md) · [Example flow](examples/local-demo.json)

## Single-TV Gate features

- A palette node with an IPv4 destination, two credential fields, per-action switches and optional second confirmation.
- TV health check and text alerts with icons, time limits and severity. Optional 16:9 camera preview for doorbell and open-gate events. Camera audio muted.
- Single status line for gate completion, suppression of repeated observations, motion updates and popup dismissal.
- Gate direction derived from a recent confirmed sensor state. Distinct actions for the vehicle gate, pedestrian gate and front door.
- A 20-second, in-memory, single-use grant bound to the TV, popup and offered actions. State changes revoke pending grants.
- Separate TV result and approved action outputs. The shared runtime handles HTTP replies. Bearer ticket or fixed-route Node-RED HTTP Basic plus one-time ticket. Test-only mode returns 204 with no approved output.
- Example injects, protocol guide and offline tests. The TV can be used without this module.

![Gate configuration with Test only enabled](docs/images/editor/gate.png)

[Actions](docs/images/editor/popup.png) · [Client setup](docs/images/editor/clients.png)

The editor screenshot shows a locally configured example. TV illustrations use generated scenery and camera data. The example ships with the TV IP blank and no credentials. German popup labels are provided by this module.

[Release notes](docs/RELEASE.md) · [Laundry example](docs/NODE.md#laundry)

## Install from a Git tag

Once `v0.5.2` has been pushed, install using Git and npm. Replace `GITHUB_OWNER` with the repository owner. Back up your flows, credentials and settings. Run as the Node-RED service account. Use the actual **User directory** from the startup log and adjust the example path as needed.

```bash
OWNER='GITHUB_OWNER'
cd "$HOME/.node-red" && npm install --save-exact "git+https://github.com/${OWNER}/node-red-contrib-justvh.git#v0.5.2"
```

Restart Node-RED and check the palette. Choose one installation method. A private repository requires read access for the service user. Keep credentials out of the URL.

## Install from a local package

Run `npm test` and `npm pack` in the extracted repository. Install the resulting local archive in the **actual Node-RED user directory** with `npm install /absolute/path/to/node-red-contrib-justvh-0.5.2.tgz` and restart Node-RED. Import [the demo](examples/local-demo.json). Enter the TV address and token in the editor before deploying. Leave Test only enabled on Gate. Both alternatives use one automatically registered callback. Never add a duplicate HTTP In for the same path.

Use a trusted private network. The event and callback paths use unencrypted HTTP. Do not expose them externally. Gate output 2 does not operate a lock, gate, MQTT broker or webhook on its own. [Safety and reporting](SECURITY.md) · [Changes](CHANGELOG.md) · [Licence](LICENSE).

## Importable examples

Six focused examples with safe defaults are documented in [examples/README.md](examples/README.md). Existing combined examples remain available. See [editor screenshots](docs/SCREENSHOTS.md) and [upgrade instructions](docs/MANUAL-EN.md). Re-enter all required tokens when changing endpoints.


The [MIT licence](LICENSE) applies to the plugin, including commercial use. The Android application is licensed separately. Third-party marks and the Node-RED interface belong to their respective owners.
