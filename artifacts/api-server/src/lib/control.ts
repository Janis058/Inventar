import { DatabaseSync } from "node:sqlite";
import { dbPath } from "@workspace/db";
import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";

export const root = dirname(dbPath);
export const vault = join(root, "backups");
mkdirSync(vault, { recursive: true, mode: 0o700 });
export const control = new DatabaseSync(join(root, "verwaltung.db"));
control.exec(`
CREATE TABLE IF NOT EXISTS admins(name TEXT PRIMARY KEY COLLATE NOCASE,salt TEXT NOT NULL,hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings_access(id INTEGER PRIMARY KEY CHECK(id=1), salt TEXT, hash TEXT, CHECK((hash IS NULL)=(salt IS NULL)));
CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY, retention INTEGER NOT NULL);
INSERT OR IGNORE INTO settings VALUES(1,8);
CREATE TABLE IF NOT EXISTS archives(id TEXT PRIMARY KEY,stamp INTEGER NOT NULL,kind TEXT NOT NULL,bytes INTEGER NOT NULL,digest TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,stamp INTEGER NOT NULL,level TEXT NOT NULL,message TEXT NOT NULL);
`);
export function logEvent(message: string, level: "info" | "error" = "info") {
  try {
    control
      .prepare("INSERT INTO events(stamp,level,message) VALUES(?,?,?)")
      .run(Date.now(), level, message);
    control.exec(
      "DELETE FROM events WHERE id <= (SELECT MAX(id)-200 FROM events)",
    );
  } catch {
    console.error("Protokoll konnte nicht geschrieben werden");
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
