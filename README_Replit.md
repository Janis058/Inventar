# Lagerinventar — Entwicklung auf Replit

Moderne Webanwendung zur Verwaltung eines Werkzeuglagers. Werkzeuge werden in
Kisten organisiert, mit Produktbild, Name und Notizen. Alle Daten werden lokal
in einer SQLite-Datei gespeichert — keine Cloud, keine externen Dienste.

## Features

- **Kistenübersicht** — alle Kisten als Kacheln auf der Startseite
- **Kistendetail** — vollständige Werkzeugsliste mit Bildern
- **Live-Suche** — sofortige Ergebnisse während der Eingabe
- **Werkzeugverwaltung** — hinzufügen, bearbeiten, verschieben, löschen
- **Bildupload** — Produktbilder lokal speichern (client-seitig auf max. 1024 px verkleinert)
- **In-Gebrauch-Markierung** — Werkzeuge als aktiv markieren, Übersicht auf der Startseite
- **Excel-Import** — `.xlsx`-Datei importieren (Spalten: `Name`, `Kiste`, `Notizen`)
- **Excel-Export** — Werkzeugliste als `.xlsx` herunterladen
- **Datensicherung** — Wöchentliche Sicherungen und manueller ZIP-Download in den Einstellungen

---

## Projektstruktur

Das Projekt ist ein **pnpm-Monorepo** mit mehreren Paketen:

```
/
├── artifacts/
│   ├── lager/          # Frontend — React 19 + Vite + Tailwind CSS
│   └── api-server/     # Backend  — Node.js 24 + Express 5
├── lib/
│   ├── db/             # Datenbankschema + Drizzle ORM (SQLite)
│   ├── api-zod/        # Zod-Schemas für alle API-Endpunkte
│   └── api-client-react/ # Generierte React Query Hooks
├── README.md
├── README_Docker.md
└── README_Replit.md    # diese Datei
```

### Frontend (`artifacts/lager`)

- **React 19** mit Vite als Build-Tool
- **Tailwind CSS** + shadcn/ui Komponenten
- **React Query** (TanStack Query) für Datenabruf und Caching
- **wouter** für Client-seitiges Routing
- Läuft auf dem Port aus der Umgebungsvariable `PORT`

### Backend (`artifacts/api-server`)

- **Express 5** REST-API
- **Drizzle ORM** mit `node:sqlite` (kein nativer Build, kein betriebssystemabhängiges Binary)
- Datenbankdatei: `artifacts/api-server/data/lager.db`
- Bilder liegen im Unterordner `images/` des Datenverzeichnisses
- Läuft auf Port `8080`

### Shared Libraries

| Paket | Zweck |
|---|---|
| `lib/db` | SQLite-Schema, Drizzle-Instanz, automatische Migrationen beim Start |
| `lib/api-zod` | Zod-Schemas für Request- und Response-Typen aller Endpunkte |
| `lib/api-client-react` | Typisierte React Query Hooks, generiert aus den Zod-Schemas |

---

## Entwicklung auf Replit starten

Replit startet beide Dienste automatisch über konfigurierte Workflows.
Beim ersten Öffnen des Projekts werden sie sofort gestartet.

### Workflows

| Workflow | Befehl | Beschreibung |
|---|---|---|
| `artifacts/api-server: API Server` | `pnpm --filter @workspace/api-server run dev` | Backend auf Port 8080 |
| `artifacts/lager: web` | `pnpm --filter @workspace/lager run dev` | Frontend (Vite Dev Server) |

Der Frontend-Dev-Server leitet API-Anfragen (`/api/*`) automatisch an das Backend weiter.

### Abhängigkeiten installieren

Normalerweise nicht nötig — Replit erledigt das beim Start. Bei Bedarf manuell:

```bash
pnpm install
```

### Einzelne Pakete bauen

```bash
# Nur das Backend bauen
pnpm --filter @workspace/api-server run build

# Nur das Frontend bauen
pnpm --filter @workspace/lager run build
```

---

## Datenbank

Die SQLite-Datenbank liegt unter `artifacts/api-server/data/lager.db`.

**Tabellen:**

| Tabelle | Beschreibung |
|---|---|
| `boxes` | Kisten (id, name, description, created_at) |
| `tools` | Werkzeuge (id, name, box_id, nummer, image_url, notes, in_use, in_use_by, in_use_since, created_at) |

**Automatische Migrationen:** Beim Start des API-Servers werden fehlende Spalten
automatisch per `ALTER TABLE` hinzugefügt. Drizzle-Kit oder manuelle SQL-Skripte
sind nicht erforderlich.

**Werkzeugnummer (`nummer`):** Jedes Werkzeug bekommt beim Erstellen eine eindeutige,
zufällige 5-stellige Nummer (10000–99999). Werkzeuge ohne Nummer (z. B. aus alten
Importen) erhalten beim nächsten Serverstart automatisch eine.

---

## API-Endpunkte

Alle Endpunkte sind unter `/api/` erreichbar.

| Methode | Pfad | Beschreibung |
|---|---|---|
| `GET` | `/api/boxes` | Alle Kisten abrufen |
| `POST` | `/api/boxes` | Neue Kiste erstellen |
| `GET` | `/api/boxes/:id` | Kiste mit Werkzeugen abrufen |
| `PATCH` | `/api/boxes/:id` | Kiste bearbeiten |
| `DELETE` | `/api/boxes/:id` | Kiste (inkl. aller Werkzeuge) löschen |
| `GET` | `/api/tools` | Werkzeuge abrufen (Filter: `boxId`, `inUse`) |
| `POST` | `/api/tools` | Neues Werkzeug erstellen |
| `PATCH` | `/api/tools/:id` | Werkzeug bearbeiten (Name, Notizen, Kiste, in_use) |
| `DELETE` | `/api/tools/:id` | Werkzeug löschen |
| `GET` | `/api/tools/search` | Volltextsuche (`?q=...`) |
| `POST` | `/api/tools/:id/image` | Bild hochladen |
| `POST` | `/api/import` | Excel-Datei importieren |
| `GET` | `/api/export` | Werkzeugliste als Excel herunterladen |
| `GET` | `/api/stats` | Statistiken (Anzahl Kisten, Werkzeuge, zuletzt hinzugefügt) |
| `GET` | `/api/healthz` | Health-Check |

---

## Excel-Import Format

Die Import-Funktion (erreichbar über den Menüpunkt **Einstellungen → Datenaustausch**) erwartet eine `.xlsx`-Datei mit folgenden Spalten:

| Spalte    | Pflicht | Beschreibung        |
|-----------|---------|---------------------|
| `Name`    | Ja      | Werkzeugname        |
| `Kiste`   | Ja      | Kistenname          |
| `Notizen` | Nein    | Zusätzliche Infos   |

Fehlende Kisten werden für neue Werkzeuge automatisch angelegt. Die Regeln für Duplikate und Nummern stehen in der [Projektübersicht](README.md).

---

## Umgebungsvariablen

In Replit werden Umgebungsvariablen über das Secrets-Panel verwaltet.

| Variable       | Standard | Beschreibung                            |
|----------------|----------|-----------------------------------------|
| `PORT`         | dynamisch | Vom Replit-System zugewiesen            |
| `DB_DIR`       | `data`   | Pfad zum Datenbankverzeichnis (relativ zum api-server) |
| `SESSION_SECRET` | —      | Geheimnis für Sessions (in Replit Secrets gesetzt) |
| `LOG_LEVEL`    | `info`   | Log-Level (trace/debug/info/warn/error) |

---

## Stack-Übersicht

| Bereich | Technologie |
|---|---|
| Frontend | React 19, Vite 7, Tailwind CSS 4, shadcn/ui |
| Backend | Node.js 24, Express 5 |
| Datenbank | SQLite via `node:sqlite` (built-in, kein nativer Build) |
| ORM | Drizzle ORM (sqlite-proxy Modus) |
| API-Typen | Zod + orval (generierte Hooks) |
| Datenabruf | TanStack Query (React Query) |
| Routing | wouter |
| Paketmanager | pnpm (Workspace / Monorepo) |
