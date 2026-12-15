---
title: Application Initialization
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - startup
related:
  - "[[Frontend Architecture]]"
  - "[[System Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Theme and Appearance]]"
---

# Application Initialization

Exact startup sequence across both local dev/runtime processes (`apps/api` and `apps/web`).

---

## 1. Combined Startup (`scripts/dev.mjs` & `scripts/start.mjs`)
`npm run dev` executes `node scripts/dev.mjs`, spawning `apps/api` (`tsx watch src/server.ts` on `127.0.0.1:4000`) and `apps/web` (`vite` on `127.0.0.1:3000`). `npm run start` executes `node scripts/start.mjs` to serve the built static web bundle and API proxy together on `127.0.0.1:3000`.

## 2. Backend Initialization (`apps/api`)
1. `apps/api/src/server.ts` executes `loadEnv()` (`NODE_ENV`, `HOST` default `127.0.0.1`, `PORT` default `4000`, `CORS_ORIGIN` default `http://localhost:3000`, `KREOTION_VAULT_PATH` default `~/KreotionVault`).
2. `VaultManager` reads `~/.kreotion/app-settings.json` (if present and `settingsPath !== null`) to restore any previously opened custom `vaultPath`.
3. `KreotionVaultService.open(activeVaultRoot)` ensures `.kreotion/`, `.kreotion/metadata/`, and `Workspaces/` exist, initializes `.kreotion/config.json`, opens `.kreotion/index.db` via `VaultSqliteIndex` (`WAL`, `busy_timeout = 5000`, `PRAGMA foreign_keys = ON`, 9 tables + 7-col FTS5 schema creation), and calls `reconcileVault()` to synchronize disk workspaces, Markdown pages, tags, recent history, and tasks into SQLite.
4. `server.listen(env.PORT, host)` binds HTTP listener on `127.0.0.1:4000`.

## 3. Frontend Initialization (`apps/web`)
1. **Pre-paint (`apps/web/index.html`):** Inline `<script>` reads `localStorage['kreotion-theme']` before React mounts, resolves `'system'` against `window.matchMedia('(prefers-color-scheme: dark)')`, and toggles `.dark` on `<html>`.
2. **React Mount (`apps/web/src/main.tsx` -> `App.tsx`):** Initializes `QueryClient` (`staleTime: 30_000`, `retry: 1`) and renders `<AppShell />`.
3. **`AppShell` Data Boot (`useWorkspaces` & `useWorkspacePages`):**
   - Parallel queries run: `GET /api/vault` (triggers `vault.reconcileVault()` and returns `VaultInfo`) and `GET /api/workspaces`.
   - `AppShell` registers global `Cmd/Ctrl+K` (Command Palette), `Cmd/Ctrl+Shift+F` (Global Search), and `Cmd/Ctrl+\` (toggle sidebar) listeners, runs `useProductivityStore` timer completion interval, and attaches OS dark/light change listener.
   - Active workspace selection priority in `useWorkspaces`: persisted `shellStore.activeWorkspaceId` (if valid) -> `vaultInfo.activeWorkspaceId` -> `workspaces[0]` -> `null` (renders `WorkspaceEmptyOnboarding`).

---

## Source Code References

- `scripts/dev.mjs` — Combined dev process spawner.
- `apps/api/src/server.ts` — `startApiServer`, `VaultManager.getService()`.
- `apps/api/src/vault/vault-service.ts` — `KreotionVaultService.open()`.
- `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/features/shell/components/AppShell.tsx` — Client bootstrap chain.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[Frontend Architecture]] · [[System Architecture]] · [[Local First Architecture]] · [[Theme and Appearance]]
