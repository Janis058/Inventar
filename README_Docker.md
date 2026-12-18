# Lagerinventar mit Docker Compose

Die mitgelieferte Compose-Datei baut das Image `inventar2:latest`. Der Dienst `inventar2` verwendet den Container-Namen `Inventar` und veröffentlicht Port 8080 des Containers auf Port 3000 des Hosts.

## Datenordner

Compose bindet `./data` aus dem Projektverzeichnis unter `/app/data` ein. Dort liegen die Datenbank `lager.db`, eventuell vorhandene SQLite-Begleitdateien und die Werkzeugbilder im Ordner `images/`. Die Anwendung legt bei leerem Datenordner automatisch eine neue Datenbank an.

## Bestehende Installation aktualisieren

1. Prüfe vor dem Wechsel, welcher Ordner tatsächlich unter `/app/data` eingebunden ist. Bewahre das bisherige Image und die Compose-Datei für den Rückweg auf.
2. Stoppe die Anwendung und sichere den vollständigen Datenordner außerhalb des Projektverzeichnisses. Die einzelne Datenbankdatei kann im WAL-Modus unvollständig sein.
3. Prüfe die Wiederherstellung in einer separaten Umgebung mit einer Kopie der Sicherung. Vergleiche Kisten, Werkzeugnummern, Ausleihen und Bilder.
4. Verwende beim Update denselben Datenordner wie bisher. Bei einem neuen Projektpfad musst du die Einbindung entsprechend anpassen. Prüfe auch den Dienstnamen und die Portbelegung.
5. Baue die Anwendung und kontrolliere anschließend den Bestand, bevor Änderungen am Inventar erfolgen.

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail 50 inventar2
```

Die Anwendung ist unter [http://localhost:3000](http://localhost:3000) erreichbar. Falls der Bestand unerwartet leer ist, stoppe die App und prüfe die Einbindung, bevor du neue Daten anlegst oder importierst.
