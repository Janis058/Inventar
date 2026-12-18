// Build the API first, then run node --test test/inventar.mjs from artifacts/api-server.
import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "node:http";
import { once } from "node:events";
import unzipper from "unzipper";
import XLSX from "xlsx";

test("Version 2.1 – Ausleihe, Sicherung und Import", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "inventar-test-"));
  Object.assign(process.env, {
    DB_DIR: dir,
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
    await import("../dist/index.mjs");
  } finally {
    Server.prototype.listen = listen;
  }
  t.after(() => server.close());
  if (!server.listening) await once(server, "listening");
  const url = "http://127.0.0.1:" + server.address().port + "/api/";
  async function request(path, method = "GET", body) {
    const form = body instanceof FormData;
    return fetch(url + path, {
      method,
      headers: form ? {} : { "Content-Type": "application/json" },
      body: form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  }
  async function api(...args) {
    const res = await request(...args);
    assert.ok(res.ok, args[0] + " HTTP " + res.status);
    return res.headers.get("content-type").includes("json")
      ? res.json()
      : Buffer.from(await res.arrayBuffer());
  }
  function form(name, bytes, filename, type) {
    const data = new FormData();
    data.append(name, new Blob([bytes], { type }), filename);
    return data;
  }

  const box = await api("boxes", "POST", { name: "K1", description: "Fach 4" });
  await api("boxes", "POST", { name: "Leer" });
  const tool = await api("tools", "POST", {
    name: "Zange",
    boxId: box.id,
    notes: "Test",
  });
  const key = "tools/" + tool.id;
  const results = await Promise.all(
    ["A", "B"].map((inUseBy) =>
      request(key, "PATCH", { inUse: true, inUseBy }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const loan = await results.find((r) => r.ok).json();
  assert.ok(loan.inUseSince && loan.inUseBy);
  function check(row) {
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
  assert.equal((await api(key)).inUseBy, "C");
});
