---
title: Third Party Dependencies
type: integration
status: verified
tags:
  - kreotion
  - dependencies
  - libraries
related:
  - "[[Dependencies]]"
  - "[[Technology Stack]]"
  - "[[Block Based Editor]]"
---

# Third Party Dependencies

Role of external npm packages used directly in runtime execution (`apps/web`, `apps/api`, `packages/shared`).

---

## Core Runtime Libraries

- **Tiptap & ProseMirror (`@tiptap/*` `^3.35.2`):** Core schema-driven editor engine, BubbleMenu, Suggestions (`/` and `@`), tables, task lists, code highlight, and React NodeView bindings.
- **Lowlight (`^3.3.0`) & KaTeX (`^0.19.1`):** Client-side syntax highlighting (`CodeBlockView`) and LaTeX math typesetting (`EquationBlockView`).
- **TanStack Query (`^5.67.1`):** Async data caching, invalidation, loading/error states, and optimistic mutation lifecycle across workspaces, pages, blocks, tags, recent history, tasks, and search.
- **Zustand (`^5.0.3`):** Lightweight persisted UI preferences (`kreotion-shell-prefs`, `kreotion-theme`), active timer engine state (`kreotion-productivity`), and transient modal/editor-action state (`useEditorActionsStore`).
- **Zod (`^3.24.2`):** Single source of truth runtime schema validation across API routes, Vault filesystem configs, and React forms.
- **Radix UI + Tailwind CSS + CVA + Lucide React:** Accessible modal/menu/popover/tooltip/sheet primitives and styling system.

## Built-in Node.js Modules Replacing Native/External Dependencies
- `node:sqlite` (`DatabaseSync`) replaces `better-sqlite3` / PostgreSQL drivers.
- `node:http`, `node:fs/promises`, `node:crypto`, `node:os`, `node:path` handle HTTP, atomic disk I/O, hashing, and UUID generation without Express or external parsers (custom YAML frontmatter parser in `yaml-frontmatter.ts`).

## Source Code References

- `apps/web/package.json`, `apps/api/package.json`, `packages/shared/package.json`.
- `apps/api/src/vault/vault-sqlite.ts` — Built-in `node:sqlite` integration.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#06 - Integrations|06 - Integrations]]
- **Related Documents:** [[Dependencies]] · [[Technology Stack]] · [[Block Based Editor]]
