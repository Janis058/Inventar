import { TOOL_SELECT_SQL, type ToolRow } from "../lib/tool-query";
import { Router, type IRouter } from "express";
import { sqlite } from "@workspace/db";
import { GetStatsResponse } from "@workspace/api-zod";

const router: IRouter = Router();

// GET /stats — overall inventory statistics
router.get("/stats", (_req, res): void => {
  const { totalBoxes } = sqlite
    .prepare(`SELECT COUNT(*) AS totalBoxes FROM boxes`)
    .get() as { totalBoxes: number };

  const { totalTools } = sqlite
    .prepare(`SELECT COUNT(*) AS totalTools FROM tools`)
    .get() as { totalTools: number };

  const recentTools = sqlite
    .prepare(
      `${TOOL_SELECT_SQL}
       ORDER BY t.created_at DESC
       LIMIT 5`,
    )
    .all() as ToolRow[];

  res.json(GetStatsResponse.parse({ totalBoxes, totalTools, recentTools }));
});

export default router;
