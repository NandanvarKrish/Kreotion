---
title: Environment Configuration
type: integration
status: verified
tags:
  - kreotion
  - environment
  - config
related:
  - "[[Development Workflow]]"
  - "[[Application Initialization]]"
  - "[[Security Architecture]]"
---

# Environment Configuration

> **Note:** Zero secrets, passwords, or API tokens exist in the codebase. Only variable names and purposes are documented below.

---

## Backend & Orchestration Variables (`apps/api/src/config/env.ts`, `scripts/`, & `.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | Runtime environment (`development`, `test`, `production`). |
| `HOST` | `127.0.0.1` | Host interface bound by `apps/api` and dev/start scripts. |
| `PORT` | `4000` | HTTP port bound directly by `apps/api`. |
| `API_PORT` | `4000` | Port used by `scripts/dev.mjs` and `scripts/start.mjs` when spawning `apps/api` (web UI runs on `127.0.0.1:3000`). |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed browser origin for `Access-Control-Allow-Origin` *(note: `apps/api/.env.example` still lists `:5173`, whereas `env.ts` defaults to `http://localhost:3000`)*. |
| `KREOTION_VAULT_PATH` | `~/KreotionVault` | Default local vault root directory (unless overridden by `~/.kreotion/app-settings.json`). |

## Frontend Variables (`apps/web/.env.example` & `api-client.ts`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_API_URL` | `""` (empty -> Vite `/api` proxy) | Optional explicit origin prefix prepended to `/api/...` URLs when served without Vite proxy (`127.0.0.1:3000` proxies `/api` and `/health` to `127.0.0.1:4000`). |

---

## Source Code References

- `apps/api/src/config/env.ts` & `apps/api/.env.example` — Zod-validated backend env schema.
- `apps/web/.env.example` & `apps/web/src/lib/api-client.ts` — Frontend API base resolution.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#06 - Integrations|06 - Integrations]]
- **Related Documents:** [[Development Workflow]] · [[Application Initialization]] · [[Security Architecture]]
