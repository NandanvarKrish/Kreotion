---
title: Performance Considerations
type: engineering
status: verified
tags:
  - kreotion
  - performance
related:
  - "[[SQLite Schema]]"
  - "[[Autosave Conflict and Draft Recovery]]"
  - "[[Build System]]"
---

# Performance Considerations

Observed performance mechanisms and bottlenecks in the current codebase.

---

## Implemented Optimizations (VERIFIED)
- **SQLite WAL + Indexed Queries + Lock Contention Control:** `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 5000`, covering indexes on `pages`, `blocks`, `attachments`, `page_tags`, `recent_pages`, `workspace_tasks`, `markdown_task_meta`, and 7-column `FTS5` virtual table `pages_fts`.
- **Content-Hash Sync Skip (`reconcileWorkspacePages`):** Computes `sha256` on `.md` files and skips re-parsing blocks & re-indexing FTS whenever `content_hash` matches SQLite.
- **Debounced Incremental Diffing:** `BlockEditor` batches edits over `600ms` and only transmits modified/inserted/deleted blocks via `computeBlockDiff` rather than rewriting unchanged sibling blocks.
- **Code Splitting & Route Lazy-Loading:** `apps/web/vite.config.ts` splits `vendor-core`, `vendor-tiptap`, `vendor-prosemirror`, `vendor-highlight`, `vendor-katex`, and `vendor-radix`, while `PageViewShell`, `AppShell`, and `Sidebar` `React.lazy`-load `BlockEditor`, `TasksView`, `SettingsDialog`, and `ImportMarkdownDialog` — bringing main entry bundle size down to `265.34 kB` (`68.94 kB` gzip) with zero bundle warnings.
- **O(N) Tree Indexing & Memoization:** `SidebarPageTree` builds a `childrenByParent` lookup map and memoizes row components (`React.memo`).

## Observed Bottlenecks / Scale Limits
- **Full-Tree Client Memory Fetch:** `GET /api/workspaces/:id/pages` loads all workspace pages cleanly for typical vaults, but sidebar tree & `PageViewShell` do not virtualize lists (`> 5,000` pages could slow React renders).
- **Full JSON Import Payloads:** Browser Markdown/attachment imports base64-encode attachments inside a single JSON payload (`55 MB` cap / `2000`-file guard on `/import/execute`), incurring ~33% base64 memory overhead on large media batches.
- **Serialized Backend Lock (`VaultManager.withLock`):** Serializes HTTP dispatch across live vault operations (`apps/api/src/server.ts`). Safe for single-user concurrency, though long imports block concurrent saves until finished.

## Source Code References

- `apps/api/src/vault/vault-sqlite.ts` — WAL mode & covering indexes.
- `apps/api/src/vault/vault-service.ts` — `sha256Hex` skip check in `reconcileWorkspacePages`.
- `apps/api/src/server.ts` — `VaultManager.withLock`.
- `apps/web/vite.config.ts` — Single-chunk Vite bundling configuration.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[SQLite Schema]] · [[Autosave Conflict and Draft Recovery]] · [[Build System]]
