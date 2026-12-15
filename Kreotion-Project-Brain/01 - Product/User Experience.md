---
title: User Experience
type: product
status: verified
tags:
  - kreotion
  - ux
  - design-system
related:
  - "[[Frontend Architecture]]"
  - "[[Theme and Appearance]]"
  - "[[User Workflows]]"
  - "[[Block Based Editor]]"
---

# User Experience

Overview of the live KREOTION UI shell, typography, interactions, and state feedback implemented in `apps/web`.

---

## Layout & Navigation Shell

- **Desktop Collapsible Sidebar (`256px` / `w-64` -> `0px`):** Smooth CSS width transition (`transition-[width] duration-200`), toggled via button or `⌘\`. Houses `WorkspaceSwitcher`, primary nav (`Quick search ⌘⇧F`, `Command palette ⌘K`, `Home`, `Tasks`, `Focus timer`, `Inbox`, `Settings`), collapsible sections (`Recent`, `Tags` with multi-tag filter, `Favorites`, `Workspace`, `Shared` filtered cleanly by `isFavorite` / `visibility`), inline `+` create triggers, context menus (`ContextMenu`), inline title rename, `TrashPopover`, `Import`, and `Workspace settings`.
- **Mobile Navigation Drawer (`Sheet`):** Triggered via top-left hamburger button on viewports `< md`.
- **Sticky Backdrop-Blurred Top Bar (`48px` / `h-12`):** Interactive ancestor breadcrumb trail (`Workspace / Parent / Current`), favorite star toggle, `Search` pill, `Light/Dark` theme toggle, and page overflow menu (`Duplicate`, `Move to Trash`).
- **Workspace Empty Onboarding:** When `activeWorkspace === null` and workspaces array is empty, renders `WorkspaceEmptyOnboarding` card prompting workspace icon, name, and optional description.

---

## Typography, Tokens & Accessibility

- **Fonts (`index.html` & `tailwind.config.ts`):** `Inter` (sans) and `JetBrains Mono` (mono) loaded via Google Fonts.
- **Theming (`tokens.css`):** Semantic CSS custom properties (`--background`, `--surface`, `--sidebar`, `--card`, `--popover`, `--accent`, `--destructive`, `--success`, `--warning`, `--border-subtle`) with pre-paint resolution script in `index.html` to eliminate flash of wrong theme.
- **Loading & Error States:** Skeleton placeholders during workspace/page/editor loads (`Skeleton`), `ErrorBoundary` wrapping `<main>`, `EmptyState` cards with Retry triggers on failures.

---

## Source Code References

- `apps/web/src/features/shell/components/AppShell.tsx` — Root responsive layout, shortcuts, and modals.
- `apps/web/src/features/shell/components/Sidebar.tsx` & `SidebarPageTree.tsx` — Collapsible sidebar and recursive tree interactions.
- `apps/web/src/features/shell/components/TopBar.tsx` — Breadcrumbs and page utility actions.
- `apps/web/src/styles/tokens.css` & `apps/web/tailwind.config.ts` — Design token system.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#01 - Product|01 - Product]]
- **Related Documents:** [[Frontend Architecture]] · [[Theme and Appearance]] · [[User Workflows]] · [[Block Based Editor]]
