---
title: Product Philosophy
type: product
status: verified
tags:
  - kreotion
  - philosophy
  - local-first
related:
  - "[[Product Vision]]"
  - "[[Local First Architecture]]"
  - "[[Architecture Decision Records]]"
---

# Product Philosophy

Observed engineering and UX principles driving KREOTION's implemented architecture:

---

## 1. Local-First Ownership & Human-Readable Storage (VERIFIED)
- Every page is persisted as an ordinary `.md` file with standard YAML frontmatter inside `Workspaces/<Workspace Name>/Pages/`.
- SQLite (`index.db`) acts as a structured operational index, search accelerator (`FTS5`), and block/attachment/link graph index, while `reconcileVault()` reconciles filesystem edits automatically back into SQLite when file content hashes change.
- Users can export a workspace to clean Markdown folders or import Obsidian vaults directly without proprietary binary lock-in. See [[Markdown Storage]] and [[Data Integrity]].

## 2. Honest Error States Over Fake Data (VERIFIED)
- No mock workspaces, hardcoded demo pages, or simulated backend saves are used for active domain flows (`useWorkspaces`, `useWorkspacePages`, `usePageBlocks`). Note: `useNotifications` is a known remaining empty stub rather than a persisted backend service (`[[Known Issues]]`).
- Editor autosave strictly displays `Saving...` -> `Saved` **only after** `POST /api/pages/:id/blocks/save` returns `newDocVersion` from SQLite + filesystem persistence; conflicts surface explicitly (`SaveConflictError`) and failures retain local drafts cleanly without false confirmation. See [[Autosave Conflict and Draft Recovery]].

## 3. Calm, Distraction-Free Interface (VERIFIED)
- Neutral paper-like light palette paired with deep charcoal dark palette (`tokens.css`), subtle hairline borders, constrained 3xl reading measure (`max-w-3xl`), collapsible navigation sidebar (`Cmd+\`), and `Cmd+K` keyboard command palette. See [[Theme and Appearance]].

## 4. Strict Runtime Contract Boundaries (VERIFIED)
- Every API boundary, form input, and stored payload passes through shared Zod schemas in `packages/shared`, keeping frontend and backend data structures synchronized under `strictTypeChecked` TypeScript.

---

## Source Code References

- `apps/web/src/styles/tokens.css` — Light and dark semantic palette tokens.
- `apps/web/src/features/editor/hooks/usePageBlocks.ts` — Honest `SaveConflictError`, retry, and `localStorage` draft backup logic.
- `apps/api/src/vault/vault-fs.ts` — Atomic temp+rename file writes (`atomicWriteFile`) preventing partial writes.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#01 - Product|01 - Product]]
- **Related Documents:** [[Product Vision]] · [[Local First Architecture]] · [[Architecture Decision Records]]
