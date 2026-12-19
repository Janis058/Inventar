import { sqliteTable, integer, text } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const boxesTable = sqliteTable("boxes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  imageUrl: text("image_url"),
  description: text("description"),
  createdAt: text("created_at").notNull().default(new Date().toISOString()),
});

export const insertBoxSchema = createInsertSchema(boxesTable).omit({
  id: true,
  createdAt: true,
});

export type InsertBox = z.infer<typeof insertBoxSchema>;
export type Box = typeof boxesTable.$inferSelect;
