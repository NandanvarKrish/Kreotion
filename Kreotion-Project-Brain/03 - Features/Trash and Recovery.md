---
title: Trash and Recovery
type: feature
status: verified
tags:
  - kreotion
  - feature
  - trash
  - soft-delete
related:
  - "[[Page Hierarchy and Navigation]]"
  - "[[Data Integrity]]"
---

# Trash and Recovery

> **Status:** VERIFIED

Two-stage page deletion lifecycle: soft-delete to Trash (`is_deleted = 1`) with recoverable restore, plus permanent purge removing SQLite rows and `.md`/subfolder trees from disk.

---

## Feature Traceability Map

- **UI Entry Points:** `SidebarPageTree` context/overflow menus (`Move to Trash`), `TopBar` page menu (`Move to Trash`), `TrashPopover` (`features/shell/components/TrashPopover.tsx`).
- **State / Hook:** `useWorkspacePages` (`movePageToTrash`, `restorePageFromTrash`, `permanentlyDeletePage`), `useShellStore.trashOpen`.
- **Service & API:** `movePageToTrashRecord`, `restorePageFromTrashRecord`, `permanentlyDeletePageRecord` -> `PATCH /api/pages/:id`, `DELETE /api/pages/:id`.
- **Storage:** `KreotionVaultService.updatePage` & `deletePage`.

---

## How It Works

1. **Move to Trash:** `useWorkspacePages.trashMutation` collects the target page ID plus **all recursive descendant IDs** in client state and dispatches `PATCH /api/pages/:id` (`{ isDeleted: true }`) for each, stamping `deleted_at` and updating YAML frontmatter `isDeleted: true`. If the active page was trashed, navigates to `{ kind: 'home' }`.
2. **Trash Filtering & Restore:** `TrashPopover` shows badge count and search filter over `trashedPages`. Restoring checks whether the parent page is still deleted (`parentStillTrashed`); if so, resets `parentId: null` so restored pages are never orphaned invisibly.
3. **Permanent Delete:** `KreotionVaultService.deletePage()` removes FTS entries for the page and descendants, deletes the SQLite row (`ON DELETE CASCADE`), and deletes both `<page>.md` and `<page>/` directory on disk.

## Source Code References

- `apps/web/src/features/shell/components/TrashPopover.tsx` — Trash list, filter, restore, and delete controls.
- `apps/web/src/features/navigation/hooks/useWorkspacePages.ts` — Cascade trash collection & orphan-safe restore logic.
- `apps/api/src/vault/vault-service.ts` — `updatePage` and `deletePage`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Page Hierarchy and Navigation]] · [[Data Integrity]]
