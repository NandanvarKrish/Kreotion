---
title: Import and Export Pipeline
type: data
status: verified
tags:
  - kreotion
  - import
  - export
  - obsidian
related:
  - "[[Markdown and Obsidian Import]]"
  - "[[Workspace Markdown Export]]"
  - "[[Markdown Storage]]"
  - "[[SQLite Schema]]"
---

# Import and Export Pipeline

Technical pipeline governing bidirectional ingestion and export of Markdown files, folders, Obsidian vaults, and attachments.

---

## Import Channels
1. **Browser Upload Pipeline (`POST /api/workspaces/:id/import/{preview,execute}` -> `vault-import.ts`):**
   - Accepts Markdown text array (`{ relativePath, content }`) + base64 binary attachments (`{ relativePath, mimeType, base64Data }`), duplicate policy (`skip` | `copy` | `replace`), and `hasObsidianConfig` hint.
   - Detects duplicates by normalized `Pages/<relPath>` AND matching parent title hierarchy.
   - Copies attachments to `Attachments/imported/<relPath>`, resolves local `![[embed]]` and `![alt](src)` + `[label](asset)`, extracts `#tags` + YAML frontmatter, resolves cross-note `[[Page|Alias]]` and `./other.md` links to `kreotion://page/<uuid>`, populates `page_links` and `attachments` tables, saves blocks via `savePageBlocks`, and updates `pages_fts`.
2. **Server-Directory Obsidian Vault Importer (`POST /api/vault/obsidian/import` -> `KreotionVaultService.importObsidianVault`):**
   - Walks a host folder path on disk (`walkDirectoryFiles`), creates a brand-new workspace, copies assets to `Attachments/imported/`, creates nested container + note pages, and rewrites `![[embed]]` references. *(Simpler 1-pass importer compared to the newer 2-pass `vault-import.ts` engine).*

## Export Channel (`POST /api/workspaces/:id/export`)
- Copies all active (`is_deleted = 0`) `.md` files from `Pages/` and assets from `Attachments/` to a target host directory cleanly using `safeResolveInside` and `atomicWriteFile`.

## Source Code References

- `apps/api/src/vault/vault-import.ts` — Two-pass preview & execute import pipeline.
- `apps/api/src/vault/vault-service.ts` — `importObsidianVault` and `exportWorkspaceMarkdown`.
- `packages/shared/src/markdown/markdown-codec.ts` — `extractMarkdownReferences`, `parseMarkdownToBlocks`, `blocksToMarkdownBody`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Markdown and Obsidian Import]] · [[Workspace Markdown Export]] · [[Markdown Storage]] · [[SQLite Schema]]
