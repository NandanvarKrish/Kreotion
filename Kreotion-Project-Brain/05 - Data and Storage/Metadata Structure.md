---
title: Metadata Structure
type: data
status: verified
tags:
  - kreotion
  - metadata
  - json
  - yaml
related:
  - "[[Data Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Workspace Data Model]]"
  - "[[Markdown Storage]]"
---

# Metadata Structure

JSON and YAML metadata configuration files stored inside the local vault and user config directory.

---

## 1. Host Settings (`~/.kreotion/app-settings.json`)
- Managed by `VaultManager` (`apps/api/src/server.ts`).
- Schema: `{ "vaultPath": "<absolute path>" }`
- Persists the user's selected vault root directory across `apps/api` server restarts. (Skipped when `settingsPath === null` in tests).

## 2. Vault Configuration (`<VaultRoot>/.kreotion/config.json`)
- Schema (`VaultConfigJson`): `{ vaultVersion: 1, activeWorkspaceId: string | null, createdAt: ISO, updatedAt: ISO }`.
- Missing file is auto-generated; invalid JSON is backed up to `config.corrupted-<timestamp>.json` cleanly.

## 3. Workspace Metadata & Databases (`workspace.json`, `.kreotion/metadata/<id>.json`, `Databases/`)
- Schema (`WorkspaceMetadataJson`): `{ id, name, description, slug, icon, createdAt, updatedAt, tagCatalog?: string[] }`.
- Written redundantly to both `Workspaces/<Folder>/workspace.json` and `.kreotion/metadata/<workspaceId>.json` via `persistWorkspaceMetadataFiles`.
- Recent history mirror: `.kreotion/metadata/recent-activity.json` stores `{ workspaceId, pageId, lastOpenedAt }` references hydrated into `recent_pages` on vault reconciliation.
- Task stores: `Workspaces/<Folder>/Databases/tasks.json` (standalone tasks) and `Workspaces/<Folder>/Databases/markdown-task-meta.json` (due date / priority / description overlay for Markdown checklist tasks) act as durable disk sources hydrated into `workspace_tasks` and `markdown_task_meta`.

## 4. Page Metadata (YAML Frontmatter in `.md` + `pages.frontmatter_json` + `page_tags`)
- Reserved Kreotion frontmatter properties + `tags` array + arbitrary user/Obsidian custom properties preserved across round-trips (`[[Tags System]]`).

## Source Code References

- `apps/api/src/server.ts` — `~/.kreotion/app-settings.json` persistence.
- `apps/api/src/vault/vault-service.ts` — `VaultConfigJson`, `WorkspaceMetadataJson`, `buildPageFrontmatter`.
- `packages/shared/src/markdown/yaml-frontmatter.ts` — Frontmatter parsing and serialization.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Data Architecture]] · [[Local First Architecture]] · [[Workspace Data Model]] · [[Markdown Storage]]
