---
title: Missing Features
type: planning
status: verified
tags:
  - kreotion
  - missing-features
  - gaps
related:
  - "[[Implementation Status]]"
  - "[[Product Requirements]]"
  - "[[Existing Roadmap]]"
---

# Missing Features

Capabilities requested in the product vision / PRD (`docs/PRODUCT_REQUIREMENTS.md`, `docs/ROADMAP.md`) for which **zero or only stub implementation exists**:

---

1. **Relational Database Engine & Multi-View Suite (NOT IMPLEMENTED):**
   - While built-in [[Task Manager]] stores JSON in `Workspaces/<Name>/Databases/{tasks,markdown-task-meta}.json`, there is still no user-defined Notion-style database schema/property system (`Text`, `Number`, `Select`, `Status`, `Date`, `Person`, `Relation`, `Rollup`, `Formula`), and no Table/Board/List/Calendar/Gallery/Timeline database views.
2. **Sidebar Drag-and-Drop Reordering (`dnd-kit`) (NOT IMPLEMENTED):**
   - No UI drag-and-drop reparenting or sibling reordering in `SidebarPageTree.tsx`.
3. **Backlinks UI Panel (NOT IMPLEMENTED):**
   - SQLite `page_links` table stores links during Markdown import, and internal links navigate cleanly inside `BlockEditor`, but there is no Backlinks inspector/panel on pages or link-graph API endpoint (`GET /api/pages/:id/backlinks`).
4. **Multi-Column Layouts & Page Appearance Customization (NOT IMPLEMENTED):**
   - No column split blocks, page cover banner upload, typography toggle (`Sans`/`Serif`/`Mono`), reading width toggle, custom page icon picker UI, or page lock toggle.
5. **Templates Gallery & Engine (NOT IMPLEMENTED):**
   - Empty `Workspaces/<Name>/Templates/` directory created; no template store/cloner or UI.
6. **CSV / JSON Import & Export (NOT IMPLEMENTED):**
   - Only Markdown (`.md`) and Obsidian vault workflows exist.
7. **Collaboration, Comments, Version History Snapshots & Active Notifications (NOT IMPLEMENTED / UI ONLY):**
   - Zero comment threads, page history snapshots, live presence, or persisted notifications (`useNotifications` is a no-op stub).
8. **Kreotion AI Assistant & Semantic Search (NOT IMPLEMENTED):**
   - No `@google/genai`, LLM streaming, embeddings/vector index, or inline AI commands.
9. **Native Desktop Wrapper (`Tauri` / `Electron`) (NOT IMPLEMENTED):**
   - Operates exclusively as a browser SPA + local Node HTTP server (`[[Desktop Architecture]]`).
10. **Workspace Member Accounts & Auth (NOT IMPLEMENTED / REMOVED):**
    - No login, profiles, member invites, or multi-user access enforcement.

## Source Code References

- `apps/api/src/vault/vault-service.ts` — Empty `Databases/` & `Templates/` directory creation on workspace setup.
- `apps/api/src/vault/vault-sqlite.ts` — `page_links` table populated by `vault-import.ts` without read API yet.
- `docs/ROADMAP.md` — Planned phases 06–15 checklist.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#07 - Planning|07 - Planning]]
- **Related Documents:** [[Implementation Status]] · [[Product Requirements]] · [[Existing Roadmap]]
