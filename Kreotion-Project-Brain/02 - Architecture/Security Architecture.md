---
title: Security Architecture
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - security
related:
  - "[[System Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Known Issues]]"
  - "[[Technical Debt]]"
---

# Security Architecture

> **Status:** VERIFIED against code. Notice `docs/SECURITY.md` still references pre-local-vault PostgreSQL RLS & `BackendNotConfiguredError`.

---

## Implemented Security Controls (VERIFIED)

1. **Path Traversal Protection (`safeResolveInside` in `vault-fs.ts`):**
   - Resolves target path against root base directory and throws if `path.relative` starts with `..` or is absolute. Enforced across page writes, page moves, attachment uploads/reads (`?path=`), Markdown exports, and browser import relative paths (`normalizeImportRelativePath` also rejects `..`).
2. **Filename Sanitization (`sanitizeFsName`):**
   - Strips ASCII control chars (`< 32`), replaces `[<>:"/\\|?*]`, trims leading dots, caps length at `80` chars.
3. **Input Validation & Parameterized SQL:**
   - Every HTTP payload passes Zod schemas (`assertUuid` checks UUID format on route params, `OpenVaultInputSchema`, `ImportExecuteRequestSchema`, etc.).
   - All `node:sqlite` queries use prepared `?` parameter bindings (no string concatenation of SQL values). FTS5 query terms are stripped to `[a-zA-Z0-9_-]` before `MATCH ?`.
4. **URL & Upload Protections:**
   - `isSafeLinkUrl` (`editor.schema.ts`) restricts Bookmark/Embed links to `http:`, `https:`, `mailto:`.
   - `validateMediaFile` (`media.service.ts`) checks MIME allowlist (`ALLOWED_MEDIA_MIME_TYPES`) and file size caps (`MAX_MEDIA_BYTES`), and `sendBinary` sets `X-Content-Type-Options: nosniff` + `Content-Disposition: inline; filename="..."`.
   - Payload size limits enforced in `readBinaryBody` (`2 MB` default JSON, `15 MB` import preview, `55 MB` binary/import execute).
5. **No Secrets / No Auth Tokens:**
   - Zero API keys, service-role keys, or user credentials exist in frontend or backend code.

---

## Security & Hygiene Observations (Risks)

- **Single-User Local Trust Model:** `apps/api` binds without authentication (`NO_AUTH`). It relies on `CORS_ORIGIN` (`http://localhost:5173`) and local host trust; deploying `apps/api` directly onto a public network without adding auth middleware would expose all local workspaces & filesystem vault switching (`POST /api/vault/open`, `POST /api/workspaces/:id/export`).
- **Stale `apps/api/dist/` Artifacts:** Compiled `.js` files from deleted Supabase auth/RBAC modules still exist in `apps/api/dist/` even though `src/` does not import them ([[Technical Debt]]).

---

## Source Code References

- `apps/api/src/vault/vault-fs.ts` — `safeResolveInside`, `sanitizeFsName`.
- `apps/api/src/http/response.ts` — Size caps, CORS headers, `nosniff`, error sanitization.
- `apps/api/src/server.ts` — `assertUuid`, Zod input parsing.
- `packages/shared/src/schemas/editor.schema.ts` — `isSafeLinkUrl`, MIME/byte limits.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[System Architecture]] · [[Local First Architecture]] · [[Known Issues]]
