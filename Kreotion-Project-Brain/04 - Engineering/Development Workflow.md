---
title: Development Workflow
type: engineering
status: verified
tags:
  - kreotion
  - workflow
  - dev
related:
  - "[[Build System]]"
  - "[[Application Initialization]]"
  - "[[Environment Configuration]]"
---

# Development Workflow

How developers run, debug, and verify KREOTION locally.

---

## Commands
- **`npm run dev`:** Executes `scripts/dev.mjs`, launching `apps/api` (`tsx watch src/server.ts` on `127.0.0.1:4000`) and `apps/web` (`vite` on `127.0.0.1:3000`, proxying `/api` and `/health` to `127.0.0.1:4000`).
- **`npm run start`:** Executes `scripts/start.mjs`, serving the production Vite build (`apps/web/dist`) + local API on `127.0.0.1:3000`.
- **`npm run dev:api` / `npm run dev:web`:** Launch backend or frontend independently.
- **Verification Gate:** `npm run build && npm run typecheck && npm run lint && npm test`.

## Runtime Vault Path Behavior
- Note for local development: `VaultManager` reads `~/.kreotion/app-settings.json` (`vaultPath`) first; if present on the developer machine, it overrides `KREOTION_VAULT_PATH` until switched via `POST /api/vault/open` or removed.

## Source Code References

- `scripts/dev.mjs` — Unified dev spawner.
- `scripts/start.mjs` — Unified production runner.
- `apps/api/package.json` — `tsx watch src/server.ts` hot reload.
- `apps/web/vite.config.ts` — Vite dev server (`127.0.0.1:3000`) and `/api` proxy settings.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Build System]] · [[Application Initialization]] · [[Environment Configuration]]
