# Example flows / Beispiel-Flows

Install the plugin in Node-RED 4+ (Node.js 20+), then Menu → Import → select one JSON file → Import. Deploy only in a test instance. All injects are manual. No actuator nodes are included. Gate nodes have Test enabled; multi-client receivers are disabled and have blank addresses. Replace these with a dedicated test TV and configure credentials in the editor. Never publish credentials. Test mode does not eliminate network traffic to the configured TV. The camera example needs an authorised test stream; camera.invalid is deliberately unusable. For action tests, use Debug only. Do not connect real locks or gates.

Plugin installieren, Menü → Importieren → JSON-Datei auswählen → Importieren. Nur in einer Testinstanz deployen. Alle Injects sind manuell. Keine Aktoren enthalten. Gate-Nodes bleiben im Testmodus; Mehrgeräte-Empfänger sind deaktiviert. Adressen der Testgeräte eintragen und Token im Editor eintragen. Testmodus verhindert nicht den Netzwerkverkehr zum Test-TV. Für Kamera einen freigegebenen Teststream verwenden. Rückmeldungen ausschließlich im Debug-Fenster prüfen.

| File | Scenario / Szenario |
|---|---|
| 01-basic-notification.json | Text notification / Textmeldung |
| 02-doorbell.json | Camera, status update, close / Kamera, Status, Schließen |
| 03-gate-control.json | Simulated sensor, ring, state change / simulierte Sensoren |
| 04-washing-machine.json | Start, pause, finish / Start, Pause, Ende |
| 05-interactive-buttons.json | Text popup and action callback to Debug / Softbuttons |
| 06-multi-client.json | Notification and health for two clients / zwei Empfänger |

For 03 click Closed sensor, then Ring within 30 seconds, then Open sensor. Never use these simulated observations for a real gate. For 05 enable one test receiver, configure its token and callback, then inject and select a button on the TV. For 06 enable the two test receivers and inspect both outputs. The two combined flows are [justvh-demo.json](justvh-demo.json) and [local-demo.json](local-demo.json). [Screenshots](../docs/SCREENSHOTS.md).
