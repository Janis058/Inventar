# Lagerinventar mit Docker betreiben

[Zurück zur Übersicht](README.md) · [Datenordner prüfen](#datenordner) · [Update](#update) · [Wiederherstellung](#wiederherstellung) · [Betrieb](#betrieb)

Die folgenden Beispiele verwenden die [mitgelieferte Compose-Datei](docker-compose.yml) und eine Bash-Shell auf dem Docker-Host. Führe die Befehle im Verzeichnis mit der aktiven `docker-compose.yml` aus. Bei einer angepassten Installation prüfst du die Namen und Pfade zuerst.

| Einstellung | Vorgabe | Bedeutung |
| --- | --- | --- |
| Dienst | `inventar2` | Name für Befehle wie `docker compose logs inventar2` |
| Container | `Inventar` | Name für Befehle wie `docker inspect Inventar` |
| Image | `inventar2:latest` | Wird aus dem lokalen Quellcode gebaut |
| Ports | `3000:8080` | Der Docker-Host nimmt Anfragen auf Port 3000 an und leitet sie an Port 8080 im Container weiter. |
| Daten | `./data:/app/data` | Der Ordner links liegt auf dem Host. Rechts steht der Pfad, den die App im Container sieht. |

## Netzwerkzugriff

Die Vorgabe `3000:8080` veröffentlicht die App auf den Netzwerkschnittstellen des Hosts. Die normale Inventarverwaltung ist für alle erreichbaren Geräte offen. Du kannst die Einstellungen mit einem gemeinsamen Passwort schützen. Soll sie nur auf dem Docker-Rechner erreichbar sein, ändere im Dienst `inventar2` den Abschnitt `ports` vor dem ersten Start wie folgt.

```yaml
ports:
  - "127.0.0.1:3000:8080"
```

Bei einem belegten Port kannst du die linke Portnummer ändern, etwa auf `127.0.0.1:3100:8080`. Die App erreichst du dann unter `http://127.0.0.1:3100`. Die mitgelieferte Compose-Datei setzt die Ports direkt. Eine Änderung von `PORT` in einer `.env`-Datei allein ändert die Zuordnung nicht. Siehe auch [Docker zur Portfreigabe](https://docs.docker.com/engine/network/port-publishing/).

## Ersteinrichtung

Beim ersten Besuch wählt die erste Person, die das Formular abschließt, den Passwortschutz für alle Geräte. Beschränke den Zugriff bis dahin auf vertrauenswürdige Geräte. Für die spätere Nutzung über das Netzwerk empfiehlt sich HTTPS. Bei einem HTTPS-Proxy leite den ursprünglichen Host-Header weiter und setze `SECURE_COOKIE=1`.

- Gib deinen Namen ein und wähle ein Passwort oder **Ohne Passwort fortfahren**. Ohne Passwort kann jeder mit Zugriff auf die Anwendung sämtliche Einstellungen ändern und Sicherungen wiederherstellen.
- Optional kannst du die erste Einrichtung mit `INVENTAR_SETUP_TOKEN` absichern. Erzeuge dafür vor dem Start einen zufälligen Schlüssel, beispielsweise mit `openssl rand -hex 32`, und trage ihn als Wert in die geschützte lokale `.env` neben der Compose-Datei ein. Nur dann erscheint ein zusätzliches Feld für den Schlüssel. Die Datei gehört nicht ins Repository.
- Das Inventar speichert die Wahl in `verwaltung.db`. Bewahre diese Datei im eingebundenen Datenordner auf. Weitere Geräte sehen die Ersteinrichtung nicht mehr. Nach acht Stunden oder einem Neustart müssen geschützte Einstellungen erneut entsperrt werden.
- Bereits eingerichtete Installationen der Vorschau akzeptieren die bisherigen Passwörter ohne Benutzernamen. Die erste Änderung unter **Einstellungen → Passwort** ersetzt alle alten Zugänge durch die neue gemeinsame Wahl.

## Datenordner

Der wichtigste Schritt vor einem Update ist die Prüfung des tatsächlichen Speicherorts. Ein Wechsel des Projektverzeichnisses kann dazu führen, dass `./data` auf einen anderen Ordner zeigt.

```sh
docker compose ps
docker inspect Inventar --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
```

Suche die Zeile mit dem Ziel `/app/data`. Links vom Pfeil steht der verwendete Host-Pfad. Notiere ihn für die spätere Kontrolle. Die [Docker-Dokumentation zu Bind-Mounts](https://docs.docker.com/engine/storage/bind-mounts/) erklärt diese Zuordnung.

```text
data/
├── lager.db          Kisten, Werkzeuge, Notizen und aktuelle Ausleihen
├── lager.db-wal      Änderungen, die noch in der Protokolldatei liegen können
├── lager.db-shm      Hilfsdatei für den gemeinsamen Zugriff
├── verwaltung.db     Passwortschutz, Einstellungen, Prüfsummen und Protokoll
├── backups/          Wochenstände, manuelle Sicherungen und Sicherheitskopien
└── images/           Hochgeladene Bilddateien
```

Die beiden Begleitdateien können fehlen. Wenn sie vorhanden sind, lass sie bei der Datenbank. Im [WAL-Modus von SQLite](https://www.sqlite.org/wal.html#the_wal_file) kann die Hauptdatei allein unvollständig sein.

> [!WARNING]
> Ist das Inventar nach einem Update plötzlich leer, stoppe die App mit `docker compose stop inventar2`. Vergleiche den eingebundenen Pfad mit dem zuvor notierten Pfad. Bewahre beide Verzeichnisse auf und kläre zuerst, wo der bisherige Bestand liegt.

## Update

### 1. Ausgangsstand festhalten

Notiere die Zahl der Kisten und Werkzeuge sowie einige bekannte Werkzeugnummern. Wähle nach Möglichkeit auch eine leere Kiste, ein Foto und eine laufende Ausleihe als Stichproben. Bewahre die bisherige Compose-Datei und das bisherige Image für den Rückweg auf.

Mit dem folgenden Befehl bekommt das tatsächlich laufende Image einen zusätzlichen lokalen Namen. Verwende für jedes Update einen neuen Namen.

```sh
stand=$(date +%Y%m%d-%H%M%S)
docker image tag "$(docker inspect Inventar --format '{{.Image}}')" "inventar2:vor-update-$stand" &&
  echo "inventar2:vor-update-$stand"
```

### 2. Bestand sichern

Version 2.2 erweitert die Inventardatenbank um Papierkorb und reservierte Nummern. Für einen Rückweg zur bisherigen Version brauchst du eine Kopie aus der Zeit vor dem ersten Start der neuen Version. Sichere deshalb den gesamten Datenordner bei gestoppter Anwendung.

Das Beispiel setzt voraus, dass der geprüfte Host-Pfad genau `./data` entspricht. Es erstellt eine private Kopie im übergeordneten Verzeichnis. Bei einer abweichenden Einbindung passe den Quellpfad an.

```sh
sicherung=$(mktemp -d ../inventar-sicherung-XXXXXXXX) &&
  test -f ./data/lager.db &&
  docker compose stop inventar2 &&
  cp -a ./data "$sicherung/data" &&
  cp -a ./docker-compose.yml "$sicherung/" &&
  test -s "$sicherung/data/lager.db" &&
  echo "Sicherung angelegt in $sicherung"
```

Wenn die Erfolgsmeldung fehlt, prüfe die Fehlermeldung und fahre erst nach einer erfolgreichen Sicherung fort. Kopiere die Sicherung zusätzlich auf ein separates Speichermedium. Behalte das Original unverändert und verwende für den [Testlauf](#testlauf) eine weitere Kopie.

### 3. Neue Version bereitstellen

**Wichtig bei älteren Installationen:** Wenn die App von einer ZIP-Datei, einem anderen Repository oder einem älteren Git-Verlauf stammt, vergleiche zuerst den Quellcode und die Compose-Datei. Ein frischer Klon in einem separaten Verzeichnis eignet sich zum Testen. Die Produktivdaten bleiben im bisherigen Verzeichnis.

Prüfe mit `git status --short` und `git branch --show-current`, ob deine Git-Kopie auf `master` steht und frei von lokalen Änderungen ist. Wenn der Verlauf zum Repository passt, kannst du den neuen Stand übernehmen.

```sh
git pull --ff-only origin master
```

Bei lokalen Änderungen oder einem abgelehnten Update behalte die bestehende Kopie. Verwende keinen erzwungenen Reset. Stelle vor dem Start sicher, dass der Dienst wieder den richtigen Datenordner einbindet und die gewünschte Portfreigabe verwendet.

```sh
docker compose config
docker compose build inventar2
```

Teste das neu gebaute Image zuerst mit der separaten Datenkopie. Prüfe anschließend vor dem Wechsel, ob seit der Sicherung noch Daten geändert wurden. Falls ja, stoppe die Anwendung und sichere den aktuellen Stand erneut.

### 4. Starten und vergleichen

```sh
docker compose up -d inventar2
docker compose ps
docker compose logs --tail 50 inventar2
docker inspect Inventar --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
```

Öffne die App und vergleiche die Stichproben aus Schritt 1. Gib den Bestand erst dann wieder für Änderungen frei. Bei Fehlern stoppe die neue Version. Verwende für den Rückweg das gesicherte Image mit einer frischen Kopie des dazugehörigen Datenstands und der bisherigen Compose-Konfiguration.

## Wiederherstellung

Für eine vorhandene Sicherung derselben Installation öffne **Einstellungen → Sicherungen**. Wähle den gewünschten Stand und bestätige die Wiederherstellung. Die App prüft die Prüfsumme und die Datenbank, sichert den aktuellen Bestand und übernimmt die Daten. Das Bilder-ZIP unter Datenaustausch eignet sich ausschließlich für Bilddateien mit Werkzeugnummern.

Verwende die folgenden Schritte bei einem Gerätewechsel, einer externen ZIP oder einem defekten Datenordner. Eine Inventar-ZIP enthält weder Passwortschutz noch Sicherungshistorie. Richte den [Passwortschutz](#ersteinrichtung) nach einer reinen ZIP-Wiederherstellung neu ein. Eine vollständige Ordnerkopie enthält auch die Einstellungen.

### Sicherung vorbereiten

1. Lege neben dem Projektverzeichnis einen **neuen, leeren** Ordner mit dem Namen `restore-test` an. Vom Projektverzeichnis aus erreichst du ihn unter `../restore-test`. Falls er bereits existiert, verwende für den neuen Versuch einen anderen Namen.
2. Entpacke die ZIP-Sicherung dort. Bei einer Ordnersicherung kopierst du stattdessen den **Inhalt** des gesicherten Datenordners hinein. Arbeite immer mit einer Kopie.
3. Prüfe die Struktur. Die Datei muss direkt unter `restore-test/lager.db` liegen. Bei einem Bestand mit Fotos liegen die Bilder unter `restore-test/images/`. Ein zusätzliches Unterverzeichnis wie `restore-test/data/lager.db` führt zum falschen Datenpfad.

Mische nie eine wiederhergestellte `lager.db` mit älteren `-wal`- oder `-shm`-Dateien aus einem anderen Stand. Übertrage weder Sicherungen noch Testdaten an Git.

### Testlauf

Dieses Beispiel verwendet das bereits gebaute Image `inventar2:latest`. Es startet einen eigenen Container auf dem Docker-Host unter [http://127.0.0.1:3100](http://127.0.0.1:3100). Der Port muss frei sein. Für einen entfernten Server brauchst du einen geeigneten Zugang zum lokalen Port des Servers.

```sh
test -s "$PWD/../restore-test/lager.db" &&
  docker run --rm -d --name inventar-restore-test \
    -p 127.0.0.1:3100:8080 \
    --mount "type=bind,src=$PWD/../restore-test,dst=/app/data" \
    inventar2:latest
```

Kontrolliere Kisten und Werkzeuganzahl, suche nach einer bekannten Nummer und öffne ein Foto. Falls vorhanden, vergleiche auch eine leere Kiste und eine aktive Ausleihe mit dem gesicherten Stand. Beende den Test danach.

```sh
docker stop inventar-restore-test
```

Durch die Option `--rm` wird der Testcontainer beim Stoppen entfernt. Der eingebundene Testordner bleibt erhalten.

### Geprüfte Sicherung übernehmen

1. Stoppe die produktive App und sichere den aktuellen Datenordner separat. Eine Wiederherstellung setzt den sichtbaren Bestand auf den Zeitpunkt der Sicherung zurück.
2. Entpacke die geprüfte Sicherung erneut in einen frischen Ordner. So übernimmst du keine Änderungen aus dem Testlauf.
3. Binde diesen Ordner in der Compose-Datei anstelle des alten Ordners unter `/app/data` ein. Lass den bisherigen Ordner für den Rückweg unverändert.
4. Starte die App mit `docker compose up -d inventar2`. Prüfe die Einbindung und den Bestand erneut.

## Betrieb

| Aufgabe | Befehl im Projektverzeichnis |
| --- | --- |
| Status ansehen | `docker compose ps` |
| Letzte 50 Protokollzeilen lesen | `docker compose logs --tail 50 inventar2` |
| Meldungen live verfolgen | `docker compose logs -f inventar2` |
| Vorübergehend stoppen | `docker compose stop inventar2` |
| Gestoppten Container wieder starten | `docker compose start inventar2` |

Der Docker-Healthcheck fragt `/api/healthz` ab. Ein erfolgreicher Aufruf zeigt, dass die API antwortet. Ob die richtige Datenbank und alle Bilder eingebunden sind, prüfst du in der App.
