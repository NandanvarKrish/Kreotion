---
title: Workspace Data Model
type: data
status: verified
tags:
  - kreotion
  - data-model
  - workspace
  - pages
related:
  - "[[Workspace Management]]"
  - "[[Page Hierarchy and Navigation]]"
  - "[[SQLite Schema]]"
  - "[[Metadata Structure]]"
---

# Workspace Data Model

Verified runtime data models across TypeScript Zod contracts (`@kreotion/shared`) and SQLite (`vault-sqlite.ts`).

---

## Core Entities

1. **Workspace (`WorkspaceSummary` <-> SQLite `workspaces` & `workspace.json`):**
   - `id` (UUID), `name` (1–80 chars), `description` (max 500), `slug`, `icon` (nullable), `folder_name` (unique disk folder inside `Workspaces/`), `created_at`, `updated_at`.
   - API response enriches `role: 'owner'` and `memberCount: 1`.
2. **Page (`PageNode` <-> SQLite `pages` + `.md` YAML frontmatter):**
   - `id` (UUID), `workspaceId`, `parentId` (nullable self-FK `ON DELETE CASCADE`), `title`, `icon`, `kind` (`document` | `database` | `database_row`), `visibility` (`private` | `workspace` | `shared`), `isFavorite` (0/1), `isDeleted` (0/1), `deleted_at`, `orderKey` (base-62 string), `doc_version` (integer >= 1), `file_path` (unique inside workspace, e.g. `Pages/Architecture/Specs.md`), `frontmatter_json` (preserved custom YAML keys & `#tags`), `content_hash` (`sha256` hex), `created_at`, `updated_at`.
3. **Block (`BlockRecord` <-> SQLite `blocks`):**
   - `id` (UUID), `workspaceId`, `pageId` (FK `ON DELETE CASCADE`), `parentBlockId`, `type` (`17` types in `BlockTypeSchema`), `orderKey`, `content_json` (ProseMirror inline/children payload), `props_json` (node attrs e.g. `level`, `language`, `tone`, `latex`, `storagePath`), `plain_text`, `version`, `isDeleted`, `created_at`, `updated_at`.
4. **Attachment (`PageMedia` <-> SQLite `attachments`):**
   - `id`, `workspaceId`, `pageId` (FK `ON DELETE CASCADE`), `blockId`, `relative_path` (unique inside workspace), `file_name`, `mime_type`, `size_bytes`, `media_kind`, `created_at`.
5. **Internal Link (`page_links`):**
   - `source_page_id` (FK `ON DELETE CASCADE`), `target_page_id` (FK `ON DELETE SET NULL`), `link_text`, composite PK `(source_page_id, link_text)`.

---

## Source Code References

- `packages/shared/src/schemas/workspace.schema.ts`, `editor.schema.ts`, `vault.schema.ts` — Runtime Zod models.
- `apps/api/src/vault/vault-sqlite.ts` — Authoritative SQL row interfaces & DDL.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Workspace Management]] · [[Page Hierarchy and Navigation]] · [[SQLite Schema]] · [[Metadata Structure]]
