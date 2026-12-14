# KREOTION — Changelog

All notable changes to KREOTION will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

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
