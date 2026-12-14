---
title: Technical Glossary
type: knowledge
status: verified
tags:
  - kreotion
  - glossary
related:
  - "[[Master Index]]"
  - "[[Workspace Data Model]]"
  - "[[Markdown Storage]]"
---

# Technical Glossary

Canonical terms verified in KREOTION's source code.

---

- **Vault (`VaultRoot`):** Root local directory (default `~/KreotionVault`) holding `.kreotion/` system metadata/SQLite index and `Workspaces/`.
- **Workspace:** Isolated folder inside `Workspaces/<Folder>/` containing `workspace.json`, `Pages/`, `Attachments/`, `Databases/`, and `Templates/`.
- **Page (`PageNode`):** Markdown note indexed in SQLite `pages`, identified by UUID, supporting arbitrary `parent_id` nesting (`Pages/<Parent>/<Child>.md`), `visibility` (`private`, `workspace`, `shared`), `isFavorite`, `isDeleted`, and optimistic `doc_version`.
- **Block (`BlockRecord`):** Top-level ProseMirror content unit stored in SQLite `blocks` with stable UUID `id`, base-62 `orderKey`, JSON `content` + `props`, and searchable `plainText`.
- **Order Key (`orderKey`):** Variable-length base-62 lexicographical string (`generateOrderKeyBetween`) allowing single-row insertion between sibling blocks or pages.
- **Reconciliation (`reconcileVault`):** Hash-verified scan matching disk `workspace.json` and `Pages/**/*.md` (`sha256Hex`) against SQLite `index.db` to recover external disk modifications.
- **`kreotion://page/<uuid>` / `kreotion://note/<title>`:** Internal link schemes emitted by the Markdown codec (`markdown-codec.ts`) and two-pass importer (`vault-import.ts`), intercepted cleanly inside `BlockEditor` for instant in-app navigation and converted back to relative `.md` paths on disk serialization.
- **`FTS5` (`pages_fts`):** SQLite virtual full-text search table indexing workspace page titles and block `plain_text`.

## Source Code References

- `packages/shared/src/` & `apps/api/src/vault/` — Source definitions of all glossary concepts.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#08 - Knowledge|08 - Knowledge]]
- **Related Documents:** [[Workspace Data Model]] · [[Markdown Storage]] · [[Architecture Decision Records]]
