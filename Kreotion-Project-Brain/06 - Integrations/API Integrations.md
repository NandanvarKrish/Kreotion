---
title: API Integrations
type: integration
status: verified
tags:
  - kreotion
  - api
  - rest
related:
  - "[[System Architecture]]"
  - "[[Error Handling]]"
  - "[[Workspace Management]]"
  - "[[Block Based Editor]]"
---

# API Integrations

Complete REST contract exposed by `apps/api/src/server.ts` and consumed by `apps/web`.

---

## Envelope Format
- **Success:** `{ "data": T }` (`sendSuccess`)
- **Error:** `{ "error": { "code": ErrorCode, "message": string, "details"?: unknown, "requestId": string } }` (`sendError`)

---

## Verified Endpoints (`apps/api/src/server.ts`)

All HTTP routes below execute inside `VaultManager.withLock(dispatch)` (`apps/api/src/server.ts`) so mutating operations and vault switches cannot race.

| Method | Path | Lock | Max Body | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/health` | Yes | — | Returns `{ status: 'ok', service, environment, vaultRoot, timestamp }` |
| `GET` | `/api/vault` | Yes | — | Runs `reconcileVault()`, returns `VaultInfo` |
| `POST` | `/api/vault/open` | Yes | 2 MB | Switches vault root & persists `~/.kreotion/app-settings.json` |
| `POST` | `/api/vault/active-workspace` | Yes | 2 MB | Saves `activeWorkspaceId` to `.kreotion/config.json` |
| `POST` | `/api/vault/obsidian/import` | Yes | 2 MB | Server-path Obsidian vault import creating new workspace |
| `GET` | `/api/workspaces` | Yes | — | Lists all workspaces in vault |
| `POST` | `/api/workspaces` | Yes | 2 MB | Creates workspace folder, JSON metadata & SQLite row |
| `PATCH` | `/api/workspaces/:id` | Yes | 2 MB | Updates workspace & renames folder on disk if name changed |
| `DELETE` | `/api/workspaces/:id` | Yes | — | Deletes workspace folder, metadata & SQLite rows |
| `POST` | `/api/workspaces/:id/export` | Yes | 2 MB | Exports active `.md` pages & `Attachments/` to target host path |
| `POST` | `/api/workspaces/:id/import/preview` | Yes | 15 MB | Previews Markdown/folder tree, duplicates, links & missing assets |
| `POST` | `/api/workspaces/:id/import/execute` | Yes | 55 MB | Executes two-pass Markdown/attachment/link import |
| `GET` | `/api/workspaces/:id/pages` | Yes | — | Lists workspace pages ordered by `order_key` (optional `?tags=a,b` filter) |
| `POST` | `/api/workspaces/:id/pages` | Yes | 2 MB | Creates Markdown page & SQLite row |
| `GET/POST/PATCH/DELETE` | `/api/workspaces/:id/tags` | Yes | 2 MB | Lists tags with counts, creates catalog tag, renames globally, or deletes (`?tag=`) |
| `GET` | `/api/search` | Yes | — | Global FTS5 search across all or one workspace (`?q=&workspaceId=&limit=`) |
| `POST` | `/api/search/rebuild` | Yes | — | Rebuilds `pages_fts` from indexed disk & SQLite content |
| `GET` | `/api/workspaces/:id/search?q=...` | Yes | — | Workspace-scoped FTS5 search delegating to `searchPagesGlobal` |
| `GET/DELETE` | `/api/workspaces/:id/recent` | Yes | — | Lists recently opened pages (`?limit=`) or clears recent history |
| `DELETE` | `/api/workspaces/:id/recent/:pageId` | Yes | — | Removes an individual entry from recent history |
| `GET/POST` | `/api/workspaces/:id/tasks` | Yes | 2 MB | Lists merged standalone + Markdown tasks or creates a standalone task |
| `PATCH/DELETE` | `/api/workspaces/:id/tasks/:taskId` | Yes | 2 MB | Updates standalone/Markdown task status/meta or deletes a standalone task |
| `PATCH` | `/api/pages/:id` | Yes | 2 MB | Updates title/parent/visibility/favorite/trash/tags, moves disk subtree |
| `DELETE` | `/api/pages/:id` | Yes | — | Permanently deletes page, descendant disk tree, attachments & SQLite rows |
| `POST` | `/api/pages/:id/duplicate` | Yes | — | Clones page and blocks (`Title (Copy)`) |
| `POST` | `/api/pages/:id/open` | Yes | — | Records page access timestamp in `recent_pages` & `recent-activity.json` |
| `GET` | `/api/pages/:id/blocks` | Yes | — | Loads blocks (auto-reconciling disk edits if `sha256` changed) |
| `POST` | `/api/pages/:id/blocks/save` | Yes | 2 MB | Incremental upsert/delete blocks with `expectedDocVersion` check |
| `POST` | `/api/workspaces/:id/attachments` | Yes | 55 MB | Stores raw binary attachment in `Attachments/<pageId>/` with MIME/size caps |
| `GET` | `/api/workspaces/:id/attachments/content?path=...` | Yes | — | Streams attachment bytes with MIME header, `nosniff` & sandbox headers on SVG/HTML/XML |
| `DELETE` | `/api/attachments/:id` | Yes | — | Removes attachment row and file on disk |

## Source Code References

- `apps/api/src/server.ts` — Route dispatcher and lock wrapper.
- `apps/api/src/http/response.ts` — Request body parsers and response envelopes.
- `apps/web/src/lib/api-client.ts` — Frontend HTTP client.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#06 - Integrations|06 - Integrations]]
- **Related Documents:** [[System Architecture]] · [[Error Handling]] · [[Workspace Management]] · [[Block Based Editor]]
