---
title: SQLite Schema
type: data
status: verified
tags:
  - kreotion
  - sqlite
  - database
related:
  - "[[Data Architecture]]"
  - "[[Workspace Data Model]]"
  - "[[Search and Indexing]]"
  - "[[Local First Architecture]]"
---

# SQLite Schema

> **Status:** VERIFIED (`apps/api/src/vault/vault-sqlite.ts`, powered by Node built-in `node:sqlite` `DatabaseSync` at `<VaultRoot>/.kreotion/index.db`).

---

## Pragmas & Connection Settings
- `PRAGMA journal_mode = WAL;`
- `PRAGMA busy_timeout = 5000;`
- `PRAGMA foreign_keys = ON;` (`enableForeignKeyConstraints: true` in constructor)

---

## Verified Tables & Columns

| Table / Virtual Table | Key Columns | Constraints & Indexes |
| :--- | :--- | :--- |
| **`workspaces`** | `id` (PK), `name`, `description`, `slug`, `icon`, `folder_name`, `created_at`, `updated_at` | `UNIQUE(slug)`, `UNIQUE(folder_name)` |
| **`pages`** | `id` (PK), `workspace_id` (FK -> `workspaces` CASCADE), `parent_id` (FK -> `pages` CASCADE), `title`, `icon`, `kind`, `visibility`, `is_favorite`, `is_deleted`, `deleted_at`, `order_key`, `doc_version`, `file_path`, `frontmatter_json`, `content_hash`, `created_at`, `updated_at` | `UNIQUE(workspace_id, file_path)`, `idx_pages_workspace (workspace_id, is_deleted, order_key)` |
| **`blocks`** | `id` (PK), `workspace_id` (FK CASCADE), `page_id` (FK CASCADE), `parent_block_id`, `type`, `order_key`, `content_json`, `props_json`, `plain_text`, `version`, `is_deleted`, `created_at`, `updated_at` | `idx_blocks_page (page_id, is_deleted, order_key)` |
| **`attachments`** | `id` (PK), `workspace_id` (FK CASCADE), `page_id` (FK CASCADE), `block_id`, `relative_path`, `file_name`, `mime_type`, `size_bytes`, `media_kind`, `created_at` | `UNIQUE(workspace_id, relative_path)` |
| **`page_links`** | `source_page_id` (FK -> `pages` CASCADE), `target_page_id` (FK -> `pages` SET NULL), `link_text` | `PRIMARY KEY (source_page_id, link_text)` |
| **`page_tags`** | `workspace_id` (FK CASCADE), `page_id` (FK CASCADE), `tag` | `PRIMARY KEY (page_id, tag)`, `idx_page_tags_workspace_tag (workspace_id, tag)` |
| **`recent_pages`** | `page_id` (PK, FK -> `pages` CASCADE), `workspace_id` (FK CASCADE), `last_opened_at` | `idx_recent_pages_workspace_opened (workspace_id, last_opened_at DESC)` |
| **`workspace_tasks`** | `id` (PK), `workspace_id` (FK CASCADE), `page_id` (FK -> `pages` SET NULL), `title`, `description`, `completed`, `priority`, `due_date`, `created_at`, `updated_at` | `idx_workspace_tasks_ws (workspace_id, completed, due_date)` |
| **`markdown_task_meta`** | `task_key` (PK), `workspace_id` (FK CASCADE), `page_id` (FK -> `pages` CASCADE), `description`, `priority`, `due_date`, `created_at`, `updated_at` | Derived metadata overlay keyed to Markdown `- [ ]` / `- [x]` checkboxes |
| **`pages_fts`** *(FTS5)* | `page_id UNINDEXED`, `workspace_id UNINDEXED`, `title`, `file_path`, `workspace_name`, `tags_text`, `body_text` (`tokenize="unicode61 tokenchars '_-'"`) | Maintained via `syncPageFts` / `removePageFts` / `recreateFtsTable`; auto-flagged (`needsFtsRebuild`) on schema upgrades |

---

## Transaction Wrapper
`VaultSqliteIndex.runTransaction(fn)` wraps multi-statement operations in `BEGIN IMMEDIATE` / `COMMIT` with `ROLLBACK` on thrown errors.

## Source Code References

- `apps/api/src/vault/vault-sqlite.ts` — Authoritative DDL, TypeScript SQL row interfaces, transaction & FTS helpers.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Data Architecture]] · [[Workspace Data Model]] · [[Search and Indexing]] · [[Local First Architecture]]
