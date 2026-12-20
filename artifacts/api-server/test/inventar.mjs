// Build the API first, then run node --test test/inventar.mjs from artifacts/api-server.
import { randomBytes } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "node:http";
import { once } from "node:events";
import unzipper from "unzipper";
import XLSX from "xlsx";

async function start(t, dir) {
  Object.assign(process.env, {
    DB_DIR: dir,
    INVENTAR_SETUP_TOKEN: "",
    NODE_ENV: "production",
    PORT: "8080",
    LOG_LEVEL: "silent",
  });
  // The bundled server normally listens on the configured Docker port.
  // Keep this test isolated and let the OS assign a free loopback port.
  let server;
  const listen = Server.prototype.listen;
  Server.prototype.listen = function (_port, cb) {
    server = this;
    return listen.call(this, 0, "127.0.0.1", cb);
  };
  try {
    // A unique module URL reruns the bundled entry point, as on a restart.
    await import("../dist/index.mjs?start=" + randomBytes(8).toString("hex"));
  } finally {
    Server.prototype.listen = listen;
  }
  t.after(() => server.close());
  if (!server.listening) await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/";
  return url;
}

test("Version 2.3.1 – Ersteinrichtung, Ausleihe, Sicherung, Wiederherstellung und Import", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "inventar-test-"));
  const url = await start(t, dir);
  let cookie = "";
  async function request(path, method = "GET", body) {
    const form = body instanceof FormData;
    return fetch(url + path, {
      method,
      headers: {
        "X-Inventar": "admin",
        cookie,
        ...(form ? {} : { "Content-Type": "application/json" }),
      },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  }
  async function api(...args) {
    const res = await request(...args);
    assert.ok(res.ok, args[0] + " HTTP " + res.status);
    return res.headers.get("content-type")?.includes("json")
      ? res.json()
      : Buffer.from(await res.arrayBuffer());
  }
  function form(name, bytes, filename, type) {
    const data = new FormData();
    data.append(name, new Blob([bytes], { type }), filename);
    return data;
  }

  assert.equal((await request("admin/overview")).status, 401);
  assert.equal((await request("backup")).status, 401);
  assert.equal((await request("export")).status, 401);
  assert.equal((await request("admin/updates")).status, 401);
  assert.equal(
    (await request("admin/cleanup", "POST", { confirm: true })).status,
    401,
  );
  assert.equal(
    (await request("admin/updates/automatic", "POST", { enabled: true }))
      .status,
    401,
  );
  const credentials = {
    name: "test",
    password: randomBytes(26).toString("hex"),
  };
  assert.equal((await api("admin/session")).setup, true);
  assert.equal(
    (await request("admin/setup", "POST", { name: " ", withoutPassword: true }))
      .status,
    400,
  );
  assert.equal(
    (await request("admin/setup", "POST", { name: "Test", password: "" }))
      .status,
    400,
  );

  const setup = await request("admin/setup", "POST", credentials);
  assert.equal(setup.status, 200);
  const secondDevice = await api("admin/session");
  assert.equal(secondDevice.setup, false);
  assert.equal(secondDevice.protected, true);
  assert.equal(secondDevice.unlocked, false);
  assert.equal((await request("admin/overview")).status, 401);
  async function unlock(password) {
    const login = await request("admin/login", "POST", { password });
    assert.equal(login.status, 200);
    cookie = login.headers.get("set-cookie").split(";")[0];
  }
  assert.equal(
    (await request("admin/login", "POST", { password: "?" })).status,
    403,
  );
  await unlock(credentials.password);
  const updatePath = "admin/updates";
  assert.equal((await api(updatePath)).enabled, false);
  assert.equal(
    (await request(updatePath + "/automatic", "POST", { enabled: "0" })).status,
    400,
  );
  assert.equal(
    (await api(updatePath + "/automatic", "POST", { enabled: true })).enabled,
    true,
  );
  assert.equal((await api(updatePath)).enabled, true);
  assert.equal(
    (await api(updatePath + "/automatic", "POST", { enabled: false })).enabled,
    false,
  );
  assert.equal((await request(updatePath + "/check", "POST", {})).status, 409);
  assert.equal((await api("update-ready")).ready, false);
  const worker = new DatabaseSync(join(dir, "verwaltung.db"));
  worker
    .prepare(
      "UPDATE updates SET heartbeat=?,mode='docker',available='99.1',revision='test'",
    )
    .run(Date.now());
  assert.equal(
    (await request(updatePath + "/install", "POST", { revision: "stale" }))
      .status,
    409,
  );
  assert.equal(
    (await request(updatePath + "/install", "POST", { revision: "test" }))
      .status,
    202,
  );
  assert.equal((await request(updatePath + "/check", "POST", {})).status, 409);
  worker.exec("UPDATE updates SET requested='', phase='install'");
  assert.equal((await api("update-ready")).ready, true);
  assert.equal((await request("boxes", "POST", { name: "test" })).status, 409);
  worker.exec("UPDATE updates SET phase='idle',mode='preview'");
  assert.equal(
    (await request(updatePath + "/install", "POST", { revision: "test" }))
      .status,
    409,
  );
  assert.equal((await request(updatePath + "/check", "POST", {})).status, 202);
  worker.close();
  const firstOverview = await api("admin/overview");
  assert.deepEqual(
    firstOverview.events
      .filter((e) => e.level === "version")
      .map((e) => e.message),
    ["Version " + firstOverview.version + " erstmals gestartet"],
  );
  assert.equal((await request("admin/setup", "POST", credentials)).status, 409);
  assert.equal(
    (await api("admin/overview")).archives.filter((a) => a.kind === "weekly")
      .length,
    1,
  );
  const box = await api("boxes", "POST", { name: "K1", description: "Fach 4" });
  await api("boxes", "POST", { name: "Leer" });
  const tool = await api("tools", "POST", {
    name: "Zange",
    boxId: box.id,
    notes: "Test",
  });
  const key = "tools/" + tool.id;
  assert.equal(tool.quantity, 1);
  assert.equal((await api(key, "PATCH", {quantity: 10})).quantity, 10);
  for (const quantity of [0, -1, 1.5, "10", null, 2147483648]) {
    assert.equal((await request(key, "PATCH", {quantity})).status, 400);
    assert.equal((await request("tools", "POST", {name: "Ungültig", boxId: box.id, quantity})).status, 400);
  }
  const results = await Promise.all(
    ["A", "B"].map((inUseBy) =>
      request(key, "PATCH", { inUse: true, inUseBy }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const loan = await results.find((r) => r.ok).json();
  assert.ok(loan.inUseSince && loan.inUseBy);
  function check(row) {
    assert.equal(row.quantity, 10);
    assert.equal(row.inUse, true);
    assert.equal(row.inUseBy, loan.inUseBy);
    assert.equal(row.inUseSince, loan.inUseSince);
  }
  check(await api(key));
  check((await api("boxes/" + box.id)).tools[0]);
  check((await api("stats")).recentTools[0]);
  check((await api("tools/search?q=" + tool.nummer))[0]);
  check((await api("tools?inUse=true"))[0]);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  );
  const withImage = await api(
    key + "/image",
    "POST",
    form("image", png, "test.png", "image/png"),
  );
  check(withImage);
  assert.equal((await request("reset", "POST")).status, 404);
  check(await api(key));

  const exported = await api("export");
  const exportedWorkbook = XLSX.read(exported, {type:"buffer"});
  assert.equal(XLSX.utils.sheet_to_json(exportedWorkbook.Sheets[exportedWorkbook.SheetNames[0]])[0].Stückzahl, 10);
  const full = await unzipper.Open.buffer(await api("backup?format=zip"));
  const entry = (name) => full.files.find((f) => f.path === name).buffer();
  assert.deepEqual(await entry(withImage.imageUrl.slice(5)), png);
  for (const bytes of [await api("backup"), await entry("lager.db")]) {
    const dest = join(mkdtempSync(join(dir, "restore-")), "lager.db");
    writeFileSync(dest, bytes);
    const db = new DatabaseSync(dest, { readOnly: true });
    try {
      assert.equal(
        db.prepare("PRAGMA integrity_check").get().integrity_check,
        "ok",
      );
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM boxes").get().n, 2);
      const saved = db.prepare("SELECT * FROM tools").get();
      assert.equal(saved.nummer, tool.nummer);
      assert.equal(saved.image_url, withImage.imageUrl);
      assert.equal(saved.in_use_by, loan.inUseBy);
      assert.equal(saved.in_use_since, loan.inUseSince);
      assert.equal(saved.notes, "Test");
      assert.equal(saved.quantity, 10);
    } finally {
      db.close();
    }
  }
  const returned = await api(key, "PATCH", {
    inUse: false,
    expectedInUseSince: loan.inUseSince,
  });
  assert.equal(returned.inUseBy, null);
  assert.equal(returned.inUseSince, null);
  await api(key, "PATCH", { inUse: true, inUseBy: "C" });
  assert.equal(
    (
      await request(key, "PATCH", {
        inUse: false,
        expectedInUseSince: loan.inUseSince,
      })
    ).status,
    409,
  );
  const upload = (bytes) =>
    api(
      "import",
      "POST",
      form("file", bytes, "test.xlsx", "application/octet-stream"),
    );
  assert.equal((await upload(exported)).duplicates, 1);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet([
      { Name: "Andere Zange", Kiste: "Konflikt", Nummer: tool.nummer },
      { Name: "Bohrer", Kiste: "K2" },
      { Name: " bohrer ", Kiste: "k2" },
      { Name: "Fehler", Kiste: "K2", Nummer: "12345x" },
    ]),
    "Test",
  );
  const input = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
  const result = await upload(input);
  assert.deepEqual(
    [result.imported, result.duplicates, result.errors.length],
    [1, 1, 2],
  );
  assert.equal((await upload(input)).imported, 0);
  assert.equal((await api("stats")).totalBoxes, 3);
  assert.equal((await api("stats")).totalTools, 2);
  const admin = () => api("admin/overview");
  const post = (path, body = {}) => api("admin/" + path, "POST", body);
  const { id } = await post("backups");
  await api(key, "DELETE");
  assert.equal((await request(key)).status, 404);
  const trash = (await admin()).trash[0];
  assert.equal(trash.expires - trash.deleted, 30 * 86400000);
  assert.equal((await upload(exported)).imported, 0);
  await post("trash/" + trash.id + "/restore");
  assert.equal((await api(key)).imageUrl, withImage.imageUrl);
  assert.equal((await api(key)).quantity, 10);
  await api("boxes/" + box.id, "DELETE");
  const group = (await admin()).trash[0];
  assert.equal(group.kind, "box");
  assert.equal((await request(key)).status, 404);
  await post("trash/" + group.id + "/restore");
  assert.equal((await api(key)).inUseBy, "C");
  await api(key, "PATCH", { name: "Changed" });
  assert.equal(
    (await request("admin/backups/" + id + "/restore", "POST", {})).status,
    400,
  );
  await post("backups/" + id + "/restore", { confirm: "WIEDERHERSTELLEN" });
  assert.equal((await api(key)).name, tool.name);
  assert.equal((await api(key)).quantity, 10);
  assert.deepEqual(await api(withImage.imageUrl.slice(5)), png);
  await post("retention", { weeks: 4 });
  assert.equal((await admin()).retention, 4);
  assert.equal(
    (
      await request("admin/password", "POST", {
        current: "wrong",
        withoutPassword: true,
      })
    ).status,
    403,
  );
  await post("password", {
    current: credentials.password,
    withoutPassword: true,
  });
  cookie = "";
  assert.equal((await api("admin/session")).setup, false);
  assert.equal((await api("admin/session")).protected, false);
  assert.equal((await admin()).retention, 4);
  assert.equal((await request("admin/setup", "POST", credentials)).status, 409);
  const short = randomBytes(1).toString("hex")[0];
  await post("password", { password: short });
  assert.equal((await request("admin/overview")).status, 401);
  await unlock(short);
  const long = randomBytes(180).toString("hex");
  await post("password", { current: short, password: long });
  assert.equal((await request("admin/overview")).status, 401);
  await unlock(long);
  const expiredDb = new DatabaseSync(join(dir, "lager.db"));
  await api(key, "DELETE");
  const expired = (await admin()).trash[0];
  expiredDb
    .prepare("UPDATE trash SET deleted_at=? WHERE id=?")
    .run(Date.now() - 30 * 86400000, expired.id);
  expiredDb.close();
  assert.equal((await admin()).trash.length, 0);
  assert.equal(
    (await request("admin/trash/" + expired.id + "/restore", "POST", {}))
      .status,
    404,
  );
  await post("backups/" + id + "/restore", { confirm: "WIEDERHERSTELLEN" });
  writeFileSync(join(dir, "backups", id + ".zip"), "invalid");
  assert.equal(
    (
      await request("admin/backups/" + id + "/restore", "POST", {
        confirm: "WIEDERHERSTELLEN",
      })
    ).status,
    409,
  );
  assert.equal((await api(key)).name, tool.name);
  await post("logout");
  assert.equal((await request("admin/overview")).status, 401);
  assert.equal((await api(key)).inUseBy, "C");
});

test("Automatische Bilderbereinigung schützt aktive, junge und gelöschte Bilder", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "inventar-images-"));
  const images = (name) => join(dir, "images", name);
  const backups = join(dir, "backups");
  const archives = () =>
    readdirSync(backups).filter((n) => /^bilder-.*\.zip$/.test(n));
  let url = await start(t, dir);
  const post = (route, body) =>
    fetch(url + route, {
      method: "POST",
      headers: { "X-Inventar": "admin", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  const overview = async () => {
    const res = await fetch(url + "admin/overview", {
      headers: { "X-Inventar": "admin" },
    });
    assert.equal(res.status, 200);
    return res.json();
  };
  async function restart() {
    url = await start(t, dir);
    // Writes wait for startup maintenance. No confirmation means no manual cleanup.
    assert.equal((await post("admin/cleanup", {})).status, 400);
  }
  assert.ok(
    (await post("admin/setup", { name: "Test", withoutPassword: true })).ok,
  );
  const db = new DatabaseSync(join(dir, "lager.db"));
  t.after(() => db.close());
  const day = 86400000;
  function image(name, age) {
    writeFileSync(images(name), name);
    const stamp = new Date(Date.now() - age * day);
    utimesSync(images(name), stamp, stamp);
  }
  for (const name of [
    "active.jpg",
    "trash.png",
    "old.webp",
    "old.gif",
    "other.txt",
  ])
    image(name, 31);
  image("young.png", 29);
  db.exec(`
    INSERT INTO boxes(id,name,created_at) VALUES(1,'Box','2026-01-01');
    INSERT INTO tools(id,name,box_id,nummer,image_url,created_at) VALUES
    (1,'A',1,12345,'/api/images/active.jpg','2026-01-01'),
    (2,'B',1,12346,'/api/images/trash.png','2026-01-01');
  `);
  assert.ok((await fetch(url + "tools/2", { method: "DELETE" })).ok);
  assert.deepEqual(archives(), []);
  await restart();
  const status = await overview();
  assert.ok(
    status.events.some(
      (e) => e.message === "2 ungenutzte Bilder automatisch archiviert",
    ),
  );
  assert.equal(archives().length, 1);
  const zip = await unzipper.Open.file(join(backups, archives()[0]));
  assert.deepEqual(zip.files.map((f) => f.path).sort(), [
    "old.gif",
    "old.webp",
  ]);
  for (const entry of zip.files) {
    assert.equal((await entry.buffer()).toString(), entry.path);
    assert.equal(existsSync(images(entry.path)), false);
  }
  for (const name of ["active.jpg", "trash.png", "young.png", "other.txt"])
    assert.ok(existsSync(images(name)), name);
  await restart();
  assert.equal(archives().length, 1);
  db.prepare("UPDATE trash SET deleted_at=?").run(Date.now() - 31 * day);
  await restart();
  assert.equal(existsSync(images("trash.png")), false);
  assert.equal(archives().length, 2);
  image("manual.jpg", 31);
  assert.ok((await post("admin/cleanup", { confirm: true })).ok);
  assert.equal(existsSync(images("manual.jpg")), false);
  assert.equal(archives().length, 3);
});

test("Versionswechsel wird genau einmal protokolliert", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "inventar-version-"));
  const db = new DatabaseSync(join(dir, "verwaltung.db"));
  t.after(() => db.close());
  // The last release with no explicit version record was 2.2.
  db.exec(
    "CREATE TABLE settings_access(id INTEGER PRIMARY KEY, salt TEXT, hash TEXT); INSERT INTO settings_access VALUES(1,NULL,NULL)",
  );
  async function overview() {
    const url = await start(t, dir);
    const res = await fetch(url + "admin/overview", {
      headers: { "X-Inventar": "admin" },
    });
    assert.equal(res.status, 200);
    return res.json();
  }
  const changes = (data) => data.events.filter((e) => e.level === "version");
  const initial = await overview();
  assert.deepEqual(
    changes(initial).map((e) => e.message),
    ["Versionswechsel von 2.2 auf " + initial.version],
  );
  assert.deepEqual(changes(await overview()), changes(initial));
  db.prepare("UPDATE app_version SET version=?").run("2.2.0");
  const next = changes(await overview());
  assert.equal(next.length, 2);
  assert.equal(
    next[0].message,
    "Versionswechsel von 2.2.0 auf " + initial.version,
  );
  assert.ok(next[0].stamp > 0);
});

test("Bestehende Werkzeuge bekommen bei der Migration ein Stück", async t => {
  const dir = mkdtempSync(join(tmpdir(), "inventar-quantity-"));
  const old = new DatabaseSync(join(dir, "lager.db"));
  old.exec(`
    CREATE TABLE boxes(id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT, created_at TEXT NOT NULL);
    CREATE TABLE tools(id INTEGER PRIMARY KEY, name TEXT NOT NULL, box_id INTEGER NOT NULL REFERENCES boxes(id), image_url TEXT, notes TEXT, created_at TEXT NOT NULL);
    INSERT INTO boxes VALUES(1, 'Altbestand', NULL, '2026-01-01');
    INSERT INTO tools VALUES(1, 'Bleistift', 1, NULL, 'vorhanden', '2026-01-01');
  `);
  old.close();
  const url = await start(t, dir);
  const response = await fetch(url + "tools/1");
  assert.equal(response.status, 200);
  const tool = await response.json();
  assert.equal(tool.quantity, 1);
  assert.equal(tool.notes, "vorhanden");
});
