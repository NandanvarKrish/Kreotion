# KREOTION — Development Roadmap & Actual Status

> **Status:** Local-First Core & Productivity Suite Implemented (Synchronized)  
> **Last Updated:** 2026-12-15

---

## 1. Phase Overview (Verified vs. Planned)

| Phase / Track | Title | Current Codebase Status | Notes |
| :--- | :--- | :--- | :--- |
| **00** | Architecture & Foundation | **Complete** | Local-first architecture, schema, security, dev guide, and Project Brain synchronized (`2026-12-15`). |
| **01** | Design System & App Shell | **Complete** | Light/dark/system themes, Radix/Tailwind tokens, collapsible `Sidebar`, `TopBar`, `HomeDashboard`, `SettingsDialog`, `InboxView`. |
| **02** | Workspace Management *(Auth Removed)* | **Complete (Single-User)** | Local workspace create/switch/rename/delete & settings; login/multi-user auth intentionally removed. |
| **03** | Page Hierarchy & Navigation | **Mostly Complete** | Nested pages with ancestor cycle guards, breadcrumbs, Favorites, Trash, Tags, and persistent Recent Pages complete; `@dnd-kit` sidebar dragging & page covers/font/lock unimplemented. |
| **04** | Block-Based Editor | **Complete** | Lazy-loaded Tiptap editor, 17 block types, Lowlight code blocks, KaTeX, BubbleMenu, Hyperlink dialog (`⌘⇧K`), `24` `/` commands, `@` mentions, block gutter, debounced autosave, `409` conflict recovery, local media uploads. |
| **Post-04** | Local-First Vault & Obsidian Import/Export | **Complete** | `.kreotion/` + `Workspaces/`, `node:sqlite` (`9` tables + 7-col `FTS5`), atomic writes, disk reconciliation, single/multi-file/folder/Obsidian vault import, workspace Markdown export. |
| **05** | Editor Interactions & Command Palette | **Partially Complete** | `24` `/` commands, `Cmd/Ctrl+K` Command Palette (`command-registry.ts`), BubbleMenu, `HyperlinkDialog`/`LinkActionPopover`, and gutter reorder implemented; multi-column blocks & multi-block selection unimplemented. |
| **06–08** | Relational Databases, Views & Formulas | **Planned (Not Implemented)** | Custom Notion-style property schemas, formulas, rollups, and Table/Board/Calendar/Gallery/Timeline views not yet built (`Databases/` holds Task Manager JSON today). |
| **09** | Personal Tasks & Focus Productivity | **Partially Complete** | Personal Task Manager (`All`, `Today`, `Upcoming`, `Completed` + Markdown `- [ ]` sync + Home overview) and Focus/Pomodoro Timer engine complete; project dependencies & sprint hubs unimplemented. |
| **10** | Collaboration & Notifications | **UI Only / Planned** | `InboxView` UI exists over an empty stub (`useNotifications`); multi-user comments, snapshots, presence, and ACLs are not implemented. |
| **11** | Search & Discovery | **Mostly Complete** | Cross-workspace 7-column `FTS5` Global Search (`Cmd/Ctrl+Shift+F`), Tags filtering, Recent Pages, and `page_links` indexing complete; interactive Backlinks panel unimplemented. |
| **12** | Templates & Import/Export | **Partially Complete** | Markdown & Obsidian import/export complete; Templates gallery (`Templates/` dir) and CSV/JSON database importers unimplemented. |
| **13** | Kreotion AI | **Planned (Not Implemented)** | Blueprint in `docs/AI_ARCHITECTURE.md`; zero Gemini SDK or vector index code present. |
| **14** | Security, Testing & Optimization | **Ongoing (Hardened)** | Local security hardening, lock serialization, Vite vendor/lazy chunking (`265 kB` main bundle), and `70` Vitest tests passing; Playwright E2E suite not yet added. |
| **15** | Desktop Packaging / Distribution | **Planned (Not Implemented)** | Currently runs locally via Node.js (`scripts/start.mjs` / `scripts/dev.mjs`) on `127.0.0.1:3000`; native Tauri/Electron wrapper unimplemented. |

---

## 2. Near-Term Next Priorities (Recommended)

1. **Backlinks Inspector (`GET /api/pages/:id/backlinks`):** Surface existing `page_links` data directly inside `PageViewShell`.
2. **Templates Gallery (`Templates/`):** Populate and instantiate Markdown page templates from `Workspaces/<Name>/Templates/`.
3. **Orphan Attachment Cleanup:** Hook single inline `mediaBlock` deletions inside `BlockEditor` to `DELETE /api/attachments/:id`.
4. **Browser History Route Sync & Onboarding Import:** Sync `ShellRoute` with URL/hash navigation and allow direct Obsidian import from `WorkspaceEmptyOnboarding`.
5. **Relational Database Engine (Phases 06–08):** Build structured YAML/JSON + SQLite databases, properties, and Table/Board views on top of `Workspaces/<Name>/Databases/`.
