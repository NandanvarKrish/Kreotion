---
title: Technology Stack
type: engineering
status: verified
tags:
  - kreotion
  - stack
  - engineering
related:
  - "[[System Architecture]]"
  - "[[Dependencies]]"
  - "[[Build System]]"
---

# Technology Stack

Exact runtimes, frameworks, and libraries verified in `package.json` files and source code (distinguishing active code vs. planned docs).

---

## Active Verified Stack

| Layer | Technology / Version | Usage Verified in Source |
| :--- | :--- | :--- |
| **Monorepo** | npm Workspaces | `apps/*`, `packages/*` (`package.json`) |
| **Language** | TypeScript `^5.8.2` | Strict config (`ES2022`, `Bundler`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| **Frontend Runtime** | React `^19.0.0`, Vite (`@vitejs/plugin-react` `^4.3.4`) | SPA + HMR + Vitest (`jsdom` `^26.0.0`) |
| **Styling & UI** | Tailwind CSS `^3.4.17`, `tailwindcss-animate`, Radix UI, CVA, Lucide React `^0.479.0` | CSS HSL design tokens (`tokens.css`), 14 UI primitives |
| **Rich-Text Editor** | Tiptap `^3.35.2` + ProseMirror (`@tiptap/pm`), `lowlight` `^3.3.0`, `katex` `^0.19.1` | 17 block schemas, BubbleMenu, Suggestions (`/` & `@`) |
| **Client State & Data** | Zustand `^5.0.3`, TanStack Query `^5.67.1`, Zod `^3.24.2` | UI preferences, query caching/mutations, contract validation |
| **Backend Runtime** | Node.js built-ins (`node:http`, `node:sqlite`, `node:fs/promises`, `node:crypto`) | Local HTTP server + `DatabaseSync` (`SQLite` + `FTS5`) |
| **Lint & Test** | ESLint `^9.22.0` (`typescript-eslint` `strictTypeChecked`), Vitest `^3.0.8`, Testing Library | 16 test suites (`70` tests) across shared, API, and web |

---

## Declared or Documented-Only Technologies

- **`@dnd-kit/{core,sortable,utilities}`:** Installed in `apps/web/package.json`, **unused** anywhere in source code (`[[Technical Debt]]`).
- **PostgreSQL, `pgvector`, Supabase, `@google/genai`, Vercel, Tauri:** **Absent** from `package.json` and source code (`[[Missing Features]]`).

## Source Code References

- `package.json`, `apps/api/package.json`, `apps/web/package.json`, `packages/shared/package.json` — Exact dependency declarations.
- `apps/api/src/vault/vault-sqlite.ts` — Node `node:sqlite` (`DatabaseSync`) usage.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[System Architecture]] · [[Dependencies]] · [[Build System]] · [[Coding Conventions]]
