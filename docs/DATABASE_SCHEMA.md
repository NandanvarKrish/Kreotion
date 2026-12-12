# KREOTION — Database Schema Architecture

> **Status:** Phase 00 Baseline  
> **Database Engine:** PostgreSQL 15+ (`pgvector`, `pg_trgm`, `pgcrypto`) — replacement database connection pending
> **Last Updated:** 2026-12-05

---

## 1. Schema Design Principles

1. **Tenant Scoping:** Every tenant-owned table includes `workspace_id UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE` (or derives directly via indexed FK to a workspace-scoped parent) to keep Row Level Security (RLS) fast and index-backed.
2. **UUIDv7 / UUIDv4 Primary Keys:** Standard `UUID` primary keys (`gen_random_uuid()`).
3. **Soft Delete Where Recoverable:** `pages`, `blocks`, and `databases` support soft-deletion (`is_deleted`, `deleted_at`, `deleted_by`) so Trash recovery is atomic and safe.
4. **Fractional Ordering:** Ordered entities (`pages`, `blocks`, `database_properties`, `database_views`, `database_rows`) use a text `order_key` (lexicographical fractional indexing) so drag-and-drop moves update a single row.
5. **Typed Search & Indexing:** Full-text search uses stored `tsvector` columns + GIN indexes; vector search uses `pgvector` `vector(1536)` + HNSW cosine similarity indexes.

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    PROFILES ||--o{ WORKSPACE_MEMBERS : joins
    WORKSPACES ||--o{ WORKSPACE_MEMBERS : contains
    WORKSPACES ||--o{ WORKSPACE_INVITES : issues
    WORKSPACES ||--o{ PAGES : owns
    WORKSPACES ||--o{ DATABASES : owns
    WORKSPACES ||--o{ TEMPLATES : stores
    WORKSPACES ||--o{ AUTOMATIONS : configures
    WORKSPACES ||--o{ AI_EMBEDDINGS : indexes

    PAGES ||--o{ PAGES : "parent_id (hierarchy)"
    PAGES ||--o{ BLOCKS : "contains content"
    PAGES ||--o{ PAGE_PERMISSIONS : "acl overrides"
    PAGES ||--o{ PAGE_FAVORITES : "starred by"
    PAGES ||--o{ PAGE_SNAPSHOTS : "version history"
    PAGES ||--o{ PAGE_LINKS : "backlinks graph"
    PAGES ||--o{ COMMENT_THREADS : "discussions"

    BLOCKS ||--o{ BLOCKS : "parent_block_id (nesting)"
    BLOCKS }o--o| DATABASES : "embeds inline/linked DB"

    DATABASES ||--o{ DATABASE_PROPERTIES : defines
    DATABASES ||--o{ DATABASE_VIEWS : presents
    DATABASES ||--o{ DATABASE_ROWS : stores

    DATABASE_ROWS ||--|| PAGES : "backed by page_id"
    DATABASE_ROWS ||--o{ DATABASE_CELL_VALUES : holds
    DATABASE_ROWS ||--o{ DATABASE_RELATIONS : "from_row / to_row"

    COMMENT_THREADS ||--o{ COMMENTS : contains
```

---

## 3. Core Tables Specification

### 3.1 Identity & Workspaces

#### `profiles`
Mirrors `auth.users` for public/workspace display metadata.
- `id` `UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`
- `email` `TEXT NOT NULL UNIQUE`
- `full_name` `TEXT`
- `username` `TEXT` (unique case-insensitive index where non-null, format `^[a-z0-9][a-z0-9_-]{2,29}$`)
- `bio` `TEXT NOT NULL DEFAULT ''` (max 300 chars)
- `avatar_url` `TEXT`
- `preferences` `JSONB NOT NULL DEFAULT '{}'` (theme, default font, sidebar prefs)
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `workspaces`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `name` `TEXT NOT NULL`
- `description` `TEXT NOT NULL DEFAULT ''` (max 500 chars)
- `slug` `TEXT NOT NULL UNIQUE`
- `icon` `TEXT` (emoji or storage path)
- `plan` `TEXT NOT NULL DEFAULT 'free'` (`free | pro | team | enterprise`)
- `settings` `JSONB NOT NULL DEFAULT '{}'` (allowed domains, AI toggle, export policy)
- `ai_monthly_token_limit` `BIGINT NOT NULL DEFAULT 500000`
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `workspace_members`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `user_id` `UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
- `role` `TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member', 'guest'))`
- `joined_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraint:** `UNIQUE (workspace_id, user_id)`
- **Indexes:** `(user_id, workspace_id)`, `(workspace_id, role)`

#### `workspace_invitations`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `email` `TEXT NOT NULL`
- `role` `TEXT NOT NULL CHECK (role IN ('admin', 'member', 'guest'))`
- `token_hash` `TEXT NOT NULL UNIQUE` (SHA-256 of invite token; plaintext never stored)
- `invited_by` `UUID NOT NULL REFERENCES profiles(id)`
- `status` `TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired'))`
- `expires_at` `TIMESTAMPTZ NOT NULL`
- `accepted_at` `TIMESTAMPTZ`
- `accepted_by` `UUID REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

---

### 3.2 Pages & Hierarchy

#### `pages`
Represents documents, folders/wiki pages, full-page databases, and database rows (when `kind = 'database_row'`).

- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `parent_id` `UUID REFERENCES pages(id) ON DELETE CASCADE` (`NULL` = top-level root page)
- `ancestor_ids` `UUID[] NOT NULL DEFAULT '{}'` (Materialized ancestor array maintained by trigger; enables instant `ANY(ancestor_ids)` RLS inheritance & breadcrumb queries without recursive CTEs)
- `kind` `TEXT NOT NULL DEFAULT 'document' CHECK (kind IN ('document', 'database', 'database_row'))`
- `visibility` `TEXT NOT NULL DEFAULT 'workspace' CHECK (visibility IN ('private', 'workspace', 'shared'))`
- `title` `TEXT NOT NULL DEFAULT 'Untitled'`
- `icon` `TEXT`
- `cover_url` `TEXT`
- `cover_position` `SMALLINT NOT NULL DEFAULT 50`
- `order_key` `TEXT NOT NULL` (fractional index within sibling scope)
- `is_locked` `BOOLEAN NOT NULL DEFAULT false`
- `is_full_width` `BOOLEAN NOT NULL DEFAULT false`
- `font_style` `TEXT NOT NULL DEFAULT 'sans' CHECK (font_style IN ('sans', 'serif', 'mono'))`
- `is_template` `BOOLEAN NOT NULL DEFAULT false`
- `is_deleted` `BOOLEAN NOT NULL DEFAULT false`
- `deleted_at` `TIMESTAMPTZ`
- `deleted_by` `UUID REFERENCES profiles(id)`
- `public_share_token` `TEXT UNIQUE` (optional read-only public link)
- `search_vector` `TSVECTOR` (maintained by trigger from title + aggregated text)
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `last_edited_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indexes:**
  - `(workspace_id, parent_id, is_deleted, order_key)`
  - `GIN (ancestor_ids)`
  - `GIN (search_vector)`
  - `GIN (title gin_trgm_ops)`

#### `page_favorites`
- `user_id` `UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `order_key` `TEXT NOT NULL`
- `PRIMARY KEY (user_id, page_id)`

#### `page_links`
Tracks `[[page]]` and `@page` mentions for backlinks & knowledge graph discovery.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `source_page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `source_block_id` `UUID REFERENCES blocks(id) ON DELETE CASCADE`
- `target_page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `UNIQUE (source_block_id, target_page_id)`
- **Index:** `(target_page_id, workspace_id)`

#### `page_snapshots`
Version history checkpoints for audit and restore.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `title` `TEXT NOT NULL`
- `blocks_snapshot` `JSONB NOT NULL` (serialized array of blocks at snapshot time)
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Index:** `(page_id, created_at DESC)`

---

### 3.3 Blocks

#### `blocks`
Granular content units inside any `page`.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `parent_block_id` `UUID REFERENCES blocks(id) ON DELETE CASCADE` (for nested lists, toggles, columns, callouts)
- `type` `TEXT NOT NULL` (`paragraph`, `heading_1`, `heading_2`, `heading_3`, `bullet_list_item`, `numbered_list_item`, `todo_item`, `toggle`, `quote`, `callout`, `code`, `divider`, `image`, `file`, `bookmark`, `table`, `column_list`, `column`, `database_embed`, `child_page`)
- `order_key` `TEXT NOT NULL`
- `content` `JSONB NOT NULL DEFAULT '{}'` (ProseMirror inline nodes/marks + plain `text` extraction field for indexing)
- `props` `JSONB NOT NULL DEFAULT '{}'` (block-specific metadata: `checked`, `language`, `color`, `database_id`, `view_id`, `width_ratio`, `storage_path`, `caption`)
- `plain_text` `TEXT NOT NULL DEFAULT ''` (extracted plain text for FTS, snippets, and AI chunking)
- `search_vector` `TSVECTOR` (maintained from `plain_text`)
- `version` `INTEGER NOT NULL DEFAULT 1` (optimistic concurrency control per block)
- `is_deleted` `BOOLEAN NOT NULL DEFAULT false`
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `updated_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indexes:**
  - `(page_id, is_deleted, order_key)`
  - `(parent_block_id, order_key)`
  - `GIN (search_vector)`
  - `(workspace_id, page_id)`

#### `page_media`
Tracks uploaded media files stored in the configured object storage bucket.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `block_id` `UUID NOT NULL`
- `storage_path` `TEXT NOT NULL UNIQUE`
- `file_name`, `mime_type`, `media_kind` (`image | video | audio | file`), `size_bytes` (`<= 50 MB`)
- `uploaded_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

---

### 3.4 Databases, Properties, Views & Rows

#### `databases`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL UNIQUE REFERENCES pages(id) ON DELETE CASCADE` (the host page; full-page DB or parent page container)
- `title` `TEXT NOT NULL DEFAULT 'Untitled Database'`
- `description` `TEXT`
- `icon` `TEXT`
- `id_prefix` `TEXT` (optional unique item prefix e.g. `KRE`)
- `next_sequence_number` `INTEGER NOT NULL DEFAULT 1` (atomic counter for auto-ID property)
- `is_inline` `BOOLEAN NOT NULL DEFAULT false`
- `is_deleted` `BOOLEAN NOT NULL DEFAULT false`
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `database_properties`
Column schema definitions for a database.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `database_id` `UUID NOT NULL REFERENCES databases(id) ON DELETE CASCADE`
- `name` `TEXT NOT NULL`
- `type` `TEXT NOT NULL CHECK (type IN ('title','text','number','select','multi_select','status','date','person','checkbox','url','email','phone','files','relation','rollup','formula','created_time','created_by','last_edited_time','last_edited_by','unique_id'))`
- `config` `JSONB NOT NULL DEFAULT '{}'`
  - `select`/`multi_select`/`status`: `{ options: [{ id, label, color, group? }] }`
  - `number`: `{ format: 'number' | 'currency' | 'percent', currency?, precision? }`
  - `relation`: `{ target_database_id, is_bidirectional, reverse_property_id? }`
  - `rollup`: `{ relation_property_id, target_property_id, aggregation: 'count' | 'sum' | 'avg' | 'min' | 'max' | 'percent_checked' | 'unique' }`
  - `formula`: `{ expression: string, return_type: 'text' | 'number' | 'boolean' | 'date' }`
- `order_key` `TEXT NOT NULL`
- `is_primary` `BOOLEAN NOT NULL DEFAULT false` (true for the single `title` property)
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Constraint:** `UNIQUE (database_id, name)`

#### `database_views`
Saved view configurations pointing to a `database_id`.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `database_id` `UUID NOT NULL REFERENCES databases(id) ON DELETE CASCADE`
- `name` `TEXT NOT NULL`
- `type` `TEXT NOT NULL CHECK (type IN ('table', 'board', 'list', 'calendar', 'gallery', 'timeline'))`
- `order_key` `TEXT NOT NULL`
- `filter_ast` `JSONB NOT NULL DEFAULT '{"operator":"and","conditions":[]}'`
- `sorts` `JSONB NOT NULL DEFAULT '[]'` (`[{ property_id, direction: 'asc' | 'desc' }]`)
- `group_by` `JSONB` (`{ property_id, hide_empty, sort }`)
- `visible_properties` `JSONB NOT NULL DEFAULT '[]'` (`[{ property_id, width?, order_key }]`)
- `view_settings` `JSONB NOT NULL DEFAULT '{}'` (calendar date property, card cover source, timeline zoom, wrap cells)
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `database_rows`
Each row is 1:1 linked to a `pages` record (`kind = 'database_row'`).
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `database_id` `UUID NOT NULL REFERENCES databases(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL UNIQUE REFERENCES pages(id) ON DELETE CASCADE`
- `sequence_number` `INTEGER` (assigned atomically if `id_prefix` enabled)
- `order_key` `TEXT NOT NULL`
- `cached_properties` `JSONB NOT NULL DEFAULT '{}'` (denormalized `{ [property_id]: value }` projection updated transactionally for fast list rendering)
- `is_deleted` `BOOLEAN NOT NULL DEFAULT false`
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `last_edited_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Indexes:**
  - `(database_id, is_deleted, order_key)`
  - `GIN (cached_properties jsonb_path_ops)`

#### `database_cell_values`
Normalized typed storage enabling fast B-tree filtering, sorting, and My Tasks queries.
- `row_id` `UUID NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE`
- `property_id` `UUID NOT NULL REFERENCES database_properties(id) ON DELETE CASCADE`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `database_id` `UUID NOT NULL REFERENCES databases(id) ON DELETE CASCADE`
- `value_text` `TEXT`
- `value_number` `NUMERIC`
- `value_boolean` `BOOLEAN`
- `value_date_start` `TIMESTAMPTZ`
- `value_date_end` `TIMESTAMPTZ`
- `value_array` `TEXT[]` (for multi-select option IDs, person user IDs)
- `value_json` `JSONB` (rich metadata: file objects, formula/rollup cache)
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `PRIMARY KEY (row_id, property_id)`
- **Indexes:**
  - `(database_id, property_id, value_text)`
  - `(database_id, property_id, value_number)`
  - `(database_id, property_id, value_date_start)`
  - `(database_id, property_id, value_boolean)`
  - `GIN (value_array)` (powering cross-DB "My Tasks" queries by `auth.uid()::text = ANY(value_array)`)

#### `database_relations`
Normalized many-to-many join table for `relation` properties (including sub-tasks & dependencies).
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `property_id` `UUID NOT NULL REFERENCES database_properties(id) ON DELETE CASCADE`
- `source_row_id` `UUID NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE`
- `target_row_id` `UUID NOT NULL REFERENCES database_rows(id) ON DELETE CASCADE`
- `order_key` `TEXT NOT NULL`
- `UNIQUE (property_id, source_row_id, target_row_id)`
- **Indexes:** `(source_row_id, property_id)`, `(target_row_id, property_id)`

---

### 3.5 Permissions, Collaboration & Notifications

#### `page_permissions`
Explicit per-page ACL overrides (inherited down `pages.ancestor_ids`).
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `subject_type` `TEXT NOT NULL CHECK (subject_type IN ('user', 'workspace'))`
- `subject_id` `UUID` (`user_id` when `subject_type = 'user'`, `NULL` when workspace-wide override)
- `access_level` `TEXT NOT NULL CHECK (access_level IN ('full', 'edit', 'comment', 'view', 'none'))`
- `granted_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `UNIQUE (page_id, subject_type, subject_id)`

#### `comment_threads`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `block_id` `UUID REFERENCES blocks(id) ON DELETE SET NULL`
- `anchor_text` `TEXT` (quoted inline snippet if inline comment)
- `is_resolved` `BOOLEAN NOT NULL DEFAULT false`
- `resolved_by` `UUID REFERENCES profiles(id)`
- `resolved_at` `TIMESTAMPTZ`
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `comments`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `thread_id` `UUID NOT NULL REFERENCES comment_threads(id) ON DELETE CASCADE`
- `author_id` `UUID NOT NULL REFERENCES profiles(id)`
- `body` `JSONB NOT NULL` (rich inline text with `@mentions`)
- `reactions` `JSONB NOT NULL DEFAULT '{}'` (`{ "👍": ["user_uuid"] }`)
- `edited_at` `TIMESTAMPTZ`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `notifications`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `recipient_id` `UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE`
- `actor_id` `UUID REFERENCES profiles(id) ON DELETE SET NULL`
- `type` `TEXT NOT NULL` (`mention`, `comment_reply`, `task_assigned`, `page_shared`, `reminder`)
- `resource_type` `TEXT NOT NULL` (`page`, `comment`, `database_row`)
- `resource_id` `UUID NOT NULL`
- `payload` `JSONB NOT NULL DEFAULT '{}'`
- `is_read` `BOOLEAN NOT NULL DEFAULT false`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- **Index:** `(recipient_id, is_read, created_at DESC)`

---

### 3.6 Templates, Automations, AI & Audit

#### `templates`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID REFERENCES workspaces(id) ON DELETE CASCADE` (`NULL` = global system template)
- `category` `TEXT NOT NULL` (`engineering`, `product`, `docs`, `personal`, `crm`, `operations`)
- `title` `TEXT NOT NULL`
- `description` `TEXT`
- `icon` `TEXT`
- `snapshot` `JSONB NOT NULL` (portable page + blocks + database schema bundle)
- `is_public_gallery` `BOOLEAN NOT NULL DEFAULT false`
- `created_by` `UUID REFERENCES profiles(id)`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `automations`
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `database_id` `UUID NOT NULL REFERENCES databases(id) ON DELETE CASCADE`
- `name` `TEXT NOT NULL`
- `is_enabled` `BOOLEAN NOT NULL DEFAULT true`
- `trigger` `JSONB NOT NULL` (`{ type: 'property_changed' | 'row_created', property_id?, value? }`)
- `actions` `JSONB NOT NULL` (`[{ type: 'set_property' | 'notify_user' | 'create_row', params }]`)
- `created_by` `UUID NOT NULL REFERENCES profiles(id)`
- `created_at`, `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

#### `ai_embeddings`
Semantic chunk store for `pgvector` RAG search.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `page_id` `UUID NOT NULL REFERENCES pages(id) ON DELETE CASCADE`
- `chunk_index` `INTEGER NOT NULL`
- `content_hash` `TEXT NOT NULL` (SHA-256 to skip re-embedding unchanged chunks)
- `chunk_text` `TEXT NOT NULL`
- `metadata` `JSONB NOT NULL DEFAULT '{}'` (`{ page_title, block_ids, database_id }`)
- `embedding` `vector(1536) NOT NULL` (`gemini-embedding-001` configured at `1536` dims)
- `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`
- `UNIQUE (page_id, chunk_index)`
- **Index:** `CREATE INDEX idx_ai_embeddings_hnsw ON ai_embeddings USING hnsw (embedding vector_cosine_ops);`

#### `ai_jobs` & `ai_usage_logs`
- `ai_jobs`: Queue table (`id`, `workspace_id`, `job_type`, `target_id`, `status`, `attempts`, `last_error`, `run_after`, `created_at`) for async embedding & rollup workers using `FOR UPDATE SKIP LOCKED`.
- `ai_usage_logs`: Token accounting (`id`, `workspace_id`, `user_id`, `model`, `prompt_tokens`, `output_tokens`, `action_type`, `created_at`).

#### `audit_logs`
Immutable security & governance log.
- `id` `UUID PRIMARY KEY DEFAULT gen_random_uuid()`
- `workspace_id` `UUID NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE`
- `actor_id` `UUID REFERENCES profiles(id) ON DELETE SET NULL`
- `action` `TEXT NOT NULL` (`member.invited`, `member.role_changed`, `page.permission_changed`, `workspace.settings_updated`, `page.purged`)
- `target_type` `TEXT NOT NULL`
- `target_id` `UUID`
- `metadata` `JSONB NOT NULL DEFAULT '{}'`
- `created_at` `TIMESTAMPTZ NOT NULL DEFAULT now()`

---

## 4. Migration Conventions

- All future schema migrations will live in a clean database migrations directory (`migrations/<YYYYMMDDHHMMSS>_<descriptive_name>.sql`) once the replacement database is connected.
- Every migration creating a workspace-scoped table **must** enable RLS (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`) in the **same** migration file.
- Triggers handle `updated_at` timestamps, `pages.ancestor_ids` maintenance, `search_vector` updates, and `ai_jobs` enqueueing on content changes.
- Destructive schema changes follow expand-and-contract across releases.
