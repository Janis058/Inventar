import { safety } from "../lib/vault";
import { discard } from "../lib/trash";
import { TOOL_SELECT_SQL, type ToolRow } from "../lib/tool-query";
import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, sqlite, boxesTable, toolsTable } from "@workspace/db";
import {
  CreateBoxBody,
  CreateBoxResponse,
  GetBoxParams,
  GetBoxResponse,
  UpdateBoxParams,
  UpdateBoxBody,
  UpdateBoxResponse,
  DeleteBoxParams,
  ListBoxesResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /boxes — list all boxes with tool counts
router.get("/boxes", async (_req, res): Promise<void> => {
  const rows = sqlite
    .prepare(
      `SELECT b.id, b.name, b.description, b.image_url AS imageUrl, b.created_at AS createdAt,
              COUNT(t.id) AS toolCount
       FROM boxes b
       LEFT JOIN tools t ON t.box_id = b.id
       GROUP BY b.id
       ORDER BY b.name`,
    )
    .all() as {
    id: number;
    name: string;
    description: string | null;
    createdAt: string;
    toolCount: number;
  }[];

  res.json(ListBoxesResponse.parse(rows));
});

// POST /boxes — create a new box
router.post("/boxes", async (req, res): Promise<void> => {
  const parsed = CreateBoxBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const now = new Date().toISOString();
  const [box] = await db
    .insert(boxesTable)
    .values({ ...parsed.data, createdAt: now })
    .returning();

  res.status(201).json(CreateBoxResponse.parse(box));
});

// GET /boxes/:id — get box with all tools
router.get("/boxes/:id", async (req, res): Promise<void> => {
  const params = GetBoxParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const box = sqlite
    .prepare(
      `SELECT id, name, description, image_url AS imageUrl, created_at AS createdAt FROM boxes WHERE id = ?`,
    )
    .get(params.data.id) as
    | {
        id: number;
        name: string;
        description: string | null;
        createdAt: string;
      }
    | undefined;

  if (!box) {
    res.status(404).json({ error: "Box not found" });
    return;
  }

  const tools = sqlite
    .prepare(
      `${TOOL_SELECT_SQL}
       WHERE t.box_id = ?
       ORDER BY t.in_use DESC, t.name`,
    )
    .all(params.data.id) as ToolRow[];

  res.json(GetBoxResponse.parse({ ...box, tools }));
});

// PATCH /boxes/:id — update a box
router.patch("/boxes/:id", async (req, res): Promise<void> => {
  const params = UpdateBoxParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateBoxBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [box] = await db
    .update(boxesTable)
    .set(parsed.data)
    .where(eq(boxesTable.id, params.data.id))
    .returning();

  if (!box) {
    res.status(404).json({ error: "Box not found" });
    return;
  }

  res.json(UpdateBoxResponse.parse(box));
});

// DELETE /boxes/:id — delete a box (cascades to tools)
router.delete(
  "/boxes/:id",
  (req, res, next) => {
    const params = DeleteBoxParams.safeParse(req.params);
    if (
      !params.success ||
      !sqlite.prepare("SELECT 1 FROM boxes WHERE id=?").get(params.data.id)
    ) {
      res.status(404).json({ error: "Kiste nicht gefunden." });
      return;
    }
    next();
  },
  safety(async (req, res): Promise<void> => {
    const params = DeleteBoxParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: params.error.message });
      return;
    }

    const box = discard("box", params.data.id);

    if (!box) {
      res.status(404).json({ error: "Box not found" });
      return;
    }

    res.sendStatus(204);
  }),
);

export default router;
