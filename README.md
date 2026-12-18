# JuFo Workspace

Selbst hostbarer, deutschsprachiger Arbeitsbereich für Jugend forscht und andere schulische Forschungsprojekte. Eine neue Installation startet mit einem Administrationskonto und einem leeren Projektbereich.

## Auf Ubuntu mit Docker Compose betreiben

Die [Anleitung für den V-Server](ANLEITUNG_VSERVER.md) führt vom privaten GitHub-Repository bis zu HTTPS und dem Mailtest. Der Installer fragt das Admin-Passwort und eine Wiederherstellungsadresse ab. Passwörter werden mit individuellem Salt mittels scrypt abgeleitet.

1. Melde dich als Administrator an. Lege unter **Administration → Konto** ein Lehrkraftkonto mit individuellem Startpasswort an.
2. Die Lehrkraft erstellt ein Projekt und erzeugt im Modul **Team** einen Einladungslink. Schülerinnen und Schüler registrieren sich über den Link mit Anzeigename, Benutzername und Passwort. Bestehende Konten verwenden **Code eingeben**.
3. Lege für eine weitere Lehrkraft zuerst ein freigeschaltetes Konto an. Die betreuende Lehrkraft erstellt danach eine Einladung für Lehrkräfte.
4. Das Administrationskonto kann über **Passwort vergessen?** mit der bei der Installation hinterlegten E-Mail-Adresse wiederhergestellt werden. Für Lehrkraft- und Schülerkonten kann die Administration unter **Konten → Bearbeiten** ein neues Passwort setzen.

### Betrieb und Sicherungen

- Persistente Daten einschließlich Anhängen befinden sich im Volume `workspace-data`. SQLite läuft im WAL-Modus und die Anwendung führt die versionierten Migrationen beim Start aus. Die Bereitstellung ist für **eine Workspace-Instanz** mit lokalem persistentem Speicher ausgelegt.
- Online-Sicherungen der vollständigen Datenbank werden bei der Initialisierung und standardmäßig alle 24 Stunden erstellt. Die letzten 14 bleiben erhalten. Unter **Administration → Sicherungen** kannst du zusätzlich eine Sicherung anlegen und herunterladen. Speichere Kopien geschützt außerhalb des Servers. Sicherungen enthalten auch Konten und Projektdateien und sind entsprechend vertraulich.
- Zur Wiederherstellung stoppe Workspace mit `docker compose stop workspace`. Prüfe und sichere die aktuelle Datenbank einschließlich etwaiger WAL-Dateien separat. Setze im Volume die gewünschte Sicherung als `/data/workspace.sqlite` ein und entferne ausschließlich die zur ersetzten Datenbank gehörenden `workspace.sqlite-wal` und `workspace.sqlite-shm`, sofern vorhanden. Prüfe, dass UID 1000 die Datei sowie das Datenverzeichnis lesen und schreiben kann. Starte dann `docker compose up -d` und prüfe einen projektbezogenen Export und Download. Die vorhandene Installation kann vorab in einem separaten Testvolume wiederhergestellt werden.
- Der PWA-Startbildschirm und die Offline-Meldung sind verfügbar. Projektinhalte, Downloads und Anmeldedaten werden vom Service Worker nicht offline gespeichert.
- Kontoexport und Kontolöschung sind unter **Mein Konto** erreichbar. Bei einer Kontolöschung bleiben gemeinsame Projektinhalte mit entferntem Kontobezug erhalten. Das Team kann Inhalt mit personenbezogenen Angaben zusätzlich bearbeiten oder löschen. Beim Löschkonzept der Schule auch Sitzungen, Sicherungen, heruntergeladene Exporte und Freitextinhalte berücksichtigen.
- Für den Betrieb gelten Schulfreigabe, Zugriffs- und Löschkonzept sowie regelmäßige Aktualisierungen. Die enthaltenen Prüfungen sind Funktions- und Berechtigungstests.

## Recherche am digitalen Arbeitstisch

Unter **Recherche → PDF hinzufügen** lädt JuFo das PDF in die Projektdateien und erstellt direkt einen verknüpften Quelleneintrag. Mit **+ Quelle / Link** sammelst du Webseiten und Literatur. Bereits hochgeladene PDFs kannst du in den Quelldetails über **Projekt-PDFs verknüpfen** hinzufügen. Das Team sieht gespeicherte Notizen und Kommentare rechts neben der Vorschau. Auf kleinen Bildschirmen kannst du zwischen beiden wechseln.

Betreuende können über **Links importieren** bis zu 100 Webadressen auf einmal einfügen. Gib pro Zeile eine Adresse oder `Titel | https://example.org` ein. Ein gemeinsames Schlagwort macht den ganzen Import über die Quellensuche auffindbar. JuFo überspringt bereits vorhandene Adressen.

Die PDF-Vorschau läuft lokal im Browser. Beim Auswählen einer HTTPS-Webquelle lädt der Browser die externe Vorschau automatisch. Manche Websites blockieren die Einbettung oder haben ein festes Layout. In diesem Fall kannst du die Webseite über **Webseite im neuen Tab öffnen** ansehen und die Vorschau in JuFo schließen.

## Experimente, Messlabor und Versionen

- **Experimente → Messung vorbereiten** öffnet eine mit dem Experiment verknüpfte Messreihe. Im Tab **Messaufbau** legst du je Reihe nur die benötigten Felder an. Die Typen sind Zahl, Text, Auswahl, Datum und Uhrzeit. Einheit, Geräteauflösung, Standardunsicherheit, Pflichtfelder und zu übernehmende Felder lassen sich separat festlegen. Bestehende freie Tabellen bleiben nutzbar.
- **Vorlage Himmelshelligkeit** startet mit Standort, Zeit, Bewölkung, Weihnachtsbeleuchtung, Aufnahmeparametern und Himmelshelligkeit. **Messung wiederholen** übernimmt die markierten Eingaben aus der letzten Zeile. Auf dem Handy werden die vorbereiteten Felder einzeln angezeigt.
- **Diagramm** bietet Punkt-, Linien- und Balkendiagramme, Boxplots mit Gruppen und möglichen Ausreißern nach der 1,5-IQR-Regel, Histogramme, Residuen und Kennzahlen. Fehlerbalken verwenden die hinterlegte Standardunsicherheit oder eine gewählte Spalte mit Unsicherheiten pro Messpunkt. Ein Referenzwert ermöglicht absolute und relative Abweichungen des Mittelwerts. Standardfehler und Geräteunsicherheit werden getrennt ausgewiesen.
- **Sensorlabor** speichert Messgeräteentwürfe mit Bauteilen, Anschlusspunkten, Messbereich, Datenformat, Abtastrate, Kalibrierung und Funktionsprüfung. Unter **Messgerät → Mit einer Vorlage starten** gibt es Anschlusspläne für ESP32 DevKitC und Arduino Uno R3 mit DHT22, DS18B20, BME280, BH1750, Fotowiderstand oder einem eigenen Sensor. Vorlagen lassen sich vor dem Speichern bearbeiten. Wenn die Code-IDE im Projekt sichtbar ist, kann JuFo einen verknüpften Arduino-Sketch mit serieller CSV-Ausgabe erstellen. Zum Übertragen auf das Board den Sketch herunterladen, in der Arduino IDE in einem gleichnamigen Ordner öffnen und die oben im Sketch genannten Bibliotheken installieren. Vor dem Anschließen die Pinbelegung und Pegel am konkreten Board und Sensormodul prüfen.
- Experimente, Messreihen, Messgeräte und Code-Dateien haben einen automatischen Versionsverlauf. Betreuende können eine frühere Version als neuen Bearbeitungsstand übernehmen. Im Bereich **Versionen** können sie zusätzlich beschriftete, vergleichbare Projektstände sichern. Wenn die Schule schon eine eigene Modulauswahl gespeichert hat, können Betreuende **Sensorlabor**, **Versionen** und **Code-IDE** dort einschalten.
- **Code-IDE** bietet eine Ordneransicht, mehrere geöffnete Dateien, Syntaxhervorhebung und Speichern mit Strg+S bzw. Cmd+S. Lege z. B. `sensor/main.py` oder `web/index.html` an. Der Editor speichert den Quelltext im Projekt und zeigt Versionskonflikte an. Arduino-Uno-Sketches können im Sensorlabor im Browser ausgeführt werden.
- **Versionen → Git-Lesezugriff** enthält die gesicherten Projektstände des ganzen Workspace. Der Forschungsbericht liegt als `forschungsbericht.md` im Hauptordner, Code unter `code/` und hochgeladene Dateien unter `dateien/`. Die übrigen Projekteinträge stehen als JSON in Ordnern nach Inhaltstyp bereit. Historische Stände vor der Erweiterung behalten ihren ursprünglichen Inhalt und ihre Git-Commit-ID.
- Für `git clone` und `git fetch` verwende `jufo` als Benutzernamen und den persönlichen Zugriffsschlüssel als Passwort. Der Zugriff ist lesend, Änderungen werden in JuFo vorgenommen. Auf dem V-Server liegt der Git-Zugang hinter HTTPS. Die Schlüssel gelten je Projekt 30 Tage und können widerrufen werden. Im Projektarchiv sind bis zu 50 Stände und 12 MiB Versionsdaten sowie insgesamt 48 MiB unterschiedliche Datei-Inhalte möglich. Die archivierten Daten werden in den SQLite-Sicherungen mitgesichert.

## Virtuelles Steckbrett im Sensorlabor

**Sensorlabor → Schaltung** öffnet die Arbeitsfläche. Wähle einen leeren Aufbau oder **Uno-Lichtmessung mit Fotowiderstand**. Die Simulation liest die Spannung am Pin A0 ein. Ändere die Helligkeit am Fotowiderstand und beobachte die ADC-Rohwerte im seriellen Monitor.

- Ziehe den Hintergrund, um den Aufbau zu verschieben. Zoome mit **+ / −**, mit **Strg/⌘ + Mausrad** oder mit zwei Fingern. **Ganze Schaltung zeigen** setzt die Ansicht zurück. Auf dem fokussierten Steckbrett funktionieren auch Pfeiltasten, **+ / −** und **0**. Beim Verdrahten zeigt das Steckbrett eine Vorschau der neuen Leitung.
- Arduino Uno, ESP32 DevKitC, Steckbrett und einzelne Bauteile sind direkt am Gehäuse verschiebbar. Bereits gesteckte Leitungen bleiben verbunden. Die Positionen werden mit der Schaltung gespeichert.
- Die Bauteilgruppe **Joy-IT X40** enthält die KY-Module aus dem [verlinkten Datenblatt](https://cdn-reichelt.de/documents/datenblatt/A300/SEN-KIT02_DB.PDF), ergänzt um den KY-054 aus der [Herstellerübersicht](https://sensorkit.joy-it.net/de/). Unter **Weitere Bauteile** findest du BME280, NE555, HC-SR04, SHT31, MPU-6050 und BH1750. Die Grafiken sind schematisch. Für die reale Pinreihenfolge und die Pegel gilt der Aufdruck bzw. das Datenblatt deiner Modulvariante.
- Am Uno sind beim HC-SR04 und KY-050 Trigger/Echo und der Abstand simulierbar. DS18B20 gibt Temperatur über 1-Wire aus. Einfache KY-Analog- und Schaltmodule liefern ein einstellbares Signal; die restlichen neuen Module sind als Verdrahtungsvorlagen gekennzeichnet.
- Neben dem Steckbrett stehen Standardbauteile, Sensoren und eigene Vorlagen aus der Bibliothek. Zwei angetippte Kontakte werden verbunden. Auf dem Steckbrett bilden A–E und F–J je Reihe getrennte Gruppen. Die Versorgungsschienen sind längs verbunden.
- Lehrkräfte bearbeiten projektspezifische Vorlagen über **Sensorlabor → Sensorbibliothek**. Admins bearbeiten die gemeinsame Bibliothek unter **Administration → Sensorbibliothek**. Pro Vorlage kann man Schnittstelle, Startwert, eigenes Bild und Kabelkontakte festlegen. Schülerinnen und Schüler fügen fertige Vorlagen ein und ändern die Messwerte im Aufbau. Eingebaute Sensoren bleiben als Kopie in ihrer Schaltung erhalten.
- Unter **Code und Simulation** wählst du einen vorhandenen Sketch oder legst einen neuen an. Das Programm lässt sich direkt in der Code-IDE öffnen. Dort führt **Zur Schaltung** zurück zum Aufbau. Die Lichtvorlage bringt ihren Sketch mit, wenn das Projektmodul Code-IDE verfügbar ist.
- Am Arduino Uno laufen Analog-, GPIO-, I²C-, SPI- und 1-Wire-Modelle. Das generische I²C-Modell liefert einen 16-Bit-Messwert ab dem eingestellten Register. Der Arduino schreibt zuerst die Registeradresse und liest dann zwei Bytes, MSB zuerst. Das SPI-Modell verwendet Modus 0, MSB zuerst und CS aktiv LOW. Nach dem Senden der Registeradresse liest der Host zwei Bytes. Das 1-Wire-Modell bildet einen extern versorgten DS18B20 pro DQ-Leitung ab. Der Aufbau braucht einen Pull-up-Widerstand. Die passenden Pins stehen im Bauteil-Editor.
- UART und PWM sind als Verdrahtungsvorlagen verfügbar. Für ESP32 steht die Verdrahtungsansicht zur Verfügung. Der Uno-Teil verwendet ein vereinfachtes Schaltungsmodell. Der Lichtregler gibt relative Helligkeit an.
- Die Schaltung wird mit dem Messgerät gespeichert. Sie erscheint gemeinsam mit dem Sketch im Git-Projektstand. Die eingebaute Lichtvorlage und der Import einer lokal kompilierten Uno-`.hex`-Datei funktionieren mit der normalen JuFo-Installation.

### Optionaler lokaler Compiler

Mit `compose.simulation.yaml` können Mitglieder gespeicherte `.ino`-Dateien aus dem Projekt direkt im Sensorlabor auswählen und starten. Der Compiler läuft in einem eigenen Container im internen Docker-Netz. Er hat kein Projektvolume und keinen externen Port. Das Image enthält den Arduino-Uno-Core mit seinen Standardbibliotheken wie Wire und SPI. Für Sketches mit zusätzlichen Bibliotheken kannst du lokal in der Arduino IDE kompilieren und die Hex-Datei importieren.

Ergänze den bereits verwendeten Compose-Befehl um `-f compose.simulation.yaml`. Für den Betrieb hinter nginx lautet er zum Beispiel:

```bash
docker compose -f compose.yaml -f compose.nginx.yaml -f compose.simulation.yaml up -d --build
```

Den mitgelieferten Sketch findest du unter [examples/Unolicht/Unolicht.ino](examples/Unolicht/Unolicht.ino). Die [Lizenz- und Quellhinweise des Simulators](public/simulator-licenses.txt) nennen die exakten Versionen und den Build-Befehl.

## Werkzeuge und Austauschformate

| Bereich | Umsetzung |
| --- | --- |
| Projektleitung | Projektübersicht, Portfolio, projektübergreifende Termine und Aufgaben, Vorlagen, Kopien, Archiv und ZIP-Export |
| Projektplanung | Kanban und Liste, Drag-and-drop mit Statusauswahl als Alternative, Kalender, Zeitplan, Meilensteine, Aufgabenabhängigkeiten, Zeitplan als CSV |
| Kalender | Tag, Woche, Monat, 90-Tage-Liste, ICS-Import/-Export, einfache Wiederholung sowie importierte RRULEs, Erinnerungen in der geöffneten Kalenderansicht und als ICS-Alarm |
| Wissenschaft | Blockeditor mit Markdown, Tabellen, LaTeX und Kamera-Upload, Versionen, Quellenverzeichnis, Experimente, Messreihen, CSV, Diagramme mit Fehlerbalken, linearer und quadratischer Regression, PNG-Export |
| Dateien | Ordner, Suche, Umbenennen, Verschieben, Bildvorschau, PDF im Browser und Rohdaten einschließlich FITS |
| Zusammenarbeit | Server-Sent Events, Kommentare und Teamnachrichten, Erwähnungen per `@Anzeigename`, Benachrichtigungen, Konflikthinweis bei konkurrierender Änderung desselben Eintrags |
| Exporte | Projektdaten inkl. Dateien als ZIP, Tagebuch inkl. eingebundener Dateien und Versionen als ZIP, Forschungsbericht und Quellenverzeichnis als Markdown |

Archivierte Projekte bleiben lesbar und können von der Betreuung wieder aktiviert werden. Ein Projektexport oder Tagebuchexport ist auf insgesamt 150 MB an Anhängen begrenzt. Dateien lassen sich auch einzeln laden. Das Diagramm wird aus der aktuellen Tabellenansicht berechnet. Diagrammeinstellungen gelten für die aktuelle Editor-Sitzung.

### Projektplanung importieren und exportieren

Betreuende Lehrkräfte öffnen in Aufgaben, Kalender oder Zeitplan **Planung übertragen**. In der Projektübersicht führt **Projektaktionen** zum selben Dialog.

- **Planung als JSON** lädt Aufgaben, Meilensteine, Projektphasen, Kalendereinträge und Kanban-Spalten herunter. Fristen, Checklisten, Wiederholungen und Verknüpfungen innerhalb der Planung werden mit übertragen.
- **JSON-Datei öffnen** oder JSON einfügen, danach **Vorschau prüfen**. Die Vorschau zeigt neue, geänderte und identische Einträge. Beim Übernehmen bleiben Einträge außerhalb des Imports bestehen. Zuständigkeiten werden bei übereinstimmenden Benutzernamen im Zielprojekt übernommen.
- **Entwurf speichern** hält den eingegebenen Text in diesem Browser verfügbar. Die **Beispieldatei** und die **Kopiervorlage für ChatGPT** zeigen das Format für eigene Planungen. Bei Überarbeitungen `planId` und Eintrags-IDs beibehalten, damit Duplikate vermieden werden.

## OneNote und Microsoft 365

Unter **OneNote → OneNote-Link** kann die Gruppe in OneNote erzeugte Freigabelinks zu einem Notizbuch, Abschnitt oder einer Seite speichern. Aufgaben und Experimente können diese Einträge referenzieren und direkt öffnen. Die Zugriffsrechte werden weiterhin in Microsoft 365 verwaltet.

Microsoft Graph unterstützt OneNote mit delegierten Berechtigungen eines angemeldeten Benutzers. Für eine spätere Erweiterung umfasst der empfohlene Ablauf eine Entra-Appregistrierung im Schultenant, eine serverseitige Authorization-Code-Anbindung mit PKCE, eine getrennte Zuordnung über `tid` und `oid` zum bestehenden lokalen Konto und gesonderte Zustimmung zu `Notes.Read` bzw. `Notes.ReadWrite`. Anschließend können Notizbuch-, Abschnitts- und Seiten-IDs zusätzlich zu den Links gespeichert und über die delegierten Endpunkte unter `/me/onenote` aufgelöst werden. App-only-Authentifizierung ist für diese API laut Microsoft nicht verfügbar. Die Implementierung enthält derzeit Linkintegration. Entra-Anmeldung und Graph-Aufrufe benötigen eine separate Umsetzung und einen freigegebenen Schultenant.

- [Microsoft Learn – OneNote REST API](https://learn.microsoft.com/en-us/graph/api/resources/onenote-api-overview)
- [Microsoft Learn – Graph-Berechtigungen](https://learn.microsoft.com/en-us/graph/permissions-reference)

## Entwicklung und Tests

- `npm run build` baut die produktive Oberfläche.
- `npm test` startet einen isolierten Server mit temporärer Datenbank. Geprüft werden Rollen, Einladungen, Projekttrennung, Dateizugriffe, Versionskonflikte, Synchronisierung, Neustart, Export und Sicherung.
- Für den Browser-Test zusätzlich Chromium installieren, z. B. mit `npx playwright-core install chromium --only-shell`. Führe nach dem Build `node tests/browser.mjs` aus. Alternativ übergib `CHROMIUM_PATH` zu einer vorhandenen Chromium-Binärdatei. Der Test verwendet Port 4173, bei Bedarf über `TEST_PORT` ändern.
- `server/database.mjs` enthält Datenhaltung und Migrationen. `server/index.mjs` setzt Anmeldung, Rollen und die REST-Endpunkte unter `/api` um. UI-Module und gemeinsame Komponenten liegen unter `src`.

## Abhängigkeiten und Lizenzen

Die produktiven Pakete sind im Lockfile fixiert. Die direkten Abhängigkeiten verwenden MIT (u. a. React, Express, Chart.js, Multer und KaTeX), ISC (Lucide), MPL-2.0 (ical.js, unverändert), Apache-2.0 (PDF.js) und OFL-1.1 (Inter). Busboy und Streamsearch liefern MIT-Lizenztexte in ihren Paketen. Alle eingesetzten Funktionen sind lokal verfügbar und setzen keinen kostenpflichtigen Cloud-Dienst voraus. Die Lizenztexte, Paketversionen und Links zu den konkreten Quellpaketen sind unter `public/third-party-licenses.txt` gesammelt. Im laufenden Workspace sind sie unter `/third-party-licenses.txt` abrufbar.

## Wissenschaftliche Werkzeuge und Projektphasen

Die Projektübersicht und die Seitenleiste ordnen Module nach **Projektplanung**, **Durchführung** und **Auswertung**. Das Menü **Werkzeuge** ist projektübergreifend in Full und Lite erreichbar. Der Katalog enthält 129 Einträge in zwölf Fachbereichen mit Aufgabensuche, Zugangsfilter und lokal gemerkten Favoriten. Die Karten öffnen Herstellerseiten, Webanwendungen und Quellcode, sofern hinterlegt. Bildanalyse und Brownsche Partikelsimulation laufen direkt im Workspace und exportieren CSV. Fachrecherche: [EPFL-Bildanalyse-Katalog](https://github.com/EPFL-Center-for-Imaging/awesome-scientific-image-analysis), [ImageJ Software Index](https://imagej.github.io/software/), [LAMMPS-Ökosystem](https://www.lammps.org/ecosystem/othercodes/) und die auf den Karten verlinkten offiziellen Angebote.

### SQLite im Projekt

In **Auswertung → SQL-Datenbanken** eine Datenbank anlegen oder eine SQLite-Datei aus dem Projekt öffnen. Die Tabellenoberfläche legt Tabellen und Zeilen an. Bei vorhandenem Primärschlüssel können geeignete Zeilen auch bearbeitet oder gelöscht werden. Der SQL-Editor führt unter anderem JOINs, Aggregationen sowie CREATE, INSERT, UPDATE und DELETE aus. Mehrere Anweisungen werden zusammen verarbeitet, im Editor ist das Ergebnis der letzten Anweisung mit Ergebnisspalten sichtbar.

Mit **Im Projekt speichern** wird die Arbeitskopie als gemeinsam nutzbare SQLite-Datei unter **Dateien** abgelegt. Dort kann sie wie andere Projektdateien verknüpft und heruntergeladen werden. Bei einer zwischenzeitlichen Änderung im Team lässt sich der lokale Stand separat herunterladen. SQL wird von [sql.js](https://sql.js.org/) in einem Browser-Worker ausgeführt. Pro Projekt sind bis zu 15 Datenbanken mit je 2 MB vorgesehen. Die Ergebnisvorschau umfasst maximal 200 Zeilen. Sichtbare Ergebniszeilen können als CSV exportiert oder als Projekt-Messreihe übernommen werden.

### Sensor-Dashboards

In **Durchführung → Sensor-Dashboards** ein Dashboard anlegen. Es enthält ein Testsignal, einen gleitenden Mittelwert, eine Wertanzeige und ein Diagramm. Im Designer Knoten verschieben und per Ausgang/Eingang verbinden. Alternativ lässt sich die Quelle im Feld **Eingang verbinden** auswählen. Im Dashboard-Modus werden Werte und Kurven live angezeigt. Ausgänge lassen sich als CSV oder als Projekt-Messreihe speichern.

- **Projekt-Messreihe** liest eine Spalte aus einer vorhandenen Messreihe. Die x-Achse zeigt die Messungsnummer.
- **USB-Serial** liest auf einem Rechner über einen kompatiblen Browser (z. B. Chrome oder Edge). Die Seite muss per HTTPS oder auf localhost erreichbar sein. Beispiel für zwei Werte pro Zeile: `21.8;56.2\n`. Baudrate und Spalten des Knotens müssen zur Firmware passen. Die x-Achse zeigt seit Verbindungsbeginn verstrichene Sekunden.
- **USB-Befehl** sendet erst beim Klick den eingestellten Text, optional mit Zeilenumbruch. Den Befehl muss die Firmware des verbundenen Geräts unterstützen.
- Das Dashboard verarbeitet pro Datenquelle bis zu 1.000 der jüngsten Messpunkte. Beim Speichern des Dashboards wird die Schaltung der Knoten gespeichert. Messwerte können separat als Messreihe gesichert werden.

Die Klassenansicht steuert, welche Projektmodule im Schülerkonto erscheinen. Bei individuell konfigurierten Projekten können **SQL-Datenbanken** und **Sensor-Dashboards** in **Klassenansicht** aktiviert werden.

### Simulationslabor und freier JavaScript-Editor

Öffne **Werkzeuge → Simulationslabor** oder den Link unter **Durchführung** im Projekt. Wähle ein Fach über die Karten, per Wischgeste oder mit den Pfeiltasten-Schaltflächen. Füge Bausteine im Formular hinzu oder editiere die `objects`-Liste im Szenen-Code (JSON). **Start** spielt die Simulation ab. Über den Zeitregler steuerst du einzelne Zustände an. Der CSV-Export enthält die vollständige Messreihe.

- **Physik** verwendet [Matter.js](https://brm.io/matter-js/docs/) für bewegliche Bälle, Klötze, Rampen und Fäden.
- **Astronomie** verwendet [Astronomy Engine](https://github.com/cosinekitty/astronomy) für heliozentrische Planetenpositionen. Die Umlaufbahnen sind auf die Ekliptik projiziert.
- **Biologie und Chemie** verwenden ODEX für ein Lotka–Volterra-Modell und gekoppelte Umwandlungen erster Ordnung.

Die Schaltfläche **Freier JavaScript-Editor** öffnet die Vorlagen mit vollständig editierbarem Modellcode.

- Sechs Startpunkte stehen zur Verfügung: nichtlineares Pendel, Diffusion, Euler-Schrittweite, Monte-Carlo-Messunsicherheit, Kalibrierung mit eigenen CSV-Messdaten und ein offenes Modellgerüst.
- Der vollständige JavaScript-Code ist editierbar. **Rechnen** führt ihn in einem isolierten Browser-Worker aus. Formeln, Algorithmen und Einheiten lassen sich ändern. Die Berechnung braucht keinen Netzwerkzugriff.
- [ODEX](https://github.com/littleredcomputer/odex-js) steht als `ode.Solver` bereit, [Simple Statistics](https://simple-statistics.github.io/docs/) als `stats` und [seedrandom](https://github.com/davidbau/seedrandom) als `seedrandom(seed)`. Eingelesene Tabellen stehen über `csv.headers` und `csv.rows` bereit. Mit `chart`, `table` und `log` erzeugt der eigene Code Ausgaben.
- Merke einen Lauf, ändere eine Modellgröße und rechne erneut. Diagramme mit passenden Achsen und Titel werden überlagert, Tabellen bleiben separat sichtbar.
- Diagramm- und Tabellendaten lassen sich als CSV herunterladen. Das JSON-Laufprotokoll enthält den tatsächlich ausgeführten Code, Eingabedaten und Ergebnisse einschließlich eines gemerkten Vergleichslaufs. Es kann in den Projektdateien abgelegt werden. Entwürfe im Editor speichert der Browser je Benutzer und Vorlage auf dem Gerät.
