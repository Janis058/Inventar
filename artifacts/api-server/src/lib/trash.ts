import { sqlite } from "@workspace/db";
import { randomUUID } from "node:crypto";

export const DAY = 86400000;
export const lifetime = 30 * DAY;
type Box = {
  id: number;
  name: string;
  image_url?: string | null;
  description: string | null;
  created_at: string;
};
type Tool = {
  quantity?: number;
  id: number;
  name: string;
  box_id: number;
  nummer: number;
  notes: string | null;
  image_url: string | null;
  created_at: string;
  in_use: number;
  in_use_since: string | null;
  in_use_by: string | null;
};
type Saved = { box: Box; tools: Tool[] };

export function transaction<T>(operation: () => T): T {
  sqlite.exec("BEGIN IMMEDIATE");
  try {
    const result = operation();
    sqlite.exec("COMMIT");
    return result;
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw error;
  }
}

// A deleted box and its contents are a single undo operation. The number
// reservation also prevents the image importer from reusing an old number.
export function discard(kind: "box" | "tool", id: number) {
  return transaction(() => {
    const tools = sqlite
      .prepare(
        kind === "box"
          ? "SELECT * FROM tools WHERE box_id=?"
          : "SELECT * FROM tools WHERE id=?",
      )
      .all(id) as Tool[];
    if (kind === "tool" && !tools.length) return false;
    const box = sqlite
      .prepare("SELECT * FROM boxes WHERE id=?")
      .get(kind === "box" ? id : tools[0].box_id) as Box | undefined;
    if (!box) return false;
    const key = randomUUID();
    sqlite
      .prepare(
        "INSERT INTO trash(id,kind,label,deleted_at,payload) VALUES(?,?,?,?,?)",
      )
      .run(
        key,
        kind,
        kind === "box" ? box.name : tools[0].name,
        Date.now(),
        JSON.stringify({ box, tools }),
      );
    const reserve = sqlite.prepare(
      "INSERT INTO trash_numbers(nummer,entry) VALUES(?,?)",
    );
    for (const tool of tools) reserve.run(tool.nummer, key);
    sqlite
      .prepare(
        kind === "box"
          ? "DELETE FROM boxes WHERE id=?"
          : "DELETE FROM tools WHERE id=?",
      )
      .run(id);
    return true;
  });
}
export function expireTrash(now = Date.now()) {
  return sqlite
    .prepare("DELETE FROM trash WHERE deleted_at<=?")
    .run(now - lifetime).changes;
}
export function listTrash() {
  return sqlite
    .prepare(
      `SELECT id,kind,label,deleted_at AS deleted,deleted_at+? AS expires,
 json_extract(payload,'$.box.name') AS box,json_array_length(payload,'$.tools') AS size,
 json_extract(payload,'$.tools[0].nummer') AS number FROM trash WHERE deleted_at>? ORDER BY deleted_at DESC`,
    )
    .all(lifetime, Date.now() - lifetime);
}
export function undo(key: string) {
  return transaction(() => {
    const row = sqlite
      .prepare("SELECT * FROM trash WHERE id=? AND deleted_at>?")
      .get(key, Date.now() - lifetime);
    if (!row) return false;
    const { box, tools } = JSON.parse(String(row.payload)) as Saved;
    if (
      row.kind === "box" ||
      !sqlite.prepare("SELECT 1 FROM boxes WHERE id=?").get(box.id)
    ) {
      if (
        row.kind === "tool" &&
        sqlite
          .prepare(
            "SELECT 1 FROM trash WHERE kind='box' AND json_extract(payload,'$.box.id')=?",
          )
          .get(box.id)
      ) {
        throw new Error("PARENT_TRASHED");
      }
      sqlite
        .prepare(
          "INSERT INTO boxes(id,name,description,created_at,image_url) VALUES(?,?,?,?,?)",
        )
        .run(box.id, box.name, box.description, box.created_at, box.image_url ?? null);
    }
    const insert = sqlite.prepare(
      "INSERT INTO tools(id,name,box_id,nummer,notes,image_url,created_at,in_use,in_use_since,in_use_by,quantity) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    );
    for (const t of tools)
      insert.run(
        t.id,
        t.name,
        t.box_id,
        t.nummer,
        t.notes,
        t.image_url,
        t.created_at,
        t.in_use,
        t.in_use_since,
        t.in_use_by,
        t.quantity ?? 1,
      );
    sqlite.prepare("DELETE FROM trash WHERE id=?").run(key);
    return true;
  });
}
