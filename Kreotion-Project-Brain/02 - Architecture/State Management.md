---
title: State Management
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - state
  - zustand
  - tanstack-query
related:
  - "[[Frontend Architecture]]"
  - "[[Routing Architecture]]"
  - "[[Autosave Conflict and Draft Recovery]]"
---

# State Management

KREOTION strictly splits **server/vault domain state** (TanStack Query), **transient/UI preference state** (Zustand), and **high-frequency editor state** (ProseMirror + React refs + `localStorage` draft buffer).

---

## 1. Server / Vault State — TanStack Query v5

Managed via `QueryClient` (`staleTime: 30_000`, `retry: 1`) with explicit query keys:
- `workspaceKeys.vault`: `['vault', 'info']` (`GET /api/vault`)
- `workspaceKeys.all`: `['workspaces', 'open']` (`GET /api/workspaces`)
- `pageKeys.workspace(workspaceId)`: `['pages', workspaceId]` (`GET /api/workspaces/:id/pages` + optional `?tags=`)
- `tagKeys.workspace(workspaceId)`: `['tags', workspaceId]` (`GET /api/workspaces/:id/tags`)
- `recentKeys.workspace(workspaceId)`: `['recent', workspaceId]` (`GET /api/workspaces/:id/recent`)
- `taskKeys.workspace(workspaceId)`: `['tasks', workspaceId]` (`GET /api/workspaces/:id/tasks`)
- `editorKeys.document(pageId)`: `['page-document', pageId]` (`GET /api/pages/:id/blocks`)
- `['search', activeWorkspaceId, trimmedQuery]`: (`GET /api/search?q=...`)

Mutations invalidate relevant keys (`useWorkspaces` also invalidates `['pages', ...]`, `['tags', ...]`, `['tasks', ...]`, and `['search']` after `executeImport`; `usePageBlocks` invalidates `['search']` and `['tasks']` on save).

## 2. Client UI State — Zustand v5 (`apps/web/src/stores/`)

| Store | Persistence | State Keys |
| :--- | :--- | :--- |
| `useShellStore` | `localStorage['kreotion-shell-prefs']` (partialized: **only** `sidebarCollapsed`) | `activeWorkspaceId`, `sidebarCollapsed`, `mobileSidebarOpen`, `searchOpen`, `commandPaletteOpen`, `timerOpen`, `settingsOpen`, `settingsTab`, `trashOpen`, `importOpen`, `activeTagFilters`, `activeRoute`, `expandedPageIds` |
| `useThemeStore` | `localStorage['kreotion-theme']` (validated by `ThemePreferenceSchema`) | `preference` (`light`/`dark`/`system`), `resolvedTheme` (`light`/`dark`) |
| `useProductivityStore` | `localStorage['kreotion-productivity']` | Timestamp-based active/paused Focus countdown/stopwatch & Pomodoro state, custom intervals, completed sessions & history (`[[Focus and Pomodoro Timer]]`) |
| `useEditorActionsStore` | Transient (in-memory only) | Registered `ActiveEditorActions` (`PageViewShell` / `BlockEditor`) consumed by `CommandPaletteDialog` |

## 3. Editor Document State (`usePageBlocks`)

- ProseMirror `Editor` owns live keystroke/selection state.
- `usePageBlocks` stores `docVersionRef`, baseline `snapshotsRef`, `latestDocRef`, `mountedRef`, debounce timer (`600ms`), and retry timers (`1.5s`, `3s`) outside React render cycles to avoid cursor jumps.
- Writes transient drafts to `localStorage['kreotion-editor-draft:<pageId>']` on every edit until server persistence succeeds.

---

## Source Code References

- `apps/web/src/stores/shell.store.ts`, `theme.store.ts`, `productivity.store.ts`, `editor-actions.store.ts` — Zustand stores.
- `apps/web/src/features/workspace/hooks/useWorkspaces.ts` — Vault & workspace React Query integration.
- `apps/web/src/features/navigation/hooks/useWorkspacePages.ts` — Page hierarchy React Query integration.
- `apps/web/src/features/editor/hooks/usePageBlocks.ts` — Document query, diff save loop, and draft recovery.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[Frontend Architecture]] · [[Routing Architecture]] · [[Autosave Conflict and Draft Recovery]]
