import { adminOnly, adminRequest } from "../lib/auth";
import { safety } from "../lib/vault";
import { getToolRow } from "../lib/tool-query";
import { Router, type IRouter } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import path from "path";
import fs from "fs";
import { eq } from "drizzle-orm";
import { db, sqlite, toolsTable } from "@workspace/db";
import { GetToolResponse } from "@workspace/api-zod";

// ── Image storage ──────────────────────────────────────────────────────────────
const dataDir = process.env.DB_DIR ?? path.join(process.cwd(), "data");
const imagesDir = path.join(dataDir, "images");
if (!fs.existsSync(imagesDir)) {
  fs.mkdirSync(imagesDir, { recursive: true });
}

const imageStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, imagesDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Only image files are allowed"));
  },
});

// ── Unique 5-digit tool number generator ──────────────────────────────────────
function generateNummer(reserved: Set<number>): number {
  for (let i = 0; i < 200; i++) {
    const n = Math.floor(Math.random() * 90000) + 10000;
    const existing = sqlite
      .prepare(
        `SELECT nummer FROM tools WHERE nummer = ? UNION ALL SELECT nummer FROM trash_numbers WHERE nummer = ?`,
      )
      .get(n, n);
    if (!existing && !reserved.has(n)) return n;
  }
  throw new Error("Konnte keine eindeutige Werkzeugnummer generieren");
}

// ── Excel import (temp memory storage) ────────────────────────────────────────
const xlsxUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

const router: IRouter = Router();

const boxUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024 } });
router.post("/boxes/:id/image", boxUpload.single("image"), (req, res) => {
  const photo = req.file?.buffer;
  if (!photo || photo[0] !== 0xff || photo[1] !== 0xd8 || photo[2] !== 0xff) {
    res.status(400).json({error: "Bitte ein JPEG-Bild wählen."});
    return;
  }
  const filename = randomUUID() + ".jpg";
  const destination = path.join(imagesDir, filename);
  const imageUrl = "/api/images/" + filename;
  fs.writeFileSync(destination, photo, {flag: "wx"});
  try {
    const result = sqlite.prepare("UPDATE boxes SET image_url=? WHERE id=?").run(imageUrl, Number(req.params.id));
    if (!result.changes) {
      fs.unlinkSync(destination);
      res.status(404).json({error: "Kiste nicht gefunden."});
      return;
    }
    res.json({imageUrl});
  } catch (error) {
    fs.unlinkSync(destination);
    throw error;
  }
});

// POST /tools/:id/image — upload or replace a tool's image
router.post(
  "/tools/:id/image",
  uploadImage.single("image"),
  async (req, res): Promise<void> => {
    const rawId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;
    const id = parseInt(rawId, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: "No image file provided" });
      return;
    }

    const imageUrl = `/api/images/${req.file.filename}`;

    const [tool] = await db
      .update(toolsTable)
      .set({ imageUrl })
      .where(eq(toolsTable.id, id))
      .returning();

    if (!tool) {
      fs.unlinkSync(req.file.path);
      res.status(404).json({ error: "Tool not found" });
      return;
    }

    res.json(GetToolResponse.parse(getToolRow(id)));
  },
);

// POST /import — import tools from Excel (.xlsx)
router.post(
  "/import",
  adminRequest,
  adminOnly,
  xlsxUpload.single("file"),
  safety(async (req, res): Promise<void> => {
    if (!req.file) {
      res.status(400).json({ error: "No file provided" });
      return;
    }

    let XLSX: typeof import("xlsx");
    try {
      XLSX = await import("xlsx");
    } catch {
      res.status(500).json({ error: "xlsx module not available" });
      return;
    }

    let rows: Record<string, unknown>[];
    try {
      const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
      const first = workbook.Sheets[workbook.SheetNames[0]];
      if (!first) throw new Error("empty");
      rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(first);
    } catch {
      res
        .status(400)
        .json({ error: "Die Excel-Datei konnte nicht gelesen werden." });
      return;
    }

    const clean = (value: unknown) => String(value ?? "").trim();
    const normalized = (value: unknown) =>
      clean(value).normalize("NFC").toLocaleLowerCase("de");
    const identity = (box: unknown, name: unknown, notes: unknown) =>
      JSON.stringify([normalized(box), normalized(name), normalized(notes)]);
    const entries = rows.map((row, index) => ({
      line: Number(row.__rowNum__ ?? index + 1) + 1,
      name: clean(row.Name ?? row.name ?? row.Werkzeug),
      box: clean(row.Kiste ?? row.Box ?? row.boxName ?? row.box),
      notes: clean(row.Notizen ?? row.notes ?? row.Notes),
      number: clean(row.Nummer ?? row.nummer),
    }));
    const valid = /^[1-9][0-9]{4}$/;
    // Never assign a generated number that a later row explicitly requests.
    const reserved = new Set(
      entries.filter((e) => valid.test(e.number)).map((e) => Number(e.number)),
    );
    const errors: string[] = [];
    let imported = 0;
    let duplicates = 0;
    sqlite.exec("BEGIN IMMEDIATE");
    try {
      const held = new Set(
        sqlite
          .prepare("SELECT nummer FROM trash_numbers")
          .all()
          .map((r) => Number(r.nummer)),
      );
      const byNumber = new Map<number, string>();
      const existing = new Set<string>();
      for (const row of sqlite
        .prepare(
          "SELECT b.name AS box, t.name, t.notes, t.nummer FROM tools t JOIN boxes b ON b.id=t.box_id",
        )
        .all()) {
        const key = identity(row.box, row.name, row.notes);
        byNumber.set(Number(row.nummer), key);
        existing.add(key);
      }
      const boxes = new Map<string, number>();
      for (const b of sqlite
        .prepare("SELECT id, name FROM boxes ORDER BY id")
        .all()) {
        const key = normalized(b.name);
        boxes.set(key, boxes.has(key) ? 0 : Number(b.id));
      }
      const addBox = sqlite.prepare(
        "INSERT INTO boxes (name, created_at) VALUES (?, ?)",
      );
      const addTool = sqlite.prepare(
        "INSERT INTO tools (name, box_id, notes, nummer, created_at) VALUES (?, ?, ?, ?, ?)",
      );
      for (const e of entries) {
        const issue = (text: string) =>
          errors.push("Zeile " + e.line + " · " + text);
        if (!e.name || !e.box) {
          issue("Name oder Kiste fehlt.");
          continue;
        }
        if (e.number && !valid.test(e.number)) {
          issue(
            "Die Nummer muss fünfstellig sein und darf nicht mit 0 beginnen.",
          );
          continue;
        }
        if (held.has(Number(e.number))) {
          issue("Nummer ist im Papierkorb reserviert.");
          continue;
        }
        const key = identity(e.box, e.name, e.notes);
        const assigned = byNumber.get(Number(e.number));
        if (e.number && assigned !== undefined && assigned !== key) {
          issue("Nummer " + e.number + " ist bereits anders belegt.");
          continue;
        }
        if (assigned !== undefined || (!e.number && existing.has(key))) {
          duplicates++;
          continue;
        }
        const label = normalized(e.box);
        let boxId = boxes.get(label);
        if (boxId === 0) {
          issue("Der Kistenname ist mehrdeutig.");
          continue;
        }
        const nummer = e.number ? Number(e.number) : generateNummer(reserved);
        const now = new Date().toISOString();
        if (boxId === undefined) {
          boxId = Number(addBox.run(e.box, now).lastInsertRowid);
          boxes.set(label, boxId);
        }
        addTool.run(e.name, boxId, e.notes || null, nummer, now);
        existing.add(key);
        byNumber.set(nummer, key);
        imported++;
      }
      sqlite.exec("COMMIT");
    } catch (error) {
      sqlite.exec("ROLLBACK");
      console.error("Excel-Import abgebrochen", error);
      res
        .status(500)
        .json({ error: "Import abgebrochen. Es wurde nichts übernommen." });
      return;
    }

    res.json({
      imported,
      skipped: duplicates + errors.length,
      duplicates,
      errors,
    });
  }),
);

export default router;
