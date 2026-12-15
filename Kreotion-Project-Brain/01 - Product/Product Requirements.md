---
title: Product Requirements
type: product
status: partially-implemented
tags:
  - kreotion
  - product
  - prd
related:
  - "[[Product Vision]]"
  - "[[Feature Inventory]]"
  - "[[Implementation Status]]"
  - "[[Missing Features]]"
---

# Product Requirements

Traceability of requirements from `docs/PRODUCT_REQUIREMENTS.md` against the actual codebase.

---

## Requirements Status Matrix

| Module (from PRD) | Requirement | Implementation Status | Evidence / Gap |
| :--- | :--- | :--- | :--- |
| **3.1 Workspace & Identity** | Direct entry without login | VERIFIED | `AppShell` renders `WorkspaceEmptyOnboarding` or workspace directly. |
| | Multi-workspace create/switch/rename/delete | VERIFIED | `WorkspaceSwitcher`, `WorkspaceSettingsPanel`, `KreotionVaultService`. |
| | Member roster, invites, RBAC enforcement | NOT IMPLEMENTED | Shared schemas exist in `workspace.schema.ts` & `workspace-permissions.ts`; backend hardcodes `role: 'owner', memberCount: 1`. |
| **3.2 Navigation & Pages** | Collapsible sidebar, favorites, workspace/shared splits, nested tree | VERIFIED | `Sidebar`, `SidebarPageTree`, `useWorkspacePages`. |
| | Sidebar drag-and-drop page reparenting (`dnd-kit`) | NOT IMPLEMENTED | `@dnd-kit/*` is in `package.json` but unused in `apps/web/src`. |
| | Breadcrumbs & Trash restore/permanent purge | VERIFIED | `TopBar`, `TrashPopover`. |
| | Backlinks UI panel on pages | NOT IMPLEMENTED | SQLite `page_links` table exists and populates on import, but no Backlinks UI exists. |
| **3.3 Block Editor** | Text, headings, lists, checklists, toggle, quote, callout, code, divider, image/media, bookmark, embed, table, equation, TOC, breadcrumb | VERIFIED | All 17 block schemas & editor extensions/views implemented in lazy-loaded `BlockEditor` (`HyperlinkDialog`, `LinkActionPopover`, code highlight, KaTeX). |
| | Slash commands (`/`), BubbleMenu, `@` mentions, hover gutter | VERIFIED | `SlashCommandMenu` (24 items), `EditorBubbleMenu`, `MentionList`, `BlockGutterOverlay`. |
| | Multi-column side-by-side blocks & page appearance (cover, font, lock) | NOT IMPLEMENTED | `PageNode` & `PageViewShell` have no cover image, font selector, or read-only lock toggle. |
| **3.4 Databases & Views** | Table, Board, List, Calendar, Gallery, Timeline views & properties | NOT IMPLEMENTED | No customizable dynamic database/property/formula engine exists (workspace `Databases/` currently stores built-in `Task Manager` JSON files). |
| **3.5 Collaboration** | Inbox UI filter/view | UI ONLY | `InboxView` renders; `useNotifications` is a hardcoded empty stub. |
| | Comments, presence, snapshots | NOT IMPLEMENTED | Zero comment or snapshot code exists. |
| **3.6 Search & Commands** | `Cmd+Shift+F` full-content global search + `Cmd+K` Command Palette | VERIFIED | `SearchCommandDialog` + 7-col SQLite `FTS5` (`/api/search`), plus `CommandPaletteDialog` (`command-registry.ts`). |
| **3.7 Templates, Organization & Focus** | Tags system, Personal/Markdown Tasks, Focus & Pomodoro timers | VERIFIED | `PageTagsEditor`/`SidebarTagsSection`, `TasksView` (`Databases/*.json` + `- [ ]` sync), `ProductivityTimerDialog`. |
| | Markdown & Obsidian import / export | VERIFIED | `ImportMarkdownDialog`, `VaultSettingsPanel`, `vault-import.ts`. |
| | Template gallery & CSV/JSON database import | NOT IMPLEMENTED | Only empty `Templates/` dir created per workspace. |
| **3.8 Kreotion AI** | Inline AI, RAG chat, AI autofill, embeddings | NOT IMPLEMENTED | Documented in `docs/AI_ARCHITECTURE.md` only. |

---

## Source Code References

- `docs/PRODUCT_REQUIREMENTS.md` — Source PRD sections 3.1–3.8.
- `apps/web/src/features/shell/components/` — Implemented shell components.
- `apps/api/src/vault/vault-sqlite.ts` — Verified SQLite schema (`workspaces`, `pages`, `blocks`, `attachments`, `page_links`, `pages_fts`).

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#01 - Product|01 - Product]]
- **Related Documents:** [[Product Vision]] · [[Feature Inventory]] · [[Implementation Status]] · [[Missing Features]]
