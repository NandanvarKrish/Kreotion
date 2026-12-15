---
title: Component Architecture
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - components
related:
  - "[[Frontend Architecture]]"
  - "[[Block Based Editor]]"
  - "[[User Experience]]"
  - "[[Codebase Map]]"
---

# Component Architecture

Component composition hierarchy inside `apps/web/src`.

---

## Shell Hierarchy (`AppShell`)

```text
AppShell
├── Desktop Collapsible Sidebar (hidden on <md; w-64 or w-0)
│   └── Sidebar
│       ├── WorkspaceSwitcher (+ Create workspace modal)
│       ├── Primary Nav (Search, Command Palette, Home, Tasks, Focus Timer, Inbox, Settings)
│       ├── Recent Section -> SidebarRecentSection
│       ├── Tags Section -> SidebarTagsSection (tag chips + global rename/delete)
│       ├── Favorites Section -> SidebarPageTree
│       ├── Workspace Section -> SidebarPageTree
│       ├── Shared Section -> SidebarPageTree
│       └── Bottom Utilities -> TrashPopover, Import, Workspace settings
├── Mobile Sheet Drawer -> Sidebar (isMobileDrawer)
├── TopBar (Menu/Expand triggers, Ancestor Breadcrumbs, Favorite, Search, Timer Trigger, Theme, Overflow Menu)
├── <main> wrapped in <ErrorBoundary>
│   ├── TimerCompletionBanner (non-intrusive completion bar)
│   ├── route 'home' -> HomeDashboard (Tasks overview, Favorites, Recently visited, Recently edited, Tag filter)
│   ├── route 'tasks' -> Lazy TasksView (All, Today, Upcoming, Completed + Markdown checklist sync)
│   ├── route 'inbox' -> InboxView
│   └── route 'page' -> PageViewShell
│       ├── Editable Title Input + Metadata Badges + PageTagsEditor
│       ├── Sub-pages quick pills + Add sub-page
│       └── Lazy BlockEditor -> EditorRuntimeContext -> BlockEditorCanvas
│           ├── TableControlsBar
│           ├── EditorBubbleMenu + HyperlinkDialog / LinkActionPopover
│           ├── BlockGutterOverlay (+ menu, Drag/Reorder, Convert, Duplicate, Delete)
│           └── Tiptap <EditorContent> (+ 9 custom NodeView components)
└── Global Modals
    ├── CommandPaletteDialog (Cmd/Ctrl+K)
    ├── SearchCommandDialog (Cmd/Ctrl+Shift+F)
    ├── ProductivityTimerDialog (Focus + Pomodoro + TimerSettingsPanel)
    ├── Lazy SettingsDialog (Appearance, WorkspaceSettingsPanel, VaultSettingsPanel, Shortcuts)
    └── Lazy ImportMarkdownDialog
```

---

## Design System Primitives (`src/components/ui/`)

14 reusable accessible UI primitives wrapping Radix UI / CVA / Tailwind:
`avatar`, `badge`, `button`, `card`, `context-menu`, `dialog`, `dropdown-menu`, `input`, `kbd`, `nav-item`, `popover`, `separator`, `sheet`, `skeleton`, `tooltip`.

Shared common utilities in `src/components/common/`: `EmptyState`, `ErrorBoundary`, `KreotionLogo`.

---

## Source Code References

- `apps/web/src/features/shell/components/AppShell.tsx` — Top-level UI tree.
- `apps/web/src/features/editor/components/BlockEditor.tsx` — `BlockEditor` + `BlockEditorCanvas` separation (prevents loading-state hook order pitfalls and re-mounts cleanly via `key={pageId}`).
- `apps/web/src/components/ui/` — UI design system primitives.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[Frontend Architecture]] · [[Block Based Editor]] · [[User Experience]] · [[Codebase Map]]
