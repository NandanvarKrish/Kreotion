---
title: Data Architecture
type: data
status: verified
tags:
  - kreotion
  - data
  - storage
  - local-first
related:
  - "[[Local First Architecture]]"
  - "[[SQLite Schema]]"
  - "[[Markdown Storage]]"
  - "[[Metadata Structure]]"
  - "[[Data Integrity]]"
---

# Data Architecture

> **Status:** VERIFIED (`apps/api/src/vault/`). Note: `docs/DATABASE_SCHEMA.md` describes an older unimplemented PostgreSQL/pgvector schema.

KREOTION persists user data locally using a synchronized **File + SQLite Hybrid Architecture**:

1. **Human-Readable Document Source (`.md` + YAML Frontmatter):** Pages live as `.md` files under `Workspaces/<Folder>/Pages/`. YAML frontmatter stores both system attributes and user tags (`tags`), while body checklists (`- [ ]` / `- [x]`) integrate with the task manager.
2. **Structured Metadata & Databases JSON:** Global `.kreotion/config.json`, `.kreotion/metadata/{<wsId>.json, recent-activity.json}`, per-workspace `workspace.json` + `Databases/{tasks.json, markdown-task-meta.json}`, and user-level `~/.kreotion/app-settings.json`.
3. **Indexed Relational & Full-Text Store (`.kreotion/index.db` via `node:sqlite`):** `workspaces`, `pages`, `blocks`, `attachments`, `page_links`, `page_tags`, `recent_pages`, `workspace_tasks`, `markdown_task_meta`, and `pages_fts` (`FTS5`).
4. **Local Binary Storage:** Uploaded & imported media saved inside `Workspaces/<Folder>/Attachments/`.

---

## Sync & Reconciliation Contract

- Every UI CRUD action updates **SQLite AND disk files together**.
- `reconcileVault()` re-validates disk `workspace.json` and `Pages/**/*.md` on startup and `/api/vault` fetches, rebuilding SQLite blocks + FTS when an external program modifies or creates a `.md` file on disk.

## Source Code References

- `apps/api/src/vault/vault-sqlite.ts` — Verified SQLite DDL and FTS helpers.
- `apps/api/src/vault/vault-service.ts` — Dual disk + SQLite CRUD implementation.
- `apps/api/src/vault/vault-fs.ts` — Safe atomic filesystem primitives.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Local First Architecture]] · [[SQLite Schema]] · [[Markdown Storage]] · [[Metadata Structure]] · [[Data Integrity]]
