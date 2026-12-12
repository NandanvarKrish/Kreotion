# KREOTION — Development Guide & Engineering Conventions

> **Status:** Phase 00 Baseline  
> **Last Updated:** 2026-12-05

---

## 1. Prerequisites & Local Environment (Phase 01+)

- **Node.js:** v20+ LTS (verified on v24.22.3)
- **Package Manager:** `npm` (v11+ workspaces enabled)
- **Supabase CLI:** Latest (`supabase start` for local Postgres + pgvector + Auth + Storage + Realtime)
- **IDE:** VS Code / Antigravity with TypeScript strict mode, ESLint, Prettier, and Tailwind CSS IntelliSense

---

## 2. TypeScript & Coding Conventions

### 2.1 Strict TypeScript Rules
- `"strict": true`, `"noUncheckedIndexedAccess": true`, `"exactOptionalPropertyTypes": true`, `"noImplicitOverride": true` across all `tsconfig.json` files.
- **Zero `any`:** Use `unknown` + Zod validation or narrow type guards.
- **Explicit Domain Contracts:** API request/response payloads and JSONB column shapes (`filter_ast`, `property.config`, `block.props`) must have a single source-of-truth **Zod schema** in `packages/shared` from which TypeScript types are inferred (`z.infer<typeof Schema>`).

### 2.2 Naming & File Organization
- **Components:** `PascalCase.tsx` (e.g., `PageTreeItem.tsx`, `DatabaseTableView.tsx`).
- **Hooks:** `camelCase.ts` prefixed with `use` (e.g., `usePageBlocks.ts`, `useWorkspaceRole.ts`).
- **Stores:** `*.store.ts` for Zustand stores (e.g., `sidebar.store.ts`, `editorUi.store.ts`).
- **API / Query Modules:** `*.queries.ts` / `*.mutations.ts` for TanStack Query keys and hooks.
- **Backend Modules:** `<domain>.router.ts`, `<domain>.service.ts`, `<domain>.repository.ts`.
- **SQL Migrations:** `YYYYMMDDHHMMSS_<snake_case_description>.sql`.

### 2.3 State Management Boundaries
| State Type | Tool | Examples |
| :--- | :--- | :--- |
| **Server / Persistent State** | **TanStack Query** | Workspaces, page tree, page blocks, database rows, comments, notifications |
| **Client UI / Ephemeral State** | **Zustand** | Sidebar open/width, active modal, slash menu open state, editor sync badge, theme |
| **Form & Input State** | Local React state / Zod | Property editor popovers, invite forms, rename inputs |
| **URL / Navigation State** | Router params & search params | Active `workspaceSlug`, `pageId`, active `viewId`, search modal query |

**Rule:** Never duplicate server entities inside Zustand stores when TanStack Query already manages the cache. Use optimistic updates in TanStack Query `onMutate` with deterministic rollback on error.

**Dynamic Data Invariant:** Never hardcode application content, mock users, dummy records, or simulated backend responses anywhere in application code. All workspaces, pages, favorites, notifications, and user-specific state must originate from authenticated Supabase PostgreSQL queries and display explicit loading, empty, or error states when unpopulated.

---

## 3. UI/UX & Component Standards

1. **shadcn/ui + Tailwind CSS:** Build all primitives on semantic CSS design tokens (`--background`, `--foreground`, `--surface`, `--border`, `--accent`, `--destructive`) supporting seamless Light and Dark modes.
2. **Icons:** Use `lucide-react` consistently with standard stroke widths (`1.75` or `2`).
3. **Required UI States:** Every async view must explicitly implement:
   - **Loading state:** Skeleton matching layout geometry (avoid jarring layout shifts).
   - **Empty state:** Helpful guidance and primary action CTA.
   - **Error state:** Actionable message with a Retry action and ErrorBoundary containment.
4. **Accessibility:** Interactive lists, trees, menus, and dialogs must support full keyboard navigation (`Tab`, `Arrow` keys, `Enter`, `Escape`) and proper `aria-*` attributes.

---

## 4. API & Error Handling Standards

- **Consistent API Envelope (`apps/api`):**
  - Success: `{ data: T, meta?: { cursor?: string, total?: number } }`
  - Error: `{ error: { code: string, message: string, details?: unknown, requestId: string } }`
- **Standard Error Codes:** `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_ERROR`, `CONFLICT`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `INTERNAL_ERROR`.
- **Validation:** Every HTTP route uses a `validateBody(ZodSchema)` / `validateQuery(ZodSchema)` middleware before invoking service logic.

---

## 5. Testing Pyramid & Quality Gates

| Layer | Tooling | Scope |
| :--- | :--- | :--- |
| **Unit Tests** | Vitest | Fractional indexing, formula parser/evaluator, filter AST compiler, Zod schemas, block diff engine |
| **Component Tests** | Vitest + React Testing Library | Editor slash menu, property editors, sidebar tree interactions, error/empty states |
| **Database & RLS Tests** | Supabase local + Vitest / pgTAP | Multi-tenant RLS isolation (`owner`/`admin`/`member`/`guest`), tree triggers, FTS & pgvector functions |
| **End-to-End Tests** | Playwright | Auth flow, workspace creation, page editing & reload persistence, database views, comments, search |

### Pre-Phase Completion Gate
Before marking any phase complete, the following must pass cleanly:
1. `npm run typecheck` (zero TypeScript errors)
2. `npm run lint` (zero ESLint errors)
3. `npm test` (all unit + integration + RLS tests passing)
4. `npm run build` (clean production build for `web`, `api`, and `shared`)

---

## 6. Git & Documentation Workflow

- Feature branches per phase or sub-task (`phase-01/design-system`, `phase-02/auth-workspaces`).
- Never commit `.env` files, service role keys, or Gemini API keys.
- Every completed phase updates `/docs/ROADMAP.md` checklist status, any changed architecture/schema docs, and `/docs/CHANGELOG.md`.
