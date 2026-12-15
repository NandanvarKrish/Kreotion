---
title: Local First Architecture
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - local-first
  - obsidian
related:
  - "[[System Architecture]]"
  - "[[Data Architecture]]"
  - "[[Markdown Storage]]"
  - "[[SQLite Schema]]"
  - "[[Data Integrity]]"
---

# Local First Architecture

> **Status:** VERIFIED (`apps/api/src/vault/`)

KREOTION uses a dual-representation local vault architecture inspired by Obsidian: **Markdown + YAML frontmatter files on disk** paired with a **SQLite operational/FTS5 index**.

---

## On-Disk Vault Directory Layout

Default root: `~/KreotionVault` (configured via `KREOTION_VAULT_PATH` or `~/.kreotion/app-settings.json`):

```text
<VaultRoot>/
├── .kreotion/
│   ├── config.json                     # Vault version & persisted activeWorkspaceId
│   ├── index.db                        # SQLite DB (WAL mode, busy_timeout=5000, FK ON, 9 tables, 7-col FTS5)
│   └── metadata/
│       ├── <workspaceId>.json          # Workspace metadata + tagCatalog backup copies
│       └── recent-activity.json        # Cross-restart persisted recent page visits
└── Workspaces/
    └── <Workspace Folder>/
        ├── workspace.json              # Authoritative workspace identity metadata & tagCatalog
        ├── Pages/                      # Markdown notes (.md) & nested subfolders matching page title
        ├── Attachments/                # Page-scoped (<pageId>/) and imported/ binary assets
        ├── Databases/                  # Task manager JSON stores (`tasks.json`, `markdown-task-meta.json`)
        └── Templates/                  # Created empty (reserved for future templates engine)
```

---

## Reconciliation & Sync Mechanics (`KreotionVaultService`)

1. **Startup & `/api/vault` Sync:** `reconcileVault()` scans `Workspaces/*/workspace.json`, hydrates `Databases/{tasks,markdown-task-meta}.json` and `.kreotion/metadata/recent-activity.json`, and recursively walks `Pages/**/*.md`.
2. **Hash-Based Differential Re-Indexing:** Computes `sha256` of every `.md` file; if `content_hash` differs from SQLite (external edit in Obsidian/VS Code) or the page is new on disk, parses YAML frontmatter (including `tags`) & Markdown blocks (`parseMarkdownToBlocks`), repopulates `blocks`, `page_tags`, and `pages_fts`, and resolves parent hierarchy safely using cycle guards, topological parent-first ordering, and swapped-path temp staging.
3. **Resilience:** Missing `config.json` is auto-created; corrupted `config.json` is backed up to `config.corrupted-<timestamp>.json` with warning logged; missing `.md` parent folder or invalid frontmatter generates bounded non-fatal `warnings`.

---

## Source Code References

- `apps/api/src/vault/vault-service.ts` — `KreotionVaultService.open`, `reconcileVault`, `reconcileWorkspacePages`.
- `apps/api/src/vault/vault-fs.ts` — `atomicWriteFile`, `safeResolveInside`, `allocateUniqueEntryName`, `walkDirectoryFiles`.
- `apps/api/src/vault/vault-sqlite.ts` — `VaultSqliteIndex`.
- `packages/shared/src/markdown/` — YAML frontmatter & Markdown block codecs.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[System Architecture]] · [[Data Architecture]] · [[Markdown Storage]] · [[SQLite Schema]] · [[Data Integrity]]
