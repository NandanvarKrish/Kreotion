---
title: Workspace Management
type: feature
status: verified
tags:
  - kreotion
  - feature
  - workspace
related:
  - "[[System Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Workspace Data Model]]"
  - "[[Local Vault Management]]"
---

# Workspace Management

> **Status:** VERIFIED (`apps/web` + `apps/api` + `packages/shared`)

Creates, lists, switches, renames, configures, and deletes local workspaces backed by filesystem folders + SQLite records.

---

## Feature Traceability Map

- **UI Entry Points:** `WorkspaceSwitcher` (`apps/web/src/features/shell/components/WorkspaceSwitcher.tsx`), `WorkspaceEmptyOnboarding` (`workspace/components/WorkspaceEmptyOnboarding.tsx`), `WorkspaceSettingsPanel` inside `SettingsDialog`.
- **State / Hooks:** `useWorkspaces` (`features/workspace/hooks/useWorkspaces.ts`), `useShellStore.activeWorkspaceId` (`stores/shell.store.ts`).
- **Frontend Service:** `workspace.service.ts` (`fetchOpenWorkspaces`, `createWorkspace`, `updateWorkspace`, `deleteWorkspace`, `persistActiveWorkspace`).
- **API Endpoints (`apps/api/src/server.ts`):** `GET /api/workspaces`, `POST /api/workspaces`, `PATCH /api/workspaces/:id`, `DELETE /api/workspaces/:id`, `POST /api/vault/active-workspace`.
- **Storage (`KreotionVaultService`):** Writes `Workspaces/<Folder>/workspace.json`, `.kreotion/metadata/<id>.json`, subdirectories (`Pages/`, `Databases/`, `Attachments/`, `Templates/`), SQLite `workspaces` table, and `.kreotion/config.json` (`activeWorkspaceId`).
- **Shared Schemas:** `CreateWorkspaceInputSchema`, `UpdateWorkspaceInputSchema`, `WorkspaceSummarySchema` (`packages/shared/src/schemas/workspace.schema.ts`).

---

## How It Works

1. **Create:** Allocates unique disk folder name (`allocateUniqueEntryName`), writes `workspace.json` + `.kreotion/metadata/<id>.json` (which also persists `tagCatalog`), creates subdirectories (`Pages/`, `Databases/`, `Attachments/`, `Templates/`), inserts SQLite row, updates `.kreotion/config.json` `activeWorkspaceId`, and updates React Query + `useShellStore`.
2. **Rename:** Checks sanitized folder name changes and atomically renames `Workspaces/<old>` -> `Workspaces/<new>` while updating JSON metadata and SQLite row.
3. **Switch:** Updates `useShellStore.activeWorkspaceId` (resets `activeRoute` to `{ kind: 'home' }`) and asynchronously persists active workspace to `.kreotion/config.json`. Switchable from `WorkspaceSwitcher` or `Cmd/Ctrl+K` [[Search and Command Palette|CommandPaletteDialog]].
4. **Delete:** Requires typing the exact workspace name in `WorkspaceSettingsPanel`. Cascade-deletes SQLite `workspaces` -> `pages` -> `blocks` -> `attachments` -> `page_tags` -> `recent_pages` -> `workspace_tasks` -> `markdown_task_meta` -> `pages_fts`, removes metadata JSON and workspace folder recursively, and resets `activeWorkspaceId` if active.

## Limitations

- Single-user mode always returns `role: 'owner'` and `memberCount: 1`; member management & invitations are not implemented (`[[User Profile Model]]`).

## Source Code References

- `apps/api/src/vault/vault-service.ts` — `listWorkspaces`, `createWorkspace`, `updateWorkspace`, `deleteWorkspace`, `setActiveWorkspace`.
- `apps/web/src/features/workspace/hooks/useWorkspaces.ts` — React Query workspace lifecycle.
- `apps/web/src/features/workspace/components/WorkspaceSettingsPanel.tsx` — Name/icon/description edit & confirmed delete UI.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[System Architecture]] · [[Local First Architecture]] · [[Workspace Data Model]] · [[Local Vault Management]]
