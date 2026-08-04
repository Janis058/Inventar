import { Router, type IRouter } from "express";
import path from "path";
import fs from "fs";
import { sqlite } from "@workspace/db";

const router: IRouter = Router();

// GET /backup — download the raw SQLite database file
router.get("/backup", (_req, res): void => {
  const dataDir = process.env.DB_DIR ?? path.join(process.cwd(), "data");
  const dbPath = path.join(dataDir, "lager.db");

  if (!fs.existsSync(dbPath)) {
    res.status(404).json({ error: "Database file not found" });
    return;
  }

  const filename = `lager-backup-${new Date().toISOString().slice(0, 10)}.db`;
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Type", "application/octet-stream");
  res.sendFile(dbPath);
});

// GET /export — download all tools as Excel (.xlsx)
router.get("/export", async (_req, res): Promise<void> => {
  let XLSX: typeof import("xlsx");
  try {
    XLSX = await import("xlsx");
  } catch {
    res.status(500).json({ error: "xlsx module not available" });
    return;
  }

  const rows = sqlite
    .prepare(
      `SELECT t.name AS "Name", b.name AS "Kiste", t.notes AS "Notizen", t.nummer AS "Nummer"
       FROM tools t
       LEFT JOIN boxes b ON t.box_id = b.id
       ORDER BY b.name, t.name`,
    )
    .all() as { Name: string; Kiste: string | null; Notizen: string | null; Nummer: number }[];

  const ws = XLSX.utils.json_to_sheet(rows, { header: ["Name", "Kiste", "Notizen", "Nummer"] });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Werkzeuge");

  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  const filename = `lagerinventar-${new Date().toISOString().slice(0, 10)}.xlsx`;

  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.send(buf);
});

export default router;
