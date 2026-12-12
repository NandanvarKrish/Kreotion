# KREOTION — Development Roadmap & Phase Checklist

> **Status:** Phase 04 Complete  
> **Last Updated:** 2026-12-08

---

## 1. Development Governance Rule

Each phase follows a strict 7-step lifecycle:
1. **Plan** — Confirm scope, contracts, and edge cases.
2. **Implement** — Build modular, strictly typed code with migrations.
3. **Test** — Unit, integration, RLS, and E2E tests as appropriate.
4. **Debug** — Resolve regressions, latency bottlenecks, and UX friction.
5. **Review** — Code quality, security, and accessibility audit.
6. **Document** — Update `/docs` and `CHANGELOG.md`.
7. **Approve & Advance** — Proceed only after verification passes.

---

## 2. Phase Overview

| Phase | Title | Core Outcome | Key Dependencies |
| :--- | :--- | :--- | :--- |
| **00** | Architecture & Foundation | Complete technical blueprints, schema, security model, conventions, docs | None |
| **01** | Design System & App Shell | Monorepo setup, Tailwind/shadcn tokens, light/dark themes, responsive shell | Phase 00 |
| **02** | Workspace Management *(Auth Removed)* | Workspace CRUD, settings, schema contracts (auth/session layer removed) | Phase 01 |
| **03** | Page Hierarchy & Navigation | Nested page tree, sidebar dnd-kit, breadcrumbs, favorites, trash, page meta | Phase 02 |
| **04** | Block-Based Editor | Tiptap + ProseMirror schema, core blocks, fractional ordering, autosave | Phase 03 |
| **05** | Editor Interactions & Slash Commands | `/` command menu, floating toolbar, dnd-kit block handles, columns, embeds | Phase 04 |
| **06** | Database Engine | Databases, properties, rows-as-pages, filter/sort/group query engine | Phase 03, 04 |
| **07** | Database Views & Properties | Table, Board, List, Calendar, Gallery, Timeline views + full property editors | Phase 06 |
| **08** | Relations, Rollups & Formulas | Cross-DB relations, rollup worker/aggregations, safe formula AST & evaluator | Phase 07 |
| **09** | Tasks & Project Management | Sub-tasks, dependencies, status workflows, My Tasks hub, sprint templates | Phase 08 |
| **10** | Collaboration & Permissions | Per-page ACLs, threaded comments, `@mentions`, notifications, live presence/sync | Phase 05, 06 |
| **11** | Search & Discovery | `Cmd+K` palette, Postgres FTS + trigram, hybrid ranking, backlinks graph | Phase 04, 06 |
| **12** | Templates & Import/Export | Workspace/DB templates, Markdown/CSV/JSON import & export pipelines | Phase 05, 07 |
| **13** | Kreotion AI | `@google/genai` streaming assistant, pgvector RAG, AI autofill, schema gen | Phase 10, 11 |
| **14** | Security, Testing & Optimization | RLS penetration audit, Playwright E2E suite, query tuning, virtualization | Phase 13 |
| **15** | Production Deployment | Vercel + Node.js hosting, CI/CD, observability, backups, launch readiness | Phase 14 |

---

## 3. Detailed Phase Specifications & Exit Criteria

### Phase 00 — Architecture and Foundation *(Complete)*
- **Deliverables:** All 9 `/docs/*.md` specifications, architectural review, risk register, implementation checklist.
- **Exit Criteria:** User reviews and approves architecture and documentation baseline.

### Phase 01 — Design System and Application Shell *(Complete)*
- **Deliverables:** Workspace monorepo (`apps/web`, `apps/api`, `packages/shared`), Vite + React + TS + Tailwind + shadcn/ui setup, typography/spacing/color tokens (light & dark with pre-paint persistence), TanStack Query data hooks (`useWorkspaces`, `useWorkspacePages`, `useNotifications`), collapsible sidebar with nested page tree, workspace switcher, top bar breadcrumbs, search command dialog, settings dialog, trash popover, home dashboard, inbox view, page view shell, empty/loading/error primitives, `/health` endpoint on `apps/api`, Vitest + ESLint + strict TypeScript setup.
- **Exit Criteria:** Clean build, typecheck, lint, and tests passing; 100% database-driven architecture with zero hardcoded/mock application content.

### Phase 02 — Authentication and Workspace Management *(Complete)*
- **Deliverables:** Shared Zod schemas in `packages/shared`; `apps/api` Node.js server; Workspace settings and deletion UI (`WorkspaceSettingsPanel`, `WorkspaceEmptyOnboarding`). Auth and external BaaS dependencies were subsequently removed cleanly.
- **Exit Criteria:** Build, strict typecheck, ESLint, and full unit/API/component tests passing for auth, RBAC, workspace management, and invitations.

### Phase 03 — Page Hierarchy and Navigation
- **Deliverables:** Migrations for `pages` (with `parent_id`, `path`, `order_key`, `is_deleted`), favorites; sidebar nested tree with lazy expansion and `dnd-kit` drag-and-drop reparenting; breadcrumbs; page cover/icon picker; Trash bin (restore & permanent delete).
- **Exit Criteria:** Arbitrary nesting, cycle-prevention checks, and fractional reordering verified by unit and integration tests.

### Phase 04 — Block-Based Editor *(Complete)*
- **Deliverables:** Shared fractional indexing (`fractional-index.ts`), block schemas (`editor.schema.ts`), and diff engine (`block-diff.ts`); Tiptap + ProseMirror editor (`BlockEditor`) with stable `blockId` identity, Text/List/Toggle/Callout/Code (Lowlight + language selector + copy)/Media (Image/Video/Audio/File validation & signed-URL contract)/Bookmark/Embed/Table/Equation (KaTeX)/TOC/Breadcrumb blocks, BubbleMenu rich formatting, searchable categorized `/` Slash Commands, `@` Mentions, hover block gutter (`+`, `⋮⋮` drag-and-drop reordering, context menu), debounced autosave with conflict/local draft recovery, and `PageViewShell` integration.
- **Exit Criteria:** Full build, strict TypeScript check, ESLint, and unit/component tests passing across all block types, formatting, slash commands, reordering, autosave conflict handling, media validation, and permissions.

### Phase 05 — Editor Interactions and Slash Commands
- **Deliverables:** `/` fuzzy slash command menu; bubble formatting toolbar; `dnd-kit` block drag handles (vertical reorder & multi-column split); keyboard shortcuts (`Cmd+D`, `Tab` nesting, multi-block selection); `@page` / `[[page]]` linking and inline sub-page creation.
- **Exit Criteria:** Full keyboard + mouse authoring works smoothly on long documents (500+ blocks) without frame drops.

### Phase 06 — Database Engine
- **Deliverables:** Migrations for `databases`, `database_properties`, `database_views`, `database_rows`, `database_cell_values`; row-as-page creation trigger/service; typed filter/sort/group Zod query AST and Postgres query builder; inline DB embed block & full-page DB shell.
- **Exit Criteria:** CRUD operations on properties and rows maintain referential integrity and pass RLS + query AST tests.

### Phase 07 — Database Views and Properties
- **Deliverables:** Complete editors for core properties (`Text`, `Number`, `Select`, `Multi-Select`, `Status`, `Date`, `Person`, `Checkbox`, `URL`, `Email`, `Phone`, `Files`); Table view (column resize/reorder, summary footer), Board view (`dnd-kit` column drag), List view, Calendar view, Gallery view, Timeline view.
- **Exit Criteria:** Switching views preserves shared data while maintaining independent per-view filters, sorts, and hidden properties.

### Phase 08 — Relations, Rollups and Formulas
- **Deliverables:** `database_relations` join table with bidirectional sync; Rollup config & computation engine (server + reactive invalidation); safe Formula lexer/parser/evaluator in `packages/shared` (zero `eval`/`Function`) with cycle detection.
- **Exit Criteria:** Formula parser fuzz/unit tests pass with 100% isolation from JS prototype/global access; circular relations/formulas return clean user errors.

### Phase 09 — Tasks and Project Management
- **Deliverables:** Sub-tasks & dependency links; "My Tasks" cross-database personal hub; starter Project/Sprint database presets; status grouping and overdue/due-soon visual cues.
- **Exit Criteria:** Users can manage tasks across multiple project databases from a unified My Tasks dashboard.

### Phase 10 — Collaboration and Permissions
- **Deliverables:** `page_permissions` (user/workspace overrides + inheritance); `comment_threads`, `comments`, `notifications`; `@user` mention picker; Realtime presence (active avatars, block focus indicators, live page/row invalidation); page history snapshots & restore.
- **Exit Criteria:** Two concurrent sessions observe live presence, real-time comment updates, and permission enforcement (Viewer cannot edit).

### Phase 11 — Search and Discovery
- **Deliverables:** PostgreSQL `tsvector` + `pg_trgm` indexing triggers on `pages` and `blocks`; `Cmd+K` global command palette with keyboard navigation, recent pages, filters, and snippet highlighting; Backlinks panel on pages.
- **Exit Criteria:** Search queries return accurate ranked results in `< 300ms` across thousands of blocks while respecting page ACLs.

### Phase 12 — Templates and Import/Export
- **Deliverables:** Template gallery & instantiation engine (deep page/database cloning in Node.js); per-database row templates; Markdown, CSV, and JSON importers & exporters.
- **Exit Criteria:** Exported Markdown/CSV round-trips cleanly back into KREOTION without data corruption.

### Phase 13 — Kreotion AI
- **Deliverables:** `ai_embeddings` (`pgvector` `vector(1536)` + HNSW) & `ai_jobs` worker using `@google/genai` (`gemini-embedding-001`); SSE streaming AI endpoints (inline writing actions, workspace RAG chat with citations, DB property autofill, NL schema builder); workspace token quota & rate-limit tracking.
- **Exit Criteria:** RAG strictly excludes pages/rows the requesting user cannot access; streaming UI supports accept/insert/discard cleanly.

### Phase 14 — Security, Testing and Optimization
- **Deliverables:** Comprehensive RLS security test suite; Playwright E2E tests for critical user journeys; virtualized rendering for large trees/tables/docs; bundle splitting and Postgres `EXPLAIN ANALYZE` query optimization.
- **Exit Criteria:** Zero high/critical security findings; all unit, integration, RLS, and E2E suites green.

### Phase 15 — Production Deployment
- **Deliverables:** Vercel production config, Node.js container & health/readiness probes, GitHub Actions CI/CD (lint, typecheck, test, migrate), structured logging, error monitoring, database backup & rollback runbook.
- **Exit Criteria:** Production smoke tests pass with verified SSL, RLS, AI rate limits, and monitoring alerts active.

---

## 4. Phase 00 -> Phase 01 Readiness Checklist

Before writing application code in Phase 01, verify:
- [x] Complete system architecture & module boundaries documented (`ARCHITECTURE.md`).
- [x] Product requirements & scope boundaries agreed (`PRODUCT_REQUIREMENTS.md`).
- [x] Normalized database schema & RLS strategy designed (`DATABASE_SCHEMA.md`, `SECURITY.md`).
- [x] Tiptap/ProseMirror & dnd-kit editor architecture defined (`EDITOR_ARCHITECTURE.md`).
- [x] Gemini API + pgvector AI pipeline defined (`AI_ARCHITECTURE.md`).
- [x] Coding conventions, testing strategy & local dev guide established (`DEVELOPMENT_GUIDE.md`).
- [x] User approval received on Phase 00 deliverables to begin Phase 01.
