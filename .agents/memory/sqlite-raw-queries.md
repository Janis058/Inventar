---
name: SQLite raw query pattern
description: When to bypass drizzle sqlite-proxy for JOIN queries in this project
---

## Rule
Use raw `sqlite.prepare(sql).all(params)` for any SELECT that JOINs two tables.
Use Drizzle ORM only for INSERT / UPDATE / DELETE (single-table operations).

## Why
drizzle-orm sqlite-proxy maps result rows positionally (array index → column index).
When two tables share a column name (e.g. both `tools` and `boxes` have `name` and `created_at`), node:sqlite merges them in the result object — the second value overwrites the first. The positional mapping then reads from the wrong index, producing `undefined` for later fields like `createdAt`.

## How to apply
Always alias JOIN columns explicitly with `AS`:
```sql
SELECT t.id, t.nummer, t.name, t.box_id AS boxId, b.name AS boxName,
       t.image_url AS imageUrl, t.notes, t.created_at AS createdAt
FROM tools t LEFT JOIN boxes b ON t.box_id = b.id
```
Cast the result to the expected TypeScript type manually.
