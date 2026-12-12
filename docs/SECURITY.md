# KREOTION — Security & Authorization Architecture

> **Status:** No-Login Open-Workspace Mode  
> **Last Updated:** 2026-12-12

---

## 1. Security Philosophy

KREOTION uses **defense-in-depth** tailored for its no-login, single-user open-workspace operating mode while preserving strict boundaries on legacy/private data:
1. **Authorization at the Data Layer:** PostgreSQL Row Level Security (RLS) remains **enabled** on every table (`workspaces`, `pages`, `blocks`, `page_media`, `profiles`, `workspace_members`, `workspace_invitations`, `audit_logs`, `notifications`, `page_favorites`) and Storage bucket (`workspace-assets`).
2. **Scoped Open-Workspace Access (`20261208000004_no_login_workspace_mode.sql`):**
   - Frontend clients (`anon` / publishable key) have **no login or session layer** and **no access** to `profiles`, `workspace_members`, `workspace_invitations`, `audit_logs`, `notifications`, `page_favorites`, workspaces with `is_workspace_open = false`, or pages with `visibility = 'private'`.
   - Anonymous/single-user access is strictly scoped to workspaces with `is_workspace_open = true` (created via `public.create_open_workspace`) and pages with `visibility IN ('workspace', 'shared')` (plus their `blocks`, `page_media`, and `workspace-assets` objects via `private.can_access_open_page(page_id)`).
3. **No Secret Exposure:** `SUPABASE_SERVICE_ROLE_KEY` is never exposed to frontend code (`apps/web`).
4. **Client & Editor Hardening:** ProseMirror schema allowlisting, URL scheme filtering, and Storage MIME/size validation.

---

## 2. Operating Mode (No Authentication Layer)

- Frontend authentication flows (login, signup, email verification, password reset, `getSession()`, `getUser()`, `onAuthStateChange`) and API JWT authentication middleware have been removed (`persistSession: false`, `autoRefreshToken: false`, `detectSessionInUrl: false`).
- KREOTION does **not** treat anonymous access as private authentication: pages created without login use `'workspace'` or `'shared'` visibility and are stored in `is_workspace_open = true` workspaces, while `'private'` workspaces/pages and `profiles` PII remain inaccessible without privileged server access.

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

To avoid infinite RLS recursion and keep query plans index-friendly, we define deterministic SQL helper functions in a dedicated `private` schema (not exposed via PostgREST):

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
