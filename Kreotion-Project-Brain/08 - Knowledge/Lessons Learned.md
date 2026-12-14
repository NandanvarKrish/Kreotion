---
title: Lessons Learned
type: knowledge
status: verified
tags:
  - kreotion
  - lessons-learned
  - engineering
related:
  - "[[Performance Considerations]]"
  - "[[Data Integrity]]"
  - "[[Research Notes]]"
---

# Lessons Learned

Concrete engineering insights observed directly in KREOTION's bug fixes, architecture guards, and code patterns.

---

1. **Unmemoized Mutation Callbacks Inside React Effects Trigger Infinite Loops:**
   - Wrapping TanStack Query `mutateAsync` in inline arrows passed into `useEffect` dependencies (e.g., `ImportMarkdownDialog` preview triggers on parent `useWorkspaces` re-render) caused `Maximum update depth exceeded` until stabilized via `React.useCallback(..., [mutateAsync])` + `useRef` callbacks in dialog components (`ImportMarkdownDialog.tsx`, `useWorkspaces.ts`).
2. **Stale Refs Preserve Editor Cursor Stability & Live Callback Freshness:**
   - Keeping `pagesRef` / `onNavigatePageRef` / `mentionCandidatesRef` inside `BlockEditorCanvas` and separating loading/error returns into outer `BlockEditor` avoids recreating Tiptap editors or reading stale page lists on click (`BlockEditor.tsx`).
3. **Serialized Backend Lock Prevents Disk/SQLite Split-Brain:**
   - Wrapping mutating filesystem + SQLite operations inside `VaultManager.withLock` guarantees folder renames (`movePageAndSubtreeOnDisk`, `updateWorkspace`) cannot race concurrent block saves (`server.ts`).
4. **Build Artifact Hygiene Matters After Major Removals:**
   - Deleting TypeScript source directories without wiping `apps/api/dist/` leaves ghost `.js` files from retired subsystems (`dist/middleware/auth.js`, `dist/lib/supabase.js`) that confuse audits unless `dist/` is cleaned before rebuild.

## Source Code References

- `apps/web/src/features/workspace/components/ImportMarkdownDialog.tsx` & `hooks/useWorkspaces.ts` — Stabilized callback & ref patterns.
- `apps/web/src/features/editor/components/BlockEditor.tsx` — Outer load/error wrapper + `BlockEditorCanvas` ref pattern.
- `apps/api/src/server.ts` — `VaultManager.withLock` concurrency serializer.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#08 - Knowledge|08 - Knowledge]]
- **Related Documents:** [[Performance Considerations]] · [[Data Integrity]] · [[Research Notes]] · [[Architecture Decision Records]]
