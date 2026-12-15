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
  - "[[Task Manager]]"
  - "[[Tags System]]"
  - "[[User Experience]]"
---

# Home Dashboard

> **Status:** VERIFIED (`apps/web/src/features/shell/components/HomeDashboard.tsx`)

Default landing workspace view (`activeRoute.kind === 'home'`), populated exclusively from live vault, page, recent-activity, tag, and task queries (zero hardcoded sample data).

---

## Implementation Summary

- **Dynamic Greeting & Quick Actions:** Displays formatted weekday/month/day, `activeWorkspace.name`, time-of-day greeting (`getGreeting()`), and Quick Actions (`New page`, `Quick search`, `Light/Dark theme` toggle, `Settings`).
- **Tasks Overview Section (Data-Driven):** Displays live clickable metrics (`Due today`, `Overdue`, `Upcoming`, `Completed` jumping to the matching tab in `TasksView`) plus up to 5 open Today/Overdue tasks with interactive completion checkboxes synced directly with `useWorkspaceTasks`.
- **Content Sections (Data-Driven):**
  - **Loading / Error / Empty States:** Skeleton loaders while fetching; Error banner with `Retry`; honest empty state (`No pages in this workspace yet`) with primary `Create first page` action.
  - **Tag Filter Indicator:** When `selectedTags` are active in Sidebar, filters `Recently visited` and `Recently edited` with dismissible tag chips.
  - **Recently Visited (up to 4 cards):** Driven by persisted `recentVisitedPages` with page location, tags, favorite star toggle, individual remove button, and `Clear history` confirmation modal.
  - **Favorites Grid:** Rendered dynamically when `favoritePages.length > 0`.
  - **Recently Edited (up to 8 rows):** Driven by `recentPages.slice(0, 8)` with `#tag` badges and relative timestamp (`formatRelativeTime`).

---

## Source Code References

- `apps/web/src/features/shell/components/HomeDashboard.tsx` — Full dashboard UI, keyboard card triggers, and live task/recent/tag integration.
- `apps/web/src/lib/utils.ts` — `getGreeting`, `formatRelativeTime` (with invalid-date guard), `formatPageLocation`.
- `apps/web/src/features/productivity/__tests__/TasksWorkflow.test.tsx` & `apps/web/src/features/shell/__tests__/AppShell.test.tsx` — Dashboard task and empty/loading/error tests.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Favorites and Recent Pages]] · [[Task Manager]] · [[Tags System]] · [[User Experience]]
