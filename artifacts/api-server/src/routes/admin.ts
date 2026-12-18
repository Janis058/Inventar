import { updates } from "../lib/updates";
import { Router, type IRouter } from "express";
import { statSync, statfsSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { sqlite, dbPath } from "@workspace/db";
import { adminRequest, auth } from "../lib/auth";
import {
  APP_VERSION,
  Problem,
  control,
  retention,
  logEvent,
  root,
  vault,
} from "../lib/control";
import { listTrash, undo } from "../lib/trash";
import {
  protectedWrite,
  archives,
  nextWeekly,
  save,
  verified,
  restore,
  cleanImages,
  imageUsage,
} from "../lib/vault";
const admin: IRouter = Router();
admin.use(adminRequest, auth);
admin.use("/updates", updates);
admin.get("/overview", (_req, res) => {
  const checked =
    sqlite.prepare("PRAGMA quick_check(1)").get()?.quick_check === "ok" &&
    !sqlite.prepare("PRAGMA foreign_key_check").get();
  const db = [dbPath, dbPath + "-wal", dbPath + "-shm"].reduce(
    (n, p) => n + (existsSync(p) ? statSync(p).size : 0),
    0,
  );
  const images = imageUsage(),
    disk = statfsSync(root);
  const stored = readdirSync(vault, { withFileTypes: true })
    .filter((e) => e.isFile())
    .reduce((n, e) => n + statSync(join(vault, e.name)).size, 0);
  res.json({
    version: APP_VERSION,
    checked,
    db,
    images: images.bytes,
    unused: images.unused,
    stored,
    free: disk.bavail * disk.bsize,
    next: nextWeekly(),
    retention: retention(),
    archives: archives().map(({ id, stamp, bytes, kind }) => ({
      id,
      stamp,
      bytes,
      kind,
      available: existsSync(join(vault, id + ".zip")),
    })),
    trash: listTrash(),
    events: control
      .prepare("SELECT * FROM events ORDER BY id DESC LIMIT 80")
      .all(),
  });
});
admin.post("/retention", (req, res) => {
  const number = req.body?.weeks;
  if (!Number.isInteger(number) || number < 1 || number > 52)
    throw new Problem(400, "Bitte 1 bis 52 Wochen wählen.");
  control.prepare("UPDATE settings SET retention=? WHERE id=1").run(number);
  logEvent("Aufbewahrung auf " + number + " Wochen geändert");
  res.json({ ok: true });
});
admin.post(
  "/backups",
  protectedWrite(async (_req, res) => {
    res.json({ id: await save("manual") });
  }),
);
admin.get("/backups/:id", async (req, res) => {
  const path = await verified(String(req.params.id));
  res.download(path, "inventar-" + String(req.params.id) + ".zip");
});
admin.post(
  "/backups/:id/restore",
  protectedWrite(async (req, res) => {
    if (req.body?.confirm !== "WIEDERHERSTELLEN")
      throw new Problem(400, "Bestätigung fehlt.");
    await restore(String(req.params.id));
    res.json({ ok: true });
  }),
);
admin.post("/trash/:id/restore", (req, res) => {
  try {
    if (!undo(String(req.params.id)))
      throw new Problem(404, "Eintrag nicht mehr verfügbar.");
  } catch (e) {
    if (e instanceof Error && e.message === "PARENT_TRASHED")
      throw new Problem(
        409,
        "Bitte zuerst die zugehörige Kiste wiederherstellen.",
      );
    throw e;
  }
  logEvent("Papierkorbeintrag wiederhergestellt");
  res.json({ ok: true });
});
admin.post(
  "/cleanup",
  protectedWrite(async (req, res) => {
    if (req.body?.confirm !== true)
      throw new Problem(400, "Bestätigung fehlt.");
    await cleanImages();
    res.json({ ok: true });
  }),
);
export default admin;
