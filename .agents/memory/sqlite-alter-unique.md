---
name: SQLite ALTER TABLE UNIQUE constraint
description: SQLite does not support inline UNIQUE on ALTER TABLE ADD COLUMN
---

## Rule
Never write `ALTER TABLE t ADD COLUMN col TYPE UNIQUE`.
Split into two steps:
```sql
ALTER TABLE t ADD COLUMN col INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS idx_t_col ON t(col);
```

## Why
SQLite's `ALTER TABLE ADD COLUMN` does not support inline constraints beyond `NOT NULL` with a default and `DEFAULT`. A UNIQUE constraint on an ADD COLUMN silently fails (or throws) — in this project the error was caught, leaving the column non-existent while downstream code assumed it existed, causing `no such column` errors at runtime.

## How to apply
Any new nullable column that needs uniqueness: ALTER TABLE first, then CREATE UNIQUE INDEX.
The try/catch pattern (catching "duplicate column" on replay) is fine for the ALTER; use `IF NOT EXISTS` for the index.
