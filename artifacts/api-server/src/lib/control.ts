import { DatabaseSync } from "node:sqlite";
import { dbPath } from "@workspace/db";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

export const APP_VERSION = "2.4.1";
export const root = dirname(dbPath);
export const vault = join(root, "backups");
mkdirSync(vault, { recursive: true, mode: 0o700 });
export const control = new DatabaseSync(join(root, "verwaltung.db"));
control.exec(`
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS updates(
 id INTEGER PRIMARY KEY CHECK(id=1), enabled INTEGER NOT NULL DEFAULT 0,
 changed INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL DEFAULT 0,
 heartbeat INTEGER NOT NULL DEFAULT 0, mode TEXT NOT NULL DEFAULT '',
 checked INTEGER NOT NULL DEFAULT 0, available TEXT NOT NULL DEFAULT '', revision TEXT NOT NULL DEFAULT '',
 requested TEXT NOT NULL DEFAULT '', requested_at INTEGER NOT NULL DEFAULT 0,
 phase TEXT NOT NULL DEFAULT 'idle', message TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO updates(id) VALUES(1);
-- Version 2.2 introduced settings_access, before versions were stored explicitly.
-- Seed only existing installations, before creating that table on a fresh install.
CREATE TABLE IF NOT EXISTS app_version(id INTEGER PRIMARY KEY CHECK(id=1), version TEXT);
INSERT OR IGNORE INTO app_version(id,version)
  SELECT 1, CASE WHEN EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='settings_access')
  THEN '2.2' END;
CREATE TABLE IF NOT EXISTS admins(name TEXT PRIMARY KEY COLLATE NOCASE,salt TEXT NOT NULL,hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings_access(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT, hash TEXT, CHECK((hash IS NULL)=(salt IS NULL)));
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, retention INTEGER NOT NULL);
INSERT OR IGNORE INTO settings VALUES(1,8);
CREATE TABLE IF NOT EXISTS archives(id TEXT PRIMARY KEY,stamp INTEGER NOT NULL,kind TEXT NOT NULL,bytes INTEGER NOT NULL,digest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,stamp INTEGER NOT NULL,level TEXT NOT NULL,message TEXT NOT NULL);
`);
function writeEvent(message: string, level: "version" | "info" | "error") {
  control
    .prepare("INSERT INTO events(stamp,level,message) VALUES(?,?,?)")
    .run(Date.now(), level, message);
  control.exec(
    "DELETE FROM events WHERE id <= (SELECT MAX(id)-200 FROM events)",
  );
}
export function logEvent(message: string, level: "info" | "error" = "info") {
  try {
    writeEvent(message, level);
  } catch {
    console.error("Protokoll konnte nicht geschrieben werden");
  }
}

// Only a server that actually bound its port counts as a successful start.
// Commit both changes together so a restart cannot log the same update twice.
export function recordVersion() {
  control.exec("BEGIN IMMEDIATE");
  try {
    const previous = control
      .prepare("SELECT version FROM app_version WHERE id=1")
      .get()!.version;
    if (previous !== APP_VERSION) {
      writeEvent(
        previous
          ? "Versionswechsel von " + previous + " auf " + APP_VERSION
          : "Version " + APP_VERSION + " erstmals gestartet",
        "version",
      );
      control
        .prepare("UPDATE app_version SET version=? WHERE id=1")
        .run(APP_VERSION);
    }
    control.exec("COMMIT");
  } catch (error) {
    control.exec("ROLLBACK");
    throw error;
  }
}
export function retention() {
  return Number(
    control.prepare("SELECT retention FROM settings WHERE id=1").get()
      ?.retention,
  );
}
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
