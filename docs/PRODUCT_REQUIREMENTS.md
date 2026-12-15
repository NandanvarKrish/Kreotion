# KREOTION — Product Requirements Document (PRD)

> **Status:** Synchronized with Local-First Codebase (`apps/web`, `apps/api`, `packages/shared`)  
> **Last Updated:** 2026-12-15

---

## 1. Product Vision

**KREOTION** is a local-first, Obsidian-compatible knowledge management and personal productivity workspace inspired by Notion. It combines **nested Markdown documents**, a **rich Tiptap block editor**, **personal task & focus workflows**, **tag organization**, **recent activity**, and **full-content SQLite FTS5 search** over ordinary Markdown files on your local filesystem.

---

## 2. Core Functional Modules & Implementation Status

### 2.1 Workspace & Vault Management *(Implemented — Single-User Local Mode)*
- **Direct Workspace Entry:** Opens directly into workspaces without login (`WorkspaceEmptyOnboarding` when no workspaces exist, `AppShell` once initialized).
- **Local Vault Configuration:** Auto-initializes `.kreotion/` and `Workspaces/` under `~/KreotionVault` (`KREOTION_VAULT_PATH`), supports switching vault paths via `VaultSettingsPanel` (`~/.kreotion/app-settings.json`), and recovers gracefully from corrupted JSON/frontmatter.
- **Workspace CRUD:** Create, rename (updates disk directory safely), edit description/icon, switch, and delete (with name confirmation).
- *Future / Not Implemented:* Multi-user accounts, logins, invitations, and RBAC permission enforcement (shared Zod/permission helpers in `packages/shared` remain inactive in single-user mode).

### 2.2 Navigation, Pages, Tags & Recent Activity *(Implemented)*
- **Collapsible Responsive Sidebar:** Smooth collapse (`⌘\`), mobile drawer (`Sheet`), workspace switcher, quick search (`⌘⇧F`), command palette (`⌘K`), Home, Tasks, Focus Timer, Inbox, and Settings.
- **Nested Page Tree:** Arbitrary parent-child page nesting backed by nested `Pages/` subdirectories (`Workspace` and `Shared` sections), full ancestor cycle guards, favorite pinning, ancestor breadcrumbs, duplicate cloning, soft-delete Trash + restore + permanent purge.
- **Tags System:** YAML frontmatter `tags` array + derived SQLite `page_tags` index + `tagCatalog`, in-page `PageTagsEditor`, `SidebarTagsSection`, global rename/delete, and multi-tag filtering across sidebar and dashboard.
- **Persistent Recent Pages:** Tracks page opens in SQLite `recent_pages` + `.kreotion/metadata/recent-activity.json` with sidebar and `HomeDashboard` lists, individual removal, and clear history confirmation.
- *Not Implemented:* Sidebar drag-and-drop page reparenting (`@dnd-kit`), page covers/custom font/read-only lock toggle, interactive Backlinks panel (`page_links` is indexed on import without a UI inspector yet).

### 2.3 Block-Based Rich-Text Editor *(Implemented)*
- **Document Blocks:** Paragraph, Headings (`H1`–`H3`), Bulleted/Numbered lists, Interactive Checklists (`TaskList`), Toggles, Blockquotes, Obsidian-compatible Callouts (`INFO`, `NOTE`, `TIP`, `WARNING`, `IMPORTANT`, `SUCCESS`, `DANGER`, `NEUTRAL`), Code blocks (Lowlight syntax highlighting across 15+ languages, Tab indentation, language selector, Copy button), Horizontal rules, Images/Video/Audio/Files (`Attachments/<pageId>/`), Bookmarks, Embeds, GFM Tables (`TableControlsBar`), KaTeX Math Equations, Table of Contents, and Breadcrumbs.
- **Authoring & Links:** Floating selection `EditorBubbleMenu`, `24` `/` slash commands (`SlashCommandMenu`), `@` page mentions (`MentionList`), external hyperlinks (`⌘⇧K` `HyperlinkDialog` + `LinkActionPopover` with safe scheme filtering), hover gutter (`BlockGutterOverlay`: reorder, duplicate, indent/outdent lists & checklists, convert, delete), clickable `kreotion://` & `.md` cross-page links, debounced autosave (`600ms`), `409 CONFLICT` reload/overwrite banners, and `localStorage` draft recovery.
- *Not Implemented:* Multi-column side-by-side layouts and multi-block selection.

### 2.4 Productivity: Task Manager & Focus/Pomodoro Timers *(Implemented)*
- **Task Manager (`TasksView`):** `All`, `Today`, `Upcoming`, and `Completed` views; priority (`Low`, `Medium`, `High`), due dates, optional descriptions, linked page association, standalone JSON/SQLite tasks (`Databases/tasks.json`), bidirectional Markdown `- [ ]` / `- [x]` checkbox sync (`Databases/markdown-task-meta.json`), and live `HomeDashboard` task overview.
- **Focus & Pomodoro Timers (`ProductivityTimerDialog`):** Shared timestamp-driven timer engine (`useProductivityStore`) with customizable countdown presets, Stopwatch mode, customizable Pomodoro cycles (Work / Short Break / Long Break / cycle length), reload state recovery, `document.title` reflection, audio/browser/in-app completion notifications, and session history. *(Note: active chained transitions/notifications require the app window to remain open.)*

### 2.5 Global Search & Command Palette *(Implemented)*
- **Command Palette (`Cmd/Ctrl + K`):** Keyboard-driven `CommandPaletteDialog` over a centralized `command-registry.ts` covering Navigation, Page, context-gated Editor, and Productivity commands.
- **Full-Content Global Search (`Cmd/Ctrl + Shift + F`):** Searches titles, filenames, folder paths, workspace names, tags, metadata, and body text across workspaces using SQLite 7-column `FTS5` with highlighted snippets, scope filter, and index rebuild (`POST /api/search/rebuild`).

### 2.6 Markdown Import & Export *(Implemented)*
- **Import (`ImportMarkdownDialog` & `/api/vault/obsidian/import`):** Import single `.md` files, multi-file batches, nested folders, or Obsidian vaults (`[[Page]]`, `[[Page|Alias]]`, `![[embed]]`, YAML frontmatter, `#tags`), copy local attachments, report missing assets, and resolve duplicates cleanly (`Skip`, `Copy`, or confirmed `Replace`).
- **Export (`VaultSettingsPanel`):** Export active workspace Markdown pages and attachments cleanly to a target host folder.

### 2.7 Notifications, Relational Databases, Templates & AI *(Planned / UI-Only Stubs)*
- **Notifications (`InboxView`):** UI view with filter/empty states exists; `useNotifications` currently returns an empty stub (`items: []`) with no backend storage.
- **Custom Relational Databases & Views (Phases 06–08):** No user-defined property schemas, formulas, rollups, or Table/Board/Calendar/Gallery/Timeline views exist yet.
- **Templates Gallery, Comments/Snapshots, CSV/JSON I/O & Kreotion AI (Phases 10, 12, 13):** Only empty `Templates/` directory and AI/roadmap planning docs exist (`docs/AI_ARCHITECTURE.md`, `docs/ROADMAP.md`).
