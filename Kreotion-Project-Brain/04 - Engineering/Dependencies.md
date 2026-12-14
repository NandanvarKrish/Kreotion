---
title: Dependencies
type: engineering
status: verified
tags:
  - kreotion
  - dependencies
related:
  - "[[Technology Stack]]"
  - "[[Third Party Dependencies]]"
  - "[[Technical Debt]]"
---

# Dependencies

Exact inventory of `dependencies` and `devDependencies` across the monorepo (`package.json`, `packages/shared/package.json`, `apps/api/package.json`, `apps/web/package.json`).

---

## Root (`kreotion@0.1.0`)
- Dev: `@eslint/js`, `eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`, `typescript`, `typescript-eslint`, `vitest`.

## `@kreotion/shared`
- Runtime: `zod ^3.24.2`.
- Dev: `typescript`, `vitest`.

## `@kreotion/api`
- Runtime: `@kreotion/shared *`, `zod ^3.24.2` *(uses Node built-ins `node:http`, `node:sqlite`, `node:fs/promises`, `node:crypto` — zero runtime DB drivers or Express/Fastify)*.
- Dev: `@types/node`, `tsx`, `typescript`, `vitest`.

## `@kreotion/web`
- Runtime:
  - React & Data: `react`, `react-dom`, `@tanstack/react-query`, `zustand`, `zod`, `@kreotion/shared`.
  - Radix UI primitives: `@radix-ui/react-avatar`, `react-context-menu`, `react-dialog`, `react-dropdown-menu`, `react-popover`, `react-separator`, `react-slot`, `react-tooltip`.
  - Editor & Rendering: `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/suggestion`, plus 14 Tiptap extensions (`code-block-lowlight`, `color`, `highlight`, `link`, `mention`, `placeholder`, `table`, `table-cell`, `table-header`, `table-row`, `task-item`, `task-list`, `text-align`, `text-style`, `underline`), `lowlight`, `katex`.
  - Styling/Icons: `class-variance-authority`, `clsx`, `tailwind-merge`, `tailwindcss-animate`, `lucide-react`.
  - **Unused Installed Packages:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`.
- Dev: `@testing-library/jest-dom`, `@testing-library/react`, `@types/katex`, `@types/react`, `@types/react-dom`, `@vitejs/plugin-react`, `autoprefixer`, `jsdom`, `postcss`, `tailwindcss`, `typescript`, `vitest`.

## Source Code References

- `package.json`, `packages/shared/package.json`, `apps/api/package.json`, `apps/web/package.json` — Verified dependency lists.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Technology Stack]] · [[Third Party Dependencies]] · [[Technical Debt]]
