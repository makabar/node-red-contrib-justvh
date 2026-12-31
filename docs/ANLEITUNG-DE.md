# Installation und Betrieb

[Voraussetzungen](REQUIREMENTS.md) · [English](MANUAL-EN.md) · [Datenfelder](NODE.md) · [HTTP](API.md)

## Wechsel auf 0.5.2

Vor dem Update die Flows, die Node-RED-Zugangsdaten und den zugehörigen Schlüssel sichern. Den ersten Test in einer separaten Instanz durchführen. Den bestehenden produktiven Flow für Tor und Haustür unverändert lassen.

1. [Mehrere Fernseher](../examples/06-multi-client.json) importieren. Über den Stift bei **Clients** den ersten Test-TV mit seiner privaten IPv4 und Port 8765 einrichten. Alle anderen Empfänger deaktiviert lassen. Den TV-Token ohne `Bearer` eintragen, **Aktiv** markieren, Aktionen vorerst ausschalten und deployen. Bei **Health check** das Ergebnis im Debug-Fenster prüfen.
2. Bestehende Tokens werden im Editor nicht zurückgelesen. Beim Umbenennen bleiben sie erhalten. **Alle Tokens ersetzen** gilt für die gesamte Konfiguration. Gib alle weiter benötigten Tokens erneut ein. Leere Tokenfelder löschen Zuordnungen. Eine geänderte IP oder ein geänderter Port ohne neue Eingabe löscht die gespeicherte Zuordnung der gesamten Konfiguration. Beim einzelnen Gate-Node nach Änderung der TV-Adresse Token und Kamera erneut eintragen.
3. Alte Tokenlisten sind lesbar. Einmal alle Tokens aktualisieren, um sie auch beim Laden an IP und Port zu binden. Bei möglicher Offenlegung vorher am TV erneuern.
4. Bei [Beispiel 05](../examples/05-interactive-buttons.json) die separate Client-Konfiguration einrichten und Aktionen für den Test-TV erlauben. Die Tasten gehen nur an Debug. Bei statischen Aktionen darf ein Update konfigurierte Paare aus ID und Text übernehmen oder entfernen. Es darf keine neuen Aktionen hinzufügen und die eingestellte Doppelbestätigung nicht aufheben. Im Update-Node entfernt eine fehlende Aktionsliste die Schaltflächen. Für direkte HTTP-Updates gilt die [Protokollbeschreibung](API.md).

[Editorbilder und acht Flows](SCREENSHOTS.md)

## Direkt aus Git installieren

Nach Veröffentlichung des Tags `v0.5.2` genügen Git und npm. Ersetze `GITHUB_OWNER` durch den GitHub-Namen des Projekts. Sichere vorher Flows, Credentials und Konfiguration. Prüfe im Startprotokoll das verwendete **User directory**. Führe diesen Befehl als Node-RED-Dienstbenutzer in diesem Verzeichnis aus. Passe den Beispielpfad bei Bedarf an.

```bash
OWNER='GITHUB_OWNER'
cd "$HOME/.node-red" && npm install --save-exact "git+https://github.com/${OWNER}/node-red-contrib-justvh.git#v0.5.2"
```

Starte Node-RED anschließend neu und prüfe die Palette. Die Installation aus dem Git-Tag und die Installation aus dem lokalen Paket sind zwei Alternativen. Verwende nur eine davon. Bei einem privaten Repository benötigt das ausführende Konto Lesezugriff. Zugangsdaten gehören nicht in die URL.

## 1. Alternativ ein lokales Paket bauen und installieren

Öffne ein Terminal im entpackten GitHub-Projekt. Die Tests simulieren Aktionen ohne Hardware.

```bash
node --version
npm --version
npm test
npm pack
PACKAGE="$PWD/node-red-contrib-justvh-0.5.2.tgz"
```

Prüfe im Startprotokoll von Node-RED den Eintrag **User directory**. Sichere Flows, Credentials und Konfiguration. Installiere als Dienstbenutzer im richtigen Verzeichnis. Das folgende Beispiel setzt die übliche Benutzerinstallation voraus.

```bash
cd "$HOME/.node-red"
npm install "$PACKAGE"
```

Starte die verwendete Node-RED-Instanz neu. Bei Docker das Paket ins persistente Benutzerverzeichnis der Instanz bringen und dort installieren. Prüfe, dass **JusTVH** in der Kategorie **JusTVH** erscheint.

## 2. Variante wählen

**Mehrere Fernseher.** Importiere [justvh-demo.json](../examples/justvh-demo.json). Öffne Popup und über den Stift die gemeinsame Konfiguration „Demo · JusTVH Demo (safe)“. Trage pro Fernseher eindeutigen Namen, private IPv4, Port 8765, TV-Token ohne Bearer und optional durch Komma getrennte Gruppen ein. Aktiviere zuerst nur einen Empfänger ohne Aktionen. Der Port für die Rückmeldung ist der HTTP-Port von Node-RED. Deploy und den Status-Inject auslösen. Mit „Text / washer“ eine harmlose Meldung ausprobieren. Danach bei Bedarf Aktionen erlauben. Die Demo gibt die Auswahl ausschließlich an Debug aus. Der Mehrgerätepfad besitzt keinen Testschalter.

Für die Gruppe in Popup die Empfängerauswahl auf Gruppe stellen, Gruppennamen übernehmen und dieselbe Konfiguration in Update, Status und Action verwenden. Bei dynamischer Auswahl msg.clients als Namens- oder ID-Liste oder msg.group verwenden. Für Änderungen die popupId der ursprünglichen Nachricht aufbewahren. Update ohne Aktionsliste entfernt Schaltflächen. Alle bisherigen Tickets verfallen. Die erste gültige Auswahl verbraucht die Freigabe für alle Geräte. Genau ein Action-Node darf zum Präfix und zur Aktion passen. Ein Update verlängert die Dauer nicht. Ein neues Popup ermöglicht die nächste Aktion.

Einzelbilder sind als Buffer oder Base64 möglich. Im Bildmodus dürfen auch vertrauenswürdige lokale Bildquellen per privater IPv4 verwendet werden. Die Kameraadresse bei dynamischen Eingaben nur aus sicheren Flows beziehen. Statische URL-Felder im Mehrgeräte-Node sind Teil des Flows. Dort keine Geheimnisse eintragen. Im Editor ist die zusätzliche Bestätigung einstellbar. Für einmal OK nach Auswahl „confirm“ ausschalten.

**Ein Fernseher mit Tor und Klingel.** Verwende die folgenden Schritte als Alternative. Die Endlagenprüfung und der Testmodus gelten nur für diesen Gate-Node.

### Gate einrichten

1. Am TV unter Einstellungen → Smart Home den Empfang einschalten. **QR-Code anzeigen** liefert den geheimen Ereignis-Token. Der Einrichtungs-QR hat eine andere Aufgabe.
2. Im Editor **Importieren → Datei auswählen** und [local-demo.json](../examples/local-demo.json) als neuen Flow importieren. Bei bereits vorhandenem POST-Pfad `/justvh/v2/action` keinen zweiten Endpunkt anlegen.
3. Doppelklick auf JusTVH Gate. **TV IPv4** ist die private TV-Adresse ohne Port und ohne http. **TV token** ist der reine Token ohne „Bearer“. **Camera URL** ist optional. Nur private IPv4 und ein freigegebener Stream-Pfad. Keine Anmeldung in der URL. Die Kamera wird direkt vom Fernseher geöffnet.
4. **Test only** eingeschaltet lassen. Gate, Side gate und Front door wählen die zugelassenen Aktionsarten. Mit **Second OK** lässt sich eine zweite Bestätigung erzwingen. Standardmäßig genügt nach der Auswahl einmal OK.
5. Der gemeinsame Rückruf POST `/justvh/v2/action` wird automatisch registriert. Keinen weiteren HTTP-In-Node für diese Route verwenden. Ausgang 1 zeigt das TV-Ergebnis, Ausgang 2 ausschließlich eine freigegebene Aktion im Echtbetrieb.
6. Falls `httpNodeAuth` aktiv ist, im TV unter **Node-RED · Basic Auth** die private IP des Node-RED-Hosts ohne URL, den HTTP-Benutzernamen und das Klartext-Passwort hinterlegen. Der Hash aus settings.js ist kein Anmeldepasswort. Die Absicherung bleibt aktiv.
7. Deploy. Das Beispiel enthält keinen Ausgang zu einer realen Tür oder einem realen Tor.

## 3. Testfolge

- **TV health** ergibt am ersten Ausgang `status: 200`. Die App muss aktiv sein.
- **Notification** blendet eine Textmeldung ein.
- **1 · Open sensor** simuliert die offene Endlage. Direkt danach **2 · Doorbell** auslösen. Wähle eine Aktion und drücke OK innerhalb von 20 Sekunden. HTTP 204 zeigt den Test an. Ausgang 2 bleibt leer.
- **3 · Closed sensor** zeigt nur die Abschlussmeldung. **Dismiss** schließt ein noch bekanntes Klingel-Popup. Eine allgemeine Statusmeldung verschwindet nach ihrer Anzeigedauer.
- Bei Fehlern zuerst [HTTP-Codes](API.md) prüfen. 401 betrifft die HTTP-Anmeldung. 403 kann durch die TV-IP, ein ungültiges oder verbrauchtes Ticket entstehen. Keine Antwort bedeutet, dass der Ausgang unklar ist.

## 4. Von bestehenden Function-Nodes umsteigen

Lass deinen bisherigen Sensor- und Aktor-Flow zunächst unverändert. Führe für die Vorschau nur den Beobachtungszweig `justvh/gate-observed` in den Node. Der ältere Torzustands-Node kann Bewegungen aus einer Warnlampe schätzen. Das reicht zur Anzeige. Ein echtes Endlagensignal ist für die Freigabe erforderlich. Setze `confirmed` niemals pauschal auf true. Der alte Node für Statusmeldungen sollte nicht gleichzeitig dieselben Meldungen senden.

Das bisherige `/justvh/action` bleibt ein separater v1-Endpunkt. Der neue Flow verwendet v2. Schließe nie denselben Aktor gleichzeitig an beide Pfade an. Das Modul liefert ausschließlich eine Aktions-ID. Nutze dahinter einen Switch mit fester Zuordnung, prüfe die echte Endlage, Verriegelung und Freigabe unmittelbar vor jeder Ausführung erneut. Keine URL, MQTT-Topics oder Nutzlasten aus einem TV-Request übernehmen.

**Vor echtem Betrieb** alle Demo-Injections entfernen, Sicherheitslogik separat testen, unbenutzte Aktionen abschalten und die Ausgangsverdrahtung kontrollieren. Erst dann Testmodus bewusst ausschalten. 202 bedeutet lediglich, dass die ID weitergegeben wurde. Der Sensor bestätigt den Zustand. Bei unklarer Rückmeldung nicht erneut auslösen.

Zum Entfernen die Aktorleitung trennen, den Flow deaktivieren bzw. entfernen und deployen. Erst danach im richtigen User-Verzeichnis `npm uninstall node-red-contrib-justvh` ausführen und Node-RED neu starten.

## Waschmaschine und Torzustand

Für eine Waschmaschinenmeldung `icon` auf `laundry` setzen und die Zeilen mit einem Zeilenumbruch trennen. Im Gate-Node `msg.topic` auf `justvh/notify` setzen. [Beispiel und Vorschau](NODE.md#laundry). Die Meldung benötigt keine Gerätefreigabe. Ein Gate-Node für denselben TV ersetzt die aktuelle Meldung und verwirft eine noch ausstehende Freigabe.

Für zeitgestempelte Sensormeldungen `at` als Unix-Zeit in Millisekunden senden. Die Transportzeit zählt zur Frist von 30 Sekunden. Dieselbe Zeitangabe kann eine Torfreigabe nicht erneut erteilen. Bei fehlendem Zeitstempel dient die Empfangszeit als Ausgangspunkt. Gepufferte Werte sind keine aktuellen Endlagen.
