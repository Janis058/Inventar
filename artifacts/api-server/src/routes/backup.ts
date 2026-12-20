import { adminOnly, adminRequest } from "../lib/auth";
import { safety } from "../lib/vault";
import { downloadBackup } from "../lib/backup";
import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { sqlite } from "@workspace/db";

const router: IRouter = Router();
const imageZipUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 200 * 1024 * 1024 },
});

router.get("/backup", adminRequest, adminOnly, downloadBackup);

// GET /export — download all tools as Excel (.xlsx)
router.get(
  "/export",
  adminRequest,
  adminOnly,
  async (_req, res): Promise<void> => {
    let XLSX: typeof import("xlsx");
    try {
      XLSX = await import("xlsx");
    } catch {
      res.status(500).json({ error: "xlsx module not available" });
      return;
    }

    const rows = sqlite
      .prepare(
        `SELECT t.name AS "Name", b.name AS "Kiste", t.notes AS "Notizen", t.nummer AS "Nummer", t.quantity AS "Stückzahl"
       FROM tools t
       LEFT JOIN boxes b ON t.box_id = b.id
       ORDER BY b.name, t.name`,
      )
      .all() as {
      Name: string;
      Kiste: string | null;
      Notizen: string | null;
      Nummer: number;
    }[];

    const ws = XLSX.utils.json_to_sheet(rows, {
      header: ["Name", "Kiste", "Notizen", "Nummer", "Stückzahl"],
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Werkzeuge");

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const filename = `lagerinventar-${new Date().toISOString().slice(0, 10)}.xlsx`;

    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.send(buf);
  },
);

// GET /images-export — download all product images as a ZIP named by tool number
router.get(
  "/images-export",
  adminRequest,
  adminOnly,
  async (_req, res): Promise<void> => {
    let archiver: typeof import("archiver");
    try {
      archiver = await import("archiver");
    } catch {
      res.status(500).json({ error: "ZIP module not available" });
      return;
    }

    const dataDir = process.env.DB_DIR ?? path.join(process.cwd(), "data");
    const imagesDir = path.join(dataDir, "images");
    const rows = sqlite
      .prepare(
        `SELECT nummer, image_url AS imageUrl FROM tools WHERE image_url IS NOT NULL`,
      )
      .all() as { nummer: number; imageUrl: string }[];

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="lagerbilder-${new Date().toISOString().slice(0, 10)}.zip"`,
    );
    res.setHeader("Content-Type", "application/zip");

    const archive = new archiver.ZipArchive({ zlib: { level: 9 } });
    archive.on("error", (error: Error) => res.destroy(error));
    archive.pipe(res);

    for (const row of rows) {
      const storedFilename = path.basename(row.imageUrl);
      const sourcePath = path.join(imagesDir, storedFilename);
      if (fs.existsSync(sourcePath)) {
        const extension = path.extname(storedFilename).toLowerCase() || ".jpg";
        archive.file(sourcePath, { name: `${row.nummer}${extension}` });
      }
    }

    await archive.finalize();
  },
);

// POST /images-import — restore product images from a ZIP named by tool number
router.post(
  "/images-import",
  adminRequest,
  adminOnly,
  imageZipUpload.single("file"),
  safety(async (req, res): Promise<void> => {
    if (!req.file) {
      res.status(400).json({ error: "No ZIP file provided" });
      return;
    }

    let unzipper: typeof import("unzipper");
    try {
      unzipper = await import("unzipper");
    } catch {
      res.status(500).json({ error: "ZIP module not available" });
      return;
    }

    const dataDir = process.env.DB_DIR ?? path.join(process.cwd(), "data");
    const imagesDir = path.join(dataDir, "images");
    fs.mkdirSync(imagesDir, { recursive: true });

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    try {
      const archive = await unzipper.Open.buffer(req.file.buffer);
      for (const entry of archive.files) {
        if (entry.type !== "File") continue;

        const filename = path.basename(entry.path);
        const match = /^(\d{5})\.(jpe?g|png|webp|gif)$/i.exec(filename);
        if (!match) {
          skipped++;
          continue;
        }

        const nummer = Number(match[1]);
        const tool = sqlite
          .prepare(
            `SELECT id, image_url AS imageUrl FROM tools WHERE nummer = ?`,
          )
          .get(nummer) as { id: number; imageUrl: string | null } | undefined;
        if (!tool) {
          skipped++;
          continue;
        }

        const imageBuffer = await entry.buffer();
        const targetFilename = randomUUID() + "." + match[2].toLowerCase();
        fs.writeFileSync(path.join(imagesDir, targetFilename), imageBuffer);
        sqlite
          .prepare(`UPDATE tools SET image_url = ? WHERE id = ?`)
          .run(`/api/images/${targetFilename}`, tool.id);
        imported++;
      }
    } catch {
      res.status(400).json({ error: "Ungültige ZIP-Datei" });
      return;
    }

    res.json({ imported, skipped, errors });
  }),
);

export default router;
