import { sqlite } from "@workspace/db";
import { DatabaseSync } from "node:sqlite";
import { randomUUID, createHash } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  statSync,
  readdirSync,
} from "node:fs";
import { mkdtemp, rm, rename, unlink, lstat, link } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import { basename, join } from "node:path";
import { Open } from "unzipper";
import { buildArchive, linkedImages, snapshotOfInventory } from "./backup";
import { vault, root, control, retention, logEvent, Problem } from "./control";
import { DAY, transaction, expireTrash, lifetime } from "./trash";
import type { RequestHandler } from "express";

type Kind = "weekly" | "manual" | "safety";
export type Archive = {
  id: string;
  stamp: number;
  kind: Kind;
  bytes: number;
  digest: string;
};
export const archives = () =>
  control
    .prepare("SELECT * FROM archives ORDER BY stamp DESC")
    .all() as Archive[];
const file = (id: string) => join(vault, id + ".zip");
async function checksum(path: string) {
  const hash = createHash("sha256");
  for await (const buf of createReadStream(path)) hash.update(buf);
  return hash.digest("hex");
}
export async function verified(id: string) {
  const archive = archives().find((a) => a.id === id);
  if (!archive) throw new Problem(404, "Sicherung nicht gefunden.");
  if (!existsSync(file(id)) || (await checksum(file(id))) !== archive.digest)
    throw new Problem(409, "Sicherung fehlt oder Prüfsumme stimmt nicht.");
  return file(id);
}
export function nextWeekly() {
  const last = archives().find(
    (a) => a.kind === "weekly" && existsSync(file(a.id)),
  );
  return last ? last.stamp + 7 * DAY : 0;
}
async function prune(kind: Kind) {
  if (kind === "manual") return;
  const copies = archives().filter((a) => a.kind === kind);
  for (const old of copies.slice(kind === "weekly" ? retention() : 10)) {
    if (existsSync(file(old.id))) await unlink(file(old.id));
    control.prepare("DELETE FROM archives WHERE id=?").run(old.id);
  }
}
export async function save(kind: Kind) {
  const temp = await mkdtemp(join(vault, ".write-"));
  try {
    const snapshot = join(temp, "lager.db"),
      zip = join(temp, "copy.zip");
    const images = await snapshotOfInventory(snapshot);
    await buildArchive(snapshot, zip, images);
    const id = randomUUID(),
      stamp = Date.now(),
      bytes = (await lstat(zip)).size,
      digest = await checksum(zip);
    await rename(zip, file(id));
    control
      .prepare("INSERT INTO archives VALUES(?,?,?,?,?)")
      .run(id, stamp, kind, bytes, digest);
    logEvent(
      {
        weekly: "Wochensicherung erstellt",
        manual: "Manuelle Sicherung erstellt",
        safety: "Sicherung vor Änderung erstellt",
      }[kind],
    );
    await prune(kind).catch(() =>
      logEvent(
        "Aufbewahrung konnte nicht vollständig angewendet werden",
        "error",
      ),
    );
    return id;
  } catch (error) {
    logEvent(
      "Sicherung fehlgeschlagen. Speicherplatz und Bilddateien prüfen.",
      "error",
    );
    throw new Problem(
      503,
      "Keine Sicherung möglich. Bitte Speicherplatz und Bilddateien prüfen.",
    );
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}

// Restore only archives produced and fingerprinted by this installation.
// Keep current user accounts, settings, existing images and the sequence high-water marks.
export async function restore(id: string) {
  const path = await verified(id);
  const temp = await mkdtemp(join(vault, ".restore-"));
  try {
    const zip = await Open.file(path);
    const files = new Map(zip.files.map((entry) => [entry.path, entry]));
    const dbFile = files.get("lager.db");
    if (!dbFile) throw new Problem(409, "Datenbank fehlt in der Sicherung.");
    const snapshot = join(temp, "lager.db");
    await pipeline(
      dbFile.stream(),
      createWriteStream(snapshot, { flags: "wx" }),
    );
    const db = new DatabaseSync(snapshot, { readOnly: true });
    let images: string[];
    try {
      if (
        db.prepare("PRAGMA quick_check").get()?.quick_check !== "ok" ||
        db.prepare("PRAGMA foreign_key_check").get() ||
        db.prepare("PRAGMA user_version").get()?.user_version !== 1
      )
        throw new Problem(409, "Sicherung ist beschädigt oder inkompatibel.");
      images = linkedImages(db);
    } finally {
      db.close();
    }
    const copies = [];
    for (const url of images) {
      if (!/^\/api\/images\/[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9]+)?$/.test(url))
        throw new Problem(409, "Unerwarteter Bildpfad.");
      const key = url.slice(5),
        item = files.get(key);
      if (!item) throw new Problem(409, "Bild in der Sicherung fehlt.");
      const staged = join(temp, randomUUID()),
        dest = join(root, key);
      await pipeline(item.stream(), createWriteStream(staged, { flags: "wx" }));
      if (existsSync(dest)) {
        if (
          !(await lstat(dest)).isFile() ||
          (await checksum(dest)) !== (await checksum(staged))
        )
          throw new Problem(
            409,
            "Eine Bilddatei weicht ab. Bestand bleibt unverändert.",
          );
      } else copies.push({ staged, dest });
    }
    await save("safety");
    for (const { staged, dest } of copies) await link(staged, dest);
    sqlite.prepare("ATTACH DATABASE ? AS previous").run(snapshot);
    try {
      transaction(() => {
        for (const table of ["tools", "boxes", "trash_numbers", "trash"])
          sqlite.exec("DELETE FROM main." + table);
        for (const table of ["boxes", "tools", "trash", "trash_numbers"]) {
          const previousColumns = new Set(
            sqlite
              .prepare("PRAGMA previous.table_info(" + table + ")")
              .all()
              .map((col) => col.name),
          );
          const fields = sqlite
            .prepare("PRAGMA main.table_info(" + table + ")")
            .all()
            .filter(
              (col) =>
                previousColumns.has(col.name) ||
                !(
                  (table === "boxes" && col.name === "image_url") ||
                  (table === "tools" && col.name === "quantity")
                ),
            )
            .map((col) => '"' + String(col.name).replaceAll('"', '""') + '"')
            .join(",");
          sqlite.exec(
            "INSERT INTO main." +
              table +
              " (" +
              fields +
              ") SELECT " +
              fields +
              " FROM previous." +
              table,
          );
        }
        if (sqlite.prepare("PRAGMA main.foreign_key_check").get())
          throw new Error("Referenzfehler");
        expireTrash();
      });
    } finally {
      sqlite.exec("DETACH DATABASE previous");
    }
    logEvent("Inventar aus Sicherung wiederhergestellt");
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}

export function imageUsage() {
  const linked = new Set(linkedImages(sqlite));
  let bytes = 0,
    unused = 0;
  const eligible: string[] = [];
  const folder = join(root, "images");
  for (const f of readdirSync(folder, { withFileTypes: true })) {
    if (!f.isFile()) continue;
    const path = join(folder, f.name),
      stat = statSync(path);
    bytes += stat.size;
    if (
      !linked.has("/api/images/" + f.name) &&
      stat.mtimeMs <= Date.now() - lifetime &&
      /^[a-zA-Z0-9_-]+\.(png|webp|gif|jpe?g)$/i.test(f.name)
    ) {
      eligible.push(path);
      unused += stat.size;
    }
  }
  return { bytes, unused, eligible };
}
export async function cleanImages(automatic = false) {
  const { eligible } = imageUsage();
  if (!eligible.length) return;
  const temp = await mkdtemp(join(vault, ".bilder-"));
  try {
    const { ZipArchive } = await import("archiver");
    const name = join(temp, "bilder.zip");
    const archive = new ZipArchive({ zlib: { level: 1 } });
    archive.on("warning", (err) => archive.destroy(err));
    const done = pipeline(
      archive,
      createWriteStream(name, { flags: "wx", mode: 0o600 }),
    );
    for (const path of eligible) archive.file(path, { name: basename(path) });
    await Promise.all([done, archive.finalize()]);
    const zip = await Open.file(name);
    // Verify every archived file before removing any originals.
    const entries = new Map(zip.files.map((entry) => [entry.path, entry]));
    if (entries.size !== eligible.length)
      throw new Error("Bildsicherung ist unvollständig");
    for (const path of eligible) {
      const entry = entries.get(basename(path));
      if (!entry || entry.type !== "File")
        throw new Error("Bild fehlt im Archiv");
      const hash = createHash("sha256");
      await pipeline(entry.stream(), hash);
      if (hash.digest("hex") !== (await checksum(path)))
        throw new Error("Bildsicherung stimmt nicht mit dem Original überein");
    }
    await rename(name, join(vault, "bilder-" + randomUUID() + ".zip"));
    for (const path of eligible) await unlink(path);
    const count = eligible.length;
    logEvent(
      `${count} ${count === 1 ? "ungenutztes Bild" : "ungenutzte Bilder"} ${automatic ? "automatisch" : "manuell"} archiviert`,
    );
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}

// Hold an exclusive window for destructive bulk operations; normal loans
// can still run concurrently with each other. Reject new writes during a restore.
const installing = () =>
  control.prepare("SELECT phase FROM updates WHERE id=1").get()?.phase ===
  "install";
let exclusive = false,
  writers = 0;
let scheduled: Promise<void> | undefined;
export const updateReady = () =>
  installing() && !exclusive && !scheduled && writers === 0;
export const writeGuard: RequestHandler = async (req, res, next) => {
  if (["HEAD", "GET", "OPTIONS"].includes(req.method)) return next();
  if (scheduled) await scheduled;
  if (installing())
    throw new Problem(409, "Das Inventar wird aktualisiert. Bitte warte kurz.");
  if (res.destroyed) return;
  const bulk =
    /^\/(?:admin(?:\/|$)|images-import\/?$|import\/?$|boxes\/[^/]+\/?$)/i.test(
      req.path,
    ) &&
    (req.method === "DELETE" || req.method === "POST");
  if (exclusive || (bulk && writers))
    throw new Problem(409, "Speichervorgang läuft. Bitte kurz warten.");
  if (bulk) exclusive = true;
  writers++;
  let released = false;
  const end = () => {
    if (released || res.locals.running) return;
    released = true;
    writers--;
    if (bulk) exclusive = false;
  };
  res.locals.release = end;
  res.once("finish", end);
  res.once("close", end);
  next();
};
// Keep the lock until pending database and filesystem operations have finished,
// even if the browser disconnects before the response is sent.
export const protectedWrite =
  (handler: RequestHandler): RequestHandler =>
  async (req, res, next) => {
    if (res.destroyed) return;
    res.locals.running = true;
    try {
      await handler(req, res, next);
    } finally {
      res.locals.running = false;
      res.locals.release();
    }
  };
export const safety = (handler: RequestHandler) =>
  protectedWrite(async (req, res, next) => {
    await save("safety");
    if (!res.destroyed) await handler(req, res, next);
  });
export function maintain() {
  if (!scheduled)
    scheduled = runMaintenance().finally(() => {
      scheduled = undefined;
    });
  return scheduled;
}
async function runMaintenance() {
  if (exclusive || writers || installing()) return;
  exclusive = true;
  try {
    const n = expireTrash();
    if (n) logEvent("Abgelaufene Papierkorbeinträge entfernt");
    if (Date.now() >= nextWeekly()) await save("weekly");
    if (!installing()) {
      try {
        await cleanImages(true);
      } catch {
        logEvent(
          "Automatische Bilderbereinigung fehlgeschlagen. Nächster Versuch bei der nächsten Wartung.",
          "error",
        );
      }
    }
  } catch {
    logEvent("Wartung fehlgeschlagen. Neuer Versuch in einer Stunde.", "error");
  } finally {
    exclusive = false;
  }
}
