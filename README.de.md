# JusTVH für Node-RED · 0.5.2

[Installation und Bedienung](docs/ANLEITUNG-DE.md) · [Voraussetzungen](docs/REQUIREMENTS.md) · [Nachrichten](docs/NODE.md) · [HTTP-Protokoll](docs/API.md) · [English](README.md)

Du kannst Nachrichten an einzelne Fernseher oder Gruppen senden. Die App zeigt Text, Foto oder Kamerabild mit bis zu drei frei beschrifteten Aktionen. Ein Rückruf liefert nur eine geprüfte Aktions-ID an deinen Flow. Der Beispiel-Flow schaltet kein Gerät.

![Mehrere Fernseher](docs/images/editor/justvh-demo.png)

| Node | Aufgabe |
| --- | --- |
| JusTVH Clients | Bis zu 128 Fernseher mit IPv4, Port, Token, Gruppen und Aktionsberechtigung konfigurieren |
| Popup | Text, Symbole, Priorität, Bild, Video, Ton und Aktionen für ausgewählte Empfänger |
| Update | Nachricht, Status und Schaltflächen eines aktiven Popups ändern oder es schließen |
| Action | Einmalig bestätigte Auswahl nach Präfix und Aktions-ID filtern |
| Status | Erreichbarkeit und Anmeldung prüfen |
| JusTVH Gate | Zusätzlicher Einzel-TV-Node mit Klingel, Kamerabild, Endlagenprüfung und voreingestelltem Testmodus |

![Gate](docs/images/editor/03-gate-control.png)

Die Beispiel-Flows im Ordner examples sind Alternativen. camera.invalid ist ein Platzhalter und zeigt ohne eigene Kamera kein Bild. Nur Gate besitzt „Test only“. Beim Mehrgeräte-Beispiel sind beide Empfänger deaktiviert und die Aktionsausgabe geht nur an Debug. Vorhandene Flows der Version 0.1.0 behalten ihre fünf Node-Typen. Erstelle vor einem Update eine Sicherung inklusive Credential-Schlüssel. Die Übernahme vorhandener Live-Konfigurationen ist auf deiner Anlage zu prüfen.

## Direkt aus Git installieren

Nach Veröffentlichung des Tags `v0.5.2` genügen Git und npm. Ersetze `GITHUB_OWNER` durch den GitHub-Namen des Projekts. Sichere vorher Flows, Credentials und Konfiguration. Prüfe im Startprotokoll das verwendete **User directory**. Führe diesen Befehl als Node-RED-Dienstbenutzer in diesem Verzeichnis aus. Passe den Beispielpfad bei Bedarf an.

```bash
OWNER='GITHUB_OWNER'
cd "$HOME/.node-red" && npm install --save-exact "git+https://github.com/${OWNER}/node-red-contrib-justvh.git#v0.5.2"
```

Starte Node-RED anschließend neu und prüfe die Palette. Die Installation aus dem Git-Tag und die Installation aus dem lokalen Paket sind zwei Alternativen. Verwende nur eine davon. Bei einem privaten Repository benötigt das ausführende Konto Lesezugriff. Zugangsdaten gehören nicht in die URL.

[Versionshinweise](docs/RELEASE.md) · [Waschmaschinenmeldung](docs/NODE.md#laundry)

Lizenz für den Projektcode [MIT](LICENSE). Vom Fernseher und von Node-RED getrennt installierbar. Niemals den HTTP-Endpunkt ins Internet freigeben.

## Importierbare Beispiele

Sechs einzelne Beispiel-Flows mit sicheren Voreinstellungen: [Beispielübersicht](examples/README.md). Die bisherigen kombinierten Beispiele bleiben erhalten. [Originalaufnahmen aus dem Editor](docs/SCREENSHOTS.md).


Beim Ändern der Ziele alle benötigten Tokens erneut eintragen. [Hinweise zum Update](docs/ANLEITUNG-DE.md). Die MIT-Lizenz dieses Plugins erlaubt auch kommerzielle Nutzung. Für die App gilt eine eigene Lizenz.
