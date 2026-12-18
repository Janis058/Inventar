import { Router, type IRouter } from "express";
import multer from "multer";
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
function generateNummer(): number {
  for (let i = 0; i < 200; i++) {
    const n = Math.floor(Math.random() * 90000) + 10000;
    const existing = sqlite.prepare(`SELECT id FROM tools WHERE nummer = ?`).get(n);
    if (!existing) return n;
  }
  throw new Error("Konnte keine eindeutige Werkzeugnummer generieren");
}

// ── Excel import (temp memory storage) ────────────────────────────────────────
const xlsxUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

const router: IRouter = Router();

// POST /tools/:id/image — upload or replace a tool's image
router.post(
  "/tools/:id/image",
  uploadImage.single("image"),
  async (req, res): Promise<void> => {
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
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

    const withBox = sqlite
      .prepare(
        `SELECT t.id, t.nummer, t.name, t.box_id AS boxId, b.name AS boxName,
                t.image_url AS imageUrl, t.notes, t.created_at AS createdAt
         FROM tools t
         LEFT JOIN boxes b ON t.box_id = b.id
         WHERE t.id = ?`,
      )
      .get(id) as {
      id: number;
      nummer: number;
      name: string;
      boxId: number;
      boxName: string | null;
      imageUrl: string | null;
      notes: string | null;
      createdAt: string;
    };

    res.json(GetToolResponse.parse(withBox));
  },
);

// POST /import — import tools from Excel (.xlsx)
router.post(
  "/import",
  xlsxUpload.single("file"),
  async (req, res): Promise<void> => {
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

    const workbook = XLSX.read(req.file.buffer, { type: "buffer" });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      res.status(400).json({ error: "Empty Excel file" });
      return;
    }

    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet);

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    for (const row of rows) {
      try {
        const name = String(
          row["Name"] ?? row["name"] ?? row["Werkzeug"] ?? "",
        ).trim();
        const boxLabel = String(
          row["Kiste"] ?? row["Box"] ?? row["boxName"] ?? row["box"] ?? "",
        ).trim();

        if (!name || !boxLabel) {
          skipped++;
          continue;
        }

        // Find or create the box
        let box = sqlite
          .prepare(`SELECT id, name FROM boxes WHERE name = ?`)
          .get(boxLabel) as { id: number; name: string } | undefined;

        if (!box) {
          const now = new Date().toISOString();
          const result = sqlite
            .prepare(
              `INSERT INTO boxes (name, created_at) VALUES (?, ?) RETURNING id, name`,
            )
            .get(boxLabel, now) as { id: number; name: string };
          box = result;
        }

        const notes = row["Notizen"] ?? row["notes"] ?? row["Notes"];
        const now = new Date().toISOString();

        // Use the Nummer from the Excel if present and not already taken, otherwise generate a new one
        const rawNummer = row["Nummer"] ?? row["nummer"];
        const parsedNummer = rawNummer != null ? parseInt(String(rawNummer), 10) : NaN;
        const nummerFromExcel = !isNaN(parsedNummer) && parsedNummer >= 10000 && parsedNummer <= 99999
          ? parsedNummer
          : null;
        const nummerTaken = nummerFromExcel != null
          ? !!sqlite.prepare(`SELECT id FROM tools WHERE nummer = ?`).get(nummerFromExcel)
          : true;
        const nummer = (!nummerTaken && nummerFromExcel != null) ? nummerFromExcel : generateNummer();

        sqlite
          .prepare(
            `INSERT INTO tools (name, box_id, notes, nummer, created_at) VALUES (?, ?, ?, ?, ?)`,
          )
          .run(name, box.id, notes != null ? String(notes) : null, nummer, now);

        imported++;
      } catch (err) {
        errors.push(
          `Row ${imported + skipped + errors.length + 1}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }

    res.json({ imported, skipped, errors });
  },
);

export default router;
