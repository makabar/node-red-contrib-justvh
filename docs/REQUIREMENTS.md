# Voraussetzungen / Requirements

| Bereich | Deutsch | English |
| --- | --- | --- |
| Laufzeit | Node.js ab 20 und Node-RED ab 4. Für neue Installationen eine vom eingesetzten Node-RED unterstützte gepflegte LTS-Version nutzen. | Node.js 20+ and Node-RED 4+. Use a maintained LTS supported by your actual runtime. |
| Installation | npm, für die Installation aus Git zusätzlich Git, Schreibrecht im aktiven Benutzerverzeichnis und Möglichkeit zum Neustart. Keine zusätzlichen Laufzeitpakete. | npm, Git for a Git-based install, and write access to the actual Node-RED user directory. Restart the runtime after installation. No extra production dependencies. |
| TV | JusTVH 0.5.1 mit aktivierten Smart-Home-Ereignissen im Vordergrund. | JusTVH 0.5.1 in the foreground with Smart Home enabled. |
| Netz | Private IPv4, direkte Route, feste DHCP-Zuordnung empfohlen. Node-RED → TV TCP 8765. TV → Node-RED TCP 1880 bei Aktionen. | Private IPv4, direct path, stable address. Allow only the intended peers. No reverse proxy in this example. |
| HTTP | Automatisch registrierte Route. Für Gate und Basic Auth Standard-Root `/`. Bei `httpNodeAuth` passende Zugangsdaten im TV hinterlegen. | Built-in callback route. Default root required for Gate and Basic Auth. Configure HTTP node credentials on TV if required. |
| Optional | Direkt erreichbarer Kamerastream, feste IPv4 mit Pfad, 16:9. Für Toraktionen bestätigte Endlage und separate Sicherheitslogik. | TV-accessible camera URL with a private IPv4 host. A gate command needs a confirmed end position and independent safety checks. |

Tested locally with Node.js 24 and Node-RED 4.1.20. No npm registry publication is required. [Setup DE](ANLEITUNG-DE.md) · [Setup EN](MANUAL-EN.md).
