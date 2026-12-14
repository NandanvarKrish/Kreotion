---
title: Coding Conventions
type: engineering
status: verified
tags:
  - kreotion
  - conventions
  - typescript
  - eslint
related:
  - "[[Build System]]"
  - "[[Codebase Map]]"
  - "[[Error Handling]]"
---

# Coding Conventions

Compiler and linter invariants actively enforced across the repository.

---

## TypeScript Rules (`tsconfig.base.json`)
- `"strict": true`
- `"noUncheckedIndexedAccess": true` (array/dictionary lookups return `T | undefined`)
- `"exactOptionalPropertyTypes": true` (requires explicit conditional spread or explicit `| undefined` when omitting optional keys)
- `"noImplicitOverride": true`, `"noFallthroughCasesInSwitch": true`, `"isolatedModules": true`
- Node ESM `.js` extensions on TypeScript relative imports inside `@kreotion/shared` and `@kreotion/api` (`moduleResolution: Bundler` / ESM runtime).

## ESLint Rules (`eslint.config.mjs`)
- `tseslint.configs.strictTypeChecked` globally across `**/*.{ts,tsx}`.
- `@typescript-eslint/consistent-type-imports` (`inline-type-imports`).
- `@typescript-eslint/no-unused-vars` allowing `^_` prefix.
- `react-hooks` recommended rules + `react-refresh/only-export-components` warning (disabled for `apps/web/src/components/ui/**`).

## Naming & Architecture Patterns
- Schema-first types: `FooSchema = z.object(...)` + `export type Foo = z.infer<typeof FooSchema>`.
- Domain slices under `apps/web/src/features/<domain>/{components,hooks,services,utils,__tests__}/`.
- Explicit JSX event wrappers (`onClick={() => { void asyncFn(); }}`) to satisfy `@typescript-eslint/no-floating-promises` / `no-misused-promises`.

## Source Code References

- `tsconfig.base.json` & `eslint.config.mjs` — Enforced compiler & lint rules.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Build System]] · [[Codebase Map]] · [[Error Handling]] · [[Technology Stack]]
