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

1. **Serialized Mutation Lock (`VaultManager.withLock`):** Queues all non-GET HTTP mutations (plus `/api/vault` reconciliation) onto a sequential promise chain so concurrent folder renames or parallel page saves never interleave on SQLite or disk.
2. **Atomic Disk Writes (`atomicWriteFile`):** Temp sibling write + POSIX `fs.rename` prevents half-written Markdown/JSON/attachment files.
3. **SQLite WAL + Foreign Keys + Transactions (`runTransaction`):** Multi-row updates execute inside `BEGIN IMMEDIATE` / `COMMIT` with rollback on exception.
4. **Optimistic Document Versioning (`doc_version`):** `savePageBlocks` verifies `expectedDocVersion === page.doc_version` unless `forceOverwrite` is passed, preventing silent overwrites across stale tabs/sessions.
5. **External Edit Detection (`content_hash`):** `getPageDocument` compares on-disk `sha256` against `pages.content_hash` before returning SQLite blocks, reconciling disk changes automatically if edited externally.
6. **Corrupted File Recovery:** Broken `config.json` is backed up to `config.corrupted-*.json`; corrupted YAML frontmatter falls back cleanly with a warning without dropping note body text; unreadable `workspace.json` is skipped with a warning.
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
