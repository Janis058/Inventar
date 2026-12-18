import { Router, type IRouter } from "express";
import { sqlite } from "@workspace/db";

const router: IRouter = Router();

// POST /reset — delete all tools and boxes (dev only)
router.post("/reset", (_req, res): void => {
  sqlite.prepare("DELETE FROM tools").run();
  sqlite.prepare("DELETE FROM boxes").run();
  // Reset autoincrement counters
  sqlite.prepare("DELETE FROM sqlite_sequence WHERE name IN ('tools', 'boxes')").run();
  res.json({ ok: true });
});

export default router;
