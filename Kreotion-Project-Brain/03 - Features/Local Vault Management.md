---
title: Local Vault Management
type: feature
status: verified
tags:
  - kreotion
  - feature
  - vault
related:
  - "[[Local First Architecture]]"
  - "[[Workspace Management]]"
  - "[[Data Integrity]]"
  - "[[Desktop Architecture]]"
---

# Local Vault Management

> **Status:** VERIFIED (`apps/api/src/vault/` + `VaultSettingsPanel.tsx`)

Initializes, inspects, reconciles, and switches the active local vault directory on disk.

---

## Feature Traceability Map

- **UI Entry Point:** `SettingsDialog` (`Local Vault` tab) -> `VaultSettingsPanel` (`apps/web/src/features/workspace/components/VaultSettingsPanel.tsx`, including vault switcher and FTS5 `Rebuild search index` action).
- **State / Hooks:** `useWorkspaces` (`vaultQuery`, `switchVault` mutation) and `rebuildSearchIndex` mutation.
- **Frontend Service:** `fetchVaultInfo`, `openVaultDirectory` (`workspace.service.ts`), `rebuildSearchIndexRequest` (`search.service.ts`).
- **API Endpoints:** `GET /api/vault` (triggers `reconcileVault()` then returns `VaultInfo`), `POST /api/vault/open` (switches vault root via `VaultManager.switchVault`), `POST /api/search/rebuild` (forces full FTS5 rebuild).
- **Storage:** `<VaultRoot>/.kreotion/{config.json,index.db,metadata/}` + `~/.kreotion/app-settings.json` persisting `vaultPath` across server restarts.
- **Shared Schemas:** `VaultInfoSchema`, `OpenVaultInputSchema` (`packages/shared/src/schemas/vault.schema.ts`).

---

## How It Works

1. On startup (`VaultManager.getService`), reads `~/.kreotion/app-settings.json` (fallback to `KREOTION_VAULT_PATH`, default `~/KreotionVault`). `VaultManager.withLock(dispatch)` serializes HTTP operations cleanly across live vault switches.
2. `KreotionVaultService.open()` initializes directories/JSON/SQLite and calls `reconcileVault()` (with bounded `addWarning()`, cycle guard, topological parent-child sort, swapped-path staging, `recent_pages` hydration, and `workspace_tasks`/`markdown_task_meta` sync) to index external disk edits.
3. Switching vault opens the new `KreotionVaultService`, closes the prior SQLite connection, saves `{ vaultPath }` in `~/.kreotion/app-settings.json`, clears `activeWorkspaceId` in client store, and invalidates all React Query caches.

## Limitations

- Switching vault paths requires typing an accessible directory path string because browsers cannot grant direct raw host directory paths via web file inputs ([[Desktop Architecture]]).

## Source Code References

- `apps/api/src/server.ts` — `VaultManager` singleton & `~/.kreotion/app-settings.json` handling.
- `apps/api/src/vault/vault-service.ts` — `open`, `getVaultInfo`, `readConfig`, `reconcileVault`.
- `apps/web/src/features/workspace/components/VaultSettingsPanel.tsx` — Vault path switcher UI.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Local First Architecture]] · [[Workspace Management]] · [[Data Integrity]]
