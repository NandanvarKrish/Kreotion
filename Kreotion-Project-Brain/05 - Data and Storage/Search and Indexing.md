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

`pages_fts` (`page_id UNINDEXED, workspace_id UNINDEXED, title, body_text`) is synchronously updated whenever:
- A page is created (`createPage`)
- A page is renamed, moved, trashed, or restored (`updatePage`)
- A page is permanently deleted (`deletePage`)
- Page blocks are saved (`savePageBlocks`)
- Disk reconciliation finds new or externally edited Markdown files (`reconcileWorkspacePages`)

## Query Execution (`KreotionVaultService.searchPages`)
1. **Empty query:** Returns top 20 active pages ordered by `updated_at DESC`.
2. **FTS5 Prefix Query:** Sanitizes query terms to alphanumeric + `_-`, appends `*`, joins with space (`foo* bar*`), and queries `pages_fts MATCH ? ORDER BY rank LIMIT 25` returning `snippet(pages_fts, 3, '[', ']', '...', 16)`.
3. **Fallback Query:** If FTS parsing fails (e.g., symbols/punctuation), executes parameterized `LIKE %trimmed%` across `pages.title` and `blocks.plain_text`.

## Limitations
- Semantic/vector search (`pgvector` / embeddings planned in `docs/AI_ARCHITECTURE.md`) is **not implemented**.
- Trashed (`is_deleted = 1`) pages remain excluded from search results (`AND p.is_deleted = 0`).

## Source Code References

- `apps/api/src/vault/vault-sqlite.ts` — `pages_fts` table + `syncPageFts` / `removePageFts`.
- `apps/api/src/vault/vault-service.ts` — `searchPages`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Search and Command Palette]] · [[SQLite Schema]] · [[Markdown Storage]]
