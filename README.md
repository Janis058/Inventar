# Lagerinventar · Version 2.3.1

**Wo liegt die Zange und wer hat den Akkuschrauber?** Lagerinventar organisiert Werkzeuge in Kisten. Du findest ein Werkzeug über seinen Namen oder seine fünfstellige Nummer und siehst, wer es seit wann verwendet. Die App läuft im Browser. Dein Docker-Server speichert den Bestand in SQLite und die Fotos als Dateien.

[Installation](#installation) · [Bedienung](#bedienung) · [Sicherungen und Exporte](#sicherungen-und-exporte) · [Excel-Import](#excel-import) · [Bilder](#bilder) · [Fehlerhilfe](#fehlerhilfe)

> [!IMPORTANT]
> **Du hast bereits einen Bestand?** Lies zuerst die [Anleitung für Updates und Wiederherstellung](README_Docker.md). Ein neuer Projektordner kann auf ein leeres Datenverzeichnis zeigen. Prüfe den Speicherort, bevor du etwas importierst oder neu erfasst.

## Installation

Für eine neue Installation brauchst du Git, Docker und Docker Compose v2. Docker baut die Oberfläche und den Server aus dem Quellcode. Node.js und SQLite musst du dafür auf dem Host nicht separat installieren.

```sh
git clone https://github.com/Janis058/Inventar.git
cd Inventar
docker compose up -d --build
docker compose ps
```

Öffne auf dem Docker-Rechner **[http://localhost:3000](http://localhost:3000)**. Auf einem anderen Gerät im selben vertrauenswürdigen Netzwerk verwendest du `http://<Servername>:3000`. Ersetze `<Servername>` durch den Namen oder die IP-Adresse deines Docker-Rechners.

Eine neue Installation mit leerem Datenordner startet mit **0 Kisten und 0 Werkzeugen**.

> [!WARNING]
> Der Passwortschutz ist für die Einstellungen optional. Ohne Passwort können alle mit Zugriff auf die Website auch Sicherungen wiederherstellen und das Passwort ändern. Wer die App erreicht, kann weiterhin Bestände einsehen, bearbeiten, ausleihen und in den Papierkorb verschieben. Begrenze den Zugriff auf vertrauenswürdige Personen oder [auf den lokalen Rechner](README_Docker.md#netzwerkzugriff).

## Bedienung

### Die erste Kiste einrichten

1. **Einmal einrichten.** Beim allerersten Aufruf gibst du deinen Namen ein. Wähle ein Passwort für die Einstellungen oder ausdrücklich **Ohne Passwort fortfahren**. Erst nach dem Speichern öffnet sich das Inventar. Die Wahl gilt für die gesamte Installation und bleibt nach einem Neustart erhalten. Weitere Geräte öffnen direkt das Inventar. Sie fragen bei der ersten Ausleihe nach dem Namen, den der jeweilige Browser ein Jahr lang speichert.
2. **Kiste anlegen.** Wähle **Erste Kiste anlegen** oder **Neue Kiste**. Als Namen kannst du etwa „Elektrowerkzeuge“ und als Beschreibung „Regal 2, Fach oben“ eintragen. Eindeutige Kistennamen erleichtern den Excel-Import.
3. **Werkzeug hinzufügen.** Öffne die Kiste und tippe unten rechts auf **+**. Gib die Bezeichnung und optional eine Notiz ein. Beim Speichern erhält das Werkzeug automatisch eine eindeutige fünfstellige Nummer.
4. **Foto ergänzen.** Tippe auf die Kamera am Werkzeug. Ein vorhandenes Bild kannst du durch Antippen vergrößern. Über die Kamera lässt es sich ersetzen.

### Ein Werkzeug finden und ausleihen

Gib auf der Startseite einen Teil des Namens oder der Nummer ein. Für die Nummer `48216` reicht beispielsweise `482`. Die Suche zeigt bis zu 50 Treffer. Über den Pfeil neben einem Treffer öffnest du die richtige Kiste. Das Werkzeug wird kurz hervorgehoben.

| Was möchtest du tun? | So geht es |
| --- | --- |
| Werkzeug ausleihen | Tippe in der Suche oder in der Kiste auf den Blitz neben dem Werkzeug. |
| Ausleihe prüfen | Unter **In Gebrauch** auf der Startseite siehst du die ausgeliehenen Werkzeuge. Name und Zeitpunkt stehen auch in der Kiste und in der Suche. |
| Werkzeug zurückgeben | Tippe auf den aktiven Blitz. Das Werkzeug wird verfügbar und die aktuelle Zuordnung wird gelöscht. |
| Bezeichnung oder Notizen ändern | Öffne die Kiste und wähle den Stift am Werkzeug. |
| Werkzeug umräumen | Wähle **Verschieben** und dann die Zielkiste. Die Werkzeugnummer bleibt erhalten. |
| Kiste umbenennen | Wähle den Stift neben dem Kistennamen. |

Wenn zwei Personen dasselbe Werkzeug gleichzeitig ausleihen, übernimmt die App die erste erfolgreiche Anfrage. Das zweite Gerät erhält einen Hinweis und lädt den aktuellen Stand. Die App speichert die **aktuelle Ausleihe**. Einen Verlauf früherer Ausleihen gibt es in Version 2.2 noch nicht.

> [!CAUTION]
## Einstellungen

Öffne oben **Einstellungen** oder rufe `/einstellungen` auf. Falls der Passwortschutz aktiv ist, gib nur das Passwort ein. Ein Benutzername ist nicht erforderlich. Die Schaltfläche **Sperren** beendet die Freigabe auf diesem Gerät. Unter **Passwort** kannst du den Schutz später aktivieren, ändern oder nach Bestätigung entfernen. [Hinweise zur Ersteinrichtung in Docker](README_Docker.md#ersteinrichtung)

| Bereich | Was du dort tun kannst |
| --- | --- |
| Übersicht | Letzte und nächste Sicherung, Datenbankprüfung und Speicherbelegung prüfen. Ungenutzte Bilder bei Bedarf vor der nächsten automatischen Bereinigung archivieren. |
| Sicherungen | Sofort sichern, ZIP herunterladen, Wochenstände begrenzen oder den Bestand zurücksetzen. |
| Papierkorb | Werkzeuge und ganze Kisten mit Inhalt für **30 Tage** wiederherstellen. Nummern und zugeordnete Bilder bleiben reserviert. Wurde auch die Kiste entfernt, stelle sie zuerst wieder her. |
| Datenaustausch | Excel und Bilder-ZIP importieren oder exportieren. |
| Passwort | Das gemeinsame Passwort für die Einstellungen festlegen, ändern oder entfernen. |
| Updates | Neue Versionen auf GitHub prüfen, manuell installieren oder die automatische Installation um Mitternacht ein- und ausschalten. |
| Protokoll | Die letzten 80 Meldungen zu Versionswechseln, Sicherungen, Passwortänderungen, Wiederherstellungen und Fehlern prüfen. |

**Automatische Updates sind zunächst aus.** Für die Installation ist der [Update-Dienst auf dem Docker-Host](README_Docker.md#automatische-updates) erforderlich. Die lokale Windows-Vorschau prüft nur auf neue Versionen.

Bei einem Versionswechsel zeigt das Protokoll den Zeitpunkt des ersten erfolgreichen Starts mit der neuen Version sowie die bisherige und die neue Versionsnummer. Ein Neustart derselben Version erzeugt keinen weiteren Versionseintrag. Eine Neuinstallation erhält einen Eintrag zum ersten Start.

Die Wiederherstellungsfrist beginnt beim Löschen. Danach entfernt die nächste Wartung den Eintrag aus der Datenbank. Ältere Sicherungen können weiterhin Namen, Fotos und gelöschte Einträge enthalten.

### Automatische Bilderbereinigung

Ab Version 2.3.1 ist die automatische Bilderbereinigung immer aktiv. Unter **Einstellungen → Übersicht → Ungenutzte Bilder** kannst du mit **Archivieren** auch sofort ein Bilderarchiv erstellen.

Die Wartung prüft beim Start und danach stündlich, welche Bilder weder im Inventar noch im Papierkorb verwendet werden. Für die automatische und die manuelle Archivierung gilt ein Mindestalter von 30 Tagen seit der letzten Änderung der Datei. Wenn du heute ein älteres Foto ersetzt, kann es also bereits bei der nächsten Wartung archiviert werden.

Die Anwendung speichert die Bilder in einem eigenen ZIP-Archiv unter `data/backups/bilder-*.zip` und vergleicht den Inhalt mit den Originalen. Erst nach erfolgreicher Prüfung entfernt sie die Bilder aus `data/images`. Im Protokoll steht, wie viele Bilder archiviert wurden. Die Bilderarchive bleiben unabhängig von der Aufbewahrungsfrist für Wochensicherungen erhalten und belegen weiterhin Speicherplatz.

## Sicherungen und Exporte

Unter **Einstellungen → Sicherungen** legt **Jetzt sichern** einen neuen Stand an. Lade ihn über das Downloadsymbol herunter. Die beiden anderen Downloads findest du unter **Einstellungen → Datenaustausch**.

| Download | Inhalt | Wofür eignet er sich? |
| --- | --- | --- |
| **Sicherungen → ZIP herunterladen** | ZIP mit `lager.db` und allen zugeordneten Bildern. Enthält auch leere Kisten, Beschreibungen, Nummern, Notizen und laufende Ausleihen sowie den Papierkorb. | Bestand sichern, umziehen oder wiederherstellen |
| **Excel-Datei → Exportieren** | Eine Zeile pro Werkzeug mit Name, Kiste, Notizen und Nummer | Liste prüfen, ausdrucken oder neue Werkzeuge vorbereiten |
| **Bilder-ZIP → Exportieren** | Bilddateien mit der jeweiligen Werkzeugnummer als Dateinamen | Fotos gesammelt übertragen oder austauschen |

**Warum zwei ZIP-Dateien?** Die Sicherung bewahrt die Verknüpfungen zwischen Datenbank und Bilddateien. Das Bilder-ZIP ordnet Fotos anhand der Werkzeugnummer einem bereits vorhandenen Bestand zu. Auch Excel und Bilder-ZIP zusammen enthalten keine laufenden Ausleihen oder leeren Kisten.

Der Server sichert beim ersten Start und danach **alle sieben Tage**, auch ohne geöffneten Browser. Er holt verpasste Termine beim nächsten Start nach. Standardmäßig bleiben acht Wochenstände erhalten. Du kannst zwischen 1 und 52 wählen. Die neue Grenze gilt ab der nächsten Wochensicherung. Vor Importen, dem Löschen einer ganzen Kiste und der Wiederherstellung legt die App zusätzlich eine Sicherung an. Davon bleiben die letzten zehn erhalten. Manuelle Sicherungen werden dauerhaft gespeichert.

**Wiederherstellen** ersetzt den aktuellen Bestand einschließlich Ausleihen und Papierkorb. Prüfe den Zeitpunkt und bestätige mit dem angezeigten Wort. Die App prüft die gespeicherte ZIP vorab. Einstellungen und Passwortschutz bleiben erhalten. Für heruntergeladene ZIPs oder einen Serverwechsel nutze die [Anleitung zur Wiederherstellung](README_Docker.md#wiederherstellung).

**Wichtig** – Die Sicherungen liegen auf demselben Datenträger wie die Anwendung. Kopiere sie regelmäßig auf ein separates Gerät und schütze sie vor fremdem Zugriff. Für einen vollständigen Umzug einschließlich Einstellungen und Sicherungshistorie sichere den gesamten Datenordner bei gestoppter App.

## Excel-Import

Am einfachsten lädst du zuerst über **Einstellungen → Datenaustausch → Excel-Datei → Exportieren** eine Vorlage herunter. Die App liest das erste Tabellenblatt einer `.xlsx`- oder `.xls`-Datei. Die erste Zeile enthält die Spaltenüberschriften. Die Datei darf bis zu 50 MiB groß sein.

| Name | Kiste | Notizen | Nummer |
| --- | --- | --- | --- |
| Seitenschneider | Handwerkzeuge | 160 mm | 48216 |
| Seitenschneider | Handwerkzeuge | 160 mm | 48217 |
| Wasserwaage | Messgeräte | 60 cm | |

**Name** und **Kiste** sind Pflichtfelder. **Notizen** und **Nummer** sind optional. Im Beispiel bekommen die beiden baugleichen Seitenschneider eigene Nummern. Für die Wasserwaage vergibt die App automatisch eine freie Nummer. Fehlende Kisten legt sie beim Import neuer Werkzeuge an.

Wähle **Einstellungen → Datenaustausch → Excel-Datei → Importieren** und öffne die Datei. Das Ergebnis zeigt, wie viele Einträge hinzugefügt wurden, bereits vorhanden waren oder Fehler enthielten. Fehler erscheinen direkt unter dem Import.

| Inhalt der Zeile | Ergebnis |
| --- | --- |
| Freie Nummer von `10000` bis `99999` | Die App übernimmt die Nummer für ein neues Werkzeug. |
| Gleiche Nummer und gleiche Angaben | Das vorhandene Werkzeug bleibt unverändert. |
| Gleiche Nummer, aber andere Angaben | Die App meldet einen Konflikt und überspringt die Zeile. |
| Keine Nummer | Die App vergleicht Kiste, Name und Notizen. Stimmen alle drei überein, überspringt sie die Zeile. |
| Ungültige Nummer, fehlendes Pflichtfeld oder mehrdeutige Zielkiste | Die App meldet die Zeile zur Korrektur. Andere gültige Zeilen können bereits übernommen worden sein. |

Beim Vergleich ignoriert die App Groß- und Kleinschreibung sowie Leerzeichen am Anfang und Ende. **Änderungen an bestehenden Werkzeugen** nimmst du direkt in der App vor. Änderst du in einer Zeile ohne Nummer beispielsweise die Notiz, kann beim nächsten Import ein neuer Eintrag entstehen.

## Bilder

Für einzelne Fotos verwendest du die Kamera am Werkzeug. Die App verkleinert Fotos im Browser nach Möglichkeit auf maximal 1.024 Pixel an der längsten Seite. Der Server akzeptiert pro Einzelbild bis zu 10 MiB.

Für mehrere Fotos auf einmal eignet sich das Bilder-ZIP.

1. Prüfe die Werkzeugnummern im Excel-Export. Bei einer Übernahme in ein leeres Inventar importierst du zuerst die Werkzeuge mit ihren Nummern.
2. Benenne jede Bilddatei nach der passenden Nummer, etwa `48216.jpg` oder `48217.png`. Verwende pro Werkzeug ein Bild.
3. Packe die Bilder in ein ZIP und öffne **Einstellungen → Datenaustausch → Bilder-ZIP → Importieren**.

Das Bilder-ZIP darf bis zu 200 MiB groß sein. Unterstützt werden JPG, JPEG, PNG, WebP und GIF. Dateinamen ohne fünfstellige Nummer und Bilder zu unbekannten Nummern werden übersprungen. Ein passender Treffer ersetzt die bisherige Bildzuordnung. Sichere den Bestand vor einem größeren Austausch.

## Fehlerhilfe

| Beobachtung | Was du prüfen kannst |
| --- | --- |
| Die Seite öffnet sich nicht. | Prüfe im Projektordner mit `docker compose ps`, ob der Dienst läuft. Auf dem Handy verweist `localhost` auf das Handy selbst. Verwende dort die Adresse des Servers. |
| Der Bestand wirkt nach einem Update leer. | Stoppe die App und prüfe den [eingebundenen Datenordner](README_Docker.md#datenordner). Warte mit einem Import, bis klar ist, welche Datenbank geöffnet wurde. |
| Eine Suche liefert keinen Treffer. | Suche nach Name oder Nummer. Notizen und Kistennamen werden bei der Werkzeugsuche nicht durchsucht. |
| Ein zweites baugleiches Werkzeug fehlt nach dem Import. | Gib jedem Exemplar eine eigene freie Nummer und prüfe die Importhinweise. |
| Die Sicherung schlägt fehl. | Prüfe freien Speicherplatz, die zugeordneten Bilddateien und die [Containerprotokolle](README_Docker.md#betrieb). Behalte die letzte funktionierende Sicherung. |

## Entwicklung

Die Oberfläche verwendet React 19, Vite und Tailwind CSS. Die API läuft mit Node.js 24 und Express 5. SQLite speichert die Daten, Drizzle und direkte SQL-Abfragen greifen darauf zu.

| Bereich | Einstieg |
| --- | --- |
| Oberfläche | [Startseite und Kistenansicht](artifacts/lager/src/pages/) |
| API | [Routen für Werkzeuge, Kisten, Importe und Exporte](artifacts/api-server/src/routes/) |
| Datenhaltung | [Initialisierung und Migrationen](lib/db/src/index.ts) · [Sicherungslogik](artifacts/api-server/src/lib/backup.ts) |
| Betrieb | [Docker-Anleitung](README_Docker.md) · [Compose-Datei](docker-compose.yml) · [Dockerfile](Dockerfile) |
| Tests | [Integrationstest für Version 2.3.1](artifacts/api-server/test/inventar.mjs) |

Der Docker-Build führt den Integrationstest automatisch aus. Er verwendet ein temporäres Datenverzeichnis. Er prüft unter anderem gleichzeitige Ausleihen, Bild-Uploads, den Inhalt der Sicherungsdateien und wiederholte Excel-Importe. Nach Installation der Workspace-Abhängigkeiten und dem Bau der API kannst du ihn im Projektordner mit `node --test artifacts/api-server/test/inventar.mjs` ausführen.
