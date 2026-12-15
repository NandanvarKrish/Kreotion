# KREOTION — Development Guide & Engineering Conventions

> **Status:** Active Local-First Workflow (Synchronized with Codebase)  
> **Last Updated:** 2026-12-15

---

## 1. Prerequisites & Local Environment

- **Node.js:** v22.5+ / v24 LTS required for built-in `node:sqlite` (`DatabaseSync`).
- **Package Manager:** `npm` workspaces (`packages/shared`, `apps/api`, `apps/web`).
- **Environment Variables:** Copy `.env.example` if overriding defaults:
  - `HOST` (`127.0.0.1`), `PORT` / `API_PORT` (`4000`), `CORS_ORIGIN` (`http://localhost:3000`), `KREOTION_VAULT_PATH` (`~/KreotionVault`), `VITE_API_URL` (`""` — uses Vite `/api` proxy in dev and `scripts/start.mjs` in prod).
  - Note: If `~/.kreotion/app-settings.json` contains a saved `vaultPath`, `VaultManager` prioritizes it on startup over `KREOTION_VAULT_PATH` until switched via `POST /api/vault/open`.

---

## 2. TypeScript & Coding Conventions

### 2.1 Strict TypeScript Rules
- `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, `noImplicitOverride: true` across `tsconfig.base.json` and workspace configs.
- Zero `any` in application/service code; validate external JSON, HTTP requests, YAML frontmatter, and `localStorage` payloads with `@kreotion/shared` **Zod schemas** (`z.infer<typeof Schema>`).

### 2.2 Naming & Module Organization
- **Shared Package (`packages/shared/src/`):** `schemas/`, `markdown/`, `editor/`, `utils/`, `rbac/`. Build `@kreotion/shared` before `@kreotion/api` and `@kreotion/web`.
- **Backend (`apps/api/src/`):** `config/env.ts`, `http/response.ts`, `server.ts`, `vault/{vault-fs,vault-sqlite,vault-import,vault-service}.ts`.
- **Frontend (`apps/web/src/`):**
  - Components: `PascalCase.tsx` under `components/{ui,common}/` or `features/<feature>/components/`.
  - Hooks: `use*.ts` under `features/<feature>/hooks/`.
  - Stores: `*.store.ts` in `stores/` (`shell.store.ts`, `theme.store.ts`, `productivity.store.ts`, `editor-actions.store.ts`).
  - API services: `*.service.ts` in feature folders wrapping `apiRequest`.

### 2.3 State Management Boundaries

| State Type | Tool | Verified Scope |
| :--- | :--- | :--- |
| **Vault / Server State** | **TanStack Query v5** | Vault info, workspaces, page tree, tags, recent pages, tasks, search, page blocks |
| **Client UI & Timer Engine** | **Zustand v5** | Sidebar collapse, active modals, theme preference, active/paused Focus/Pomodoro timer state, active editor command bridge |
| **Live Document Editing** | **ProseMirror + Refs + `localStorage` drafts** | Keystrokes buffered `600ms` with block diffing, retries, and conflict recovery |

**Dynamic Data Rule:** Never hardcode mock workspaces, pages, tags, tasks, or search hits. All domain records must persist in the local Markdown/JSON/SQLite vault (except where features such as `useNotifications` are explicitly documented as unimplemented UI stubs).

---

## 3. Running, Building & Testing

### Common Commands (`package.json`)
- **Development (`apps/api` on `:4000` + Vite on `:3000`):** `npm run dev` (or run individually with `npm run dev:api` / `npm run dev:web`)
- **Production Build:** `npm run build` (`@kreotion/shared` -> `@kreotion/api` -> `@kreotion/web`)
- **Production Server (`127.0.0.1:3000`):** `npm run start`
- **Typecheck & Lint:** `npm run typecheck` and `npm run lint`
- **Automated Tests:** `npm test` (`16` Vitest suites, `70` tests total across `@kreotion/shared`, `@kreotion/api`, and `@kreotion/web`)

### Verification Gate
Before completing any change:
1. `npm run build`
2. `npm run typecheck`
3. `npm run lint`
4. `npm test`

---

## 4. API & Error Handling Standards

- **Envelope Format (`apps/api/src/http/response.ts`):**
  - Success: `{ "data": T }`
  - Error: `{ "error": { "code": ErrorCode, "message": string, "details"?: unknown, "requestId": string } }`
- **Error Mapping (`mapVaultError`):** Zod errors -> `400 VALIDATION_ERROR`, missing records -> `404 NOT_FOUND`, `VaultConflictError` -> `409 CONFLICT`, unexpected server exceptions -> sanitized `500 INTERNAL_ERROR`.
- **UI States:** Asynchronous views (`HomeDashboard`, `TasksView`, `PageViewShell`, `SearchCommandDialog`, `ImportMarkdownDialog`, `InboxView`) implement loading skeletons, explicit empty states, error banners with Retry actions, and `<ErrorBoundary>` wrapping around `<main>`.
