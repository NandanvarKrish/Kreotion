---
title: Markdown Storage
type: data
status: verified
tags:
  - kreotion
  - storage
  - markdown
  - frontmatter
related:
  - "[[Local First Architecture]]"
  - "[[Block Based Editor]]"
  - "[[Import and Export Pipeline]]"
  - "[[Data Integrity]]"
---

# Markdown Storage

> **Status:** VERIFIED (`packages/shared/src/markdown/` + `vault-service.ts`)

Bidirectional serializer and parser converting ProseMirror `BlockRecord` rows into standard `.md` files with YAML frontmatter.

---

## File Format Structure (`Workspaces/<Name>/Pages/*.md`)

Every page file contains:
1. **YAML Frontmatter (`yaml-frontmatter.ts`):**
   - Reserved Kreotion keys written by `buildPageFrontmatter()`: `id`, `workspaceId`, `parentId`, `title`, `icon`, `kind`, `visibility`, `isFavorite`, `isDeleted`, `deletedAt`, `orderKey`, `docVersion`, `createdAt`, `updatedAt`, plus normalized `tags` array when present.
   - Any imported/custom YAML keys (e.g., `author`, `aliases`) are retained inside `pages.frontmatter_json` and merged cleanly above reserved keys when serializing back to disk.
2. **Markdown Body (`markdown-codec.ts`):**
   - Headings (`#`/`##`/`###`), Paragraphs (with inline `**bold**`, `*italic*`, `` `code` ``, `~~strike~~`, `<u>underline</u>`, `==highlight==`, `@mention`, `[label](href)`), nested lists (`- `, `1. `, `- [x] ` tracked by `extractMarkdownTasks` for [[Task Manager]]), GFM pipe tables, fenced code blocks (` ```lang `), KaTeX equations (`$$`), Obsidian/foldable callouts (`> [!NOTE]+`), `<details><summary>` toggles, horizontal rules (`---`), `![alt](../Attachments/...)` / `[file](../Attachments/...)`, `[[_TOC_]]`, and HTML comments (`<!-- kreotion:breadcrumb -->`).
   - Internal links (`kreotion://page/<uuid>`) serialize via `buildWorkspacePageHrefResolver` to standard relative `.md` paths (e.g., `./Roadmap.md` or `../Guides/Onboarding.md`) when saving or importing!

---

## Nested Hierarchy Mapping on Disk
- Parent page `"Engineering"` -> `Pages/Engineering.md`.
- Child page `"Architecture"` -> `Pages/Engineering/Architecture.md`.

## Source Code References

- `packages/shared/src/markdown/yaml-frontmatter.ts` — Custom fault-tolerant YAML frontmatter parser & serializer.
- `packages/shared/src/markdown/markdown-codec.ts` — `blocksToMarkdownBody`, `parseMarkdownToBlocks`, `markdownToBlockRecords`, `extractMarkdownReferences`, `extractMarkdownTasks`.
- `apps/api/src/vault/vault-service.ts` — `writePageMarkdownFile` & `reconcileWorkspacePages`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Local First Architecture]] · [[Block Based Editor]] · [[Import and Export Pipeline]] · [[Data Integrity]]
