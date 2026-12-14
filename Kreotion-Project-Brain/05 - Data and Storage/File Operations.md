---
title: File Operations
type: data
status: verified
tags:
  - kreotion
  - filesystem
  - atomic-writes
related:
  - "[[Data Integrity]]"
  - "[[Security Architecture]]"
  - "[[Local First Architecture]]"
---

# File Operations

> **Status:** VERIFIED (`apps/api/src/vault/vault-fs.ts`)

Safe filesystem utilities protecting vault reads, writes, moves, and deletions against corruption or path traversal.

---

## Core Primitives

- **`atomicWriteFile(targetPath, content)`:** Ensures parent directories exist, writes bytes/UTF-8 to a sibling hidden temp file (`.tmp-<basename>-<uuid>`), and atomically swaps via `fs.rename` so user Markdown/JSON/binary files are never truncated on crash.
- **`safeResolveInside(rootDir, ...segments)`:** Canonicalizes paths and throws `'Invalid path: target escapes base directory'` if relative delta escapes `rootDir`.
- **`sanitizeFsName(name, fallback)`:** Removes ASCII control chars, strips forbidden filename characters (`<>:"/\|?*`), removes leading dots, trims & caps at `80` chars.
- **`allocateUniqueEntryName(parentDir, baseName, extension)`:** Appends `-2`, `-3`, ... until path is free so user files are never silently overwritten during create/rename/upload.
- **`walkDirectoryFiles(rootDir)`:** Recursively scans subdirectories while skipping dot-prefixed entries (`.*` such as `.kreotion`, `.obsidian`, `.DS_Store`).
- **`sha256Hex(content)`:** Cryptographic SHA-256 hex digest powering differential disk reconciliation.

---

## Source Code References

- `apps/api/src/vault/vault-fs.ts` — All filesystem helper functions.
- `apps/api/src/vault/vault-service.ts` — `movePageAndSubtreeOnDisk` and `deletePage` directory synchronization.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Data Integrity]] · [[Security Architecture]] · [[Local First Architecture]]
