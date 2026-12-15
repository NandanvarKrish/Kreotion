---
title: Search and Indexing
type: data
status: verified
tags:
  - kreotion
  - search
  - sqlite-fts5
related:
  - "[[Search and Command Palette]]"
  - "[[SQLite Schema]]"
  - "[[Markdown Storage]]"
---

# Search and Indexing

Full-text indexing and search resolution powered by SQLite `FTS5`.

---

## Indexing Triggers (`syncPageFts` & `removePageFts`)

`pages_fts` (`page_id UNINDEXED, workspace_id UNINDEXED, title, file_path, workspace_name, tags_text, body_text` with `unicode61 tokenchars '_-'`) is synchronously updated whenever:
- A page is created (`createPage`)
- A page is renamed, moved, trashed, restored, or re-tagged (`updatePage`, `renameWorkspaceTag`, `deleteWorkspaceTag`)
- A page is permanently deleted (`deletePage`)
- Page blocks are saved (`savePageBlocks`)
- Disk reconciliation finds new or externally edited Markdown files (`reconcileWorkspacePages`)
- Schema initialization detects legacy FTS columns or a manual rebuild is invoked (`POST /api/search/rebuild` -> `rebuildSearchIndex()`)

## Query Execution (`KreotionVaultService.searchPagesGlobal`)
1. **Scope:** Supports all accessible workspaces (`GET /api/search?q=...`) or a specific workspace (`workspaceId` param / `GET /api/workspaces/:id/search?q=...`).
2. **Empty query:** Returns active pages ordered by `updated_at DESC` (bounded by `limit`, default `30`).
3. **FTS5 Multi-Word Prefix Query:** Normalizes query terms, appends `*` for partial-word matching across `title`, `file_path`, `workspace_name`, `tags_text`, and `body_text`, deduplicates per page, and extracts highlighted match snippets via `snippet(pages_fts, ...)`.
4. **Fallback Query:** If FTS parsing fails (e.g., punctuation/operators), executes parameterized `LIKE %trimmed%` (`ESCAPE '\'`) across page titles, paths, tags, and `blocks.plain_text`.

## Limitations
- Semantic/vector search (`pgvector` / embeddings planned in `docs/AI_ARCHITECTURE.md`) is **not implemented**.
- Trashed (`is_deleted = 1`) pages remain excluded from search results (`AND p.is_deleted = 0`).

## Source Code References

- `apps/api/src/vault/vault-sqlite.ts` — 7-column `pages_fts` virtual table, `needsFtsRebuild`, `syncPageFts` / `removePageFts` / `recreateFtsTable`.
- `apps/api/src/vault/vault-service.ts` — `searchPagesGlobal`, `rebuildSearchIndex`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Search and Command Palette]] · [[SQLite Schema]] · [[Markdown Storage]]
