import { backup, DatabaseSync } from "node:sqlite";
import { mkdtemp, lstat, rm } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { dbPath, sqlite } from "@workspace/db";
import type { RequestHandler } from "express";

export async function buildArchive(
  snapshot: string,
  zip: string,
  images: string[],
) {
  const { ZipArchive } = await import("archiver");
  const entries = [];
  for (const url of images) {
    const match = /^\/api\/images\/([a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?)$/.exec(
      url,
    );
    if (!match) throw new Error("Unbekannter Bildpfad");
    const name = "images/" + match[1];
    const source = join(dirname(dbPath), name);
    if (!(await lstat(source)).isFile()) throw new Error("Bild fehlt");
    entries.push({ source, name });
  }
  const archive = new ZipArchive({ zlib: { level: 5 } });
  archive.on("warning", (err) => archive.destroy(err));
  const done = pipeline(archive, createWriteStream(zip, { mode: 0o600 }));
  archive.file(snapshot, { name: "lager.db" });
  for (const { source, name } of entries) archive.file(source, { name });
  await Promise.all([done, archive.finalize()]);
}

// Read image references from the same snapshot that is being downloaded.
// Uploads always use fresh filenames so a later write cannot change an old image.
export const downloadBackup: RequestHandler = async (req, res) => {
  const full = req.query.format === "zip";
  const temp = await mkdtemp(join(tmpdir(), "inventar-"));
  try {
    const snapshot = join(temp, "lager.db");
    const zip = join(temp, "inventar.zip");
    const images = await snapshotOfInventory(snapshot);
    if (full) await buildArchive(snapshot, zip, images);
    if (res.destroyed) return;
    res.set("Cache-Control", "no-store");
    const name =
      "lager-" +
      new Date().toISOString().replace(/[:.]/g, "-") +
      (full ? ".zip" : ".db");
    await new Promise<void>((resolve, reject) => {
      res.download(full ? zip : snapshot, name, (error) =>
        error ? reject(error) : resolve(),
      );
    });
  } catch (error) {
    console.error("Sicherung fehlgeschlagen", error);
    if (!res.headersSent && !res.destroyed) {
      res.status(500).json({
        error:
          "Sicherung fehlgeschlagen. Bitte Datenbank und Bilddateien prüfen.",
      });
    } else if (!res.destroyed) res.destroy();
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  }
};

export async function snapshotOfInventory(snapshot: string) {
  await backup(sqlite, snapshot);
  const copy = new DatabaseSync(snapshot, { readOnly: true });
  try {
    const row = copy.prepare("PRAGMA quick_check").get();
    if (
      row?.quick_check !== "ok" ||
      copy.prepare("PRAGMA foreign_key_check").get()
    ) {
      throw new Error("Integritätsprüfung fehlgeschlagen");
    }
    copy.prepare("SELECT id FROM boxes LIMIT 1").get();
    return linkedImages(copy);
  } finally {
    copy.close();
  }
}
export function linkedImages(db: DatabaseSync) {
  const boxImages = db.prepare("PRAGMA table_info(boxes)").all().some(col => col.name === "image_url")
    ? "UNION SELECT image_url FROM boxes WHERE image_url IS NOT NULL" : "";
  return db
    .prepare(
      `SELECT image_url AS url FROM tools WHERE image_url IS NOT NULL
 ${boxImages}
 UNION SELECT json_extract(payload,'$.box.image_url') FROM trash WHERE json_extract(payload,'$.box.image_url') IS NOT NULL
 UNION SELECT json_extract(j.value,'$.image_url') AS url FROM trash, json_each(trash.payload,'$.tools') j WHERE json_extract(j.value,'$.image_url') IS NOT NULL`,
    )
    .all()
    .map((r) => String(r.url));
}
