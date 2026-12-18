import { APP_VERSION, control, logEvent, Problem } from "./control";
import type { IRouter } from "express";
import { Router } from "express";

// Only the host service can fetch code and replace containers. The browser
// can request one of two operations, never a URL, command or image.
function status() {
  const row = control.prepare("SELECT * FROM updates WHERE id=1").get()!;
  const connected = Number(row.heartbeat) > Date.now() - 45000;
  const available = String(row.available || "");
  const parts = (v: string) => v.split(".").map(Number);
  const a = parts(available),
    b = parts(APP_VERSION);
  const difference = a[0] - b[0] || a[1] - b[1] || (a[2] || 0) - (b[2] || 0);
  const newer = /^\d+\.\d+(?:\.\d+)?$/.test(available) && difference > 0;
  return {
    installed: APP_VERSION,
    enabled: !!row.enabled,
    connected,
    preview: row.mode === "preview",
    checked: Number(row.checked),
    next: Number(row.due),
    available,
    newer,
    revision: newer ? row.revision : null,
    phase: row.phase,
    pending: !!row.requested,
    message: row.message,
  };
}
export const updates: IRouter = Router();
updates.get("/", (_req, res) => {
  res.json(status());
});
updates.post("/automatic", (req, res) => {
  const enabled = req.body?.enabled;
  if (typeof enabled !== "boolean")
    throw new Problem(400, "Bitte wähle Ein oder Aus.");
  const changed = control
    .prepare(
      "UPDATE updates SET enabled=?,changed=?,due=0 WHERE id=1 AND enabled<>? AND phase<>'install'",
    )
    .run(Number(enabled), Date.now(), Number(enabled));
  if (changed.changes)
    logEvent(
      enabled
        ? "Automatische Updates eingeschaltet"
        : "Automatische Updates ausgeschaltet",
    );
  res.json(status());
});
for (const operation of ["check", "install"]) {
  updates.post("/" + operation, (req, res) => {
    const s = status();
    if (!s.connected)
      throw new Problem(409, "Der Update-Dienst ist nicht verbunden.");
    if (
      operation === "install" &&
      (s.preview ||
        !s.newer ||
        !s.revision ||
        req.body?.revision !== s.revision)
    )
      throw new Problem(
        409,
        "Die Version ist nicht mehr zur Installation verfügbar. Bitte erneut prüfen.",
      );
    const result = control
      .prepare(
        "UPDATE updates SET requested=?, requested_at=?,message='' WHERE id=1 AND requested='' AND phase IN ('idle','error') AND (?='check' OR revision=?)",
      )
      .run(operation, Date.now(), operation, s.revision);
    if (!result.changes)
      throw new Problem(
        409,
        "Es läuft bereits ein Vorgang oder die Version hat sich geändert.",
      );
    res.status(202).json(status());
  });
}
