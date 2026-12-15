---
title: Data Integrity
type: data
status: verified
tags:
  - kreotion
  - data-integrity
  - concurrency
  - recovery
related:
  - "[[File Operations]]"
  - "[[Autosave Conflict and Draft Recovery]]"
  - "[[Local First Architecture]]"
---

# Data Integrity

Safeguards ensuring filesystem files, SQLite tables, and browser editor sessions stay consistent without silent data loss.

---

## Verified Integrity Controls

1. **Serialized Request Lock (`VaultManager.withLock`):** Serializes all vault HTTP dispatch (`await vaultManager.withLock(dispatch)` in `server.ts`) onto a sequential promise chain so concurrent folder renames, parallel saves, mutating GETs (`/api/vault`, `/api/pages/:id/blocks`), and `switchVault` never interleave on SQLite or disk.
2. **Atomic Disk Writes (`atomicWriteFile`):** Temp sibling write + POSIX `fs.rename` prevents half-written Markdown/JSON/attachment files.
3. **SQLite WAL + Busy Timeout + Foreign Keys + Transactions (`runTransaction`):** `PRAGMA busy_timeout = 5000` avoids lock flakiness; multi-row updates execute inside `BEGIN IMMEDIATE` / `COMMIT` with rollback on exception.
4. **Optimistic Document Versioning (`doc_version`):** `savePageBlocks` verifies `expectedDocVersion === page.doc_version` unless `forceOverwrite` is passed, preventing silent overwrites across stale tabs/sessions.
5. **External Edit Detection & Safe Reconciliation (`content_hash`, `reconcileVault`):** `getPageDocument` compares on-disk `sha256` against `pages.content_hash` before returning SQLite blocks; `reconcileWorkspacePages` uses topological parent sorting, ancestor cycle guards, swapped-path temp staging, and bounded `addWarning()` diagnostics.
6. **Corrupted File Recovery:** Broken `config.json` is backed up to `config.corrupted-*.json`; corrupted YAML frontmatter falls back cleanly with a warning without dropping note body text; unreadable `workspace.json` is skipped with a warning; client `localStorage` drafts validate JSON structure before offering restoration.
7. **Duplicate Import Protection:** Default duplicate strategy is `'skip'`, and UI explicitly requires user checkbox confirmation before allowing `'replace'`.

## Source Code References

- `apps/api/src/server.ts` — `VaultManager.withLock`.
- `apps/api/src/vault/vault-fs.ts` — `atomicWriteFile`, `sha256Hex`.
- `apps/api/src/vault/vault-sqlite.ts` — `runTransaction`.
- `apps/api/src/vault/vault-service.ts` — `readConfig`, `reconcileWorkspacePages`, `getPageDocument`, `savePageBlocks`.
- `apps/web/src/features/workspace/components/ImportMarkdownDialog.tsx` — Explicit overwrite confirmation guard.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[File Operations]] · [[Autosave Conflict and Draft Recovery]] · [[Local First Architecture]]
