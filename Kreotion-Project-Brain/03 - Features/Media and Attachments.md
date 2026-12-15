---
title: Media and Attachments
type: feature
status: verified
tags:
  - kreotion
  - feature
  - media
  - attachments
related:
  - "[[Block Based Editor]]"
  - "[[Local First Architecture]]"
  - "[[Markdown and Obsidian Import]]"
---

# Media and Attachments

> **Status:** VERIFIED

Uploads, validates, stores, serves, and deletes local binary attachments (images, video, audio, PDF/files) inside each workspace's `Attachments/` directory.

---

## Feature Traceability Map

- **UI:** `MediaBlockView` (`apps/web/src/features/editor/views/MediaBlockView.tsx`) via `MediaBlockExtension.ts`.
- **Service:** `media.service.ts` (`inferMediaKind`, `validateMediaFile`, `uploadPageMedia`, `createMediaSignedUrl`, `deletePageMedia`).
- **API Endpoints:**
  - `POST /api/workspaces/:id/attachments?pageId=...&blockId=...&fileName=...&mediaKind=...` (raw binary body up to per-kind `MAX_MEDIA_BYTES[mediaKind]` within global `55 MB` cap and strict `ALLOWED_MEDIA_MIME_TYPES[mediaKind]` allowlist validation, returns `PageMedia`)
  - `GET /api/workspaces/:id/attachments/content?path=...` (strictly scoped to `Workspaces/<ws>/Attachments/`, streams binary with MIME type, `X-Content-Type-Options: nosniff`, and adds `Content-Disposition: attachment` + `Content-Security-Policy: sandbox; default-src 'none'` for SVG/HTML/XML)
  - `DELETE /api/attachments/:id` (also cleaned up automatically on `deletePage` and `reconcileWorkspacePages` disk sync)
- **Storage (`KreotionVaultService`):** Writes files to `Workspaces/<ws>/Attachments/<pageId>/<uniqueName>` (or `Attachments/imported/...` during imports) and records metadata in SQLite `attachments` table.
- **Validation Contracts:** `ALLOWED_MEDIA_MIME_TYPES`, `MAX_MEDIA_BYTES` (`image`: 10 MB, `video`: 50 MB, `audio`: 25 MB, `file`: 25 MB) in `editor.schema.ts`.

---

## How It Works

1. Client validates MIME type and byte limits via `validateMediaFile`, then streams binary via `XMLHttpRequest` to report upload percentage (`onProgress`).
2. `KreotionVaultService.saveAttachment()` verifies page ownership in workspace, stores file atomically, and inserts an `attachments` SQLite row.
3. Rendering resolves `storagePath` via `/api/workspaces/${workspaceId}/attachments/content?path=${encodeURIComponent(storagePath)}`.

## Limitations

- Removing a `mediaBlock` inside the editor only removes the block; it does not automatically trigger `DELETE /api/attachments/:id` unless explicitly triggered through `deletePageMedia`.

## Source Code References

- `apps/web/src/features/editor/services/media.service.ts` — Validation, XHR upload, URL resolution, deletion.
- `apps/web/src/features/editor/views/MediaBlockView.tsx` — Upload progress, previews, file download cards.
- `apps/api/src/vault/vault-service.ts` — `saveAttachment`, `readAttachmentByRelativePath`, `deleteAttachment`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Block Based Editor]] · [[Local First Architecture]] · [[Markdown and Obsidian Import]]
