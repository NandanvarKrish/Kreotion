# KREOTION — System Architecture

> **Status:** Active Local-First Architecture (Synchronized with Source Code)  
> **Last Updated:** 2026-12-15

---

## 1. Architectural Vision & Core Invariants

**KREOTION** is a local-first, Obsidian-compatible productivity workspace and block-based knowledge platform inspired by Notion. Its architecture follows five verified engineering invariants:

1. **Markdown-First Local Source of Truth:** Pages are persisted directly as human-readable `.md` files with YAML frontmatter inside `<VaultRoot>/Workspaces/<Workspace>/Pages/`, alongside structured JSON stores (`workspace.json`, `Databases/*.json`, `.kreotion/config.json`) and binary attachments (`Attachments/`).
2. **Synchronized SQLite Operational & Search Index:** A built-in Node.js `node:sqlite` (`DatabaseSync`) database at `.kreotion/index.db` maintains fast structured queries, hierarchy lookups, tag/task/recent-activity indexes, and 7-column `FTS5` full-text search — always synchronized with disk files and automatically reconciled (`reconcileVault`) on external edits.
3. **Single-User Direct Workspace Entry:** No login, session gate, or external cloud database/BaaS is required; opening KREOTION immediately mounts the active local vault and workspace shell.
4. **Strict Runtime Contract Validation (`@kreotion/shared`):** Inbound HTTP requests, YAML frontmatter records, editor blocks, URL schemes, and persisted preferences share Zod schemas between `@kreotion/web` and `@kreotion/api`.
5. **Clear Client State Separation:** Vault/server state lives in **TanStack Query v5**, client shell/theme/timer state lives in **Zustand v5**, and active document editing runs inside a dedicated lazy-loaded **Tiptap v3 / ProseMirror** instance buffered via incremental block diffs (`computeBlockDiff`) and `localStorage` drafts.

---

## 2. Implemented Technology Stack

| Layer | Technology | Role Verified in Code |
| :--- | :--- | :--- |
| **Monorepo** | npm Workspaces | `packages/shared`, `apps/api`, `apps/web` |
| **Frontend Core** | React 19, TypeScript 5.8, Vite | SPA client running on `127.0.0.1:3000` (with `/api` proxy in dev and static server in `scripts/start.mjs`) |
| **Styling & UI** | Tailwind CSS 3.4, Radix UI (`shadcn/ui` pattern), Lucide React | Light/dark/system CSS HSL tokens (`tokens.css`), collapsible shell, modals & accessible menus |
| **Rich-Text Editor** | Tiptap 3.35, ProseMirror, Lowlight, KaTeX | Lazy-loaded `BlockEditor` (17 block types, 24 `/` commands, `@` mentions, Hyperlink dialog, code highlight, math, tables) |
| **Client State & Validation** | Zustand 5, TanStack Query 5, Zod 3.24 | Query cache + invalidation, persistent prefs & Focus/Pomodoro timestamp timer engine |
| **Backend Server** | Node.js Built-ins (`node:http`, `node:fs/promises`, `node:crypto`) | Local REST & binary HTTP server on `127.0.0.1:4000` serialized via `VaultManager.withLock` |
| **Local Database** | Node.js `node:sqlite` (`DatabaseSync`) | `.kreotion/index.db` (`WAL` mode, `busy_timeout = 5000`, `foreign_keys = ON`, 9 tables + 7-col `FTS5`) |
| **Testing & Lint** | Vitest 3, Testing Library (`jsdom`), ESLint (`strictTypeChecked`) | 16 test files (`70` passing unit, API integration, and component tests) |

*(Planned / unimplemented technologies such as Gemini API, custom multi-view relational databases, `@dnd-kit` sidebar tree dragging, and Tauri desktop packaging are tracked separately in `ROADMAP.md` and `Kreotion-Project-Brain/07 - Planning/Missing Features.md`.)*

---

## 3. High-Level System Topology

```mermaid
flowchart TB
    Browser["Browser (React 19 + Tiptap + TanStack Query + Zustand)\nhttp://127.0.0.1:3000"]

    subgraph LocalServer["Node.js Local Backend (http://127.0.0.1:4000)"]
        HTTP["node:http Server (apps/api/src/server.ts)\nZod Validation + Serialized VaultManager.withLock"]
        VaultSvc["KreotionVaultService + Two-Pass Importer\n(vault-service.ts, vault-import.ts, vault-fs.ts)"]
        SQLite["node:sqlite Index (.kreotion/index.db)\n9 Tables + 7-col FTS5 (WAL + FK)"]
    end

    Disk["Local Vault Directory (~/KreotionVault or KREOTION_VAULT_PATH)\n.kreotion/, Workspaces/*/Pages/*.md, Databases/*.json, Attachments/"]

    Browser -->|"HTTP JSON & Binary (/api/*, /health)"| HTTP
    HTTP --> VaultSvc
    VaultSvc <-->|"Atomic Writes & Disk Reconciliation (sha256)"| Disk
    VaultSvc <-->|"Transactions & FTS5 Indexing"| SQLite
```

---

## 4. Repository & Application Module Boundaries

```text
Kreotion/
├── packages/shared/src/       # @kreotion/shared: Zod schemas, fractional-index, block-diff, YAML/Markdown codec, tag utils
├── apps/api/src/              # @kreotion/api: config/env.ts, http/response.ts, server.ts, vault/{vault-fs,vault-sqlite,vault-import,vault-service}.ts
├── apps/web/src/              # @kreotion/web:
│   ├── components/            #   common/ (EmptyState, ErrorBoundary, KreotionLogo) + ui/ (Radix primitives)
│   ├── features/
│   │   ├── shell/             #   AppShell, Sidebar, SidebarPageTree, SidebarRecentSection, SidebarTagsSection, TopBar, HomeDashboard, SearchCommandDialog, SettingsDialog, TrashPopover, InboxView
│   │   ├── workspace/         #   WorkspaceSwitcher, WorkspaceSettingsPanel, VaultSettingsPanel, WorkspaceEmptyOnboarding, ImportMarkdownDialog
│   │   ├── navigation/        #   PageViewShell, PageTagsEditor, useWorkspacePages, useWorkspaceTags
│   │   ├── editor/            #   BlockEditor (lazy), 10 extensions, 9 NodeViews, HyperlinkDialog, BlockGutterOverlay, usePageBlocks
│   │   ├── commands/          #   CommandPaletteDialog (`Cmd/Ctrl+K`) + command-registry.ts
│   │   ├── tasks/             #   TasksView (`All/Today/Upcoming/Completed`), useWorkspaceTasks
│   │   ├── productivity/      #   ProductivityTimerDialog (Focus + Pomodoro), TimerSettingsPanel, TimerCompletionBanner
│   │   └── collaboration/     #   useNotifications (UI-only empty stub)
│   ├── lib/                   #   api-client.ts, utils.ts
│   └── stores/                #   shell.store.ts, theme.store.ts, productivity.store.ts, editor-actions.store.ts
├── scripts/
│   ├── dev.mjs                # Concurrent local dev launcher (`:4000` API + `:3000` Vite)
│   └── start.mjs              # Single-origin production server (`:3000` + `:4000` API)
└── docs/ & Kreotion-Project-Brain/
```

### Dependency Rules
- `packages/shared` never imports from `apps/web` or `apps/api`.
- `apps/api` validates all HTTP inputs with `@kreotion/shared` Zod schemas and executes disk/SQLite operations exclusively inside `KreotionVaultService` behind `VaultManager.withLock`.
- `apps/web` communicates with `apps/api` exclusively through typed service modules (`workspace.service.ts`, `pages.service.ts`, `blocks.service.ts`, `media.service.ts`, `tags.service.ts`, `search.service.ts`, `recent.service.ts`, `tasks.service.ts`).

---

## 5. Core Storage & Document Relationships

```mermaid
erDiagram
    WORKSPACES ||--o{ PAGES : contains
    WORKSPACES ||--o{ WORKSPACE_TASKS : tracks
    PAGES ||--o{ PAGES : "nests (parent_id)"
    PAGES ||--o{ BLOCKS : contains
    PAGES ||--o{ ATTACHMENTS : stores
    PAGES ||--o{ PAGE_LINKS : links
    PAGES ||--o{ PAGE_TAGS : tagged_with
    PAGES ||--o| RECENT_PAGES : recorded_in
    PAGES ||--o{ MARKDOWN_TASK_META : enriches_checklists
```

### Key Architectural Decisions
- **Markdown + SQLite Hybrid:** Markdown `.md` files with YAML frontmatter remain the primary human-readable source of truth (compatible with Obsidian), while `index.db` acts as a fast query/FTS5/metadata layer automatically healed via `sha256` hash checks.
- **Fractional Block Ordering & Diffing:** Top-level ProseMirror nodes carry stable UUID `blockId` and lexicographical `orderKey` attributes (`generateOrderKeyBetween`), enabling minimal block upserts/deletes (`computeBlockDiff`) and optimistic `doc_version` conflict checks (`409 CONFLICT`).
- **Dual-Source Task Sync:** Inline `- [ ]` / `- [x]` checklists authored inside Markdown notes stay in `.md` files (with optional priority/due date/description persisted in `Databases/markdown-task-meta.json` + SQLite), alongside standalone workspace tasks in `Databases/tasks.json`.
