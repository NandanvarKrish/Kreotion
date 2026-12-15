---
title: Build System
type: engineering
status: verified
tags:
  - kreotion
  - build
  - typescript
  - vite
related:
  - "[[Development Workflow]]"
  - "[[Technology Stack]]"
  - "[[Codebase Map]]"
---

# Build System

Workspace compilation, bundling, typechecking, and linting pipelines.

---

## Root & Workspace Scripts (`package.json`)

1. **`npm run build`:** Executes sequentially:
   - `npm run build --workspace=@kreotion/shared` (`tsc -p tsconfig.json` -> emits `packages/shared/dist/`)
   - `npm run build --workspace=@kreotion/api` (`tsc -p tsconfig.json` -> emits `apps/api/dist/`)
   - `npm run build --workspace=@kreotion/web` (`tsc -p tsconfig.json --noEmit && vite build` -> emits `apps/web/dist/`)
2. **`npm run start`:** Executes `node scripts/start.mjs` (unified single-origin production server serving `apps/web/dist` and `/api` on `127.0.0.1:3000`, backed by local API on `127.0.0.1:4000`).
3. **`npm run typecheck`:** Runs `tsc -p tsconfig.json --noEmit` across all 3 workspaces.
4. **`npm run lint`:** Runs `eslint .` at monorepo root using `eslint.config.mjs`.
5. **`npm test`:** Runs `vitest run` across `@kreotion/shared`, `@kreotion/api`, and `@kreotion/web`.

---

## Dependency Order Constraints
- `@kreotion/shared` MUST build before `@kreotion/api` (because `apps/api` resolves `@kreotion/shared` via `packages/shared/dist/index.d.ts` & `dist/index.js`), whereas Vite (`@kreotion/web`) reads `dist/` as well when resolving package entry points (`main`/`exports` in `packages/shared/package.json`).

## Source Code References

- `package.json` & `tsconfig.base.json` — Shared strict TypeScript compiler configuration.
- `eslint.config.mjs` — Type-aware ESLint flat config (`projectService: true`).
- `apps/web/vite.config.ts` — Vite alias `@/` -> `./src`, manual vendor chunks (`vendor-core`, `vendor-tiptap`, `vendor-katex`, `vendor-prosemirror`, `vendor-highlight`, `vendor-radix`), and dev server port (`127.0.0.1:3000`).
- `scripts/start.mjs` — Unified built web + API production runner.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Development Workflow]] · [[Technology Stack]] · [[Codebase Map]] · [[Coding Conventions]] · [[Documentation Connectivity Audit]]
