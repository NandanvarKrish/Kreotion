---
title: Markdown and Obsidian Import
type: feature
status: verified
tags:
  - kreotion
  - feature
  - import
  - markdown
  - obsidian
related:
  - "[[Import and Export Pipeline]]"
  - "[[Markdown Storage]]"
  - "[[Page Hierarchy and Navigation]]"
  - "[[Media and Attachments]]"
---

# Markdown and Obsidian Import

> **Status:** VERIFIED (automated tests + live Chromium verification)

Complete browser-upload and server-path import system supporting single `.md` files, multi-file batches, nested folders, and Obsidian vaults with wikilink resolution, attachment copying, and safe duplicate handling.

---

## Feature Traceability Map

- **UI Entry Points:**
  - `ImportMarkdownDialog` (`features/workspace/components/ImportMarkdownDialog.tsx`) — launched from `Sidebar` (`Import`) or `WorkspaceSwitcher` (`Import Markdown`).
  - `VaultSettingsPanel` — server-side folder path `Import Obsidian Vault` form (`/api/vault/obsidian/import`).
- **Client Utils & Hooks:** `buildImportPayloadFromFiles` (`features/workspace/utils/import-files.ts`), `useWorkspaces` (`previewImport`, `executeImport`, `importObsidian`).
- **Frontend Service:** `previewWorkspaceImport`, `executeWorkspaceImport`, `importObsidianVault` (`workspace.service.ts`).
- **API Endpoints:** `POST /api/workspaces/:id/import/preview` (15 MB JSON limit), `POST /api/workspaces/:id/import/execute` (55 MB JSON limit), `POST /api/vault/obsidian/import`.
- **Backend Engine:** `apps/api/src/vault/vault-import.ts` (`previewMarkdownImport`, `executeMarkdownImport`) + `KreotionVaultService.importObsidianVault`.
- **Shared Codec:** `markdown-codec.ts` (`extractMarkdownReferences`, `parseMarkdownToBlocks`, `blocksToMarkdownBody`) & `vault.schema.ts`.

---

## Two-Pass Import Architecture (`vault-import.ts`)

1. **Client Pre-Processing (`buildImportPayloadFromFiles`):** Strips common selected folder prefix from `webkitRelativePath`, ignores `.git`/`.kreotion`/`.DS_Store`, rejects oversized file batches (`2000`-file / `40 MB` client guard), reads `.md` text, base64-encodes binary attachments, and detects `.obsidian/` (`hasObsidianConfig`).
2. **Preview (`previewMarkdownImport`):** Detects Obsidian syntax/config, builds sorted `folderTree`, checks duplicate titles/paths against active workspace pages, checks missing local attachments, and previews resolvable links.
3. **Execute Pass 1 (Hierarchy, Attachments, Duplicates):** Validates decoded binary attachment sizes (`25 MB` per file / `55 MB` payload), writes attachments to `Workspaces/<ws>/Attachments/imported/...`, rewrites `![[embed]]`/`![alt](src)`/`[doc](src)` paths, ensures parent folder pages, applies duplicate policy (`skip`, `copy`, or `replace` requiring explicit UI confirmation checkbox), merges YAML `tags` + inline `#tags`, and syncs tag catalog/counts (`[[Tags System]]`).
4. **Execute Pass 2 (Link Graph & Storage):** Rewrites `kreotion://note/<target>` and relative `.md` links to `kreotion://page/<uuid>`, saves blocks (`savePageBlocks`), populates SQLite `page_links`, `page_tags`, and `attachments`, and refreshes `pages_fts`, `tags`, `search`, and `tasks` React Query caches.

## Related Features

- [[Tags System]] · [[Search and Command Palette]] · [[Task Manager]]

## Source Code References

- `apps/api/src/vault/vault-import.ts` — Core preview/execute two-pass import logic.
- `packages/shared/src/markdown/markdown-codec.ts` — Reference extraction (`extractMarkdownReferences`) & GFM/Obsidian parsing.
- `apps/web/src/features/workspace/components/ImportMarkdownDialog.tsx` — Preview, duplicate confirmation, progress, and result UI.
- `apps/api/src/vault/vault-import.test.ts` & `apps/web/src/features/workspace/__tests__/ImportMarkdownDialog.test.tsx` — Verified test suites.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Import and Export Pipeline]] · [[Markdown Storage]] · [[Page Hierarchy and Navigation]] · [[Media and Attachments]]
