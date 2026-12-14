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
---

# Favorites and Recent Pages

> **Status:** VERIFIED

Persisted per-page star toggles (`isFavorite`) synced across SQLite, YAML frontmatter, Sidebar, TopBar, and Home Dashboard, plus timestamp-sorted recent activity lists.

---

## Feature Traceability Map

- **UI Entry Points:** `Sidebar` (`Favorites` collapsible section), `TopBar` star toggle button, `HomeDashboard` Favorites row & Recently visited/edited feeds.
- **State / Hook:** `useWorkspacePages` (`favoritePages`, `recentPages`, `toggleFavorite`).
- **Service & API:** `togglePageFavoriteRecord` -> `PATCH /api/pages/:id` (`{ isFavorite: !currentlyFavorite }`).
- **Storage:** SQLite `pages.is_favorite` + YAML frontmatter `isFavorite` boolean.

---

## Source Code References

- `apps/web/src/features/navigation/hooks/useWorkspacePages.ts` — Derived `favoritePages` & `recentPages` (sorted by `updatedAt` desc).
- `apps/web/src/features/shell/components/HomeDashboard.tsx` — Favorite & recent cards.
- `apps/api/src/vault/vault-service.ts` — `updatePage` persisting `is_favorite` and `.md` frontmatter.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Page Hierarchy and Navigation]] · [[Home Dashboard]] · [[Markdown Storage]]
