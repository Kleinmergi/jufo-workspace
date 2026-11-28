# JuFo-Update mit Lite und Full für den Raspberry Pi

Das kumulative Update enthält Lite und Full, die drei Klassenansichten, das Werkzeugdesign und den Hell-Dunkel-Schalter. Du kannst es über die erste Pi-Version oder über ein früheres JuFo-Update entpacken. Beim anschließenden Docker-Build wird der Workspace-Dienst neu erstellt und verwendet sein vorhandenes Datenvolume.

Kopiere die ZIP-Datei per SFTP nach `/home/mathi`. Führe die Zeilen einzeln in der SSH-Shell aus:

```sh
unzip -o ~/JuFo_Workspace_Lite_Update.zip -d ~
cd ~/jufo-workspace && docker compose -f compose.pi-test.yaml up -d --build --no-deps workspace
```

Öffne JuFo erneut. In der Kopfleiste wählst du **Lite** oder **Full**. Lite bietet Formulare für Aufgaben, Termine, Notizen und Messwerte sowie kompakte Listen. Bei einer bestehenden Messreihe kannst du eine Zeile anhängen oder eine der letzten 20 Messungen bearbeiten. Bei einer neuen Messreihe kannst du in Lite zwei Spalten mit Namen und Einheiten anlegen. Umfangreiche Tabellen, Diagramme, ältere Messungen und weitere Werkzeuge erreichst du in Full. Beide Ansichten verwenden dieselben Projektdaten und die im Projekt gewählte Klassenansicht. JuFo merkt sich den Modus und das Hell-Dunkel-Design im Browser.

In Full wählst du als Lehrkraft im Projekt unter **Klassenansicht** eine Vorlage und passt die sichtbaren Werkzeuge an. Mit **Schüleransicht testen** siehst du die eingeblendeten Projektbereiche aus Sicht der Lernenden.

Die lokal eingebundenen Fonts Kalam und IBM Plex Mono liegen mit ihren OFL-Lizenztexten in `public/fonts`.
