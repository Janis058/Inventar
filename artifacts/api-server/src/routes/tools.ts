import { discard } from "../lib/trash";
import { Router, type IRouter } from "express";
import { and, eq, isNull } from "drizzle-orm";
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

import { TOOL_SELECT_SQL, getToolRow, type ToolRow } from "../lib/tool-query";

/** Generate a unique 5-digit tool number (10000–99999). */
function generateNummer(
  sqlt: (typeof import("@workspace/db"))["sqlite"],
): number {
  for (let i = 0; i < 200; i++) {
    const n = Math.floor(Math.random() * 90000) + 10000;
    const existing = sqlt
      .prepare(
        `SELECT nummer FROM tools WHERE nummer = ? UNION ALL SELECT nummer FROM trash_numbers WHERE nummer = ?`,
      )
      .get(n, n);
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
          .prepare(
            `${TOOL_SELECT_SQL} WHERE t.box_id = ? ORDER BY t.in_use DESC, t.name`,
          )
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

  const tool = getToolRow(params.data.id);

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

  const { inUse, inUseBy, expectedInUseSince, ...fields } = parsed.data;
  const id = params.data.id;
  const borrower = inUseBy?.trim();
  if (inUse === true && (!borrower || borrower.length > 40)) {
    res
      .status(400)
      .json({ error: "Für die Ausleihe ist ein Name erforderlich." });
    return;
  }
  if (inUse === undefined && !Object.keys(fields).length) {
    res.status(400).json({ error: "Keine Änderungen angegeben." });
    return;
  }

  // Change state, borrower and timestamp together, only if the previous
  // state still matches. A stale tab cannot return a newer loan.
  const guard = [eq(toolsTable.id, id)];
  if (inUse !== undefined) guard.push(eq(toolsTable.inUse, !inUse));
  if (inUse === false && expectedInUseSince !== undefined) {
    guard.push(
      expectedInUseSince === null
        ? isNull(toolsTable.inUseSince)
        : eq(toolsTable.inUseSince, expectedInUseSince),
    );
  }
  const loan =
    inUse === undefined
      ? {}
      : {
          inUse,
          inUseBy: inUse ? borrower! : null,
          inUseSince: inUse ? new Date().toISOString() : null,
        };
  const [updated] = await db
    .update(toolsTable)
    .set({ ...fields, ...loan })
    .where(and(...guard))
    .returning({ id: toolsTable.id });

  const current = getToolRow(id);
  if (!current) {
    res.status(404).json({ error: "Werkzeug nicht gefunden." });
    return;
  }
  if (!updated) {
    res
      .status(409)
      .json({ error: "Die Ausleihe hat sich inzwischen geändert." });
    return;
  }
  res.json(UpdateToolResponse.parse(current));
});

// DELETE /tools/:id — delete a tool
router.delete("/tools/:id", async (req, res): Promise<void> => {
  const params = DeleteToolParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const tool = discard("tool", params.data.id);

  if (!tool) {
    res.status(404).json({ error: "Tool not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
