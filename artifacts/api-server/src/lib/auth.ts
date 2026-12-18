import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
  type IRouter,
} from "express";
import { control, Problem, logEvent } from "./control";
const cookie = "inventar_admin";
const ttl = 8 * 3600000;
const sessions = new Map<string, { until: number }>();
const failures = new Map<string, { count: number; until: number }>();
const sid = (req: Request) =>
  req.headers.cookie
    ?.split(/;\s*/)
    .find((p) => p.startsWith(cookie + "="))
    ?.slice(cookie.length + 1) ?? "";
function current(req: Request) {
  const token = sid(req),
    entry = sessions.get(token);
  if (entry && entry.until > Date.now()) return true;
  sessions.delete(token);
  return null;
}
setInterval(() => {
  for (const list of [sessions, failures])
    for (const [key, value] of list)
      if (value.until < Date.now()) list.delete(key);
}, 60000).unref();

// An absent record means first launch. Only an explicit choice stores a null hash.
type Credential = { salt: string; hash: string };
function accessMode() {
  const row = control
    .prepare("SELECT hash IS NULL AS open FROM settings_access WHERE id=1")
    .get();
  if (row) return row.open ? "open" : "locked";
  return control.prepare("SELECT 1 FROM admins LIMIT 1").get()
    ? "legacy"
    : "setup";
}
function unlocked(req: Request) {
  const mode = accessMode();
  return mode === "open" || (mode !== "setup" && Boolean(current(req)));
}
async function verify(req: Request, password: unknown) {
  const limit = guard(req);
  // An existing installation can still use each previous password until the
  // first explicit change to a shared password. No account names are exposed.
  const rows = control
    .prepare(
      accessMode() === "legacy"
        ? "SELECT salt, hash FROM admins"
        : "SELECT salt, hash FROM settings_access WHERE hash IS NOT NULL",
    )
    .all() as Credential[];
  for (const row of rows) {
    const actual = await hash(password, row.salt);
    if (timingSafeEqual(actual, Buffer.from(row.hash, "hex"))) {
      limit.count = 0;
      return;
    }
  }
  limit.count++;
  logEvent("Falsches Einstellungspasswort", "error");
  throw new Problem(403, "Das Passwort ist falsch.");
}
async function choice(
  body: { password?: unknown; withoutPassword?: unknown } | undefined,
) {
  if (body?.withoutPassword === true) {
    if (body.password)
      throw new Problem(400, "Wähle eine der beiden Optionen.");
    return { salt: null, hash: null };
  }
  const salt = randomBytes(24).toString("hex");
  return { salt, hash: (await hash(body?.password, salt)).toString("hex") };
}
function clearSession(req: Request, res: Response) {
  sessions.delete(sid(req));
  res.clearCookie(cookie, { path: "/api" });
  res.json({ ok: true });
}
function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      salt,
      64,
      { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 },
      (err, buf) => (err ? reject(err) : resolve(buf)),
    ),
  );
}
let busy = false;
async function hash(password: unknown, salt: string) {
  if (typeof password !== "string" || !password)
    throw new Problem(
      400,
      "Gib ein Passwort ein oder wähle die Option ohne Passwort.",
    );
  if (busy) throw new Problem(429, "Bitte gleich noch einmal versuchen.");
  busy = true;
  try {
    return await derive(password, salt);
  } finally {
    busy = false;
  }
}
function guard(req: Request) {
  const key = req.socket.remoteAddress ?? "local";
  let limit = failures.get(key);
  if (!limit || limit.until < Date.now()) {
    limit = { count: 0, until: Date.now() + 5 * 60000 };
    failures.set(key, limit);
  }
  if (limit.count >= 6)
    throw new Problem(429, "Zu viele Versuche. Bitte fünf Minuten warten.");
  return limit;
}
function signIn(req: Request, res: Response) {
  const token = randomBytes(32).toString("hex");
  sessions.delete(sid(req));
  sessions.set(token, { until: Date.now() + ttl });
  res.cookie(cookie, token, {
    httpOnly: true,
    sameSite: "strict",
    secure: req.secure || process.env.SECURE_COOKIE === "1",
    path: "/api",
    maxAge: ttl,
  });
  res.json({ ok: true });
}
export const adminOnly: RequestHandler = (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!unlocked(req))
    throw new Problem(401, "Bitte entsperre die Einstellungen.");
  next();
};
export const adminRequest: RequestHandler = (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (
    req.headers["x-inventar"] !== "admin" ||
    (req.headers.origin &&
      !["http://" + req.headers.host, "https://" + req.headers.host].includes(
        req.headers.origin,
      ))
  )
    throw new Problem(403, "Anfrage abgewiesen.");
  next();
};
export const auth: IRouter = Router();

auth.get("/session", (req, res) => {
  const mode = accessMode();
  res.json({
    setup: mode === "setup",
    token: mode === "setup" && Boolean(process.env.INVENTAR_SETUP_TOKEN),
    protected: mode === "locked" || mode === "legacy",
    legacy: mode === "legacy",
    unlocked: unlocked(req),
  });
});
auth.post("/setup", async (req, res) => {
  if (accessMode() !== "setup")
    throw new Problem(409, "Das Inventar ist bereits eingerichtet.");
  const name = req.body?.name;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 40)
    throw new Problem(400, "Bitte gib deinen Namen ein.");
  const secret = process.env.INVENTAR_SETUP_TOKEN;
  if (secret) {
    const limit = guard(req);
    const provided = Buffer.from(String(req.body?.token ?? ""));
    if (
      provided.length !== Buffer.byteLength(secret) ||
      !timingSafeEqual(provided, Buffer.from(secret))
    ) {
      limit.count++;
      throw new Problem(403, "Der Einrichtungsschlüssel ist ungültig.");
    }
  }
  const next = await choice(req.body);
  if (
    !control
      .prepare(
        "INSERT OR IGNORE INTO settings_access(id,salt,hash) VALUES(1,?,?)",
      )
      .run(next.salt, next.hash).changes
  )
    throw new Problem(409, "Das Inventar ist bereits eingerichtet.");
  logEvent("Ersteinrichtung abgeschlossen");
  clearSession(req, res);
});
auth.post("/login", async (req, res) => {
  const mode = accessMode();
  if (mode === "setup" || mode === "open")
    throw new Problem(
      409,
      "Der Passwortschutz hat sich geändert. Bitte lade die Seite neu.",
    );
  await verify(req, req.body?.password);
  signIn(req, res);
});
auth.use(adminOnly);
auth.post("/logout", clearSession);
auth.post("/password", async (req, res) => {
  const mode = accessMode();
  if (mode !== "open") await verify(req, req.body?.current);
  const next = await choice(req.body);
  if (!unlocked(req) || accessMode() !== mode)
    throw new Problem(
      409,
      "Der Zugang hat sich geändert. Bitte lade die Seite neu.",
    );
  control.exec("BEGIN IMMEDIATE");
  try {
    control
      .prepare(
        "INSERT OR REPLACE INTO settings_access(id,salt,hash) VALUES(1,?,?)",
      )
      .run(next.salt, next.hash);
    if (mode === "legacy") control.exec("DELETE FROM admins");
    control.exec("COMMIT");
  } catch (e) {
    control.exec("ROLLBACK");
    throw e;
  }
  sessions.clear();
  logEvent(
    next.hash
      ? "Einstellungspasswort gespeichert"
      : "Passwortschutz ausgeschaltet",
  );
  if (next.hash) signIn(req, res);
  else clearSession(req, res);
});
