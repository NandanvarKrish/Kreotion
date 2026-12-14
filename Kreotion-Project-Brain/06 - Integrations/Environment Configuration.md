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

## Backend Variables (`apps/api/src/config/env.ts` & `.env.example`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `NODE_ENV` | `development` | Runtime environment (`development`, `test`, `production`). |
| `PORT` | `4000` | HTTP port bound by `apps/api`. |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origin for `Access-Control-Allow-Origin`. |
| `KREOTION_VAULT_PATH` | `~/KreotionVault` | Default local vault root directory (unless overridden by `~/.kreotion/app-settings.json`). |

## Frontend Variables (`apps/web/.env.example` & `api-client.ts`)

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `VITE_API_URL` | `""` (empty -> Vite `/api` proxy) | Optional explicit origin prefix prepended to `/api/...` URLs when served without Vite proxy. |

---

## Source Code References

- `apps/api/src/config/env.ts` & `apps/api/.env.example` — Zod-validated backend env schema.
- `apps/web/.env.example` & `apps/web/src/lib/api-client.ts` — Frontend API base resolution.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#06 - Integrations|06 - Integrations]]
- **Related Documents:** [[Development Workflow]] · [[Application Initialization]] · [[Security Architecture]]
