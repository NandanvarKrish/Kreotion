---
title: User Workflows
type: product
status: verified
tags:
  - kreotion
  - workflows
  - ux
related:
  - "[[User Experience]]"
  - "[[Feature Inventory]]"
  - "[[Workspace Management]]"
  - "[[Markdown and Obsidian Import]]"
---

# User Workflows

Verified end-to-end user journeys supported in the live UI + local API server.

---

## Workflow 1: First-Time Vault Launch & Workspace Setup
1. User runs `npm run dev` (launches `apps/api` on `:4000` and Vite on `:5173`).
2. `KreotionVaultService.open()` creates `~/KreotionVault/.kreotion/{config.json,metadata/,index.db}` and `Workspaces/`.
3. Web UI queries `/api/vault` & `/api/workspaces`. When empty, `WorkspaceEmptyOnboarding` collects name/icon/description -> `POST /api/workspaces` creates `workspace.json` + subdirs + SQLite row and switches directly to `HomeDashboard`.

## Workflow 2: Authoring Nested Pages & Rich Blocks
1. User clicks `+` in Sidebar or `New page` on `HomeDashboard` -> `POST /api/workspaces/:id/pages`.
2. `PageViewShell` renders editable page title (saved on `onBlur` or `Enter` via `PATCH /api/pages/:id`), sub-page chips, `+ Add sub-page`, and `BlockEditor`.
3. User types `/` (`SlashCommandMenu`) or `@` (`MentionList`), formats selection (`EditorBubbleMenu`), uploads images/files (`MediaBlockView`), or drags/reorders blocks (`BlockGutterOverlay`).
4. Edits write an immediate `localStorage` draft backup and debounce `600ms` before calling `POST /api/pages/:id/blocks/save`, which updates SQLite `blocks`, `pages.doc_version`, `pages_fts`, and rewrites the `.md` file on disk.

## Workflow 3: Importing Markdown Files or an Obsidian Vault
1. User opens **Import** from `Sidebar` or `WorkspaceSwitcher` (`ImportMarkdownDialog`).
2. User chooses either individual/multiple `.md` (+ asset) files or an entire folder / Obsidian vault (`webkitdirectory`).
3. Client strips common root prefix, reads text & base64 attachments, and sends preview to `POST /api/workspaces/:id/import/preview`.
4. Dialog displays Obsidian badge, note/attachment/link counts, folder tree, missing attachments, and duplicate conflicts (`Skip`, `Import as copies`, or `Replace existing pages` with mandatory confirmation checkbox).
5. On `Import to Workspace`, `POST /api/workspaces/:id/import/execute` persists `.md` notes, YAML frontmatter, tags, `Attachments/imported/...`, SQLite `blocks`, `page_links`, and `pages_fts`, invalidates React Query caches, and displays a detailed summary.

## Workflow 4: Search, Navigation, Trash & Recovery
- `Cmd+K` opens `SearchCommandDialog`, querying `GET /api/workspaces/:id/search?q=...` (SQLite FTS5 snippets).
- Clicking internal `kreotion://page/...` or relative `.md` links inside `BlockEditor` navigates directly to the linked page.
- `Move to Trash` soft-deletes page + descendants (`isDeleted: true`); `TrashPopover` filters, restores, or permanently deletes them from disk + SQLite.

---

## Source Code References

- `scripts/dev.mjs` — Combined startup entrypoint (`npm run dev`).
- `apps/web/src/features/shell/components/AppShell.tsx` — Main workflow coordinator.
- `apps/web/src/features/workspace/components/ImportMarkdownDialog.tsx` — Import UI flow.
- `apps/web/src/features/editor/hooks/usePageBlocks.ts` — Autosave & draft recovery flow.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#01 - Product|01 - Product]]
- **Related Documents:** [[User Experience]] · [[Feature Inventory]] · [[Workspace Management]] · [[Markdown and Obsidian Import]]
