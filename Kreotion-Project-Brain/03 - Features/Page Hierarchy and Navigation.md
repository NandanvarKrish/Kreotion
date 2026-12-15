---
title: Page Hierarchy and Navigation
type: feature
status: verified
tags:
  - kreotion
  - feature
  - pages
  - navigation
related:
  - "[[Routing Architecture]]"
  - "[[Markdown Storage]]"
  - "[[Favorites and Recent Pages]]"
  - "[[Trash and Recovery]]"
---

# Page Hierarchy and Navigation

> **Status:** VERIFIED

Arbitrary-depth nested pages stored on disk as matching Markdown files & folders (`Pages/<Parent>.md` + `Pages/<Parent>/<Child>.md`), navigated via sidebar tree, breadcrumbs, sub-page lists, and clickable internal links.

---

## Feature Traceability Map

- **UI Entry Points:** `Sidebar` (`SidebarPageTree` using `React.memo`), `TopBar` breadcrumbs, `PageViewShell` (`PageTagsEditor`, sub-pages strip, title reset guard, `onRecordPageOpen`), `BlockEditor` internal `<a>` click handler.
- **State / Hooks:** `useWorkspacePages` (`features/navigation/hooks/useWorkspacePages.ts`, supports `tag` / multi-tag filtering via `?tags=`), `useShellStore` (`activeRoute`, `expandedPageIds`, `togglePageExpanded`, `setPageExpanded`).
- **Frontend Service:** `pages.service.ts` (`fetchWorkspacePages`, `createPageRecord`, `renamePageRecord`, `duplicatePageRecord`).
- **API Endpoints:** `GET/POST /api/workspaces/:id/pages`, `PATCH/DELETE /api/pages/:id`, `POST /api/pages/:id/duplicate`.
- **Storage:** `Workspaces/<ws>/Pages/**/*.md` + SQLite `pages` table (`parent_id` FK `ON DELETE CASCADE`, `order_key`, `file_path`, `visibility`).

---

## How It Works

1. **Nested Storage Mapping:** Root page `Engineering` lives at `Pages/Engineering.md`. Adding a child `Specs` places `Pages/Engineering/Specs.md`. Renaming or moving a page via `movePageAndSubtreeOnDisk()` renames its `.md` file (including case-only renames via temp staging) and moves any descendant directory `<page>/` on disk while updating descendant `file_path` records in SQLite (`LIKE` queries use `ESCAPE '\'`).
2. **Full Ancestor Cycle Guard:** `updatePage` rejects `nextParentId === pageId` and traverses ancestor links to prevent circular parent cycles with `VaultValidationError`.
3. **Tree Rendering & Visibility Split:** `SidebarPageTree` builds an `O(N)` `childrenByParent` lookup map, filters `activePages` into `workspace` (`Workspace`) and `shared` (`Shared`) sections, and sorts siblings using `compareOrderKeys`. Inline rename handles Radix `DropdownMenuContent` `onCloseAutoFocus` / `requestAnimationFrame` focus safely. Clicking a page auto-expands parent when creating a sub-page.
4. **Internal Link Navigation:** In `BlockEditor`, clicking links with `kreotion://page/<uuid>`, `kreotion://note/<title>`, or relative `.md` targets resolves the target page ID and invokes `onNavigatePage(targetId)`.

## Limitations

- Drag-and-drop sidebar reordering/reparenting (`dnd-kit` planned in PRD) is **not implemented** in `SidebarPageTree`; parent/order changes from UI only happen via page creation under a parent.

## Source Code References

- `apps/api/src/vault/vault-service.ts` — `listPages`, `createPage`, `updatePage`, `movePageAndSubtreeOnDisk`, `duplicatePage`.
- `apps/web/src/features/shell/components/SidebarPageTree.tsx` — Recursive collapsible tree, context menu & inline rename.
- `apps/web/src/features/shell/components/PageViewShell.tsx` — Title editing (`onBlur`/`Enter`), badges, child page cards.
- `apps/web/src/features/navigation/hooks/useWorkspacePages.ts` — Ancestor traversal (`getPageAncestors`) & mutations.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Routing Architecture]] · [[Markdown Storage]] · [[Favorites and Recent Pages]] · [[Trash and Recovery]]
