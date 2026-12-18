# Lagerinventar · Version 2.1

Mit Lagerinventar lassen sich Werkzeuge in Kisten organisieren, per Name oder Nummer suchen und mit Bildern und Notizen ergänzen. Bei einer Ausleihe zeigt die App an, wer das Werkzeug seit wann verwendet.

## Start mit Docker Compose

Für eine neue Installation mit Docker Compose v2 im Projektordner ausführen.

```sh
docker compose up -d --build
```

Die App ist unter [http://localhost:3000](http://localhost:3000) erreichbar. Der eingegebene Name dient der Zuordnung von Ausleihen. Die App hat keine Zugriffskontrolle. Betreibe sie nur in einer vertrauenswürdigen Umgebung.

**Bei einem Update zuerst den bisherigen Datenordner prüfen und sichern.** Die [Docker-Anleitung](README_Docker.md) erklärt, wie du den vorhandenen Bestand beibehältst.

## Datenaustausch

Über **Daten** oben rechts lassen sich Sicherungen erstellen und Werkzeuge und Bilder übertragen.

- Excel-Import und -Export verwenden die Spalten `Name`, `Kiste`, `Notizen` und `Nummer`. Beim Import sind Name und Kiste erforderlich. Der Import legt neue Einträge an. Bereits vergebene Nummern werden übersprungen. Bei abweichenden Angaben oder ungültigen Nummern zeigt die App die betroffenen Zeilen. Ohne Nummer vergleicht sie Kiste, Name und Notizen. Für mehrere identische Exemplare jeweils eine eigene fünfstellige Nummer angeben.
- Bilder lassen sich als ZIP exportieren und über die Werkzeugnummer wieder zuordnen.
- Unter **Sicherung herunterladen** erstellt die App ein ZIP mit einer geprüften SQLite-Kopie und allen zugeordneten Bildern. Die Namen der Ausleihenden sind enthalten. Die Datei vertraulich aufbewahren. Eine Sicherung zunächst in ein neues leeres Datenverzeichnis entpacken und getrennt testen. Die Bilder-Importfunktion ist für das separate Bilder-ZIP vorgesehen.

## Entwicklung

Die Oberfläche verwendet React und Vite, die API Node.js 24 und Express. SQLite speichert den Bestand. Weitere Hinweise stehen in der [Entwicklungsanleitung](README_Replit.md).
