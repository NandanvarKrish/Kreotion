---
title: Favorites and Recent Pages
type: feature
status: verified
tags:
  - kreotion
  - feature
  - favorites
  - recents
related:
  - "[[Page Hierarchy and Navigation]]"
  - "[[Home Dashboard]]"
  - "[[Markdown Storage]]"
  - "[[Metadata Structure]]"
---

# Favorites and Recent Pages

> **Status:** VERIFIED (`apps/api/src/vault/vault-service.ts`, `apps/web/src/features/shell/components/SidebarRecentSection.tsx`, `HomeDashboard.tsx`)

Per-page favorites (`isFavorite`) synced across SQLite and YAML frontmatter, paired with persistent local-first Recent Pages activity tracking (`recent_pages` + `.kreotion/metadata/recent-activity.json`).

---

## Implementation Summary

- **Favorites:** Starred via `TopBar`, `Sidebar` context/dropdown menus, `HomeDashboard` cards, or `CommandPaletteDialog`. Persisted via `PATCH /api/pages/:id` into SQLite `pages.is_favorite` and `.md` YAML frontmatter `isFavorite`.
- **Persistent Recent Pages (`recentVisitedPages`):**
  - Opening any non-deleted page in `PageViewShell` calls `onRecordPageOpen(pageId)` -> `POST /api/pages/:id/open`.
  - Backend upserts `(page_id, workspace_id, last_opened_at)` into SQLite `recent_pages` (avoiding duplicate entries on revisits and keeping the top 100 vault-wide entries in `.kreotion/metadata/recent-activity.json` without duplicating Markdown content).
  - Listing (`GET /api/workspaces/:id/recent`) verifies `.md` files exist on disk, skips trashed/missing entries, and exposes individual removal (`DELETE /api/workspaces/:id/recent/:pageId`) and clear-history confirmation (`DELETE /api/workspaces/:id/recent`).
- **Recently Edited (`recentPages`):** Separately derives active pages sorted descending by `updatedAt` for the `HomeDashboard` `Recently edited` feed.

---

## Feature Traceability Map

- **UI Entry Points:** `Sidebar` (`Favorites`, `SidebarRecentSection`), `TopBar` favorite button, `HomeDashboard` (`Recently visited` cards + `Clear history` confirmation, `Favorites`, `Recently edited`), `PageViewShell` open tracker.
- **State / Hook:** `useWorkspacePages` (`favoritePages`, `recentPages`, `recentVisitedPages`, `recordPageOpen`, `removeRecentPage`, `clearRecentPages`).
- **Storage:** SQLite `pages.is_favorite` + `.md` YAML `isFavorite`; SQLite `recent_pages` + `.kreotion/metadata/recent-activity.json`.

---

## Source Code References

- `apps/api/src/vault/vault-service.ts` — `recordPageOpen`, `listRecentPages`, `removeRecentPage`, `clearRecentPages`, `hydrateRecentPagesFromMetadata`.
- `apps/web/src/features/shell/components/SidebarRecentSection.tsx` — Collapsible Sidebar Recent list, remove action, and clear confirmation dialog.
- `apps/web/src/features/shell/components/HomeDashboard.tsx` — `Recently visited`, `Favorites`, and `Recently edited` cards.
- `apps/web/src/features/navigation/__tests__/RecentPagesWorkflow.test.tsx` — Recent history UI tests (3 tests).

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Page Hierarchy and Navigation]] · [[Home Dashboard]] · [[Markdown Storage]] · [[Metadata Structure]]
