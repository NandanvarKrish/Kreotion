---
title: Tags System
type: feature
status: verified
tags:
  - kreotion
  - feature
  - tags
  - metadata
related:
  - "[[Markdown Storage]]"
  - "[[Metadata Structure]]"
  - "[[Search and Command Palette]]"
  - "[[Page Hierarchy and Navigation]]"
---

# Tags System

> **Status:** VERIFIED (`apps/web/src/features/navigation/components/PageTagsEditor.tsx`, `apps/web/src/features/shell/components/SidebarTagsSection.tsx`, `apps/api/src/vault/vault-service.ts`)

Local-first page tagging and workspace tag organization backed canonically by Markdown YAML frontmatter (`tags: [...]`), with derived SQLite indexing (`page_tags`) and `workspace.json` `tagCatalog` synchronization.

---

## Purpose & Functionality

- **Normalize & Deduplicate Tags:** `packages/shared/src/utils/tags.ts` (`normalizeTagName`, `normalizeTagList`) normalizes tags into lowercase hyphenated slugs (stripping leading `#`, collapsing spaces, supporting Obsidian `#tag` and nested `#project/sub` syntax).
- **Per-Page Tag Assignment (`PageTagsEditor.tsx`):** Add existing or new tags, autocomplete from workspace tag counts, and remove tags directly inside `PageViewShell`.
- **Workspace Tag Management (`SidebarTagsSection.tsx`):** Lists all workspace tags with live page counts, supports creating workspace-level catalog tags, renaming tags globally across every Markdown page + `tagCatalog`, deleting tags globally with confirmation, and multi-tag filtering (`selectedTags` in `useShellStore`).
- **Search & Import Integration:** Syncs `tags` and legacy `tag` YAML frontmatter fields into SQLite `page_tags` and `pages_fts` (`tags_text`) across page edits and Markdown/Obsidian imports.

---

## Feature Traceability Map

- **UI Entry Points:** `SidebarTagsSection` (`Sidebar`), `PageTagsEditor` (`PageViewShell`), tag filter chips in `HomeDashboard`, tag badges in `SearchCommandDialog`.
- **State / Hook:** `useShellStore` (`selectedTags`, `toggleSelectedTag`, `setSelectedTags`, `clearSelectedTags`); `useWorkspacePages` (`workspaceTags`, `updatePageTags`, `createTag`, `renameTag`, `deleteTag`, filtered `pages` query).
- **Services & API:** `pages.service.ts` -> `GET/POST/PATCH/DELETE /api/workspaces/:id/tags`, `PATCH /api/pages/:id` (`tags`), `GET /api/workspaces/:id/pages?tags=...`.
- **Storage & Shared:** `packages/shared/src/utils/tags.ts`; SQLite `page_tags` table (`PRIMARY KEY (page_id, tag)`); `workspace.json` `tagCatalog`; canonical Markdown YAML `tags` list in `.md` files.

---

## Known Limitations

- Tag operations are workspace-scoped; cross-workspace global tag aggregation is handled only via Global Search (`pages_fts.tags_text`).

---

## Source Code References

- `packages/shared/src/utils/tags.ts` — `normalizeTagName`, `normalizeTagList`, `extractTagsFromFrontmatter`, `setTagsInFrontmatter`.
- `apps/api/src/vault/vault-service.ts` — `listWorkspaceTags`, `createWorkspaceTag`, `renameWorkspaceTag`, `deleteWorkspaceTag`, and `updatePage` tag sync.
- `apps/api/src/vault/vault-sqlite.ts` — `page_tags` table, `syncPageTags`, `removePageTags`.
- `apps/web/src/features/navigation/components/PageTagsEditor.tsx` — Inline page tag editor UI.
- `apps/web/src/features/shell/components/SidebarTagsSection.tsx` — Sidebar tag list, filtering, global rename, and delete dialogs.
- `apps/web/src/features/navigation/__tests__/TagsWorkflow.test.tsx` — Automated tag UI/workflow tests (2 tests).

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Markdown Storage]] · [[Metadata Structure]] · [[Search and Command Palette]] · [[Page Hierarchy and Navigation]]
