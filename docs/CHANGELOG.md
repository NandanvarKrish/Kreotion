# KREOTION — Changelog

All notable changes to KREOTION will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Documentation, Project Brain & README Synchronization (2026-12-15)
#### Changed
- Synchronized root `README.md`, all `9` `/docs/*.md` architecture/specification documents, and `Kreotion-Project-Brain/` with the actual verified local-first codebase (`apps/web`, `apps/api`, `packages/shared`, `scripts/`).
- Documented exact implemented features (Tags, Persistent Recent Pages, 7-col FTS5 Global Search, Command Palette `⌘K`, Task Manager with Markdown `- [ ]` sync, Focus/Pomodoro Timers, CodeBlock upgrade, Hyperlinks, Audit fixes) separately from unimplemented/planned modules (Relational Databases/Views, Collaboration, Kreotion AI, Tauri/Desktop shell).
- Recorded complete verification results in `Kreotion-Project-Brain/04 - Engineering/Documentation Synchronization Audit.md`.

### Complete Codebase Audit, Security Hardening, Bug Fixes & Bundle Optimization (2026-12-15)
#### Fixed / Improved
- **Backend & Storage Integrity (`apps/api`, `packages/shared`, `scripts/start.mjs`):** Serialized all vault API handlers through `vaultManager.withLock`, enabled SQLite `busy_timeout = 5000`, scoped `/attachments/content` strictly to `Attachments/`, enforced MIME and size validation on attachment uploads + sandbox CSP/attachment disposition on active files, bound default HTTP listeners to `127.0.0.1`, fixed sibling-prefix path traversal in `scripts/start.mjs`, sanitized 500 error responses, escaped SQL `LIKE` wildcards, prevented circular parent page moves, fixed `reconcileWorkspacePages` topological/duplicate/swap handling, fixed case-only renames on APFS, added `AtomicWriteFile` temp cleanup, repaired `fractional-index` `'0'`-floor ordering, fixed `bm25` 7-column weights & Unicode FTS search, decoded Obsidian wikilink URIs on import, and hardened YAML frontmatter + Markdown codec round-trips.
- **Frontend Stability, Accessibility & Bundle Split (`apps/web`):** Fixed concurrent-typing draft loss and post-unmount timer leaks in `usePageBlocks`, stopped `EditorContent` from intercepting NodeView/attachment links, fixed Tiptap v3 selection state updates for `Undo`/`Redo` and `TableControlsBar`, prevented `BlockGutterOverlay` menu unmounting on hover/drag and supported task/list indents, fixed Radix inline page rename focus restoration (`SidebarPageTree`), prevented workspace hydration/deletion races (`useWorkspaces`) and descendant trash route stranding (`useWorkspacePages`), isolated timer tick re-renders (`SidebarTimerBadge`, `TopBarTimerChip`), split Vite vendor/route chunks (entry bundle reduced from 1,751 kB to 265 kB), and documented full findings in `Kreotion-Project-Brain/04 - Engineering/Codebase Health Audit.md`.

### Focus Timer & Pomodoro Timer Engine (2026-12-15)
#### Added / Improved
- Upgraded `useProductivityStore` (`apps/web/src/stores/productivity.store.ts`) into a shared timestamp-based timer engine powering both **Focus Timer** (customizable `hours`/`minutes`/`seconds` countdown presets plus an elapsed-time **Stopwatch** mode with real session saving) and **Pomodoro Timer** (customizable work/short-break/long-break intervals, configurable sessions before long break, auto-transition toggle, cycle progress dots, skip session, and cycle reset).
- Added restart recovery (`onRehydrateStorage`), `visibilitychange`/`window.focus` clock reconciliation, single-interval engine synchronization, browser `document.title` reflection, completed-session history persistence (`kreotion-productivity-timer`), and token-deduplicated completion alerts (`apps/web/src/features/productivity/timer-notifications.ts`, `TimerCompletionBanner.tsx`) supporting explicit-permission Browser Notifications, Web Audio chime, and in-app fallback notifications.
- Updated `ProductivityTimerDialog`, `TimerSettingsPanel`, `Sidebar` (`Focus timer` entry with live badge), `TopBar`, and `AppShell` while transparently documenting the web-app limitation that chained auto-transitions and OS notifications only fire while the app remains open (remaining time recovers across reloads via timestamps).

### Simple Task Manager (`All`, `Today`, `Upcoming`, `Completed` + Dashboard Integration) (2026-12-15)
#### Added / Improved
- Replaced the lightweight task modal with a full local-first Task Manager (`apps/web/src/features/productivity/TasksView.tsx`, `hooks/useWorkspaceTasks.ts`, Sidebar `Tasks` item, `/api/workspaces/:id/tasks` REST endpoints) backed by `Workspaces/<Name>/Databases/tasks.json` + SQLite `workspace_tasks` and interoperable with inline Markdown checklists (`Pages/**/*.md` `- [ ]` / `- [x]`) via `markdown_task_meta` without duplicating conflicting sources of truth.
- Added support for task title, optional description, completion toggle, `Low`/`Medium`/`High` priority, optional due date, linked workspace page (gracefully clearing stale page links on page trash/delete), creation/update timestamps, sorting/filtering, task detail dialog, and confirmed deletion.
- Connected `HomeDashboard` (`Tasks overview` section) to live `Due today`, `Overdue`, `Upcoming`, and `Completed` counts plus interactive Today/Overdue completion checkboxes.

### Keyboard-Driven Command Palette & Productivity Tools (2026-12-15)
#### Added / Improved
- Implemented centralized command registry (`apps/web/src/features/commands/command-registry.ts`) powering `CommandPaletteDialog` (`Cmd/Ctrl + K` without Shift to preserve `Cmd/Ctrl + Shift + K` editor hyperlink shortcut), featuring grouped `Navigation`, `Page`, `Editor` (strictly context-gated when an editable `BlockEditor` is mounted), and `Productivity` commands, partial/case-insensitive search, arrow-key navigation, `Enter` execution, `Escape` close, and `<Kbd>` shortcut hints.
- Connected `BlockEditor` to `useEditorActionsStore` (`apps/web/src/stores/editor-actions.store.ts`) so `Insert heading`, `Insert code block`, `Insert checklist`, `Insert table`, and `Insert hyperlink` execute directly on the active Tiptap editor.
- Added real local-first Productivity tools wired to the Command Palette: Task Manager actions (`GET/POST /api/workspaces/:id/tasks`, `PATCH/DELETE /api/workspaces/:id/tasks/:taskId`) syncing real Markdown `taskList` items across `.md` files and SQLite, plus persistent `ProductivityTimerDialog` (`Focus Timer` and `Pomodoro Timer`) backed by `useProductivityStore` with a live TopBar countdown pill.
- Updated Global Search shortcut to `Cmd/Ctrl + Shift + F` (alongside Sidebar `Quick search` and TopBar search button) so Command Palette (`Cmd/Ctrl + K`) and Hyperlink (`Cmd/Ctrl + Shift + K`) operate without shortcut conflicts.

### Global Full-Content Search System (SQLite FTS5 + Cross-Workspace) (2026-12-15)
#### Added / Improved
- Upgraded `pages_fts` in `apps/api/src/vault/vault-sqlite.ts` to index `title`, `file_path` (filenames and folder names), `workspace_name`, `tags_text` (tags + frontmatter metadata), and `body_text` (headings, paragraphs, lists, code blocks) with automatic schema migration and FTS backfill on startup.
- Implemented `searchPagesGlobal`, `querySearchIndex`, and `rebuildSearchIndex` in `apps/api/src/vault/vault-service.ts` supporting multi-word, case-insensitive, and partial-word substring matching, disk-file verification (preventing stale missing-file hits), live incremental updates across edit/rename/move/tag/workspace mutations, and REST endpoints (`GET /api/search`, `POST /api/search/rebuild`).
- Upgraded `SearchCommandDialog` (`apps/web/src/features/shell/components/SearchCommandDialog.tsx`) with 150ms debounced queries, All Workspaces / Current Workspace scope switcher, workspace grouping, highlighted `<mark>` terms in titles and snippets, matched-source badges, result counts, loading/empty/error states, cross-workspace page opening (`openPageInWorkspace`), and one-click index rebuild (plus rebuild control in `VaultSettingsPanel`).

### Persistent Recent Pages Activity Tracking (2026-12-15)
#### Added / Improved
- Added `RecentPageEntrySchema` in `packages/shared/src/schemas/vault.schema.ts` and `recent_pages` SQLite table in `apps/api/src/vault/vault-sqlite.ts` storing lightweight page/workspace references + `last_opened_at` timestamps (zero Markdown duplication, deduplicated by `page_id` upsert).
- Added `recordPageOpen`, `listRecentPages`, `removeRecentPage`, and `clearRecentPages` to `KreotionVaultService` (`apps/api/src/vault/vault-service.ts`), synced cleanly with `.kreotion/metadata/recent-activity.json` for restart/rebuild durability and automatic pruning of trashed or missing-file pages.
- Exposed REST endpoints (`POST /api/pages/:id/open`, `GET /api/workspaces/:id/recent`, `DELETE /api/workspaces/:id/recent/:pageId`, `DELETE /api/workspaces/:id/recent`) in `apps/api/src/server.ts`.
- Connected real recent visit tracking in `PageViewShell`, added `SidebarRecentSection` (`apps/web/src/features/shell/components/SidebarRecentSection.tsx`), and wired `HomeDashboard` `"Recently visited"` to live recent-open activity with workspace/folder location context (`formatPageLocation`), individual entry removal, and confirmed clear-history dialog.

### Complete Tags System (YAML Frontmatter + Derived Index) (2026-12-15)
#### Added / Improved
- Added shared tag normalization, deduplication, and YAML frontmatter read/write helpers in `packages/shared/src/utils/tags.ts` along with Zod contracts (`WorkspaceTagSummarySchema`, `CreateWorkspaceTagRequestSchema`, `RenameWorkspaceTagRequestSchema`, `DeleteWorkspaceTagRequestSchema`, optional `PageNode.tags`, and `UpdatePageRequest.tags`).
- Added derived SQLite `page_tags` index in `apps/api/src/vault/vault-sqlite.ts`, synced directly from Markdown YAML frontmatter during vault reconciliation, page updates, and Obsidian/Markdown imports (`vault-service.ts`, `vault-import.ts`) with REST endpoints (`GET/POST/PATCH/DELETE /api/workspaces/:id/tags`, `?tags=` filter on `/api/workspaces/:id/pages`).
- Implemented global tag creation (`workspace.json` catalog), global rename and safe delete rewriting affected `.md` frontmatter cleanly without disturbing unrelated metadata or note content.
- Built `SidebarTagsSection` (`apps/web/src/features/shell/components/SidebarTagsSection.tsx`) for sidebar tag listing with live page counts, multi-tag AND filtering, inline creation/rename, confirmation dialog on delete, and filtered matching pages view, plus `PageTagsEditor` (`apps/web/src/features/navigation/components/PageTagsEditor.tsx`) inside `PageViewShell` and tag pills/filter strip in `HomeDashboard`.

### External Hyperlinks & Security Hardening (2026-12-15)
#### Added / Improved
- Added `HyperlinkDialog` (`Link text`, `URL`, `Apply`, `Cancel`, `Remove link`) and floating `LinkActionPopover` (`Open`, `Copy URL`, `Edit`, `Remove`) in `apps/web/src/features/editor/components/HyperlinkDialog.tsx` + `utils/hyperlink.ts`, accessible from the top editor toolbar (`Link`), `EditorBubbleMenu`, `/` slash commands (`Hyperlink`), and `⌘⇧K`.
- Added `normalizeExternalLinkUrl()` in `packages/shared/src/schemas/editor.schema.ts` and upgraded `markdown-codec.ts` link parsing/serialization to handle parentheses (`Markdown_(software)`), query parameters, formatted link wrappers (`**[OpenAI](https://openai.com)**`), and explicit blocking of `javascript:`, `data:`, and `vbscript:` schemes.

### Advanced Markdown Editor & Code Block Upgrade (2026-12-14)
#### Added / Improved
- Upgraded `CodeBlockView` (`apps/web/src/features/editor/views/CodeBlockView.tsx` + `utils/code-languages.ts`) with full language support (`Python`, `JavaScript`, `TypeScript`, `Java`, `C`, `C++`, `HTML`, `CSS`, `JSON`, `SQL`, `Bash`, `Rust`, `Go`, `Markdown`, `YAML`, `Plain text`), alias normalization, fallback preservation for unsupported languages, and one-click clipboard copy.
- Enabled `CodeBlockLowlight` tab/shift-tab indentation (`enableTabIndentation: true`, `tabSize: 4`), `defaultLanguage: 'plaintext'`, and smart Enter leading-whitespace continuation in `BlockEditor.tsx`, plus complete light/dark `.hljs-*` syntax token CSS in `apps/web/src/index.css`.
- Upgraded `markdown-codec.ts` with fence-aware code block parsing/serialization (` ``` ` and `~~~~`, preserving language identifiers and whitespace) and Obsidian callout support (`INFO`, `NOTE`, `TIP`, `WARNING`, `IMPORTANT`, `SUCCESS`, `DANGER`, `NEUTRAL`).
- Upgraded `CalloutBlockExtension` / `CalloutBlockView`, added `Inline code` and `Checklist` keywords to `slash-commands.ts`, suppressed `/` slash popups inside code blocks & inline code (`SlashCommandExtension.ts`), added keyboard scroll-into-view in `SlashCommandMenu.tsx`, surfaced quick Highlight button & shortcut tooltips in `EditorBubbleMenu.tsx`, and added row-above / column-left tooltips in `TableControlsBar.tsx`.

### Markdown File & Obsidian Vault Import (2026-12-12)
#### Added
- Implemented complete Markdown file and folder/Obsidian vault import engine in `apps/api/src/vault/vault-import.ts` wired into `KreotionVaultService` (`previewMarkdownImport`, `executeMarkdownImport`) and exposed via `POST /api/workspaces/:id/import/preview` and `POST /api/workspaces/:id/import/execute`.
- Upgraded shared Markdown codec (`packages/shared/src/markdown/markdown-codec.ts`) and schemas (`packages/shared/src/schemas/vault.schema.ts`) to support GFM pipe tables, nested lists and checklists, Obsidian highlights (`==...==`), foldable callouts, `[[Page]]` / `[[Page|Alias]]` wikilinks, `![[embed]]`, `#tag` extraction, `extractMarkdownReferences()`, and internal `kreotion://page/<id>` link resolution on save/import.
- Added `ImportMarkdownDialog` (`apps/web/src/features/workspace/components/ImportMarkdownDialog.tsx` + `utils/import-files.ts`) accessible from both `Sidebar` and `WorkspaceSwitcher`, supporting single/multiple `.md` file import and `webkitdirectory` folder/Obsidian vault import, destination workspace creation/selection, Obsidian detection badge, folder structure preview, duplicate conflict resolution (`skip`, `copy`, `replace` with explicit overwrite confirmation), missing attachment detection, progress reporting, and import summary.
- Updated `BlockEditor` (`apps/web/src/features/editor/components/BlockEditor.tsx`) with `kreotion://` and relative `.md` link URI validation and click navigation across imported workspace pages.
- Added unit and integration tests across `packages/shared/src/markdown.test.ts`, `apps/api/src/vault/vault-import.test.ts`, `apps/web/src/features/workspace/__tests__/ImportMarkdownDialog.test.tsx`, and `apps/web/src/features/editor/__tests__/BlockEditor.test.tsx`.

### Local-First Vault Architecture (Markdown + YAML Frontmatter + SQLite + Local Filesystem) (2026-12-12)
#### Added
- Implemented Obsidian-compatible local vault storage engine in `apps/api/src/vault/` (`vault-fs.ts`, `vault-sqlite.ts`, `vault-service.ts`) backed by Node.js built-in `node:sqlite` (`DatabaseSync` with WAL mode, foreign keys, and FTS5) and atomic temp+rename filesystem writes.
- Created vault directory structure (`<VaultRoot>/.kreotion/{config.json,metadata/,index.db}` and `Workspaces/<Workspace Name>/{workspace.json,Pages/,Databases/,Attachments/,Templates/}`) with automatic initialization, active workspace persistence in `.kreotion/config.json`, filesystem-to-SQLite reconciliation, and corrupted config/frontmatter recovery.
- Added shared YAML frontmatter parser/serializer (`packages/shared/src/markdown/yaml-frontmatter.ts`), Markdown <-> ProseMirror block codec (`packages/shared/src/markdown/markdown-codec.ts`), and vault/API Zod contracts (`packages/shared/src/schemas/vault.schema.ts`).
- Exposed local vault REST endpoints in `apps/api/src/server.ts` (`/api/vault`, `/api/vault/open`, `/api/vault/active-workspace`, `/api/vault/obsidian/import`, `/api/workspaces/*`, `/api/pages/*`, `/api/workspaces/:id/search`, `/api/workspaces/:id/attachments*`, `/api/workspaces/:id/export`) with serialized write locking to prevent concurrent rename races.
- Added `VaultSettingsPanel` in `SettingsDialog` (`Local Vault` tab) for vault directory switching, Obsidian vault import, and workspace Markdown export, wired SQLite FTS5 search into `SearchCommandDialog`, connected `apps/web` services (`workspace.service.ts`, `pages.service.ts`, `blocks.service.ts`, `media.service.ts`), configured Vite `/api` proxying, and added `scripts/dev.mjs` so `npm run dev` runs both backend and frontend together.

### Complete BaaS Removal & Honest Unconfigured-Backend State (2026-12-12)
#### Removed
- Removed the external BaaS client SDK and transitive dependencies from `apps/web`, `apps/api`, and `package-lock.json`.
- Removed external BaaS migrations/configuration, `apps/web/.env`, client initializers, generated DB type definitions, BaaS setup notice, API client factory, and all environment variables referencing the removed BaaS provider.
- Removed Realtime channel subscriptions from `useWorkspaces`, `useWorkspacePages`, and `usePageBlocks`, plus unbacked workspace endpoints from `apps/api/src/server.ts`.

#### Changed
- Replaced client database and object storage service implementations (`workspace.service.ts`, `pages.service.ts`, `blocks.service.ts`, `media.service.ts`) with `BackendNotConfiguredError` boundaries in `apps/web/src/lib/api-client.ts` so operations never return mock data or simulate CRUD success until a replacement backend is wired.
- Preserved KREOTION's complete UI shell (`AppShell`, `Sidebar`, `TopBar`, `HomeDashboard`, `InboxView`, `PageViewShell`, `SettingsDialog`, `SearchCommandDialog`, `TrashPopover`, `WorkspaceSettingsPanel`, `WorkspaceEmptyOnboarding`) and full Tiptap `BlockEditor` architecture, updating tests (`AppShell.test.tsx`, `BlockEditor.test.tsx`, `WorkspaceAndPages.test.tsx`, `server.test.ts`) and all `/docs/*.md` files.

### Authentication Removal & Direct Workspace Entry (2026-12-12)
#### Removed
- Removed login, signup, email verification, password recovery, session verification, auth listeners, `AuthGate`, `ProfileSettingsPanel`, `UserProfileMenu`, `AcceptInvitationView`, `MembersSettingsPanel`, `useWorkspaceMembers`, and `apps/api` JWT/RBAC auth middleware.

### Phase 04 — Advanced Block-Based Editor (2026-12-08)
#### Added
- Added shared base-62 fractional indexing (`fractional-index.ts`), editor Zod contracts (`editor.schema.ts`), and ProseMirror <-> `blocks` incremental diff engine (`block-diff.ts`) in `@kreotion/shared`.
- Built Tiptap + ProseMirror `BlockEditor` with stable UUID `blockId` preservation (`BlockIdentityExtension`), `Cmd/Ctrl+D` duplication, undo/redo, and 17+ block types: Paragraph, Headings 1–3, Bulleted/Numbered/To-do/Toggle lists, Quote, Callout, Divider, Code Block (Lowlight syntax highlighting, language selector, Copy), Media Blocks (Image, Video, Audio, File with MIME/size validation and signed-URL contract), Bookmark, Embed, Table (with dynamic controls), KaTeX Equation, Table of Contents, and Breadcrumb.
- Added contextual `EditorBubbleMenu`, searchable categorized `/` `SlashCommandMenu`, `@` Mentions, and hover `BlockGutterOverlay` (`+` insert, drag-and-drop block reordering, duplicate, delete, indent/outdent, move up/down, copy anchor link).
- Implemented debounced autosave (`usePageBlocks`) with strict confirmed `Saved` state, exponential-backoff retry, `SaveConflictError` resolution banner, and interrupted-save local draft recovery.

### Phase 02 — Workspace Management & Contracts (2026-12-08)
#### Added
- Expanded `@kreotion/shared` with workspace and permission Zod contracts and built `WorkspaceSettingsPanel` (rename, description, icon, confirmed delete) and `WorkspaceEmptyOnboarding`.

### Phase 01 — Design System & Application Shell (2026-12-05)
#### Added
- Initialized npm workspace monorepo (`apps/web`, `apps/api`, `packages/shared`) with strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESLint 9, and Vitest.
- Implemented KREOTION design tokens (`tokens.css`) with Light, Dark, and System theme support and FOUC-free persistence.
- Built reusable shadcn/ui + Radix primitives (`Button`, `Input`, `DropdownMenu`, `Dialog`, `Tooltip`, `Popover`, `NavItem`, `Card`, `Avatar`, `Badge`, `ContextMenu`, `Skeleton`, `Sheet`, `Separator`, `Kbd`) and common components (`EmptyState`, `ErrorBoundary`, `KreotionLogo`).
- Built complete application shell (`Sidebar`, `SidebarPageTree`, `WorkspaceSwitcher`, `TopBar`, `SearchCommandDialog`, `SettingsDialog`, `TrashPopover`, `HomeDashboard`, `InboxView`, `PageViewShell`) with loading, empty, and error states.

### Phase 00 — Architecture and Foundation (2026-12-05)
#### Added
- Established system architecture, repository layout, and module boundaries in [ARCHITECTURE.md](./ARCHITECTURE.md).
- Defined product vision, personas, and requirements in [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md).
- Created 16-phase implementation roadmap in [ROADMAP.md](./ROADMAP.md).
