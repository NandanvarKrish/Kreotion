---
title: Search and Command Palette
type: feature
status: verified
tags:
  - kreotion
  - feature
  - search
  - command-palette
related:
  - "[[Search and Indexing]]"
  - "[[SQLite Schema]]"
  - "[[User Experience]]"
---

# Search and Command Palette

> **Status:** VERIFIED (`SearchCommandDialog.tsx` + SQLite `FTS5`)

Global `Cmd/Ctrl+K` quick search and action switcher querying both page titles and block content via SQLite `FTS5`.

---

## Feature Traceability Map

- **UI Entry Points:** `Sidebar` (`Quick search ⌘K`), `TopBar` search button, `HomeDashboard` quick action, or global `Cmd/Ctrl+K` keyboard shortcut (`AppShell`).
- **Component & State:** `SearchCommandDialog` (`features/shell/components/SearchCommandDialog.tsx`), `useShellStore` (`searchOpen`, `setSearchOpen`).
- **Service & Endpoint:** `searchWorkspacePages` (`pages.service.ts`) -> `GET /api/workspaces/:id/search?q=...`.
- **Backend Engine:** `KreotionVaultService.searchPages()` (`vault-service.ts`) querying `pages_fts` (`FTS5`) with parameterized `LIKE` fallback.

---

## How It Works

1. When input is empty, shows recent workspace pages (`recentPages`) alongside quick shell actions (`Create new page`, `Go to Home dashboard`, `Open Inbox`, `Open Settings`).
2. When query is non-empty, executes `['search', activeWorkspace.id, trimmedQuery]` via React Query:
   - Backend sanitizes tokens into `<term>*` prefix FTS syntax (`pages_fts MATCH ?`) ranked by `rank` and returns highlighted `[match]` snippets (`snippet(pages_fts, 3, '[', ']', '...', 16)`).
   - If FTS query syntax throws, seamlessly falls back to `LIKE %query%` across `pages.title` and `blocks.plain_text`.
3. Supports keyboard `ArrowUp`, `ArrowDown`, `Enter`, and `Escape` navigation.

## Source Code References

- `apps/web/src/features/shell/components/SearchCommandDialog.tsx` — Palette UI, keyboard navigation, React Query integration.
- `apps/api/src/vault/vault-service.ts` — `searchPages`.
- `apps/api/src/vault/vault-sqlite.ts` — `pages_fts` virtual table and `syncPageFts` / `removePageFts`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Search and Indexing]] · [[SQLite Schema]] · [[User Experience]]
