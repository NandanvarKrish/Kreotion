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

> **Status:** VERIFIED against code. Notice `docs/SECURITY.md` has been synchronized with the local-first single-user security model.

---

## Implemented Security Controls (VERIFIED)

1. **Path Traversal Protection (`safeResolveInside` & `readAttachmentByRelativePath`):**
   - Resolves target path against root base directory and throws if `path.relative` starts with `..` or is absolute. Enforced across page writes, page moves, attachment uploads/reads (`?path=` strictly scoped inside `Attachments/`), Markdown exports, and browser import relative paths (`normalizeImportRelativePath` also rejects `..`).
2. **Filename Sanitization (`sanitizeFsName`):**
   - Strips ASCII control chars (`< 32`), replaces `[<>:"/\\|?*]`, trims leading dots, caps length at `80` chars.
3. **Input Validation & Parameterized SQL:**
   - Every HTTP payload passes Zod schemas (`assertUuid` checks UUID format on route params, `OpenVaultInputSchema`, `ImportExecuteRequestSchema`, etc.).
   - All `node:sqlite` queries use prepared `?` parameter bindings (no string concatenation of SQL values). `LIKE` pattern queries escape wildcards with `ESCAPE '\'`. FTS5 query terms are tokenized safely before `MATCH ?`.
4. **URL, Embed, Formula & Upload Protections:**
   - `isSafeLinkUrl` (`editor.schema.ts`) restricts links/hyperlinks to `http:`, `https:`, `mailto:`; `BookmarkBlockView` & `EmbedBlockView` reject non-external or same-origin URLs (`http(s)` only).
   - `EquationBlockView` caps KaTeX rendering via `maxSize: 50` to prevent macro/size DoS.
   - `validateMediaFile` (`media.service.ts`) & `server.ts` enforce MIME allowlists (`ALLOWED_MEDIA_MIME_TYPES[mediaKind]`) and per-kind byte limits (`MAX_MEDIA_BYTES[mediaKind]`).
   - `sendBinary` sets `X-Content-Type-Options: nosniff` and serves active document types (`image/svg+xml`, `text/html`, `application/xhtml+xml`, XML) with `Content-Disposition: attachment` and `Content-Security-Policy: sandbox; default-src 'none'`.
   - Payload size limits enforced in `readBinaryBody` (`2 MB` default JSON, `15 MB` import preview, `55 MB` binary/import execute).
5. **No Secrets / No Auth Tokens:**
   - Zero API keys, service-role keys, or user credentials exist in frontend or backend code.

---

## Security & Hygiene Observations (Risks)

- **Single-User Local Trust Model:** `apps/api` binds on `127.0.0.1:4000` without authentication (`NO_AUTH`). It relies on loopback binding, `CORS_ORIGIN` (`http://localhost:3000`), and local host trust; exposing `apps/api` onto a public network without auth middleware would expose all local workspaces & filesystem vault switching (`POST /api/vault/open`, `POST /api/workspaces/:id/export`).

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
