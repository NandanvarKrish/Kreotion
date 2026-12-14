---
title: Project Overview
type: overview
status: verified
tags:
  - kreotion
  - overview
related:
  - "[[Kreotion Home]]"
  - "[[Master Index]]"
  - "[[Current Project Status]]"
  - "[[System Architecture]]"
---

# Project Overview

**KREOTION** (`kreotion@0.1.0`) is an early-stage, local-first collaborative-styled knowledge workspace inspired by Notion and compatible with Obsidian Markdown vaults.

---

## What KREOTION Actually Is Today (VERIFIED)

Based strictly on code inspection across `apps/web`, `apps/api`, and `packages/shared`:

1. **Monorepo Architecture:** Managed with npm workspaces (`apps/*`, `packages/*`) using TypeScript `5.8.2` (`ES2022`, `moduleResolution: Bundler`), ESLint `strictTypeChecked`, and Vitest `3.0.8`. See [[Build System]] and [[Codebase Map]].
2. **Local-First Backend (`@kreotion/api`):**
   - Zero-dependency HTTP server (`node:http`) listening on port `4000` (`PORT`).
   - Built-in Node SQLite (`node:sqlite` `DatabaseSync`) with WAL mode, foreign keys, and an `FTS5` virtual table (`pages_fts`).
   - Stores vaults at `KREOTION_VAULT_PATH` (default `~/KreotionVault`, switchable via `~/.kreotion/app-settings.json`) using real Markdown files, YAML frontmatter, JSON metadata, and local attachment binaries. See [[Local First Architecture]] and [[Data Architecture]].
3. **Rich-Text SPA Frontend (`@kreotion/web`):**
   - React 19 SPA built with Vite 7, Tailwind CSS 3, Radix UI primitives (`shadcn/ui`-style components), Lucide icons, Zustand 5, and TanStack Query 5.
   - Opens directly into workspaces without login (`WorkspaceEmptyOnboarding` when zero workspaces exist, `AppShell` once a workspace is active). See [[Frontend Architecture]] and [[Application Initialization]].
   - Full Tiptap 3 / ProseMirror editor (`BlockEditor`) with 17 supported block schemas, `/` slash commands, bubble formatting menu, block gutter controls, KaTeX math rendering, Lowlight code syntax highlighting, block diffing (`computeBlockDiff`), fractional indexing (`generateOrderKeyBetween`), optimistic `doc_version` conflict detection, and `localStorage` draft recovery. See [[Block Based Editor]].
4. **Shared Domain Package (`@kreotion/shared`):**
   - Holds Zod runtime validation contracts (`workspace.schema.ts`, `editor.schema.ts`, `vault.schema.ts`), RBAC helpers (`workspace-permissions.ts` — currently unused in active single-user local execution), `fractional-index.ts`, `block-diff.ts`, `yaml-frontmatter.ts`, and `markdown-codec.ts`. See [[Technology Stack]].

---

## What Is Planned vs. Not Implemented

- **Databases & Views:** Empty `Databases/` directory is created inside each workspace on disk, and `kind: 'database' | 'database_row'` exists in Zod/SQLite schemas, but **no database engine, property system, filter/sort/rollup/formula engine, or table/board/calendar views exist**. See [[Missing Features]].
- **Authentication, Users, & Multi-Player Collaboration:** Auth/Supabase were completely removed. `UserProfile`, `WorkspaceMember`, `WorkspaceInvitation`, and `NotificationItem` exist only as shared Zod schemas; workspace members default to `[{ role: 'owner', memberCount: 1 }]`, and `useNotifications` returns empty arrays. See [[User Profile Model]] and [[Notifications Inbox]].
- **AI Integration:** Documented extensively in `docs/AI_ARCHITECTURE.md`, but **not implemented** anywhere in `package.json`, `apps/api`, or `apps/web`. See [[AI Architecture]].

---

## Source Code References

- `package.json` — Root workspace definition and unified scripts (`dev`, `build`, `typecheck`, `lint`, `test`).
- `apps/api/src/vault/vault-service.ts` — Core `KreotionVaultService` orchestrating vault initialization, disk-to-SQLite reconciliation, workspace/page/block/attachment CRUD, FTS5 search, Obsidian import, and Markdown export.
- `apps/web/src/features/shell/components/AppShell.tsx` — Root workspace shell orchestrating workspaces, pages, notifications stub, modals, and views.
- `packages/shared/src/index.ts` — Barrel exports shared cleanly across frontend and backend.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#00 - Home|00 - Home]]
- **Related Documents:** [[Current Project Status]] · [[System Architecture]] · [[Product Vision]]
