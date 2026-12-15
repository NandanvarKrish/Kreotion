---
title: Kreotion Home
type: home
status: verified
tags:
  - kreotion
  - home
  - index
related:
  - "[[Master Index]]"
  - "[[Project Overview]]"
  - "[[Repository Map]]"
  - "[[Current Project Status]]"
---

# Kreotion Project Brain

> **Status:** VERIFIED against actual repository source (`apps/api`, `apps/web`, `packages/shared`, `scripts`, root configuration) as of **2026-12-15**.

Welcome to the interconnected architectural knowledge base for **KREOTION** — an Obsidian-compatible, local-first productivity workspace and block-based knowledge platform built with React, TypeScript, Vite, Tiptap/ProseMirror, and a Node.js local vault API backed by Markdown + YAML frontmatter + `node:sqlite`.

---

## Navigation Hubs

- [[Master Index]] — Complete directory linking every note in this knowledge base.
- [[Project Overview]] — Executive summary of what KREOTION currently does in code vs. earlier roadmaps.
- [[Repository Map]] — Monorepo directory tree across `apps/`, `packages/`, `scripts/`, and `docs/`.
- [[Current Project Status]] — Verified capability scorecard, test coverage, and runtime evidence.

## Core Domains

| Domain | Category Index | Key Entry Points |
| :--- | :--- | :--- |
| **Home** | [[Master Index#00 - Home\|00 - Home]] | Listed in Navigation Hubs above (`Master Index`, `Project Overview`, `Repository Map`, `Current Project Status`) |
| **Product** | [[Master Index#01 - Product\|01 - Product]] | [[Product Vision]] · [[Feature Inventory]] · [[User Workflows]] |
| **Architecture** | [[Master Index#02 - Architecture\|02 - Architecture]] | [[System Architecture]] · [[Frontend Architecture]] · [[Local First Architecture]] · [[Security Architecture]] |
| **Features** | [[Master Index#03 - Features\|03 - Features]] | [[Workspace Management]] · [[Page Hierarchy and Navigation]] · [[Block Based Editor]] · [[Tags System]] · [[Task Manager]] · [[Focus and Pomodoro Timer]] · [[Markdown and Obsidian Import]] |
| **Engineering** | [[Master Index#04 - Engineering\|04 - Engineering]] | [[Technology Stack]] · [[Codebase Map]] · [[Coding Conventions]] · [[Testing Infrastructure]] · [[Documentation Synchronization Audit]] |
| **Data & Storage** | [[Master Index#05 - Data and Storage\|05 - Data and Storage]] | [[Data Architecture]] · [[SQLite Schema]] · [[Markdown Storage]] · [[Data Integrity]] |
| **Integrations** | [[Master Index#06 - Integrations\|06 - Integrations]] | [[API Integrations]] · [[AI Architecture]] · [[External Services]] · [[Environment Configuration]] |
| **Planning** | [[Master Index#07 - Planning\|07 - Planning]] | [[Implementation Status]] · [[Known Issues]] · [[Technical Debt]] |
| **Knowledge** | [[Master Index#08 - Knowledge\|08 - Knowledge]] | [[Architecture Decision Records]] · [[Changelog]] · [[Technical Glossary]] · [[Lessons Learned]] |
| **Templates** | [[Master Index#09 - Templates\|09 - Templates]] | [[Feature Note Template]] · [[Architecture Note Template]] · [[Decision Record Template]] |
| **Audit Reports** | [[Master Index#10 - Audit Reports\|10 - Audit Reports]] | [[Project Brain Audit Report]] · [[Documentation Connectivity Audit]] |

---

## Reality Snapshot

1. **Architecture Pivot Completed in Code:** Earlier design docs planned Supabase + PostgreSQL + `pgvector` + Gemini AI, then auth and BaaS were removed, and the codebase now implements a **local-first vault engine** in `apps/api/src/vault/` storing `.md` files with YAML frontmatter alongside a SQLite (`node:sqlite` 7-column `FTS5`) index under `~/KreotionVault` (configurable via `KREOTION_VAULT_PATH` or `~/.kreotion/app-settings.json`).
2. **Implemented Interactive Core:** Workspace CRUD, nested page trees, Favorites & persistent Recent Pages, Tag management & multi-tag filtering, Personal + Markdown-synced Task Manager, Focus & Pomodoro timers, Soft-delete Trash + permanent purge, lazy-loaded Tiptap block editor (17 block types + `24` slash commands + Hyperlink dialog/popover + BubbleMenu + block gutter drag/reorder + KaTeX + Lowlight code highlighting), local attachment uploads/serving, SQLite FTS5 global search (`Cmd/Ctrl+Shift+F`), keyboard Command Palette (`Cmd/Ctrl+K`), dark/light/system themes, and single-file/multi-file/Obsidian vault Markdown import & export.
3. **Not Yet Implemented in Code:** Custom relational Databases/views/relations/formulas, multi-user auth/collaboration/permissions, real notifications backend (`useNotifications` returns empty arrays), AI generation/RAG, and Tauri desktop packaging. See [[Missing Features]] and [[Existing Roadmap]].

## Source Code References

- [package.json](package.json) — npm workspace scripts (`dev`, `build`, `typecheck`, `lint`, `test`) for `apps/*` and `packages/*`.
- `apps/api/src/server.ts` — Local Node.js HTTP REST API, CORS handling, serialized `VaultManager` write lock, binary media & Markdown import routes.
- `apps/web/src/features/shell/components/AppShell.tsx` — Main SPA layout mounting sidebar, topbar, routed views, search dialog, settings dialog, and import dialog.
- `packages/shared/src/index.ts` — Shared Zod contracts, fractional index helper, ProseMirror block diff engine, and Markdown/YAML codec.
