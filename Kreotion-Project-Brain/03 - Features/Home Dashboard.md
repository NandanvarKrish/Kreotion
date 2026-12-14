---
title: Home Dashboard
type: feature
status: verified
tags:
  - kreotion
  - feature
  - dashboard
  - home
related:
  - "[[Favorites and Recent Pages]]"
  - "[[User Experience]]"
  - "[[Routing Architecture]]"
---

# Home Dashboard

> **Status:** VERIFIED (`apps/web/src/features/shell/components/HomeDashboard.tsx`)

Default landing workspace view (`activeRoute.kind === 'home'`), populated exclusively from live vault queries (zero hardcoded sample records).

---

## Implementation Summary

- **Dynamic Greeting:** Displays formatted weekday/month/day + `activeWorkspace.name` + time-of-day greeting (`getGreeting()` in `lib/utils.ts`).
- **Quick Actions:** `New page` (creates workspace page and opens editor), `Quick search` (`setSearchOpen(true)`), `Light/Dark theme` toggle, and `Settings`.
- **Content Sections (Data-Driven):**
  - **Loading / Error / Empty States:** Skeleton loaders while loading; Error card with `Retry`; honest empty state (`No pages in this workspace yet`) with primary `Create your first page` button.
  - **Favorites Grid:** Shown when `favoritePages.length > 0`.
  - **Recently Visited (up to 6 cards):** Derived from `recentPages.slice(0, 6)` with inline favorite toggle button.
  - **Recently Edited (up to 5 rows):** Derived from `recentPages.slice(0, 5)` showing last editor (`Local Vault`) and relative timestamp.
  - **Getting Started Tips:** Rendered when `!isLoading && recentPages.length < 2`, pointing users to `New page` and `Quick search`.

## Source Code References

- `apps/web/src/features/shell/components/HomeDashboard.tsx` — Full dashboard implementation.
- `apps/web/src/lib/utils.ts` — `getGreeting` and `formatRelativeTime`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Favorites and Recent Pages]] · [[User Experience]] · [[Routing Architecture]]
