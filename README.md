# Lagerinventar · Version 2

Mit Lagerinventar lassen sich Werkzeuge in Kisten organisieren, per Name oder Nummer suchen und mit Bildern und Notizen ergänzen. Bei einer Ausleihe zeigt die App an, wer das Werkzeug seit wann verwendet.

## Start mit Docker Compose

Für eine neue Installation mit Docker Compose v2 im Projektordner ausführen.

```sh
docker compose up -d --build
```

Die App ist unter [http://localhost:3000](http://localhost:3000) erreichbar. Der eingegebene Name dient der Zuordnung von Ausleihen. Die App hat keine Zugriffskontrolle. Betreibe sie nur in einer vertrauenswürdigen Umgebung.

**Bei einem Update zuerst den bisherigen Datenordner prüfen und sichern.** Die [Docker-Anleitung](README_Docker.md) erklärt, wie du den vorhandenen Bestand beibehältst.

## Datenaustausch

Dreimal kurz auf „Lagerinventar“ klicken, um die Entwickler-Tools zu öffnen.

- Excel-Import und -Export verwenden die Spalten `Name`, `Kiste`, `Notizen` und `Nummer`. Beim Import sind Name und Kiste erforderlich. Der Import legt neue Einträge an. Für eine fehlende, ungültige oder bereits belegte Nummer vergibt die App eine neue fünfstellige Nummer.
- Bilder lassen sich als ZIP exportieren und über die Werkzeugnummer wieder zuordnen.
- Für eine vollständige Sicherung werden auch Ausleihstatus, Zeitstempel und Bilddateien benötigt. Dazu den gesamten Datenordner bei gestoppter App sichern.

## Entwicklung

Die Oberfläche verwendet React und Vite, die API Node.js 24 und Express. SQLite speichert den Bestand. Weitere Hinweise stehen in der [Entwicklungsanleitung](README_Replit.md).
