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
- **SQLite WAL + Indexed Queries:** `PRAGMA journal_mode = WAL`, `idx_pages_workspace` (`workspace_id, is_deleted, order_key`), `idx_blocks_page` (`page_id, is_deleted, order_key`), and `FTS5` virtual table `pages_fts`.
- **Content-Hash Sync Skip (`reconcileWorkspacePages`):** Computes `sha256` on `.md` files and skips re-parsing blocks & re-indexing FTS whenever `content_hash` matches SQLite.
- **Debounced Incremental Diffing:** `BlockEditor` batches edits over `600ms` and only transmits modified/inserted/deleted blocks via `computeBlockDiff` rather than rewriting unchanged sibling blocks.

## Observed Bottlenecks / Scale Limits
- **Full-Tree Client Memory Fetch:** `GET /api/workspaces/:id/pages` loads all workspace pages cleanly for typical vaults, but sidebar tree & `PageViewShell` do not virtualize lists (`> 5,000` pages could slow React renders).
- **Large Vite Bundle Warning:** Observed during `vite build`: `dist/assets/index-*.js` is `~1,639 kB` (`~496 kB` gzip) because Tiptap, Lowlight (`common`), and KaTeX ship in a single bundle without `manualChunks` code splitting.
- **Full JSON Import Payloads:** Browser Markdown/attachment imports base64-encode attachments inside a single JSON payload (`55 MB` cap on `/import/execute`), incurring ~33% base64 memory overhead on large media batches.
- **Serialized Backend Lock (`VaultManager.withLock`):** Serializes all non-GET mutations (`method !== 'GET' || pathname === '/api/vault'`). Safe for single-user concurrency, but long imports block concurrent saves until finished.

## Source Code References

- `apps/api/src/vault/vault-sqlite.ts` — WAL mode & covering indexes.
- `apps/api/src/vault/vault-service.ts` — `sha256Hex` skip check in `reconcileWorkspacePages`.
- `apps/api/src/server.ts` — `VaultManager.withLock`.
- `apps/web/vite.config.ts` — Single-chunk Vite bundling configuration.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[SQLite Schema]] · [[Autosave Conflict and Draft Recovery]] · [[Build System]]
