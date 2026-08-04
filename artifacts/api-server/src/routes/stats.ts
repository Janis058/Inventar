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
      `SELECT t.id, t.nummer, t.name, t.box_id AS boxId, b.name AS boxName,
              t.image_url AS imageUrl, t.notes, t.in_use AS inUse, t.created_at AS createdAt
       FROM tools t
       LEFT JOIN boxes b ON t.box_id = b.id
       ORDER BY t.created_at DESC
       LIMIT 5`,
    )
    .all() as {
    id: number;
    nummer: number;
    name: string;
    boxId: number;
    boxName: string | null;
    imageUrl: string | null;
    notes: string | null;
    inUse: number;
    createdAt: string;
  }[];

  res.json(GetStatsResponse.parse({ totalBoxes, totalTools, recentTools }));
});

export default router;
