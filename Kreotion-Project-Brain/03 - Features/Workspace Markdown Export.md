---
title: Workspace Markdown Export
type: feature
status: verified
tags:
  - kreotion
  - feature
  - export
  - markdown
related:
  - "[[Import and Export Pipeline]]"
  - "[[Local Vault Management]]"
  - "[[Markdown Storage]]"
---

# Workspace Markdown Export

> **Status:** VERIFIED (`apps/api` + `VaultSettingsPanel.tsx`)

Exports active Markdown pages (`Pages/`) and workspace binary assets (`Attachments/`) cleanly to any local destination folder.

---

## Feature Traceability Map

- **UI Entry Point:** `SettingsDialog` (`Local Vault` tab) -> `VaultSettingsPanel` (`Export Workspace as Markdown` form).
- **Hook & Service:** `useWorkspaces.exportMarkdown`, `exportWorkspaceMarkdown` (`workspace.service.ts`).
- **API Endpoint:** `POST /api/workspaces/:id/export` (`WorkspaceExportRequestSchema`).
- **Backend Implementation:** `KreotionVaultService.exportWorkspaceMarkdown()` (`apps/api/src/vault/vault-service.ts`).

---

## How It Works

1. Queries all non-deleted pages (`WHERE workspace_id = ? AND is_deleted = 0`).
2. Copies each `.md` file from `Pages/...` (preserving subfolder tree and YAML frontmatter) into `<targetPath>/...` using `atomicWriteFile`.
3. Recursively copies `Attachments/...` into `<targetPath>/Attachments/...`.
4. Returns `{ workspaceId, exportPath, exportedPages, exportedAttachments }`.

## Limitations

- Requires typing a host filesystem path manually in `VaultSettingsPanel` rather than triggering a browser `.zip` download.
- Does not export deleted/trashed pages or empty `Databases/` / `Templates/` folders.

## Source Code References

- `apps/api/src/vault/vault-service.ts` — `exportWorkspaceMarkdown`.
- `apps/web/src/features/workspace/components/VaultSettingsPanel.tsx` — Export target form and summary notice.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Import and Export Pipeline]] · [[Local Vault Management]] · [[Markdown Storage]]
