import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { boxesTable } from "./boxes";

export const toolsTable = sqliteTable("tools", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  nummer: integer("nummer").unique(),
  quantity: integer("quantity").notNull().default(1),
  name: text("name").notNull(),
  boxId: integer("box_id")
    .notNull()
    .references(() => boxesTable.id, { onDelete: "cascade" }),
  imageUrl: text("image_url"),
  notes: text("notes"),
  inUse: integer("in_use", { mode: "boolean" }).notNull().default(false),
  inUseBy: text("in_use_by"),
  inUseSince: text("in_use_since"),
  createdAt: text("created_at").notNull().default(new Date().toISOString()),
});

export const insertToolSchema = createInsertSchema(toolsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertTool = z.infer<typeof insertToolSchema>;
export type Tool = typeof toolsTable.$inferSelect;
