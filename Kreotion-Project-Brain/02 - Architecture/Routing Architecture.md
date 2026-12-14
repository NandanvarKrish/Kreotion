---
title: Routing Architecture
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - routing
related:
  - "[[Frontend Architecture]]"
  - "[[State Management]]"
  - "[[Page Hierarchy and Navigation]]"
---

# Routing Architecture

> **Status:** VERIFIED — Client navigation is **store-driven state routing**, NOT URL/browser-history routing.

---

## How Routing Works in `apps/web`

1. **No Router Library Installed:** Neither `react-router` nor `@tanstack/react-router` is in `apps/web/package.json`. Browser URL remains `/` across views.
2. **State Discriminated Union (`useShellStore`):**
   ```ts
   export type ShellRoute =
     | { kind: 'home' }
     | { kind: 'inbox' }
     | { kind: 'page'; pageId: string };
   ```
3. **Navigation Triggers (`navigate(route)`):**
   - Sidebar primary items switch between `{ kind: 'home' }` and `{ kind: 'inbox' }`.
   - `SidebarPageTreeNode`, `HomeDashboard` cards, `SearchCommandDialog`, `TopBar` breadcrumbs, and `PageViewShell` sub-page pills navigate to `{ kind: 'page', pageId }`.
   - Internal links inside `BlockEditor` (`kreotion://page/<uuid>`, `kreotion://note/<title>`, or relative `.md` targets) intercept `<a href>` clicks in `<EditorContent onClick>` and call `onNavigatePage(targetId)` -> `navigate({ kind: 'page', pageId: targetId })`.
   - Switching active workspace automatically resets `activeRoute` to `{ kind: 'home' }`.
   - Trashing the currently viewed page resets `activeRoute` to `{ kind: 'home' }`.

---

## Limitations

- `activeRoute` is NOT persisted in `localStorage` and NOT reflected in `window.location` or browser history (`Back`/`Forward` buttons do not traverse visited pages; reloading always returns to `{ kind: 'home' }`). See [[Known Issues]].

---

## Source Code References

- `apps/web/src/stores/shell.store.ts` — `ShellRoute`, `activeRoute`, `navigate`, `setActiveWorkspaceId`.
- `apps/web/src/features/shell/components/AppShell.tsx` — Conditional route rendering inside `<main>`.
- `apps/web/src/features/editor/components/BlockEditor.tsx` — Internal `kreotion://` & `.md` link click interception.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[Frontend Architecture]] · [[State Management]] · [[Page Hierarchy and Navigation]]
