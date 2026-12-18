# Lagerinventar

Moderne Webanwendung zur Verwaltung eines Werkzeuglagers. Werkzeuge werden in
Kisten organisiert, mit Produktbild, Name und Notizen. Alle Daten werden lokal
in einer SQLite-Datei gespeichert — keine Cloud, keine externen Dienste.

## Features

- **Kistenübersicht** — alle Kisten als Kacheln auf der Startseite
- **Kistendetail** — vollständige Werkzeugsliste mit Bildern
- **Live-Suche** — sofortige Ergebnisse während der Eingabe
- **Werkzeugverwaltung** — hinzufügen, bearbeiten, verschieben, löschen
- **Bildupload** — Produktbilder lokal speichern
- **Excel-Import** — `.xlsx`-Datei importieren (Spalten: `Name`, `Kiste`, `Notizen`)
- **Datensicherung** — SQLite-Datei als Backup herunterladen

## Lokaler Start mit Docker

### Voraussetzungen

- [Docker](https://docs.docker.com/get-docker/) installiert
- [Docker Compose](https://docs.docker.com/compose/install/) v2+

### Start

```bash
# Repository klonen oder entpacken
git clone <github.com/Janis058/Inventar>
cd lagerinventar

# App starten (baut automatisch das Docker-Image)
docker compose up -d --build

# Logs anzeigen
docker compose logs -f

# App öffnen
open http://localhost:8080
```

### Stoppen

```bash
docker compose down
```

### Daten

Alle Daten (SQLite-Datenbank + Bilder) werden im Verzeichnis `./data/` gespeichert.
Dieses Verzeichnis wird als Docker-Volume eingebunden und überlebt Container-Neustarts.

### Backup

Unter **Einstellungen → Datenbank-Backup** kann die SQLite-Datei direkt heruntergeladen
werden. Alternativ:

```bash
# Backup manuell erstellen
cp ./data/lager.db ./lager-backup-$(date +%Y%m%d).db
```

## Konfiguration

Optionale Umgebungsvariablen (`.env`-Datei, Vorlage: `.env.example`):

| Variable    | Standard    | Beschreibung                          |
|-------------|-------------|---------------------------------------|
| `PORT`      | `8080`      | Port der Anwendung                    |
| `DB_DIR`    | `/app/data` | Pfad zum Datenbankverzeichnis         |
| `LOG_LEVEL` | `info`      | Log-Level (trace/debug/info/warn/error)|

## Excel-Import Format

Die Import-Funktion erwartet eine `.xlsx`-Datei mit folgenden Spalten:

| Spalte    | Pflicht | Beschreibung        |
|-----------|---------|---------------------|
| `Name`    | Ja      | Werkzeugname        |
| `Kiste`   | Ja      | Kistenname          |
| `Notizen` | Nein    | Zusätzliche Infos   |

Fehlende Kisten werden beim Import automatisch angelegt.

## Stack

- **Frontend**: React 19 + Vite + Tailwind CSS
- **Backend**: Node.js 24 + Express 5
- **Datenbank**: SQLite (node:sqlite, kein nativer Build nötig)
- **ORM**: Drizzle ORM
