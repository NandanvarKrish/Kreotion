import { DatabaseSync } from 'node:sqlite';

export interface SqlWorkspaceRow {
  id: string;
  name: string;
  description: string;
  slug: string;
  icon: string | null;
  folder_name: string;
  created_at: string;
  updated_at: string;
}

export interface SqlPageRow {
  id: string;
  workspace_id: string;
  parent_id: string | null;
  title: string;
  icon: string | null;
  kind: 'document' | 'database' | 'database_row';
  visibility: 'private' | 'workspace' | 'shared';
  is_favorite: number;
  is_deleted: number;
  deleted_at: string | null;
  order_key: string;
  doc_version: number;
  file_path: string;
  frontmatter_json: string;
  content_hash: string;
  created_at: string;
  updated_at: string;
}

export interface SqlBlockRow {
  id: string;
  workspace_id: string;
  page_id: string;
  parent_block_id: string | null;
  type: string;
  order_key: string;
  content_json: string;
  props_json: string;
  plain_text: string;
  version: number;
  is_deleted: number;
  created_at: string;
  updated_at: string;
}

export interface SqlAttachmentRow {
  id: string;
  workspace_id: string;
  page_id: string;
  block_id: string;
  relative_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  media_kind: 'image' | 'video' | 'audio' | 'file';
  created_at: string;
}

export class VaultSqliteIndex {
  readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath, {
      enableForeignKeyConstraints: true,
    });
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        slug TEXT NOT NULL UNIQUE,
        icon TEXT,
        folder_name TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS pages (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        parent_id TEXT REFERENCES pages(id) ON DELETE CASCADE,
        title TEXT NOT NULL DEFAULT 'Untitled',
        icon TEXT,
        kind TEXT NOT NULL DEFAULT 'document',
        visibility TEXT NOT NULL DEFAULT 'workspace',
        is_favorite INTEGER NOT NULL DEFAULT 0,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        deleted_at TEXT,
        order_key TEXT NOT NULL DEFAULT 'a0',
        doc_version INTEGER NOT NULL DEFAULT 1,
        file_path TEXT NOT NULL,
        frontmatter_json TEXT NOT NULL DEFAULT '{}',
        content_hash TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (workspace_id, file_path)
      );

      CREATE INDEX IF NOT EXISTS idx_pages_workspace
        ON pages (workspace_id, is_deleted, order_key);

      CREATE TABLE IF NOT EXISTS blocks (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        parent_block_id TEXT,
        type TEXT NOT NULL,
        order_key TEXT NOT NULL,
        content_json TEXT NOT NULL DEFAULT '{}',
        props_json TEXT NOT NULL DEFAULT '{}',
        plain_text TEXT NOT NULL DEFAULT '',
        version INTEGER NOT NULL DEFAULT 1,
        is_deleted INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_blocks_page
        ON blocks (page_id, is_deleted, order_key);

      CREATE TABLE IF NOT EXISTS attachments (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        block_id TEXT NOT NULL,
        relative_path TEXT NOT NULL,
        file_name TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        media_kind TEXT NOT NULL,
        created_at TEXT NOT NULL,
        UNIQUE (workspace_id, relative_path)
      );

      CREATE TABLE IF NOT EXISTS page_links (
        source_page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        target_page_id TEXT REFERENCES pages(id) ON DELETE SET NULL,
        link_text TEXT NOT NULL,
        PRIMARY KEY (source_page_id, link_text)
      );

      CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
        page_id UNINDEXED,
        workspace_id UNINDEXED,
        title,
        body_text
      );
    `);
  }

  runTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  syncPageFts(pageId: string, workspaceId: string, title: string, bodyText: string): void {
    this.db.prepare('DELETE FROM pages_fts WHERE page_id = ?').run(pageId);
    this.db
      .prepare(
        'INSERT INTO pages_fts (page_id, workspace_id, title, body_text) VALUES (?, ?, ?, ?)',
      )
      .run(pageId, workspaceId, title, bodyText);
  }

  removePageFts(pageId: string): void {
    this.db.prepare('DELETE FROM pages_fts WHERE page_id = ?').run(pageId);
  }

  close(): void {
    this.db.close();
  }
}
