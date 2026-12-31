## node-red-contrib-justvh 0.5.2

Deutsch · Eigenständiges Modul für Node-RED ab 4 und Node.js ab 20. Installiere das Modul im aktiven Node-RED-Benutzerverzeichnis aus dem Git-Tag `v0.5.2` oder dem Paket `node-red-contrib-justvh-0.5.2.tgz`. Danach Node-RED neu starten. Die Anleitung steht in `docs/ANLEITUNG-DE.md`.

- TV-Tokens als Passwortfelder. Vor dem Ändern von Zielen alle Tokens bereithalten. Updates beachten festgelegte Tasten und die zweite Bestätigung.
- Fünf Mehrgeräte-Nodes und ein Gate-Node für einen Fernseher. Sechs einzelne Beispiele und zwei kombinierte Flows und HTTP-Dokumentation.
- Verzögerte Sensormeldungen verkürzen die verbleibende Freigabezeit. Wiederholte Zeitstempel reaktivieren keine verbrauchte Toraktion.
- Gesperrte Freigaben bei Überlast, eindeutige Empfängerauswahl und Zeilenumbrüche in Waschmaschinenmeldungen.

Sichere vor dem Update die Konfiguration. Lass Gate im Testmodus. Der allgemeine Action-Node hat keinen Testschalter. Alle Beispiele zunächst ausschließlich mit Debug verbinden. HTTP 202 bestätigt die Weitergabe einer Aktions-ID. Den physischen Zustand muss ein unabhängiger Sensor liefern.

## English

Standalone module for Node-RED 4+ and Node.js 20+. Install the `v0.5.2` Git tag or `node-red-contrib-justvh-0.5.2.tgz` in the active Node-RED user directory. Restart Node-RED. Instructions are in `docs/MANUAL-EN.md`.

- Password credentials and destination binding for newly entered tokens. Static button limits and mandatory double confirmation also apply to updates.
- Five multi-client node types and a single-TV Gate node. Six focused examples, two combined flows and an HTTP reference.
- Sensor freshness now includes transit time. Repeated timestamps cannot rearm a used gate action.
- Pending approvals are revoked under overload, ambiguous recipients are rejected and laundry messages preserve line breaks.

Back up your settings first. Leave Gate in test mode. The general Action node has no test switch. Connect outputs to Debug only for initial tests. HTTP 202 indicates delivery of an action ID. Verify physical state independently.
