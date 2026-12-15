# KREOTION — Security Architecture

> **Status:** Active Local-First Security Model (Synchronized with Codebase)  
> **Last Updated:** 2026-12-15

---

## 1. Operating & Trust Model

KREOTION runs as a **single-user, local-first application**:
- All external BaaS/cloud authentication flows, session checks, JWT middleware, and multi-tenant services were removed on `2026-12-12`.
- `apps/api` binds by default to the loopback address **`127.0.0.1:4000`** (`HOST=127.0.0.1`), paired with the Vite/static frontend on **`127.0.0.1:3000`** and strict `CORS_ORIGIN` headers.
- Because there is no user login layer, security boundaries focus on **loopback isolation, path-traversal prevention, SQL injection defense, safe URL/XSS/formula sanitization, and media serving containment**.
- *Deployment warning:* Do not expose `apps/api` directly to an untrusted public network without placing authentication in front of it, as workspace reads/writes and vault directory endpoints (`POST /api/vault/open`, `POST /api/workspaces/:id/export`) assume local single-user ownership.

---

## 2. Implemented Security Controls (Verified in Code)

### 2.1 Filesystem Path Containment & Safe Naming
- **`safeResolveInside(rootDir, ...segments)` (`apps/api/src/vault/vault-fs.ts`):** Canonicalizes paths and throws `'Invalid path: target escapes base directory'` on any `..` or outside target. Enforced on page reads/writes/moves, attachment uploads/reads (`readAttachmentByRelativePath` is strictly scoped inside `Workspaces/<ws>/Attachments/`), Markdown imports (`normalizeImportRelativePath`), and workspace exports.
- **`sanitizeFsName` (`vault-fs.ts`):** Strips ASCII control characters (`< 32`), forbidden filename characters (`<>:"/\|?*`), and leading dots.
- **Static Server Path Guard (`scripts/start.mjs`):** Validates resolved static file paths strictly against the built `apps/web/dist` directory using path boundaries to prevent sibling-prefix directory traversal.

### 2.2 SQL Injection & Concurrency Safety
- **Parameterized Queries Only:** All `node:sqlite` queries in `vault-sqlite.ts` and `vault-service.ts` use prepared `?` parameter bindings. `LIKE` pattern queries escape wildcard metacharacters (`ESCAPE '\'`), and FTS5 queries sanitize search tokens before `MATCH ?`.
- **Serialized Vault Dispatch (`VaultManager.withLock`):** Serializes HTTP dispatch on `apps/api` so concurrent vault switches, reconciliations, and file writes cannot race, alongside SQLite `PRAGMA busy_timeout = 5000` and `atomicWriteFile` temp+rename writes.
- **Zod Input Validation:** Route IDs (`assertUuid`) and request JSON payloads are validated via `@kreotion/shared` Zod schemas before reaching storage logic; 500 internal errors omit stack traces in HTTP error envelopes.

### 2.3 Rich-Text, Link, Math & Media Containment
- **Safe URL Filtering:**
  - `isSafeLinkUrl` & `normalizeExternalLinkUrl` (`packages/shared/src/schemas/editor.schema.ts`) allow `http:`, `https:`, and `mailto:` while blocking `javascript:`, `data:`, and `vbscript:` URIs.
  - `BookmarkBlockView` and `EmbedBlockView` enforce non-same-origin `http(s)` validation to avoid recursive same-origin framing.
  - Note: Client editor links support internal `kreotion://` & relative `.md` page navigation safely via React click handlers without evaluating scripts.
- **KaTeX Safety (`EquationBlockView`):** Caps KaTeX rendering via `maxSize: 50` against large macro expansion DoS.
- **Attachment Upload & Serving Hardening (`apps/api/src/server.ts`, `http/response.ts`):**
  - Enforces per-kind MIME allowlists (`ALLOWED_MEDIA_MIME_TYPES[mediaKind]`) and byte caps (`MAX_MEDIA_BYTES[mediaKind]` up to `55 MB` payload max).
  - Streams binaries with `X-Content-Type-Options: nosniff`.
  - Serves potentially active document formats (`image/svg+xml`, `text/html`, `application/xhtml+xml`, XML) with `Content-Disposition: attachment` and `Content-Security-Policy: sandbox; default-src 'none'`.

### 2.4 Zero Embedded Secrets
- No API keys, credentials, or auth secrets are stored in frontend/backend source code or committed config files.

---

## 3. Unused RBAC Artifacts & Future Multi-User Boundary

- Helper functions in `packages/shared/src/rbac/workspace-permissions.ts` remain unused in active single-user local execution. Should multi-user collaboration be reintroduced in future Phase 10+ work, authenticated sessions and server-side ACL enforcement must be re-added before exposing multi-tenant APIs.
