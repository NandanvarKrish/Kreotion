# KREOTION — System Architecture

> **Status:** Phase 00 Baseline (Architecture & Foundation)  
> **Last Updated:** 2026-12-05

---

## 1. Architectural Vision & Principles

**KREOTION** is a multi-tenant, real-time, AI-powered productivity and knowledge management SaaS platform. Its architecture is engineered around five core invariants:

1. **Strict Multi-Tenant Isolation:** Every workspace resource (pages, blocks, databases, views, files, embeddings) is scoped to a `workspace_id` and enforced at the database layer via PostgreSQL Row Level Security (RLS), never solely in application code.
2. **Modular Domain Boundaries:** Frontend and backend codebases are organized by domain capability (`auth`, `workspaces`, `pages`, `editor`, `databases`, `tasks`, `collaboration`, `search`, `templates`, `ai`) with explicit contracts shared via Zod schemas.
3. **Hybrid Persistence for Rich Editing & Queryability:** Tiptap/ProseMirror powers low-latency rich-text editing, while a normalized block/page/database data model in PostgreSQL enables deep linking, permissions, full-text search, vector indexing, and structured querying.
4. **Clear State Separation:** Server/remote data lives in **TanStack Query**, transient client UI/workspace state lives in **Zustand**, and every boundary (forms, API payloads, JSONB structures) is validated with **Zod**.
5. **Progressive Scalability:** The web client runs on **Vercel**, core data/auth/storage/realtime run on **Supabase**, and compute-intensive/privileged operations (Gemini AI streaming, formula evaluation, import/export, async embedding jobs, webhooks/automations) run on a dedicated **Node.js** backend service.

---

## 2. Approved Technology Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend Core** | React, TypeScript, Vite | SPA client with strict type safety and fast HMR/builds |
| **Styling & UI** | Tailwind CSS, shadcn/ui, Lucide React | Accessible design tokens, composable primitives, consistent iconography |
| **Rich-Text Editor** | Tiptap, ProseMirror | Schema-driven block editor, extensions, slash commands, collaborative selection |
| **Interactions** | dnd-kit | Drag-and-drop for blocks, sidebar tree reordering, Kanban boards, table columns |
| **Client State & Validation** | Zustand, TanStack Query, Zod | UI state, normalized server caching/optimistic updates, runtime validation |
| **Data & BaaS** | Supabase (PostgreSQL, Auth, Storage, Realtime) | Primary relational store, JWT auth, object storage, presence/broadcast/CDC |
| **Backend Service** | Node.js (TypeScript) | REST/SSE API server, AI orchestration, background workers, heavy exports |
| **AI & Semantic Search** | Gemini API (`@google/genai`), `pgvector` | Streaming generation, structured extraction, RAG embeddings (`1536`-dim HNSW) |
| **Hosting** | Vercel (Frontend), Node.js Host (Backend) | Edge-cached static SPA + scalable containerized Node.js API/worker |

---

## 3. High-Level System Topology

```mermaid
flowchart TB
    User["User Browser (React + Vite + Tiptap + dnd-kit)"]

    subgraph Frontend["Vercel (Edge CDN)"]
        SPA["KREOTION Web App\n(React, Tailwind, shadcn/ui, Zustand, TanStack Query)"]
    end

    subgraph Backend["Node.js Service Layer (API + Async Workers)"]
        API["Node.js API Server\n(Auth Middleware, Zod Validation, SSE Streaming)"]
        Worker["Background Job Worker\n(Embeddings, Exports, Automations, Rollups)"]
    end

    subgraph Supabase["Supabase Platform"]
        Auth["Supabase Auth\n(JWT / OAuth / Magic Links)"]
        DB["PostgreSQL + pgvector\n(Normalized Data + RLS + FTS)"]
        Storage["Supabase Storage\n(Signed Media & File Attachments)"]
        Realtime["Supabase Realtime\n(Presence, Cursors, Broadcast, Postgres CDC)"]
    end

    Gemini["Google Gemini API\n(@google/genai: Flash / Pro / Embeddings)"]

    User --> SPA
    SPA -->|"HTTPS / Auth JWT"| Auth
    SPA -->|"PostgREST / Direct RLS Queries"| DB
    SPA -->|"Signed Upload / Download"| Storage
    SPA -->|"WebSocket (Presence / Broadcast / Changes)"| Realtime
    SPA -->|"HTTPS / SSE (AI, Import/Export, Complex Mutations)"| API

    API -->|"Verified User JWT or Scoped Service Role"| DB
    API -->|"Signed URLs"| Storage
    API -->|"Generate / Stream / Embed"| Gemini
    API -->|"Enqueue Async Jobs"| DB
    Worker -->|"Poll / Process Jobs"| DB
    Worker -->|"Batch Embeddings"| Gemini
```

### Data Access Split: Direct Supabase vs. Node.js API

To maximize velocity while preserving strict security and clean boundaries:

1. **Direct Client -> Supabase (RLS-Protected):**
   - Standard CRUD for pages, blocks, workspace settings, views, and comments where PostgreSQL RLS policies completely enforce access control.
   - Real-time subscriptions (presence, cursor broadcasts, live row/page change notifications).
   - Direct-to-Storage file uploads via short-lived signed upload URLs.
2. **Client -> Node.js API Server -> Supabase / Gemini:**
   - **Kreotion AI endpoints** (SSE streaming chat, workspace RAG, inline writing actions, structured database/task generation) — keeps Gemini API keys server-side and enforces token quotas.
   - **Complex transactional workflows** (workspace provisioning, invite acceptance, recursive page/template duplication, bulk CSV/Markdown import & export).
   - **Database engine compute** (server-side formula validation/evaluation, cross-database rollup recalculations, automation rule triggers).
   - **Background workers** (chunking & embedding modified blocks into `pgvector`, scheduled reminders, cleanup jobs).

---

## 4. Repository & Application Module Boundaries

We will structure the repository as a cohesive TypeScript workspace (monorepo using pnpm/npm workspaces) with strict directional dependencies:

```text
/
├── apps/
│   ├── web/                  # Vite + React + TypeScript frontend SPA
│   └── api/                  # Node.js TypeScript backend (API + background workers)
├── packages/
│   └── shared/               # Shared Zod schemas, domain types, formula AST, constants
├── supabase/
│   ├── migrations/           # Ordered, idempotent PostgreSQL & RLS migrations
│   ├── seed.sql              # Minimal deterministic development seed (optional/dev-only)
│   └── config.toml           # Local Supabase CLI configuration
└── docs/                     # Project architecture, PRD, schema, and guides
```

> **Note:** Until Phase 01 scaffolding begins, only `/docs` is populated. Exact package manager and workspace config will be initialized in Phase 01.

### Frontend Module Architecture (`apps/web/src/`)

```text
src/
├── app/                      # App bootstrap, router, providers (QueryClient, Theme, Auth)
├── components/
│   ├── ui/                   # shadcn/ui base primitives (Button, Dialog, Popover, etc.)
│   └── common/               # Reusable app-level UI (EmptyState, ErrorBoundary, IconPicker)
├── features/                 # Domain-isolated feature modules
│   ├── auth/                 # Login, signup, OAuth callback, session guard
│   ├── workspace/            # Workspace switcher, settings, members, billing/quotas UI
│   ├── navigation/           # Sidebar tree, breadcrumbs, favorites, trash, quick switcher
│   ├── editor/               # Tiptap setup, custom nodes, slash menu, block handles, dnd-kit
│   ├── databases/            # Property engine, filter/sort/group builder, views (Table/Board/etc.)
│   ├── tasks/                # Sprint/project views, My Tasks, dependencies, status workflows
│   ├── collaboration/        # Comments, threads, @mentions, presence avatars, activity log
│   ├── search/               # Command-K global search modal (keyword + semantic results)
│   ├── templates/            # Template gallery, instantiation flow, import/export modals
│   └── ai/                   # Inline AI popover, AI sidebar chat, RAG citations, prompt presets
├── lib/
│   ├── supabase.ts           # Typed Supabase client & auth helpers
│   ├── api-client.ts         # Typed HTTP/SSE client for Node.js backend
│   └── utils.ts              # Pure utility helpers (cn, fractional indexing, date format)
└── stores/                   # Zustand global UI stores (sidebar state, active modals, theme)
```

### Backend Module Architecture (`apps/api/src/`)

```text
src/
├── config/                   # Env validation via Zod, logger, Gemini & Supabase clients
├── middleware/               # JWT verification, workspace RBAC guard, rate limiter, error handler
├── modules/
│   ├── workspaces/           # Provisioning, invites, role transitions, audit events
│   ├── pages/                # Deep tree cloning, recursive restore/purge, version snapshots
│   ├── databases/            # Schema-safe property mutations, formula parser, rollup engine
│   ├── search/               # Hybrid FTS + pgvector RRF search endpoint
│   ├── ai/                   # Gemini orchestration, RAG retriever, SSE streaming, quota guard
│   ├── templates/            # Template packaging, Markdown/CSV/JSON import & export pipelines
│   └── automations/          # Trigger evaluator & action dispatcher
├── workers/
│   ├── embedding.worker.ts   # Consumes `ai_indexing_jobs` to update pgvector embeddings
│   └── rollup.worker.ts      # Async recalculation for heavy cross-database rollups
└── server.ts                 # HTTP server entrypoint & graceful shutdown
```

### Dependency Rules
- `packages/shared` may **never** import from `apps/web` or `apps/api`.
- `apps/web/src/features/<domain>` may import from `components/`, `lib/`, `stores/`, and `packages/shared`, **never** directly from another feature's internal components (cross-feature interactions happen via shared hooks/contracts or top-level composition).
- `apps/api` must validate every inbound payload against `packages/shared` Zod schemas before executing business logic.

---

## 5. Core Domain Relationships

At the heart of KREOTION is a unified content graph:

```mermaid
erDiagram
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : has
    WORKSPACES ||--o{ PAGES : contains
    WORKSPACES ||--o{ DATABASES : contains
    PAGES ||--o{ PAGES : "nests (parent_id)"
    PAGES ||--o{ BLOCKS : contains
    PAGES ||--o| DATABASES : "can wrap / host (full-page DB)"
    BLOCKS ||--o{ BLOCKS : "nests (parent_block_id)"
    BLOCKS }o--o| DATABASES : "can embed (linked/inline DB)"
    DATABASES ||--o{ DATABASE_PROPERTIES : defines
    DATABASES ||--o{ DATABASE_VIEWS : displays_via
    DATABASES ||--o{ DATABASE_ROWS : contains
    DATABASE_ROWS ||--|| PAGES : "backed by a Page (rich body + properties)"
    DATABASE_ROWS ||--o{ DATABASE_CELL_VALUES : stores
    DATABASE_ROWS ||--o{ DATABASE_RELATIONS : links
```

### Key Design Insight: Rows Are Pages
Following Notion's proven domain model, **every database row (`database_rows`) is backed by a `page` (`page_id`)**:
- Opening any row (task, doc, bug, CRM contact) opens a full block-based page with comments, cover image, icon, nested sub-pages, and rich Tiptap content.
- Property values live in structured database tables for fast filtering/sorting/aggregation, while the row's body lives in the standard `blocks` / page document pipeline.
- Full-page databases are represented as a `page` whose `kind = 'database'` linked 1:1 to a `database` record; inline databases are `blocks` of `type = 'database_embed'` referencing a `database_id`.

---

## 6. Key Technical Decisions & Rationale

| Decision | Choice | Rationale |
| :--- | :--- | :--- |
| **Tree Hierarchy Strategy** | Adjacency list (`parent_id`) + Materialized Path (`path` via `ltree` or UUID array) | Instant single-query ancestor/descendant checks for RLS permissions, breadcrumbs, and recursive trash/move without expensive recursive CTEs on every read. |
| **Block Ordering** | Lexicographical Fractional Indexing (`order_key` text) | Moving/reordering a block or row via `dnd-kit` updates **only 1 row** in Postgres instead of renumbering N siblings; conflict-safe during concurrent edits. |
| **Editor Persistence** | Tiptap JSON AST synced to normalized `blocks` rows + page document snapshot | Normalized `blocks` rows enable per-block permissions, comments, block links/embeds, and granular RAG embeddings; page snapshot ensures fast single-read editor hydration. |
| **Database Values Storage** | Hybrid: normalized `database_cell_values` (with typed columns for indexable filtering/sorting) + JSONB cache on `database_rows` | Typed columns allow B-tree/GIN Postgres indexes for instant `WHERE`/`ORDER BY`, while cached JSONB enables single-query row rendering without complex EAV pivoting. |
| **AI Embeddings** | `gemini-embedding-001` at `1536` dimensions in `pgvector` (`vector(1536)`) with HNSW index | `1536` dimensions fits comfortably within pgvector's `2000`-dimension HNSW limit for `vector`, providing strong semantic accuracy and fast ANN search. |
| **Realtime Collaboration** | Supabase Realtime Presence + Broadcast (cursor/block locks & delta patches) + Postgres CDC | Fits strictly within the approved Supabase stack; avoids running an external WebSocket/Yjs cluster while enabling live presence, typing indicators, and multi-tab sync. |
