# KREOTION — Database & Storage Schema Architecture

> **Status:** Synchronized with Source Code (`apps/api/src/vault/vault-sqlite.ts`)  
> **Database Engine:** Node.js `node:sqlite` (`DatabaseSync`) + Local Filesystem Vault (`~/KreotionVault`)  
> **Last Updated:** 2026-12-15

---

## 1. Hybrid Storage Architecture

KREOTION persists user workspaces locally in `<VaultRoot>` using three synchronized storage layers:

1. **Disk Documents & Binary Assets (`Workspaces/<Workspace Folder>/`):**
   - `Pages/**/*.md` — Primary human-readable Markdown notes with YAML frontmatter (`id`, `workspaceId`, `parentId`, `title`, `icon`, `kind`, `visibility`, `isFavorite`, `isDeleted`, `deletedAt`, `orderKey`, `docVersion`, `tags`, timestamps, plus preserved custom YAML keys).
   - `Attachments/<pageId>/` & `Attachments/imported/` — Uploaded and imported images, video, audio, and files.
   - `Databases/tasks.json` & `Databases/markdown-task-meta.json` — Durable JSON persistence for standalone workspace tasks and Markdown checklist task metadata.
   - `workspace.json` — Workspace identity metadata and `tagCatalog`.
2. **Global Vault Metadata (`.kreotion/` & `~/.kreotion/app-settings.json`):**
   - `~/.kreotion/app-settings.json` — Persists selected vault root directory across restarts.
   - `.kreotion/config.json` — Vault schema version (`1`) and `activeWorkspaceId`.
   - `.kreotion/metadata/<workspaceId>.json` & `recent-activity.json` — Redundant workspace metadata backups and persistent recent page visits.
3. **SQLite Index (`.kreotion/index.db`):**
   - Opened with `PRAGMA journal_mode = WAL;`, `PRAGMA busy_timeout = 5000;`, and `PRAGMA foreign_keys = ON;`.
   - Acts as an ACID transactional query/FTS5 index reconciled against disk files (`sha256` content hashing).

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    WORKSPACES ||--o{ PAGES : contains
    WORKSPACES ||--o{ WORKSPACE_TASKS : tracks
    WORKSPACES ||--o{ MARKDOWN_TASK_META : stores
    WORKSPACES ||--o{ PAGE_TAGS : indexes
    WORKSPACES ||--o{ RECENT_PAGES : tracks
    PAGES ||--o{ PAGES : "parent_id (cascade)"
    PAGES ||--o{ BLOCKS : "contains (cascade)"
    PAGES ||--o{ ATTACHMENTS : "owns (cascade)"
    PAGES ||--o{ PAGE_LINKS : "links (source cascade)"
    PAGES ||--o{ PAGE_TAGS : "tagged (cascade)"
    PAGES ||--o| RECENT_PAGES : "opened (cascade)"
```

---

## 3. Verified SQLite Schema (`.kreotion/index.db`)

### 3.1 Core Workspace, Page, Block & Media Tables

- **`workspaces`**:
  `id` (TEXT PK), `name`, `description`, `slug` (UNIQUE), `icon`, `folder_name` (UNIQUE), `created_at`, `updated_at`
- **`pages`**:
  `id` (TEXT PK), `workspace_id` (FK -> `workspaces` ON DELETE CASCADE), `parent_id` (FK -> `pages` ON DELETE CASCADE), `title`, `icon`, `kind` (`document` | `database` | `database_row`), `visibility` (`private` | `workspace` | `shared`), `is_favorite` (INTEGER 0/1), `is_deleted` (INTEGER 0/1), `deleted_at`, `order_key`, `doc_version`, `file_path`, `frontmatter_json`, `content_hash`, `created_at`, `updated_at`
  - **Constraints & Indexes:** `UNIQUE (workspace_id, file_path)`, `idx_pages_workspace (workspace_id, is_deleted, order_key)`
- **`blocks`**:
  `id` (TEXT PK), `workspace_id` (FK CASCADE), `page_id` (FK CASCADE), `parent_block_id`, `type`, `order_key`, `content_json`, `props_json`, `plain_text`, `version`, `is_deleted`, `created_at`, `updated_at`
  - **Indexes:** `idx_blocks_page (page_id, is_deleted, order_key)`
- **`attachments`**:
  `id` (TEXT PK), `workspace_id` (FK CASCADE), `page_id` (FK CASCADE), `block_id`, `relative_path`, `file_name`, `mime_type`, `size_bytes`, `media_kind`, `created_at`
  - **Constraints:** `UNIQUE (workspace_id, relative_path)`
- **`page_links`**:
  `source_page_id` (FK -> `pages` CASCADE), `target_page_id` (FK -> `pages` SET NULL), `link_text`
  - **Constraints:** `PRIMARY KEY (source_page_id, link_text)`

### 3.2 Tags, Recent Activity, Tasks & Search Indexes

- **`page_tags`**:
  `workspace_id` (FK CASCADE), `page_id` (FK CASCADE), `tag`
  - **Constraints & Indexes:** `PRIMARY KEY (page_id, tag)`, `idx_page_tags_workspace_tag (workspace_id, tag)`
- **`recent_pages`**:
  `page_id` (TEXT PK, FK -> `pages` CASCADE), `workspace_id` (FK CASCADE), `last_opened_at`
  - **Indexes:** `idx_recent_pages_workspace_opened (workspace_id, last_opened_at DESC)`
- **`workspace_tasks`**:
  `id` (TEXT PK), `workspace_id` (FK CASCADE), `page_id` (FK -> `pages` SET NULL), `title`, `description`, `completed`, `priority` (`low` | `medium` | `high`), `due_date`, `created_at`, `updated_at`
  - **Indexes:** `idx_workspace_tasks_ws (workspace_id, completed, due_date)`
- **`markdown_task_meta`**:
  `task_key` (TEXT PK), `workspace_id` (FK CASCADE), `page_id` (FK -> `pages` CASCADE), `description`, `priority`, `due_date`, `created_at`, `updated_at`
- **`pages_fts` (`FTS5` Virtual Table)**:
  `page_id UNINDEXED`, `workspace_id UNINDEXED`, `title`, `file_path`, `workspace_name`, `tags_text`, `body_text` (`tokenize="unicode61 tokenchars '_-'"`)

---

## 4. Planned Future Schema Extensions *(Not Yet Implemented)*

Future relational workspace phases (`docs/ROADMAP.md` Phases 06–08, 10, 13) anticipate adding schemas for customizable `databases` / `database_properties` / `database_views` / `database_rows`, `notifications`, page version history snapshots, and vector embeddings if AI search is introduced. None of those tables exist in `.kreotion/index.db` today.
