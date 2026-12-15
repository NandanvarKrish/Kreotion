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

export interface SyncPageFtsInput {
  pageId: string;
  workspaceId: string;
  workspaceName: string;
  title: string;
  filePath: string;
  tags: readonly string[];
  metadataText?: string;
  bodyText: string;
}

export class VaultSqliteIndex {
  readonly db: DatabaseSync;
  needsFtsRebuild = false;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath, {
      enableForeignKeyConstraints: true,
    });
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 5000;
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

      CREATE TABLE IF NOT EXISTS page_tags (
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        tag TEXT NOT NULL,
        PRIMARY KEY (page_id, tag)
      );
      CREATE INDEX IF NOT EXISTS idx_page_tags_workspace_tag
        ON page_tags(workspace_id, tag);

      CREATE TABLE IF NOT EXISTS recent_pages (
        page_id TEXT PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        last_opened_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_recent_pages_workspace_opened
        ON recent_pages(workspace_id, last_opened_at DESC);

      CREATE TABLE IF NOT EXISTS workspace_tasks (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        page_id TEXT REFERENCES pages(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        completed INTEGER NOT NULL DEFAULT 0,
        priority TEXT NOT NULL DEFAULT 'medium',
        due_date TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_workspace_tasks_ws
        ON workspace_tasks(workspace_id, completed, due_date);

      CREATE TABLE IF NOT EXISTS markdown_task_meta (
        task_key TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
        page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
        description TEXT NOT NULL DEFAULT '',
        priority TEXT NOT NULL DEFAULT 'medium',
        due_date TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const ftsCols = this.db
      .prepare('PRAGMA table_info(pages_fts)')
      .all() as unknown as Array<{ name: string }>;
    const ftsColSet = new Set(ftsCols.map((c) => c.name));
    const hasExpectedFtsSchema =
      ftsCols.length > 0 &&
      ftsColSet.has('file_path') &&
      ftsColSet.has('workspace_name') &&
      ftsColSet.has('tags_text') &&
      ftsColSet.has('body_text');

    if (!hasExpectedFtsSchema) {
      if (ftsCols.length > 0) {
        this.db.exec('DROP TABLE IF EXISTS pages_fts;');
      }
      this.createFtsTable();
      this.needsFtsRebuild = true;
    } else {
      const pageCountRow = this.db
        .prepare('SELECT COUNT(*) AS count FROM pages WHERE is_deleted = 0')
        .get() as { count: number } | undefined;
      const ftsCountRow = this.db
        .prepare('SELECT COUNT(*) AS count FROM pages_fts')
        .get() as { count: number } | undefined;
      if ((pageCountRow?.count ?? 0) > 0 && (ftsCountRow?.count ?? 0) === 0) {
        this.needsFtsRebuild = true;
      }
    }
  }

  private createFtsTable(): void {
    this.db.exec(`
      CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
        page_id UNINDEXED,
        workspace_id UNINDEXED,
        title,
        file_path,
        workspace_name,
        tags_text,
        body_text,
        tokenize="unicode61 tokenchars '_-'"
      );
    `);
  }

  recreateFtsTable(): void {
    this.db.exec('DROP TABLE IF EXISTS pages_fts;');
    this.createFtsTable();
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

  syncPageFts(input: SyncPageFtsInput): void {
    const tagsAndMeta = [
      ...input.tags,
      input.metadataText ?? '',
    ]
      .filter(Boolean)
      .join(' ');
    this.db.prepare('DELETE FROM pages_fts WHERE page_id = ?').run(input.pageId);
    this.db
      .prepare(
        `INSERT INTO pages_fts (
           page_id, workspace_id, title, file_path, workspace_name, tags_text, body_text
         ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.pageId,
        input.workspaceId,
        input.title,
        input.filePath,
        input.workspaceName,
        tagsAndMeta,
        input.bodyText,
      );
  }

  removePageFts(pageId: string): void {
    this.db.prepare('DELETE FROM pages_fts WHERE page_id = ?').run(pageId);
  }

  syncPageTags(pageId: string, workspaceId: string, tags: readonly string[]): void {
    this.db.prepare('DELETE FROM page_tags WHERE page_id = ?').run(pageId);
    if (tags.length === 0) {
      return;
    }
    const insertTag = this.db.prepare(
      'INSERT OR IGNORE INTO page_tags (workspace_id, page_id, tag) VALUES (?, ?, ?)',
    );
    for (const tag of tags) {
      insertTag.run(workspaceId, pageId, tag);
    }
  }

  removePageTags(pageId: string): void {
    this.db.prepare('DELETE FROM page_tags WHERE page_id = ?').run(pageId);
  }

  close(): void {
    this.db.close();
  }
}
