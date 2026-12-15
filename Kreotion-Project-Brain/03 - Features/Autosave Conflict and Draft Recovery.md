---
title: Autosave Conflict and Draft Recovery
type: feature
status: verified
tags:
  - kreotion
  - feature
  - autosave
  - conflict-resolution
related:
  - "[[Block Based Editor]]"
  - "[[State Management]]"
  - "[[Markdown Storage]]"
  - "[[Data Integrity]]"
---

# Autosave Conflict and Draft Recovery

> **Status:** VERIFIED (`apps/web`, `apps/api`, `packages/shared`)

Incremental block diff persistence with optimistic version concurrency, offline/crash `localStorage` draft recovery, and honest sync status feedback.

---

## Feature Traceability Map

- **UI:** `BlockEditor.tsx` status indicator (`Saved`, `Saving...`, `Unsaved changes`, `Save failed` with `saveError` tooltip, plus Retry / Reload server / Overwrite server / Restore draft / Discard banners).
- **Hook:** `usePageBlocks` (`apps/web/src/features/editor/hooks/usePageBlocks.ts`).
- **Diff & Order Engine:** `computeBlockDiff`, `blocksToSnapshots`, `generateOrderKeyBetween` (`packages/shared`, including `'-'` step-below escape `'-V' < '0'` for arbitrary prepends).
- **Service & API:** `blocks.service.ts` (`fetchPageDocument`, `savePageBlocks`, `SaveConflictError`) -> `POST /api/pages/:id/blocks/save`.
- **Storage:** `KreotionVaultService.savePageBlocks()` updates SQLite `blocks`, syncs `markdown_task_meta` & `pages_fts`, increments `pages.doc_version`, and writes the updated `.md` file atomically.

---

## How It Works

1. **Incremental Diffing:** Compares current ProseMirror `doc` children against `snapshotsRef.current` to emit minimal `upserts` (new/changed blocks with fractional `orderKey`) and `deleteIds`. If `!diff.hasChanges`, preserves any newer concurrent edit (`latestDocRef.current !== doc`) before clearing local draft without hitting API.
2. **Local Draft Buffer (`kreotion-editor-draft:<pageId>`):** Immediately written on every `scheduleSave` (`600ms` debounce). `readLocalDraft` validates JSON structure before offering recovery via `Restore draft` / `Discard` banner on reload when leftover draft differs from remote `docVersion`.
3. **Failure Retry & Lifecycle Safety:** Retries transient errors up to 2 times (`1500ms`, `3000ms`), tracks `mountedRef` so unmount flush cannot leak retry timers, prevents tab close (`beforeunload`) when dirty/saving/error, and flushes pending edits on `visibilitychange` hidden or unmount. On save confirmation, leaves `['page-document']` un-invalidated (avoiding self-re-fetch churn) while invalidating `['search']` and `['tasks']` caches (and leaves draft intact + skips false `Saved` status if newer typing arrived mid-request).
4. **Optimistic Concurrency Conflict (`409 CONFLICT`):** When backend `page.doc_version !== expectedDocVersion`, throws `VaultConflictError` -> client surfaces `SaveConflictError` with `Reload server` or `Overwrite server` (`forceOverwrite: true`).

## Source Code References

- `packages/shared/src/editor/block-diff.ts` — `computeBlockDiff` implementation.
- `packages/shared/src/utils/fractional-index.ts` — Base-62 `generateOrderKeyBetween`.
- `apps/web/src/features/editor/hooks/usePageBlocks.ts` — Full client autosave state machine.
- `apps/api/src/vault/vault-service.ts` — `getPageDocument` and `savePageBlocks`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Block Based Editor]] · [[State Management]] · [[Markdown Storage]] · [[Data Integrity]]
