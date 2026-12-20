import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import path from "path";
import fs from "fs";
import * as schema from "./schema";

// Store the database file in a persistent data directory
const dataDir = process.env.DB_DIR ?? path.join(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const dbPath = path.join(dataDir, "lager.db");

const sqlite = new DatabaseSync(dbPath);

const version = Number(
  sqlite.prepare("PRAGMA user_version").get()?.user_version,
);
if (version > 1)
  throw new Error("Die Datenbank benötigt eine neuere App-Version.");

// Enable WAL mode and foreign keys for better performance
sqlite.exec("PRAGMA journal_mode = WAL");
sqlite.exec("PRAGMA foreign_keys = ON");

// Auto-create tables on first run (no drizzle-kit needed)
sqlite.exec(`
  CREATE TABLE IF NOT EXISTS boxes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tools (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    box_id INTEGER NOT NULL REFERENCES boxes(id) ON DELETE CASCADE,
    image_url TEXT,
    notes TEXT,
    created_at TEXT NOT NULL
  );
`);

// Do not silently swallow migration failures. The original schema has
// user_version 0 and may already contain some of these columns.
if (
  !sqlite
    .prepare("PRAGMA table_info(boxes)")
    .all()
    .some((col) => col.name === "image_url")
) {
  sqlite.exec("ALTER TABLE boxes ADD COLUMN image_url TEXT");
}
const columns = new Set(
  sqlite
    .prepare("PRAGMA table_info(tools)")
    .all()
    .map((row) => row.name),
);
for (const [name, definition] of [
  ["quantity", "INTEGER NOT NULL DEFAULT 1 CHECK(quantity >= 1 AND quantity <= 2147483647)"],
  ["nummer", "INTEGER"],
  ["in_use", "INTEGER NOT NULL DEFAULT 0"],
  ["in_use_by", "TEXT"],
  ["in_use_since", "TEXT"],
]) {
  if (!columns.has(name))
    sqlite.exec("ALTER TABLE tools ADD COLUMN " + name + " " + definition);
}
sqlite.exec(
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_tools_nummer ON tools(nummer)",
);

sqlite.exec("CREATE INDEX IF NOT EXISTS idx_tools_box_id ON tools(box_id)");

// Assign random 5-digit numbers to any existing tools that don't have one
const toolsWithoutNummer = sqlite
  .prepare(`SELECT id FROM tools WHERE nummer IS NULL`)
  .all() as { id: number }[];

if (toolsWithoutNummer.length > 0) {
  const updateStmt = sqlite.prepare(`UPDATE tools SET nummer = ? WHERE id = ?`);
  const usedNumbers = new Set<number>(
    (
      sqlite
        .prepare(`SELECT nummer FROM tools WHERE nummer IS NOT NULL`)
        .all() as { nummer: number }[]
    ).map((r) => r.nummer),
  );

  if (usedNumbers.size + toolsWithoutNummer.length > 90000)
    throw new Error("Keine freien Werkzeugnummern");
  for (const tool of toolsWithoutNummer) {
    let nummer: number;
    do {
      nummer = Math.floor(Math.random() * 90000) + 10000; // 10000–99999
    } while (usedNumbers.has(nummer));
    usedNumbers.add(nummer);
    updateStmt.run(nummer, tool.id);
  }
}

// Versioned, additive migration. Existing IDs and image paths are preserved.
if (version === 0) {
  sqlite.exec("BEGIN IMMEDIATE");
  try {
    sqlite.exec(`
      CREATE TABLE trash (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('tool','box')),
        label TEXT NOT NULL, deleted_at INTEGER NOT NULL, payload TEXT NOT NULL CHECK(json_valid(payload))
      );
      CREATE TABLE trash_numbers (
        nummer INTEGER PRIMARY KEY, entry TEXT NOT NULL REFERENCES trash(id) ON DELETE CASCADE
      );
      CREATE INDEX trash_expiry ON trash(deleted_at);
      PRAGMA user_version = 1;
      COMMIT;
    `);
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw error;
  }
}

/**
 * Drizzle sqlite-proxy wrapping node:sqlite (Node 24 built-in).
 * No native binary compilation required.
 */
export const db = drizzle(
  async (sql: string, params: unknown[], method: string) => {
    const stmt = sqlite.prepare(sql);
    if (method === "run") {
      stmt.run(...(params as Parameters<typeof stmt.run>));
      return { rows: [] };
    }
    const rows = (
      stmt.all(...(params as Parameters<typeof stmt.all>)) as Record<
        string,
        unknown
      >[]
    ).map((row) => Object.values(row));
    return { rows };
  },
  { schema },
);

export { sqlite };
export * from "./schema";
