import { sqlite } from "@workspace/db";

export type ToolRow = {
  id: number;
  nummer: number;
  quantity: number;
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

export const TOOL_SELECT_SQL = `
  SELECT t.id, t.nummer, t.quantity, t.name, t.box_id AS boxId, b.name AS boxName,
         t.image_url AS imageUrl, t.notes, t.in_use AS inUse,
         t.in_use_by AS inUseBy, t.in_use_since AS inUseSince,
         t.created_at AS createdAt
  FROM tools t
  LEFT JOIN boxes b ON t.box_id = b.id
`;

export function getToolRow(id: number) {
  return sqlite.prepare(TOOL_SELECT_SQL + " WHERE t.id = ?").get(id) as
    ToolRow | undefined;
}
