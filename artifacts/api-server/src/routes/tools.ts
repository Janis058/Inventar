import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, sqlite, boxesTable, toolsTable } from "@workspace/db";
import {
  CreateToolBody,
  CreateToolResponse,
  GetToolParams,
  GetToolResponse,
  UpdateToolParams,
  UpdateToolBody,
  UpdateToolResponse,
  DeleteToolParams,
  ListToolsQueryParams,
  ListToolsResponse,
  SearchToolsQueryParams,
  SearchToolsResponse,
} from "@workspace/api-zod";

type ToolRow = {
  id: number;
  nummer: number;
  name: string;
  boxId: number;
  boxName: string | null;
  imageUrl: string | null;
  notes: string | null;
  inUse: number;
  inUseBy: string | null;
  inUseSince: string | null;
  createdAt: string;
};

const TOOL_SELECT_SQL = `
  SELECT t.id, t.nummer, t.name, t.box_id AS boxId, b.name AS boxName,
         t.image_url AS imageUrl, t.notes, t.in_use AS inUse,
         t.in_use_by AS inUseBy, t.in_use_since AS inUseSince,
         t.created_at AS createdAt
  FROM tools t
  LEFT JOIN boxes b ON t.box_id = b.id
`;

/** Generate a unique 5-digit tool number (10000–99999). */
function generateNummer(sqlt: typeof import("@workspace/db")["sqlite"]): number {
  for (let i = 0; i < 200; i++) {
    const n = Math.floor(Math.random() * 90000) + 10000;
    const existing = sqlt.prepare(`SELECT id FROM tools WHERE nummer = ?`).get(n);
    if (!existing) return n;
  }
  throw new Error("Konnte keine eindeutige Werkzeugnummer generieren");
}

const router: IRouter = Router();

// GET /tools/search?q= — live search (must be registered before /tools/:id)
router.get("/tools/search", (_req, res): void => {
  const params = SearchToolsQueryParams.safeParse(_req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const results = sqlite
    .prepare(
      `${TOOL_SELECT_SQL}
       WHERE t.name LIKE ? OR CAST(t.nummer AS TEXT) LIKE ?
       ORDER BY t.name
       LIMIT 50`,
    )
    .all(`%${params.data.q}%`, `%${params.data.q}%`) as ToolRow[];

  res.json(SearchToolsResponse.parse(results));
});

// GET /tools?boxId= — list tools
router.get("/tools", (_req, res): void => {
  const params = ListToolsQueryParams.safeParse(_req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const tools =
    params.data.boxId != null
      ? (sqlite
          .prepare(`${TOOL_SELECT_SQL} WHERE t.box_id = ? ORDER BY t.in_use DESC, t.name`)
          .all(params.data.boxId) as ToolRow[])
      : params.data.inUse === true
      ? (sqlite
          .prepare(`${TOOL_SELECT_SQL} WHERE t.in_use = 1 ORDER BY t.name`)
          .all() as ToolRow[])
      : (sqlite
          .prepare(`${TOOL_SELECT_SQL} ORDER BY t.in_use DESC, t.name`)
          .all() as ToolRow[]);

  res.json(ListToolsResponse.parse(tools));
});

// POST /tools — create a new tool
router.post("/tools", async (req, res): Promise<void> => {
  const parsed = CreateToolBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [box] = await db
    .select()
    .from(boxesTable)
    .where(eq(boxesTable.id, parsed.data.boxId));

  if (!box) {
    res.status(400).json({ error: "Box not found" });
    return;
  }

  const now = new Date().toISOString();
  const nummer = generateNummer(sqlite);
  const [tool] = await db
    .insert(toolsTable)
    .values({ ...parsed.data, nummer, createdAt: now })
    .returning();

  const withBox: ToolRow = {
    ...tool,
    nummer: tool.nummer!,
    inUse: tool.inUse ? 1 : 0,
    inUseBy: null,
    inUseSince: null,
    boxName: box.name,
  };
  res.status(201).json(CreateToolResponse.parse(withBox));
});

// GET /tools/:id — get a single tool
router.get("/tools/:id", (req, res): void => {
  const params = GetToolParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const tool = sqlite
    .prepare(`${TOOL_SELECT_SQL} WHERE t.id = ?`)
    .get(params.data.id) as ToolRow | undefined;

  if (!tool) {
    res.status(404).json({ error: "Tool not found" });
    return;
  }

  res.json(GetToolResponse.parse(tool));
});

// PATCH /tools/:id — update a tool
router.patch("/tools/:id", async (req, res): Promise<void> => {
  const params = UpdateToolParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateToolBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Extract inUseBy before passing to drizzle (not in drizzle schema)
  const { inUseBy, ...drizzleData } = parsed.data as typeof parsed.data & { inUseBy?: string };

  const [updated] = await db
    .update(toolsTable)
    .set(drizzleData)
    .where(eq(toolsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Tool not found" });
    return;
  }

  // Set or clear in_use_by / in_use_since based on inUse toggle
  if (drizzleData.inUse === true) {
    sqlite
      .prepare(`UPDATE tools SET in_use_by = ?, in_use_since = ? WHERE id = ?`)
      .run(inUseBy ?? null, new Date().toISOString(), params.data.id);
  } else if (drizzleData.inUse === false) {
    sqlite
      .prepare(`UPDATE tools SET in_use_by = NULL, in_use_since = NULL WHERE id = ?`)
      .run(params.data.id);
  }

  const withBox = sqlite
    .prepare(`${TOOL_SELECT_SQL} WHERE t.id = ?`)
    .get(params.data.id) as ToolRow;

  res.json(UpdateToolResponse.parse(withBox));
});

// DELETE /tools/:id — delete a tool
router.delete("/tools/:id", async (req, res): Promise<void> => {
  const params = DeleteToolParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tool] = await db
    .delete(toolsTable)
    .where(eq(toolsTable.id, params.data.id))
    .returning();

  if (!tool) {
    res.status(404).json({ error: "Tool not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
