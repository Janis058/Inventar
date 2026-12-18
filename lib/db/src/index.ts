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

// Migration: add nummer column if it doesn't exist yet
// Note: SQLite ALTER TABLE ADD COLUMN does NOT support inline UNIQUE — add index separately
try {
  sqlite.exec(`ALTER TABLE tools ADD COLUMN nummer INTEGER`);
} catch {
  // Column already exists — no action needed
}
try {
  sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_tools_nummer ON tools(nummer)`);
} catch {
  // Index already exists — no action needed
}

// Migration: add in_use column if it doesn't exist yet
try {
  sqlite.exec(`ALTER TABLE tools ADD COLUMN in_use INTEGER NOT NULL DEFAULT 0`);
} catch {
  // Column already exists — no action needed
}

// Migration: add in_use_by and in_use_since columns if they don't exist yet
try {
  sqlite.exec(`ALTER TABLE tools ADD COLUMN in_use_by TEXT`);
} catch {
  // Column already exists — no action needed
}
try {
  sqlite.exec(`ALTER TABLE tools ADD COLUMN in_use_since TEXT`);
} catch {
  // Column already exists — no action needed
}

// Assign random 5-digit numbers to any existing tools that don't have one
const toolsWithoutNummer = sqlite
  .prepare(`SELECT id FROM tools WHERE nummer IS NULL`)
  .all() as { id: number }[];

if (toolsWithoutNummer.length > 0) {
  const updateStmt = sqlite.prepare(`UPDATE tools SET nummer = ? WHERE id = ?`);
  const usedNumbers = new Set<number>(
    (sqlite.prepare(`SELECT nummer FROM tools WHERE nummer IS NOT NULL`).all() as { nummer: number }[])
      .map((r) => r.nummer),
  );

  for (const tool of toolsWithoutNummer) {
    let nummer: number;
    do {
      nummer = Math.floor(Math.random() * 90000) + 10000; // 10000–99999
    } while (usedNumbers.has(nummer));
    usedNumbers.add(nummer);
    updateStmt.run(nummer, tool.id);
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
    const rows = (stmt.all(...(params as Parameters<typeof stmt.all>)) as Record<string, unknown>[]).map(
      (row) => Object.values(row),
    );
    return { rows };
  },
  { schema },
);

export { sqlite };
export * from "./schema";
