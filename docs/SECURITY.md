# KREOTION — Security & Authorization Architecture

> **Status:** Backend Persistence Pending (No Auth / No BaaS Client)  
> **Last Updated:** 2026-12-12

---

## 1. Security Philosophy

KREOTION enforces clean security and honesty boundaries while operating without an active login or database backend:
1. **No Fake Persistence or Hardcoded Secrets:** Frontend service layers (`workspace.service.ts`, `pages.service.ts`, `blocks.service.ts`, `media.service.ts`) reject with `BackendNotConfiguredError` until a real replacement database/storage backend is connected. No mock data or simulated CRUD success is permitted.
2. **No Client Secret Exposure:** No database credentials, service-role keys, or secret tokens exist in `apps/web` or environment files.
3. **Database Authorization Model (For Replacement PostgreSQL Backend):** PostgreSQL Row Level Security (`ENABLE ROW LEVEL SECURITY`) remains the target data-layer enforcement pattern whenever a database is connected.
4. **Client & Editor Hardening:** ProseMirror schema allowlisting, URL scheme filtering, and Media MIME/size validation.

---

## 2. Operating Mode (No Authentication & No External BaaS)

- Frontend authentication flows, auth listeners, API auth middleware, and all external BaaS SDK/client/storage/realtime/migration integrations have been completely removed.
- KREOTION opens directly into its application shell and surfaces explicit backend-unconfigured states rather than faking database reads/writes.

---

## 3. Authorization & RBAC Model

### 3.1 Two-Tier Permission Hierarchy

1. **Workspace Role (`workspace_members.role`):**
   - `owner`: Full control including billing, workspace deletion, transferring ownership, managing admins.
   - `admin`: Manage members/invites, workspace settings, templates, all workspace-visible pages/databases.
   - `member`: Create/edit workspace-visible pages & databases, create private pages, invite guests (if allowed).
   - `guest`: Access **only** pages/databases explicitly shared via `page_permissions`; cannot view general workspace pages or member roster beyond shared context.

2. **Page & Database Access (`pages.visibility` + `page_permissions`):**
   - `visibility = 'workspace'`: Accessible to `owner`, `admin`, `member` (default `edit`, unless restricted by `page_permissions`).
   - `visibility = 'private'`: Accessible **only** to `created_by` and explicit `page_permissions` grants.
   - `visibility = 'shared'`: Accessible to `created_by`, workspace `owner`/`admin`, and explicit `page_permissions` grants.
   - **Permission Inheritance:** Permissions cascade down `pages.ancestor_ids`. A grant on a parent page grants at least that access level to descendant sub-pages unless overridden by a narrower explicit entry on a child page.
   - **Access Levels:** `full` > `edit` > `comment` > `view` > `none`.

> **Database & Block Inheritance:** `blocks`, `databases`, `database_properties`, `database_views`, `database_rows`, `database_cell_values`, `comment_threads`, `comments`, and `ai_embeddings` derive their read/write authorization from their associated `page_id` (and `workspace_id`).

---

## 4. PostgreSQL Row Level Security (RLS) Strategy

### Helper Functions (`SECURITY DEFINER`, `STABLE`, search_path pinned)

To avoid infinite RLS recursion and keep query plans index-friendly in PostgreSQL, deterministic SQL helper functions belong in a dedicated `private` schema (not exposed directly to API clients):

1. `private.is_workspace_member(p_workspace_id uuid) -> boolean`
2. `private.workspace_role(p_workspace_id uuid) -> text`
3. `private.can_access_page(p_page_id uuid, p_required_level text) -> boolean`
   - Evaluates:
     - Active membership in `page.workspace_id`.
     - If `page.visibility = 'private'`, verifies `created_by = auth.uid()` or an explicit `page_permissions` match on `p_page_id` or `ANY(page.ancestor_ids)`.
     - If `page.visibility = 'workspace'`, verifies non-guest membership (or explicit grant for `guest`) and checks `is_locked` (locked pages deny `edit` unless unlocked by `full`/admin).

### Policy Standards
- `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` and `FORCE ROW LEVEL SECURITY;` where appropriate.
- Separate explicit policies for `SELECT`, `INSERT`, `UPDATE`, `DELETE`.
- `INSERT` policies validate both `WITH CHECK` ownership (`created_by = auth.uid()`) and target `workspace_id` membership so a malicious client cannot insert records into another tenant's workspace.
- `service_role` key is **strictly restricted** to `apps/api` internal workers (e.g., `ai_jobs` background embedding) and privileged transactional operations (invite acceptance after token hash verification) after explicit authorization checks.

---

## 5. Application Security Controls

### 5.1 Rich-Text & XSS Prevention
- Tiptap/ProseMirror enforces a strict declarative schema (`Schema`). Raw arbitrary HTML nodes or `<script>` tags are never permitted in ProseMirror.
- All `link` and `bookmark` URLs are validated to allow only `http:`, `https:`, and `mailto:` schemes (blocking `javascript:` and `data:` URIs).
- Exported HTML/Markdown and bookmark previews are sanitized before rendering.

### 5.2 Formula Engine Sandboxing (Phase 08)
- Formulas are **never** evaluated using `eval()`, `new Function()`, or dynamic JS execution.
- `packages/shared` implements a self-contained recursive-descent lexer/parser and typed AST interpreter supporting only whitelisted built-in functions (`concat`, `add`, `if`, `dateBetween`, `prop`, etc.) with max AST depth and execution step limits.

### 5.3 File Upload & Storage Security
- Bucket `workspace-assets` is **private** (no public bucket listing).
- Storage RLS checks path prefix `workspaces/{workspace_id}/...` against `private.is_workspace_member(workspace_id)`.
- Allowed MIME types and max file size (`25 MB` default on free tier, configurable) are validated before issuing signed upload URLs.
- SVG uploads are served with `Content-Disposition: attachment` or sanitized to prevent stored SVG XSS.

### 5.4 Secrets, Headers & Rate Limiting
- Environment variables validated at startup with Zod; missing required secrets fail fast.
- CORS restricted to configured frontend origins (`VITE_APP_URL`).
- Security headers on Vercel & Node.js API: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Strict-Transport-Security`.
- Sliding-window rate limiting on auth/invite endpoints, search, exports, and Gemini AI endpoints.
- All security-sensitive mutations write immutable entries to `audit_logs`.
