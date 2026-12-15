---
title: Architecture Decision Records
type: knowledge
status: verified
tags:
  - kreotion
  - adr
  - architecture
related:
  - "[[System Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Security Architecture]]"
  - "[[Markdown and Obsidian Import]]"
---

# Architecture Decision Records

Recorded architectural decisions directly evidenced by `docs/CHANGELOG.md` and actual repository code. *(No historical decisions fabricated outside verifiable code and git/doc history.)*

---

## ADR-001: Auth & External Cloud BaaS Removal -> Local-First Vault Engine
- **Status:** Accepted (`2026-12-12`, verified in `docs/CHANGELOG.md` & `apps/api/src/vault/`)
- **Context:** Earlier phases targeted external BaaS auth, realtime, and PostgreSQL, which caused configuration/session failures and cloud dependency lock-in.
- **Decision:** Remove authentication and external BaaS completely, open directly into workspaces, and replace cloud persistence with an Obsidian-compatible local vault engine in `apps/api/src/vault/` storing `.md` files with YAML frontmatter plus a Node built-in `node:sqlite` (`index.db`) FTS5 index.
- **Consequences:** Works 100% locally with zero external API keys or database setup; multi-user auth, invites, and active RBAC enforcement are deferred/removed (`[[Security Architecture]]`, `[[User Profile Model]]`).

## ADR-002: Node Built-in `node:sqlite` & `node:http` Over Heavy ORM/Express Stacks
- **Status:** Accepted (`apps/api/package.json` & `apps/api/src/vault/vault-sqlite.ts`)
- **Context:** Need deterministic cross-machine SQLite FTS5 indexing without native C++ addon compilation (`better-sqlite3`) failures or heavy framework overhead.
- **Decision:** Use Node.js native `node:sqlite` (`DatabaseSync`) with WAL mode, foreign keys, and `FTS5`, served via `node:http` serialized with `VaultManager.withLock`.
- **Consequences:** Zero database/server npm dependencies in `@kreotion/api` (`zod` + `@kreotion/shared` only); requires Node 22+ runtime supporting `node:sqlite`.

## ADR-003: Incremental ProseMirror Block Diffing & Fractional Indexing
- **Status:** Accepted (`packages/shared/src/editor/block-diff.ts` & `fractional-index.ts`)
- **Context:** Full-document JSON saves overwrite unrelated blocks and break positional reordering performance.
- **Decision:** Assign stable UUIDs (`BlockIdentityExtension`) and base-62 fractional `orderKey` strings (`generateOrderKeyBetween`) to top-level ProseMirror nodes, sending minimal `upserts` + `deleteIds` per save while validating `expectedDocVersion`.
- **Consequences:** Preserves stable block identities and conflict detection cleanly across SQLite `blocks` and `.md` round-trips (`[[Autosave Conflict and Draft Recovery]]`).

## ADR-004: Two-Pass Browser & Obsidian Markdown Import Pipeline
- **Status:** Accepted (`apps/api/src/vault/vault-import.ts`)
- **Context:** Notes imported in batches can cross-reference each other via `[[Page]]`, `[[Page|Alias]]`, or relative `.md` links and reference local attachments before target page UUIDs exist.
- **Decision:** Run a two-pass importer: Pass 1 stages attachments into `Attachments/imported/`, constructs folder parent hierarchy, merges `#tags`, and applies duplicate policies (`skip`, `copy`, `replace`); Pass 2 resolves cross-page links to `kreotion://page/<uuid>`, saves blocks, populates `page_links`, and indexes `pages_fts`.
- **Consequences:** Guarantees imported cross-links resolve cleanly regardless of note processing order and never overwrites duplicates without explicit user confirmation (`[[Markdown and Obsidian Import]]`).

## ADR-005: Dual-Source Task Storage (`Databases/*.json` + Markdown `- [ ]` Meta)
- **Status:** Accepted (`2026-12-15`, verified in `apps/api/src/vault/vault-service.ts` & `tasks.service.ts`)
- **Context:** Users expect both dedicated workspace to-do items and interactive `- [ ]` checkboxes authored inline inside Markdown notes to appear in one Task Manager view without duplicating Markdown prose as the source of truth.
- **Decision:** Keep Markdown note `- [ ]` / `- [x]` checkboxes authoritative inside `.md` files (synced on toggle), store standalone tasks in `Databases/tasks.json`, and persist optional Markdown task attributes (due date, priority, description) in `Databases/markdown-task-meta.json` indexed into SQLite `workspace_tasks` and `markdown_task_meta`.
- **Consequences:** Zero risk of prose corruption or dual conflicting task copies (`[[Task Manager]]`).

## ADR-006: Split Command Palette (`Cmd+K`) vs. Global Search (`Cmd+Shift+F`)
- **Status:** Accepted (`2026-12-15`, verified in `AppShell.tsx` & `features/commands/`)
- **Context:** Combining action execution and full-text file snippets inside one dialog creates conflicting keyboard ergonomics.
- **Decision:** Bind `Cmd/Ctrl+K` to a declarative `command-registry.ts` (`CommandPaletteDialog`) covering workspace, navigation, context-gated editor actions, and timers, while moving full-content 7-column `FTS5` search (`SearchCommandDialog`) to `Cmd/Ctrl+Shift+F` and header Search triggers.
- **Consequences:** Fast action dispatch and rich snippet previews coexist cleanly without shortcut collision (`[[Search and Command Palette]]`).

## Source Code References

- `docs/CHANGELOG.md` — Recorded chronological transitions.
- `apps/api/src/vault/vault-sqlite.ts`, `vault-service.ts`, `vault-import.ts` — Local storage and import engines.
- `packages/shared/src/editor/block-diff.ts` & `utils/fractional-index.ts` — Incremental block sync primitives.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#08 - Knowledge|08 - Knowledge]]
- **Related Documents:** [[System Architecture]] · [[Local First Architecture]] · [[Security Architecture]] · [[Markdown and Obsidian Import]] · [[Decision Record Template]]
