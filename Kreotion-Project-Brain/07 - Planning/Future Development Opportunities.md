---
title: Future Development Opportunities
type: planning
status: planned
tags:
  - kreotion
  - planning
  - recommendations
related:
  - "[[Missing Features]]"
  - "[[Technical Debt]]"
  - "[[Existing Roadmap]]"
---

# Future Development Opportunities

Evidence-based recommendations derived directly from verified gaps and architecture hooks already present in the codebase *(clearly separated from the repository's Phase 00–15 `docs/ROADMAP.md` plan)*:

---

1. **Expose Backlinks API & Page Inspector Panel:**
   - SQLite `page_links` (`source_page_id`, `target_page_id`, `link_text`) and live editor `kreotion://page/<uuid>` links already exist. Adding `GET /api/pages/:id/backlinks` and indexing links inside `savePageBlocks()` enables instant Notion/Obsidian-style backlinks with minimal schema work.
2. **Implement Local SQLite Relational Databases inside `.kreotion/index.db` + `Databases/*.json`:**
   - Now that local-first storage is active, designing local-first database tables inside `VaultSqliteIndex` paired with Markdown/JSON row files inside `Workspaces/<Name>/Databases/` aligns databases with KREOTION's offline architecture without re-introducing cloud dependencies.
3. **Wire `@dnd-kit` (Already Installed) to `SidebarPageTree` & Block Gutter:**
   - Either wire the installed `@dnd-kit/core` + `@dnd-kit/sortable` libraries into `SidebarPageTree` for drag-reparenting and `orderKey` updates via `generateOrderKeyBetween`, or uninstall `@dnd-kit/*` to eliminate unused dependencies.
4. **URL Sync (`history.pushState` / hash or Vite SPA routing) & Empty-Vault Onboarding Import:**
   - Sync `activeRoute` to URL params/hash so reloads preserve the open page, and add an `"Import Obsidian Vault"` action directly inside `WorkspaceEmptyOnboarding`.
5. **Code-Splitting & Stale Docs/Dist Cleanup:**
   - Lazy-load Tiptap/Lowlight/KaTeX in `BlockEditor` to shrink the `1.64 MB` main chunk, clear `apps/api/dist/` stale build files, and update root `/docs/` specs to reflect local-first storage.
6. **Local or Keyed AI Integration (Optional Gemini SDK on Node.js):**
   - Reuse `pages_fts` + block `plain_text` + optional local embeddings (`sqlite-vec` or Gemini `gemini-embedding-001`) behind `apps/api` when AI features begin.

## Source Code References

- `apps/api/src/vault/vault-sqlite.ts` — Existing `page_links` table ready for backlinks UI.
- `packages/shared/src/utils/fractional-index.ts` — Ready for sidebar `dnd-kit` page reordering.
- `apps/web/src/features/workspace/components/WorkspaceEmptyOnboarding.tsx` — Onboarding entrypoint candidate for vault import.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#07 - Planning|07 - Planning]]
- **Related Documents:** [[Missing Features]] · [[Technical Debt]] · [[Existing Roadmap]]
