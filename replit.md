# Lagerinventar

Moderne Webanwendung zur Verwaltung eines Werkzeuglagers. Werkzeuge werden in Kisten organisiert, mit Produktbild, Name und Notizen. Alle Daten werden lokal in einer SQLite-Datei gespeichert — keine Cloud, keine externen Dienste.

## Features

- **Kistenübersicht** — alle Kisten als Kacheln auf der Startseite
- **Kistendetail** — vollständige Werkzeugsliste mit Bildern
- **Live-Suche** — sofortige Ergebnisse während der Eingabe
- **Werkzeugverwaltung** — hinzufügen, bearbeiten, verschieben, löschen
- **Bildupload** — Produktbilder lokal speichern
- **Excel-Import** — `.xlsx`-Datei importieren (Spalten: `Name`, `Kiste`, `Notizen`)
- **Datensicherung** — SQLite-Datei als Backup herunterladen

## Stack

- **Frontend**: React 19 + Vite + Tailwind CSS (`artifacts/lager`)
- **Backend**: Node.js + Express 5 (`artifacts/api-server`)
- **Datenbank**: SQLite via `node:sqlite` + Drizzle ORM (`lib/db`)
- **Shared libs**: `lib/api-zod`, `lib/api-client-react`, `lib/api-spec`

## Running on Replit

Both services start automatically via configured workflows:

- **Frontend** (`artifacts/lager: web`): `pnpm --filter @workspace/lager run dev`
- **API Server** (`artifacts/api-server: API Server`): `pnpm --filter @workspace/api-server run dev`

## Environment Variables

| Variable    | Default               | Description                             |
|-------------|-----------------------|-----------------------------------------|
| `DB_DIR`    | `artifacts/api-server/data` | Path to SQLite database + images  |
| `LOG_LEVEL` | `info`                | Log level (trace/debug/info/warn/error) |

The `PORT` and `BASE_PATH` variables are managed automatically by the Replit artifact system.

## Data

SQLite database and uploaded images live in `artifacts/api-server/data/`. This directory persists across restarts.

## Excel-Import Format

| Column    | Required | Description       |
|-----------|----------|-------------------|
| `Name`    | Yes      | Tool name         |
| `Kiste`   | Yes      | Box/crate name    |
| `Notizen` | No       | Additional notes  |

Missing boxes are created automatically on import.

## User preferences

- Keep the existing project structure and German-language UI.
