import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  blocksToMarkdownBody,
  CreateWorkspaceInputSchema,
  CreatePageRequestSchema,
  markdownToBlockRecords,
  ObsidianImportRequestSchema,
  parseMarkdownToBlocks,
  parseYamlFrontmatter,
  SavePageBlocksRequestSchema,
  stringifyYamlFrontmatter,
  UpdatePageRequestSchema,
  UpdateWorkspaceInputSchema,
  WorkspaceExportRequestSchema,
  type BlockRecord,
  type CreatePageRequest,
  type CreateWorkspaceInput,
  type ImportExecuteRequest,
  type ImportExecuteResult,
  type ImportPreviewRequest,
  type ImportPreviewResult,
  type MediaKind,
  type ObsidianImportResult,
  type PageMedia,
  type PageNode,
  type SavePageBlocksRequest,
  type SearchResultPage,
  type UpdatePageRequest,
  type UpdateWorkspaceInput,
  type VaultInfo,
  type WorkspaceExportResult,
  type WorkspaceSummary,
} from '@kreotion/shared';
import {
  buildWorkspacePageHrefResolver,
  executeMarkdownImport,
  previewMarkdownImport,
  type VaultImportHost,
} from './vault-import.js';
import {
  allocateUniqueEntryName,
  atomicWriteFile,
  ensureDir,
  pathExists,
  safeResolveInside,
  sanitizeFsName,
  sha256Hex,
  slugifyText,
  walkDirectoryFiles,
} from './vault-fs.js';
import {
  VaultSqliteIndex,
  type SqlAttachmentRow,
  type SqlBlockRow,
  type SqlPageRow,
  type SqlWorkspaceRow,
} from './vault-sqlite.js';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class VaultNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultNotFoundError';
  }
}

export class VaultValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultValidationError';
  }
}

export class VaultConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultConflictError';
  }
}

interface VaultConfigJson {
  vaultVersion: number;
  activeWorkspaceId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface WorkspaceMetadataJson {
  id: string;
  name: string;
  description: string;
  slug: string;
  icon: string | null;
  createdAt: string;
  updatedAt: string;
}

function deterministicUuid(seed: string): string {
  const hex = sha256Hex(seed).slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function inferMediaKindFromExt(fileName: string): MediaKind {
  const lower = fileName.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'image';
  if (/\.(mp4|webm|mov)$/.test(lower)) return 'video';
  if (/\.(mp3|wav|ogg)$/.test(lower)) return 'audio';
  return 'file';
}

function inferMimeFromExt(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  if (lower.endsWith('.webm')) return 'video/webm';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.txt')) return 'text/plain';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.json')) return 'application/json';
  return 'application/octet-stream';
}

function mapSqlPageToNode(row: SqlPageRow): PageNode {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    parentId: row.parent_id,
    title: row.title,
    icon: row.icon,
    kind: row.kind,
    visibility: row.visibility,
    isFavorite: row.is_favorite === 1,
    isDeleted: row.is_deleted === 1,
    orderKey: row.order_key,
    updatedAt: row.updated_at,
    lastEditedBy: null,
    lastEditedByName: 'Local Vault',
  };
}

function mapSqlBlockToRecord(row: SqlBlockRow): BlockRecord {
  let content: Record<string, unknown> = {};
  let props: Record<string, unknown> = {};
  try {
    content = JSON.parse(row.content_json) as Record<string, unknown>;
  } catch {
    content = {};
  }
  try {
    props = JSON.parse(row.props_json) as Record<string, unknown>;
  } catch {
    props = {};
  }
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    pageId: row.page_id,
    parentBlockId: row.parent_block_id,
    type: row.type,
    orderKey: row.order_key,
    content,
    props,
    plainText: row.plain_text,
    version: row.version,
    isDeleted: row.is_deleted === 1,
    createdBy: null,
    updatedBy: null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toPosixPath(p: string): string {
  return p.split(path.sep).join('/');
}

function extractCustomFrontmatter(data: Record<string, unknown>): Record<string, unknown> {
  const reserved = new Set([
    'id',
    'workspaceId',
    'parentId',
    'title',
    'icon',
    'kind',
    'visibility',
    'isFavorite',
    'isDeleted',
    'deletedAt',
    'orderKey',
    'docVersion',
    'createdAt',
    'updatedAt',
  ]);
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!reserved.has(k)) {
      extra[k] = v;
    }
  }
  return extra;
}

export class KreotionVaultService {
  private vaultRoot: string;
  private sqlite: VaultSqliteIndex;
  private warnings: string[] = [];

  private constructor(vaultRoot: string, sqlite: VaultSqliteIndex, warnings: string[]) {
    this.vaultRoot = vaultRoot;
    this.sqlite = sqlite;
    this.warnings = warnings;
  }

  static async open(vaultRoot: string): Promise<KreotionVaultService> {
    const resolvedRoot = path.resolve(vaultRoot);
    await ensureDir(resolvedRoot);
    await ensureDir(path.join(resolvedRoot, '.kreotion'));
    await ensureDir(path.join(resolvedRoot, '.kreotion', 'metadata'));
    await ensureDir(path.join(resolvedRoot, 'Workspaces'));

    const configPath = path.join(resolvedRoot, '.kreotion', 'config.json');
    const warnings: string[] = [];
    if (!(await pathExists(configPath))) {
      const now = new Date().toISOString();
      const initialConfig: VaultConfigJson = {
        vaultVersion: 1,
        activeWorkspaceId: null,
        createdAt: now,
        updatedAt: now,
      };
      await atomicWriteFile(configPath, `${JSON.stringify(initialConfig, null, 2)}\n`);
    }

    const indexDbPath = path.join(resolvedRoot, '.kreotion', 'index.db');
    const sqlite = new VaultSqliteIndex(indexDbPath);
    const service = new KreotionVaultService(resolvedRoot, sqlite, warnings);
    await service.reconcileVault();
    return service;
  }

  close(): void {
    this.sqlite.close();
  }

  getVaultRoot(): string {
    return this.vaultRoot;
  }

  private getConfigPath(): string {
    return path.join(this.vaultRoot, '.kreotion', 'config.json');
  }

  private getMetadataDir(): string {
    return path.join(this.vaultRoot, '.kreotion', 'metadata');
  }

  private getWorkspacesDir(): string {
    return path.join(this.vaultRoot, 'Workspaces');
  }

  private async readConfig(): Promise<VaultConfigJson> {
    const configPath = this.getConfigPath();
    try {
      const raw = await fs.readFile(configPath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<VaultConfigJson>;
      return {
        vaultVersion: typeof parsed.vaultVersion === 'number' ? parsed.vaultVersion : 1,
        activeWorkspaceId:
          typeof parsed.activeWorkspaceId === 'string' &&
          UUID_V4_REGEX.test(parsed.activeWorkspaceId)
            ? parsed.activeWorkspaceId
            : null,
        createdAt:
          typeof parsed.createdAt === 'string'
            ? parsed.createdAt
            : new Date().toISOString(),
        updatedAt:
          typeof parsed.updatedAt === 'string'
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
    } catch {
      const now = new Date().toISOString();
      if (await pathExists(configPath)) {
        const backupPath = path.join(
          this.vaultRoot,
          '.kreotion',
          `config.corrupted-${String(Date.now())}.json`,
        );
        await fs.rename(configPath, backupPath).catch(() => undefined);
        this.warnings.push('Recovered corrupted .kreotion/config.json safely.');
      }
      const fallback: VaultConfigJson = {
        vaultVersion: 1,
        activeWorkspaceId: null,
        createdAt: now,
        updatedAt: now,
      };
      await atomicWriteFile(configPath, `${JSON.stringify(fallback, null, 2)}\n`);
      return fallback;
    }
  }

  private async writeConfig(next: VaultConfigJson): Promise<void> {
    await atomicWriteFile(
      this.getConfigPath(),
      `${JSON.stringify({ ...next, updatedAt: new Date().toISOString() }, null, 2)}\n`,
    );
  }

  async getVaultInfo(): Promise<VaultInfo> {
    const config = await this.readConfig();
    const row = this.sqlite.db
      .prepare('SELECT COUNT(*) AS count FROM workspaces')
      .get() as { count: number } | undefined;

    return {
      vaultRoot: this.vaultRoot,
      configPath: this.getConfigPath(),
      indexDbPath: path.join(this.vaultRoot, '.kreotion', 'index.db'),
      activeWorkspaceId: config.activeWorkspaceId,
      workspaceCount: row?.count ?? 0,
      warnings: [...this.warnings],
    };
  }

  async setActiveWorkspace(workspaceId: string | null): Promise<VaultInfo> {
    if (workspaceId !== null) {
      const exists = this.sqlite.db
        .prepare('SELECT id FROM workspaces WHERE id = ?')
        .get(workspaceId);
      if (!exists) {
        throw new VaultNotFoundError('Workspace not found in vault');
      }
    }
    const config = await this.readConfig();
    await this.writeConfig({ ...config, activeWorkspaceId: workspaceId });
    return this.getVaultInfo();
  }

  /**
   * Synchronizes workspace metadata JSON and Markdown pages on disk into SQLite index.db.
   * Handles external modifications, deletions, and malformed files gracefully.
   */
  async reconcileVault(): Promise<void> {
    const workspacesDir = this.getWorkspacesDir();
    await ensureDir(workspacesDir);
    const entries = await fs.readdir(workspacesDir, { withFileTypes: true });
    const seenWorkspaceIds = new Set<string>();

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const wsDir = path.join(workspacesDir, entry.name);
      const wsJsonPath = path.join(wsDir, 'workspace.json');
      if (!(await pathExists(wsJsonPath))) {
        continue;
      }

      let parsedWs: Partial<WorkspaceMetadataJson>;
      try {
        parsedWs = JSON.parse(
          await fs.readFile(wsJsonPath, 'utf-8'),
        ) as Partial<WorkspaceMetadataJson>;
      } catch {
        this.warnings.push(`Skipped unreadable workspace metadata in Workspaces/${entry.name}/workspace.json`);
        continue;
      }

      if (
        typeof parsedWs.id !== 'string' ||
        !UUID_V4_REGEX.test(parsedWs.id) ||
        typeof parsedWs.name !== 'string' ||
        !parsedWs.name.trim()
      ) {
        this.warnings.push(`Skipped invalid workspace metadata in Workspaces/${entry.name}/workspace.json`);
        continue;
      }

      const wsId = parsedWs.id;
      const now = new Date().toISOString();
      const wsName = parsedWs.name.trim();
      const wsDesc = typeof parsedWs.description === 'string' ? parsedWs.description : '';
      const wsSlug =
        typeof parsedWs.slug === 'string' && parsedWs.slug.trim()
          ? parsedWs.slug.trim()
          : `${slugifyText(wsName, 'workspace')}-${wsId.slice(0, 6)}`;
      const wsIcon = typeof parsedWs.icon === 'string' ? parsedWs.icon : null;
      const wsCreated = typeof parsedWs.createdAt === 'string' ? parsedWs.createdAt : now;
      const wsUpdated = typeof parsedWs.updatedAt === 'string' ? parsedWs.updatedAt : now;

      await ensureDir(path.join(wsDir, 'Pages'));
      await ensureDir(path.join(wsDir, 'Databases'));
      await ensureDir(path.join(wsDir, 'Attachments'));
      await ensureDir(path.join(wsDir, 'Templates'));

      seenWorkspaceIds.add(wsId);
      this.sqlite.db
        .prepare(
          `INSERT INTO workspaces (id, name, description, slug, icon, folder_name, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             description = excluded.description,
             slug = excluded.slug,
             icon = excluded.icon,
             folder_name = excluded.folder_name,
             updated_at = excluded.updated_at`,
        )
        .run(wsId, wsName, wsDesc, wsSlug, wsIcon, entry.name, wsCreated, wsUpdated);

      await this.reconcileWorkspacePages(wsId, wsDir);
    }

    const dbWorkspaces = this.sqlite.db
      .prepare('SELECT id FROM workspaces')
      .all() as unknown as Array<{ id: string }>;
    for (const row of dbWorkspaces) {
      if (!seenWorkspaceIds.has(row.id)) {
        this.sqlite.db.prepare('DELETE FROM workspaces WHERE id = ?').run(row.id);
      }
    }

    const config = await this.readConfig();
    if (config.activeWorkspaceId && !seenWorkspaceIds.has(config.activeWorkspaceId)) {
      const firstId = [...seenWorkspaceIds][0] ?? null;
      await this.writeConfig({ ...config, activeWorkspaceId: firstId });
    }
  }

  private async reconcileWorkspacePages(workspaceId: string, wsDir: string): Promise<void> {
    const pagesDir = path.join(wsDir, 'Pages');
    const diskFiles = (await walkDirectoryFiles(pagesDir)).filter((f) =>
      f.toLowerCase().endsWith('.md'),
    );

    const existingRows = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE workspace_id = ?')
      .all(workspaceId) as unknown as SqlPageRow[];
    const existingByPath = new Map(existingRows.map((r) => [r.file_path, r]));
    const existingById = new Map(existingRows.map((r) => [r.id, r]));

    interface ParsedDiskPage {
      id: string;
      rawParentId: string | null;
      relPath: string;
      title: string;
      icon: string | null;
      kind: 'document' | 'database' | 'database_row';
      visibility: 'private' | 'workspace' | 'shared';
      isFavorite: boolean;
      isDeleted: boolean;
      deletedAt: string | null;
      orderKey: string;
      docVersion: number;
      createdAt: string;
      updatedAt: string;
      body: string;
      contentHash: string;
      extraFrontmatter: Record<string, unknown>;
      needsContentSync: boolean;
    }

    const parsedPages: ParsedDiskPage[] = [];
    const pathToPageId = new Map<string, string>();
    const now = new Date().toISOString();

    for (const absPath of diskFiles) {
      const relPath = toPosixPath(path.relative(wsDir, absPath));
      const rawContent = await fs.readFile(absPath, 'utf-8');
      const contentHash = sha256Hex(rawContent);
      const parsed = parseYamlFrontmatter(rawContent);
      if (parsed.error) {
        this.warnings.push(`Malformed YAML frontmatter in ${relPath}: ${parsed.error}`);
      }

      const fm = parsed.data;
      const existingRow = existingByPath.get(relPath);
      const fmId = typeof fm['id'] === 'string' && UUID_V4_REGEX.test(fm['id']) ? fm['id'] : null;
      const pageId = fmId ?? existingRow?.id ?? deterministicUuid(`${workspaceId}:${relPath}`);

      const baseFileName = path.basename(relPath, '.md');
      const title =
        typeof fm['title'] === 'string' && fm['title'].trim()
          ? fm['title'].trim()
          : existingRow?.title ?? (baseFileName || 'Untitled');
      const icon = typeof fm['icon'] === 'string' ? fm['icon'] : existingRow?.icon ?? null;
      const rawKind = fm['kind'];
      const kind =
        rawKind === 'database' || rawKind === 'database_row' || rawKind === 'document'
          ? rawKind
          : 'document';
      const rawVis = fm['visibility'];
      const visibility =
        rawVis === 'shared' || rawVis === 'private' || rawVis === 'workspace'
          ? rawVis
          : 'workspace';
      const isFavorite = fm['isFavorite'] === true;
      const isDeleted = fm['isDeleted'] === true;
      const deletedAt = typeof fm['deletedAt'] === 'string' ? fm['deletedAt'] : null;
      const orderKey =
        typeof fm['orderKey'] === 'string' && fm['orderKey'].trim()
          ? fm['orderKey']
          : existingRow?.order_key ?? 'a0';
      const docVersion =
        typeof fm['docVersion'] === 'number' && fm['docVersion'] > 0
          ? Math.floor(fm['docVersion'])
          : existingRow?.doc_version ?? 1;
      const createdAt =
        typeof fm['createdAt'] === 'string'
          ? fm['createdAt']
          : existingRow?.created_at ?? now;
      const updatedAt =
        typeof fm['updatedAt'] === 'string'
          ? fm['updatedAt']
          : existingRow?.updated_at ?? now;
      const rawParentId =
        typeof fm['parentId'] === 'string' && UUID_V4_REGEX.test(fm['parentId'])
          ? fm['parentId']
          : null;

      const needsContentSync =
        !existingRow || existingRow.content_hash !== contentHash;

      pathToPageId.set(relPath, pageId);
      parsedPages.push({
        id: pageId,
        rawParentId,
        relPath,
        title,
        icon,
        kind,
        visibility,
        isFavorite,
        isDeleted,
        deletedAt,
        orderKey,
        docVersion,
        createdAt,
        updatedAt,
        body: parsed.body,
        contentHash,
        extraFrontmatter: extractCustomFrontmatter(fm),
        needsContentSync,
      });
    }

    const validPageIds = new Set(parsedPages.map((p) => p.id));

    // Order parents before children so foreign key `parent_id REFERENCES pages(id)` holds cleanly
    const orderedPages = [...parsedPages].sort((a, b) => {
      const depthA = a.relPath.split('/').length;
      const depthB = b.relPath.split('/').length;
      return depthA - depthB;
    });

    this.sqlite.runTransaction(() => {
      for (const page of orderedPages) {
        let resolvedParentId =
          page.rawParentId && validPageIds.has(page.rawParentId) && page.rawParentId !== page.id
            ? page.rawParentId
            : null;

        if (!resolvedParentId) {
          const parentFolder = path.posix.dirname(page.relPath);
          if (parentFolder !== 'Pages') {
            const candidateParentMd = `${parentFolder}.md`;
            const candidateId = pathToPageId.get(candidateParentMd);
            if (candidateId && candidateId !== page.id) {
              resolvedParentId = candidateId;
            }
          }
        }

        // Remove stale conflicting row with same file_path under old ID if frontmatter ID changed
        const oldPathRow = existingByPath.get(page.relPath);
        if (oldPathRow && oldPathRow.id !== page.id) {
          this.sqlite.db.prepare('DELETE FROM pages WHERE id = ?').run(oldPathRow.id);
          this.sqlite.removePageFts(oldPathRow.id);
        }

        const existedBefore = existingById.has(page.id);
        if (existedBefore) {
          this.sqlite.db
            .prepare(
              `UPDATE pages SET
                 parent_id = ?,
                 title = ?,
                 icon = ?,
                 kind = ?,
                 visibility = ?,
                 is_favorite = ?,
                 is_deleted = ?,
                 deleted_at = ?,
                 order_key = ?,
                 doc_version = ?,
                 file_path = ?,
                 frontmatter_json = ?,
                 content_hash = ?,
                 updated_at = ?
               WHERE id = ?`,
            )
            .run(
              resolvedParentId,
              page.title,
              page.icon,
              page.kind,
              page.visibility,
              page.isFavorite ? 1 : 0,
              page.isDeleted ? 1 : 0,
              page.deletedAt,
              page.orderKey,
              page.docVersion,
              page.relPath,
              JSON.stringify(page.extraFrontmatter),
              page.contentHash,
              page.updatedAt,
              page.id,
            );
        } else {
          this.sqlite.db
            .prepare(
              `INSERT INTO pages (
                 id, workspace_id, parent_id, title, icon, kind, visibility,
                 is_favorite, is_deleted, deleted_at, order_key, doc_version,
                 file_path, frontmatter_json, content_hash, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              page.id,
              workspaceId,
              resolvedParentId,
              page.title,
              page.icon,
              page.kind,
              page.visibility,
              page.isFavorite ? 1 : 0,
              page.isDeleted ? 1 : 0,
              page.deletedAt,
              page.orderKey,
              page.docVersion,
              page.relPath,
              JSON.stringify(page.extraFrontmatter),
              page.contentHash,
              page.createdAt,
              page.updatedAt,
            );
        }

        if (page.needsContentSync) {
          const blocks = markdownToBlockRecords(page.body, {
            workspaceId,
            pageId: page.id,
            createdAt: page.createdAt,
            updatedAt: page.updatedAt,
            createUuid: () => randomUUID(),
          });

          this.sqlite.db.prepare('DELETE FROM blocks WHERE page_id = ?').run(page.id);
          const insertBlock = this.sqlite.db.prepare(
            `INSERT INTO blocks (
               id, workspace_id, page_id, parent_block_id, type, order_key,
               content_json, props_json, plain_text, version, is_deleted, created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          );
          for (const b of blocks) {
            insertBlock.run(
              b.id,
              b.workspaceId,
              b.pageId,
              b.parentBlockId,
              b.type,
              b.orderKey,
              JSON.stringify(b.content),
              JSON.stringify(b.props),
              b.plainText,
              b.version,
              0,
              b.createdAt,
              b.updatedAt,
            );
          }

          const bodyText = blocks.map((b) => b.plainText).filter(Boolean).join('\n');
          this.sqlite.syncPageFts(page.id, workspaceId, page.title, bodyText);
        }
      }

      for (const row of existingRows) {
        if (!validPageIds.has(row.id)) {
          this.sqlite.db.prepare('DELETE FROM pages WHERE id = ?').run(row.id);
          this.sqlite.removePageFts(row.id);
        }
      }
    });
  }

  private getWorkspaceRowOrThrow(workspaceId: string): SqlWorkspaceRow {
    const row = this.sqlite.db
      .prepare('SELECT * FROM workspaces WHERE id = ?')
      .get(workspaceId) as unknown as SqlWorkspaceRow | undefined;
    if (!row) {
      throw new VaultNotFoundError('Workspace not found');
    }
    return row;
  }

  private getPageRowOrThrow(pageId: string): SqlPageRow {
    const row = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE id = ?')
      .get(pageId) as unknown as SqlPageRow | undefined;
    if (!row) {
      throw new VaultNotFoundError('Page not found');
    }
    return row;
  }

  private async persistWorkspaceMetadataFiles(row: SqlWorkspaceRow): Promise<void> {
    const metadata: WorkspaceMetadataJson = {
      id: row.id,
      name: row.name,
      description: row.description,
      slug: row.slug,
      icon: row.icon,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
    const wsDir = path.join(this.getWorkspacesDir(), row.folder_name);
    await atomicWriteFile(
      path.join(wsDir, 'workspace.json'),
      `${JSON.stringify(metadata, null, 2)}\n`,
    );
    await atomicWriteFile(
      path.join(this.getMetadataDir(), `${row.id}.json`),
      `${JSON.stringify(metadata, null, 2)}\n`,
    );
  }

  private buildPageFrontmatter(page: SqlPageRow): Record<string, unknown> {
    let extra: Record<string, unknown> = {};
    try {
      extra = JSON.parse(page.frontmatter_json) as Record<string, unknown>;
    } catch {
      extra = {};
    }

    return {
      ...extra,
      id: page.id,
      workspaceId: page.workspace_id,
      parentId: page.parent_id,
      title: page.title,
      icon: page.icon,
      kind: page.kind,
      visibility: page.visibility,
      isFavorite: page.is_favorite === 1,
      isDeleted: page.is_deleted === 1,
      deletedAt: page.deleted_at,
      orderKey: page.order_key,
      docVersion: page.doc_version,
      createdAt: page.created_at,
      updatedAt: page.updated_at,
    };
  }

  private async writePageMarkdownFile(
    wsFolderName: string,
    page: SqlPageRow,
    bodyMarkdown: string,
  ): Promise<string> {
    const wsDir = path.join(this.getWorkspacesDir(), wsFolderName);
    const absPath = safeResolveInside(wsDir, page.file_path);
    const serialized = stringifyYamlFrontmatter(
      this.buildPageFrontmatter(page),
      bodyMarkdown,
    );
    await atomicWriteFile(absPath, serialized);
    const hash = sha256Hex(serialized);
    this.sqlite.db
      .prepare('UPDATE pages SET content_hash = ? WHERE id = ?')
      .run(hash, page.id);
    return hash;
  }

  // =========================================================================
  // WORKSPACE CRUD
  // =========================================================================

  listWorkspaces(): WorkspaceSummary[] {
    const rows = this.sqlite.db
      .prepare('SELECT * FROM workspaces ORDER BY created_at ASC')
      .all() as unknown as SqlWorkspaceRow[];

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      slug: row.slug,
      icon: row.icon,
      role: 'owner',
      memberCount: 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async createWorkspace(input: CreateWorkspaceInput): Promise<WorkspaceSummary> {
    const parsed = CreateWorkspaceInputSchema.parse(input);
    const id = randomUUID();
    const now = new Date().toISOString();
    const folderName = await allocateUniqueEntryName(
      this.getWorkspacesDir(),
      parsed.name,
      '',
    );
    const slug = `${slugifyText(parsed.name, 'workspace')}-${id.slice(0, 6)}`;
    const wsDir = path.join(this.getWorkspacesDir(), folderName);

    await ensureDir(wsDir);
    await ensureDir(path.join(wsDir, 'Pages'));
    await ensureDir(path.join(wsDir, 'Databases'));
    await ensureDir(path.join(wsDir, 'Attachments'));
    await ensureDir(path.join(wsDir, 'Templates'));

    const row: SqlWorkspaceRow = {
      id,
      name: parsed.name,
      description: parsed.description,
      slug,
      icon: parsed.icon ?? null,
      folder_name: folderName,
      created_at: now,
      updated_at: now,
    };

    await this.persistWorkspaceMetadataFiles(row);

    this.sqlite.db
      .prepare(
        `INSERT INTO workspaces (id, name, description, slug, icon, folder_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        row.id,
        row.name,
        row.description,
        row.slug,
        row.icon,
        row.folder_name,
        row.created_at,
        row.updated_at,
      );

    const config = await this.readConfig();
    await this.writeConfig({ ...config, activeWorkspaceId: row.id });

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      slug: row.slug,
      icon: row.icon,
      role: 'owner',
      memberCount: 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async updateWorkspace(
    workspaceId: string,
    input: UpdateWorkspaceInput,
  ): Promise<WorkspaceSummary> {
    const parsed = UpdateWorkspaceInputSchema.parse(input);
    const existing = this.getWorkspaceRowOrThrow(workspaceId);
    const now = new Date().toISOString();
    let nextFolderName = existing.folder_name;

    if (parsed.name !== existing.name) {
      const candidateFolder = sanitizeFsName(parsed.name, 'Workspace');
      if (candidateFolder !== existing.folder_name) {
        const allocated = await allocateUniqueEntryName(
          this.getWorkspacesDir(),
          candidateFolder,
          '',
        );
        const oldDir = path.join(this.getWorkspacesDir(), existing.folder_name);
        const newDir = path.join(this.getWorkspacesDir(), allocated);
        if (await pathExists(oldDir)) {
          await fs.rename(oldDir, newDir);
        }
        nextFolderName = allocated;
      }
    }

    const updated: SqlWorkspaceRow = {
      ...existing,
      name: parsed.name,
      description: parsed.description,
      icon: parsed.icon !== undefined ? parsed.icon : existing.icon,
      folder_name: nextFolderName,
      updated_at: now,
    };

    await this.persistWorkspaceMetadataFiles(updated);

    this.sqlite.db
      .prepare(
        `UPDATE workspaces SET
           name = ?,
           description = ?,
           icon = ?,
           folder_name = ?,
           updated_at = ?
         WHERE id = ?`,
      )
      .run(
        updated.name,
        updated.description,
        updated.icon,
        updated.folder_name,
        updated.updated_at,
        workspaceId,
      );

    return {
      id: updated.id,
      name: updated.name,
      description: updated.description,
      slug: updated.slug,
      icon: updated.icon,
      role: 'owner',
      memberCount: 1,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    };
  }

  async deleteWorkspace(workspaceId: string): Promise<void> {
    const existing = this.getWorkspaceRowOrThrow(workspaceId);
    const wsDir = safeResolveInside(this.getWorkspacesDir(), existing.folder_name);
    const metaPath = safeResolveInside(this.getMetadataDir(), `${workspaceId}.json`);

    this.sqlite.runTransaction(() => {
      const pages = this.sqlite.db
        .prepare('SELECT id FROM pages WHERE workspace_id = ?')
        .all(workspaceId) as unknown as Array<{ id: string }>;
      for (const p of pages) {
        this.sqlite.removePageFts(p.id);
      }
      this.sqlite.db.prepare('DELETE FROM workspaces WHERE id = ?').run(workspaceId);
    });

    await fs.rm(wsDir, { recursive: true, force: true });
    await fs.rm(metaPath, { force: true });

    const config = await this.readConfig();
    if (config.activeWorkspaceId === workspaceId) {
      const next = this.sqlite.db
        .prepare('SELECT id FROM workspaces ORDER BY created_at ASC LIMIT 1')
        .get() as { id: string } | undefined;
      await this.writeConfig({ ...config, activeWorkspaceId: next?.id ?? null });
    }
  }

  // =========================================================================
  // PAGE CRUD, NESTING & FTS5 SEARCH
  // =========================================================================

  listPages(workspaceId: string): PageNode[] {
    this.getWorkspaceRowOrThrow(workspaceId);
    const rows = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE workspace_id = ? ORDER BY order_key ASC')
      .all(workspaceId) as unknown as SqlPageRow[];

    return rows.map(mapSqlPageToNode);
  }

  async createPage(workspaceId: string, rawInput: CreatePageRequest): Promise<PageNode> {
    const input = CreatePageRequestSchema.parse(rawInput);
    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);

    const parentRow = input.parentId ? this.getPageRowOrThrow(input.parentId) : null;
    if (parentRow && parentRow.workspace_id !== workspaceId) {
      throw new VaultValidationError('Parent page belongs to another workspace');
    }

    const parentAbsDir = parentRow
      ? safeResolveInside(
          wsDir,
          parentRow.file_path.replace(/\.md$/i, ''),
        )
      : path.join(wsDir, 'Pages');

    await ensureDir(parentAbsDir);

    const title = input.title?.trim() || 'Untitled';
    const fileName = await allocateUniqueEntryName(parentAbsDir, title, '.md');
    const absFilePath = path.join(parentAbsDir, fileName);
    const relFilePath = toPosixPath(path.relative(wsDir, absFilePath));
    const id = randomUUID();
    const now = new Date().toISOString();

    const pageRow: SqlPageRow = {
      id,
      workspace_id: workspaceId,
      parent_id: parentRow?.id ?? null,
      title,
      icon: input.icon ?? null,
      kind: input.kind ?? 'document',
      visibility: input.visibility ?? 'workspace',
      is_favorite: 0,
      is_deleted: 0,
      deleted_at: null,
      order_key: `z${String(Date.now())}`,
      doc_version: 1,
      file_path: relFilePath,
      frontmatter_json: '{}',
      content_hash: '',
      created_at: now,
      updated_at: now,
    };

    const serialized = stringifyYamlFrontmatter(this.buildPageFrontmatter(pageRow), '');
    await atomicWriteFile(absFilePath, serialized);
    pageRow.content_hash = sha256Hex(serialized);

    this.sqlite.runTransaction(() => {
      this.sqlite.db
        .prepare(
          `INSERT INTO pages (
             id, workspace_id, parent_id, title, icon, kind, visibility,
             is_favorite, is_deleted, deleted_at, order_key, doc_version,
             file_path, frontmatter_json, content_hash, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          pageRow.id,
          pageRow.workspace_id,
          pageRow.parent_id,
          pageRow.title,
          pageRow.icon,
          pageRow.kind,
          pageRow.visibility,
          pageRow.is_favorite,
          pageRow.is_deleted,
          pageRow.deleted_at,
          pageRow.order_key,
          pageRow.doc_version,
          pageRow.file_path,
          pageRow.frontmatter_json,
          pageRow.content_hash,
          pageRow.created_at,
          pageRow.updated_at,
        );
      this.sqlite.syncPageFts(pageRow.id, workspaceId, pageRow.title, '');
    });

    return mapSqlPageToNode(pageRow);
  }

  private async movePageAndSubtreeOnDisk(
    wsDir: string,
    page: SqlPageRow,
    targetTitle: string,
    targetParentId: string | null,
  ): Promise<Array<{ id: string; filePath: string }>> {
    const oldAbsFile = safeResolveInside(wsDir, page.file_path);
    const oldSubDirRel = page.file_path.replace(/\.md$/i, '');
    const oldSubDirAbs = safeResolveInside(wsDir, oldSubDirRel);

    const nextParentRow = targetParentId ? this.getPageRowOrThrow(targetParentId) : null;
    if (nextParentRow && nextParentRow.workspace_id !== page.workspace_id) {
      throw new VaultValidationError('Target parent belongs to another workspace');
    }

    const nextParentDirAbs = nextParentRow
      ? safeResolveInside(wsDir, nextParentRow.file_path.replace(/\.md$/i, ''))
      : path.join(wsDir, 'Pages');
    await ensureDir(nextParentDirAbs);

    const newFileName = await allocateUniqueEntryName(nextParentDirAbs, targetTitle, '.md');
    const newAbsFile = path.join(nextParentDirAbs, newFileName);
    const newRelFile = toPosixPath(path.relative(wsDir, newAbsFile));
    const newSubDirRel = newRelFile.replace(/\.md$/i, '');
    const newSubDirAbs = safeResolveInside(wsDir, newSubDirRel);

    if (await pathExists(oldAbsFile)) {
      await fs.rename(oldAbsFile, newAbsFile);
    }

    const updates: Array<{ id: string; filePath: string }> = [
      { id: page.id, filePath: newRelFile },
    ];

    if (await pathExists(oldSubDirAbs)) {
      await fs.rename(oldSubDirAbs, newSubDirAbs);
      const descendants = this.sqlite.db
        .prepare('SELECT id, file_path FROM pages WHERE workspace_id = ? AND file_path LIKE ?')
        .all(page.workspace_id, `${oldSubDirRel}/%`) as unknown as Array<{
        id: string;
        file_path: string;
      }>;
      for (const child of descendants) {
        const suffix = child.file_path.slice(oldSubDirRel.length);
        updates.push({ id: child.id, filePath: `${newSubDirRel}${suffix}` });
      }
    }

    return updates;
  }

  async updatePage(pageId: string, rawInput: UpdatePageRequest): Promise<PageNode> {
    const input = UpdatePageRequestSchema.parse(rawInput);
    const existing = this.getPageRowOrThrow(pageId);
    const ws = this.getWorkspaceRowOrThrow(existing.workspace_id);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);

    const nextTitle =
      input.title !== undefined ? input.title.trim() || 'Untitled' : existing.title;
    const nextParentId =
      input.parentId !== undefined ? input.parentId : existing.parent_id;

    if (nextParentId === pageId) {
      throw new VaultValidationError('A page cannot be its own parent');
    }

    let pathUpdates: Array<{ id: string; filePath: string }> = [];
    if (nextTitle !== existing.title || nextParentId !== existing.parent_id) {
      pathUpdates = await this.movePageAndSubtreeOnDisk(
        wsDir,
        existing,
        nextTitle,
        nextParentId,
      );
    }

    const now = new Date().toISOString();
    const nextFilePath =
      pathUpdates.find((u) => u.id === existing.id)?.filePath ?? existing.file_path;

    const updated: SqlPageRow = {
      ...existing,
      parent_id: nextParentId,
      title: nextTitle,
      icon: input.icon !== undefined ? input.icon : existing.icon,
      visibility: input.visibility ?? existing.visibility,
      is_favorite:
        input.isFavorite !== undefined
          ? input.isFavorite
            ? 1
            : 0
          : existing.is_favorite,
      is_deleted:
        input.isDeleted !== undefined
          ? input.isDeleted
            ? 1
            : 0
          : existing.is_deleted,
      deleted_at:
        input.isDeleted === true
          ? now
          : input.isDeleted === false
            ? null
            : existing.deleted_at,
      order_key: input.orderKey ?? existing.order_key,
      file_path: nextFilePath,
      updated_at: now,
    };

    const absFile = safeResolveInside(wsDir, updated.file_path);
    let bodyMarkdown = '';
    if (await pathExists(absFile)) {
      const parsed = parseYamlFrontmatter(await fs.readFile(absFile, 'utf-8'));
      bodyMarkdown = parsed.body;
    }

    this.sqlite.runTransaction(() => {
      this.sqlite.db
        .prepare(
          `UPDATE pages SET
             parent_id = ?,
             title = ?,
             icon = ?,
             visibility = ?,
             is_favorite = ?,
             is_deleted = ?,
             deleted_at = ?,
             order_key = ?,
             file_path = ?,
             updated_at = ?
           WHERE id = ?`,
        )
        .run(
          updated.parent_id,
          updated.title,
          updated.icon,
          updated.visibility,
          updated.is_favorite,
          updated.is_deleted,
          updated.deleted_at,
          updated.order_key,
          updated.file_path,
          updated.updated_at,
          pageId,
        );

      for (const pathUpdate of pathUpdates) {
        if (pathUpdate.id !== pageId) {
          this.sqlite.db
            .prepare('UPDATE pages SET file_path = ? WHERE id = ?')
            .run(pathUpdate.filePath, pathUpdate.id);
        }
      }

      const blockTexts = this.sqlite.db
        .prepare('SELECT plain_text FROM blocks WHERE page_id = ? AND is_deleted = 0 ORDER BY order_key')
        .all(pageId) as unknown as Array<{ plain_text: string }>;
      this.sqlite.syncPageFts(
        pageId,
        updated.workspace_id,
        updated.title,
        blockTexts.map((b) => b.plain_text).filter(Boolean).join('\n'),
      );
    });

    await this.writePageMarkdownFile(ws.folder_name, updated, bodyMarkdown);
    return mapSqlPageToNode(updated);
  }

  async duplicatePage(pageId: string): Promise<PageNode> {
    const source = this.getPageRowOrThrow(pageId);
    const created = await this.createPage(source.workspace_id, {
      title: `${source.title} (Copy)`,
      parentId: source.parent_id,
      visibility: source.visibility,
      kind: source.kind,
      icon: source.icon,
    });

    const sourceDoc = await this.getPageDocument(source.id);
    if (sourceDoc.blocks.length > 0) {
      await this.savePageBlocks(created.id, {
        expectedDocVersion: 1,
        upserts: sourceDoc.blocks.map((b) => ({
          id: randomUUID(),
          parentBlockId: b.parentBlockId,
          type: b.type,
          orderKey: b.orderKey,
          content: b.content,
          props: b.props,
          plainText: b.plainText,
        })),
        deleteIds: [],
      });
    }

    return mapSqlPageToNode(this.getPageRowOrThrow(created.id));
  }

  async deletePage(pageId: string): Promise<void> {
    const existing = this.getPageRowOrThrow(pageId);
    const ws = this.getWorkspaceRowOrThrow(existing.workspace_id);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);

    const absFile = safeResolveInside(wsDir, existing.file_path);
    const subDirRel = existing.file_path.replace(/\.md$/i, '');
    const subDirAbs = safeResolveInside(wsDir, subDirRel);

    const descendantIds = this.sqlite.db
      .prepare('SELECT id FROM pages WHERE workspace_id = ? AND file_path LIKE ?')
      .all(existing.workspace_id, `${subDirRel}/%`) as unknown as Array<{ id: string }>;

    this.sqlite.runTransaction(() => {
      this.sqlite.removePageFts(pageId);
      for (const child of descendantIds) {
        this.sqlite.removePageFts(child.id);
      }
      this.sqlite.db.prepare('DELETE FROM pages WHERE id = ?').run(pageId);
    });

    await fs.rm(absFile, { force: true });
    await fs.rm(subDirAbs, { recursive: true, force: true });
  }

  searchPages(workspaceId: string, query: string): SearchResultPage[] {
    this.getWorkspaceRowOrThrow(workspaceId);
    const trimmed = query.trim();
    if (!trimmed) {
      const recent = this.sqlite.db
        .prepare(
          `SELECT id AS pageId, workspace_id AS workspaceId, title, '' AS snippet, visibility, updated_at AS updatedAt
           FROM pages
           WHERE workspace_id = ? AND is_deleted = 0
           ORDER BY updated_at DESC
           LIMIT 20`,
        )
        .all(workspaceId) as unknown as SearchResultPage[];
      return recent;
    }

    const sanitizedTerms = trimmed
      .split(/\s+/)
      .map((term) => term.replace(/[^a-zA-Z0-9_-]/g, ''))
      .filter(Boolean)
      .map((term) => `${term}*`)
      .join(' ');

    if (sanitizedTerms) {
      try {
        const ftsRows = this.sqlite.db
          .prepare(
            `SELECT p.id AS pageId, p.workspace_id AS workspaceId, p.title AS title,
                    snippet(pages_fts, 3, '[', ']', '...', 16) AS snippet,
                    p.visibility AS visibility, p.updated_at AS updatedAt
             FROM pages_fts
             JOIN pages p ON p.id = pages_fts.page_id
             WHERE pages_fts.workspace_id = ?
               AND p.is_deleted = 0
               AND pages_fts MATCH ?
             ORDER BY rank
             LIMIT 25`,
          )
          .all(workspaceId, sanitizedTerms) as unknown as SearchResultPage[];
        return ftsRows;
      } catch {
        // Fallback to parameterized LIKE search below if FTS syntax cannot parse input
      }
    }

    const likePattern = `%${trimmed}%`;
    return this.sqlite.db
      .prepare(
        `SELECT DISTINCT p.id AS pageId, p.workspace_id AS workspaceId, p.title AS title,
                '' AS snippet, p.visibility AS visibility, p.updated_at AS updatedAt
         FROM pages p
         LEFT JOIN blocks b ON b.page_id = p.id AND b.is_deleted = 0
         WHERE p.workspace_id = ?
           AND p.is_deleted = 0
           AND (p.title LIKE ? OR b.plain_text LIKE ?)
         ORDER BY p.updated_at DESC
         LIMIT 25`,
      )
      .all(workspaceId, likePattern, likePattern) as unknown as SearchResultPage[];
  }

  // =========================================================================
  // BLOCK DOCUMENT PERSISTENCE (SQLITE + MARKDOWN SYNC)
  // =========================================================================

  async getPageDocument(pageId: string): Promise<{
    pageId: string;
    docVersion: number;
    blocks: BlockRecord[];
    markdownPath: string;
  }> {
    let page = this.getPageRowOrThrow(pageId);
    const ws = this.getWorkspaceRowOrThrow(page.workspace_id);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const absPath = safeResolveInside(wsDir, page.file_path);

    if (!(await pathExists(absPath))) {
      throw new VaultNotFoundError(
        `Markdown file missing on disk for "${page.title}": ${page.file_path}`,
      );
    }

    const rawFile = await fs.readFile(absPath, 'utf-8');
    const diskHash = sha256Hex(rawFile);
    if (diskHash !== page.content_hash) {
      await this.reconcileWorkspacePages(ws.id, wsDir);
      page = this.getPageRowOrThrow(pageId);
    }

    const blockRows = this.sqlite.db
      .prepare(
        'SELECT * FROM blocks WHERE page_id = ? AND is_deleted = 0 ORDER BY order_key ASC',
      )
      .all(pageId) as unknown as SqlBlockRow[];

    return {
      pageId,
      docVersion: page.doc_version,
      blocks: blockRows.map(mapSqlBlockToRecord),
      markdownPath: page.file_path,
    };
  }

  async savePageBlocks(
    pageId: string,
    rawInput: SavePageBlocksRequest,
  ): Promise<{ newDocVersion: number; savedAt: string }> {
    const input = SavePageBlocksRequestSchema.parse(rawInput);
    const page = this.getPageRowOrThrow(pageId);
    const ws = this.getWorkspaceRowOrThrow(page.workspace_id);

    if (!input.forceOverwrite && page.doc_version !== input.expectedDocVersion) {
      throw new VaultConflictError(
        `CONFLICT: Page was modified by another session (expected v${String(input.expectedDocVersion)}, actual v${String(page.doc_version)})`,
      );
    }

    const now = new Date().toISOString();
    const nextVersion = page.doc_version + 1;

    this.sqlite.runTransaction(() => {
      if (input.deleteIds.length > 0) {
        const deleteStmt = this.sqlite.db.prepare(
          'UPDATE blocks SET is_deleted = 1, version = version + 1, updated_at = ? WHERE page_id = ? AND id = ?',
        );
        for (const deleteId of input.deleteIds) {
          deleteStmt.run(now, pageId, deleteId);
        }
      }

      const upsertStmt = this.sqlite.db.prepare(
        `INSERT INTO blocks (
           id, workspace_id, page_id, parent_block_id, type, order_key,
           content_json, props_json, plain_text, version, is_deleted, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           parent_block_id = excluded.parent_block_id,
           type = excluded.type,
           order_key = excluded.order_key,
           content_json = excluded.content_json,
           props_json = excluded.props_json,
           plain_text = excluded.plain_text,
           is_deleted = 0,
           version = blocks.version + 1,
           updated_at = excluded.updated_at
         WHERE blocks.page_id = excluded.page_id`,
      );

      for (const block of input.upserts) {
        upsertStmt.run(
          block.id,
          page.workspace_id,
          pageId,
          block.parentBlockId,
          block.type,
          block.orderKey,
          JSON.stringify(block.content),
          JSON.stringify(block.props),
          block.plainText,
          now,
          now,
        );
      }

      this.sqlite.db
        .prepare('UPDATE pages SET doc_version = ?, updated_at = ? WHERE id = ?')
        .run(nextVersion, now, pageId);
    });

    const refreshedPage = this.getPageRowOrThrow(pageId);
    const activeBlocks = (
      this.sqlite.db
        .prepare(
          'SELECT * FROM blocks WHERE page_id = ? AND is_deleted = 0 ORDER BY order_key ASC',
        )
        .all(pageId) as unknown as SqlBlockRow[]
    ).map(mapSqlBlockToRecord);

    const bodyMarkdown = blocksToMarkdownBody(activeBlocks, {
      resolveInternalPageHref: buildWorkspacePageHrefResolver(
        this.sqlite,
        refreshedPage.workspace_id,
        refreshedPage.file_path,
      ),
    });
    await this.writePageMarkdownFile(ws.folder_name, refreshedPage, bodyMarkdown);

    const ftsBody = activeBlocks
      .map((b) => b.plainText)
      .filter(Boolean)
      .join('\n');
    this.sqlite.syncPageFts(pageId, refreshedPage.workspace_id, refreshedPage.title, ftsBody);

    return {
      newDocVersion: nextVersion,
      savedAt: now,
    };
  }

  // =========================================================================
  // LOCAL ATTACHMENTS (Workspaces/<Name>/Attachments/)
  // =========================================================================

  async saveAttachment(
    workspaceId: string,
    input: {
      pageId: string;
      blockId: string;
      fileName: string;
      mimeType: string;
      mediaKind: MediaKind;
      bytes: Uint8Array;
    },
  ): Promise<PageMedia> {
    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const page = this.getPageRowOrThrow(input.pageId);
    if (page.workspace_id !== workspaceId) {
      throw new VaultValidationError('Page does not belong to target workspace');
    }

    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const pageAttachDir = safeResolveInside(wsDir, 'Attachments', page.id);
    await ensureDir(pageAttachDir);

    const safeFile = sanitizeFsName(input.fileName, 'attachment');
    const diskName = await allocateUniqueEntryName(
      pageAttachDir,
      path.parse(safeFile).name,
      path.parse(safeFile).ext,
    );
    const absTarget = path.join(pageAttachDir, diskName);
    await atomicWriteFile(absTarget, input.bytes);

    const relativePath = toPosixPath(path.relative(wsDir, absTarget));
    const attachmentId = randomUUID();
    const now = new Date().toISOString();

    this.sqlite.db
      .prepare(
        `INSERT INTO attachments (
           id, workspace_id, page_id, block_id, relative_path,
           file_name, mime_type, size_bytes, media_kind, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        attachmentId,
        workspaceId,
        input.pageId,
        input.blockId,
        relativePath,
        input.fileName,
        input.mimeType,
        input.bytes.byteLength,
        input.mediaKind,
        now,
      );

    return {
      id: attachmentId,
      workspaceId,
      pageId: input.pageId,
      blockId: input.blockId,
      storagePath: relativePath,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.bytes.byteLength,
      mediaKind: input.mediaKind,
      uploadedBy: null,
      createdAt: now,
    };
  }

  async readAttachmentByRelativePath(
    workspaceId: string,
    relativePath: string,
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const cleanRel = relativePath.replace(/^\/+/, '');
    const absFile = safeResolveInside(wsDir, cleanRel);

    if (!(await pathExists(absFile))) {
      throw new VaultNotFoundError('Attachment not found on disk');
    }

    const row = this.sqlite.db
      .prepare(
        'SELECT mime_type, file_name FROM attachments WHERE workspace_id = ? AND relative_path = ?',
      )
      .get(workspaceId, toPosixPath(cleanRel)) as
      | { mime_type: string; file_name: string }
      | undefined;

    const buffer = await fs.readFile(absFile);
    return {
      buffer,
      mimeType: row?.mime_type ?? inferMimeFromExt(absFile),
      fileName: row?.file_name ?? path.basename(absFile),
    };
  }

  async deleteAttachment(attachmentId: string): Promise<void> {
    const row = this.sqlite.db
      .prepare('SELECT * FROM attachments WHERE id = ?')
      .get(attachmentId) as unknown as SqlAttachmentRow | undefined;
    if (!row) return;

    const ws = this.getWorkspaceRowOrThrow(row.workspace_id);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const absFile = safeResolveInside(wsDir, row.relative_path);

    this.sqlite.db.prepare('DELETE FROM attachments WHERE id = ?').run(attachmentId);
    await fs.rm(absFile, { force: true });
  }

  // =========================================================================
  // OBSIDIAN COMPATIBILITY: IMPORT VAULT & EXPORT WORKSPACE
  // =========================================================================

  private createImportHost(): VaultImportHost {
    return {
      sqlite: this.sqlite,
      workspacesDir: this.getWorkspacesDir(),
      getWorkspaceRow: (id) => this.getWorkspaceRowOrThrow(id),
      getPageRow: (id) => this.getPageRowOrThrow(id),
      createPage: (wsId, input) => this.createPage(wsId, input),
      savePageBlocks: (pageId, input) => this.savePageBlocks(pageId, input),
      writePageMarkdownFile: (wsFolderName, page, bodyMarkdown) =>
        this.writePageMarkdownFile(wsFolderName, page, bodyMarkdown),
    };
  }

  async previewMarkdownImport(
    workspaceId: string,
    rawInput: ImportPreviewRequest,
  ): Promise<ImportPreviewResult> {
    return previewMarkdownImport(this.createImportHost(), workspaceId, rawInput);
  }

  async executeMarkdownImport(
    workspaceId: string,
    rawInput: ImportExecuteRequest,
  ): Promise<ImportExecuteResult> {
    return executeMarkdownImport(this.createImportHost(), workspaceId, rawInput);
  }

  async importObsidianVault(rawInput: {
    sourceVaultPath: string;
    workspaceName?: string;
  }): Promise<ObsidianImportResult> {
    const input = ObsidianImportRequestSchema.parse(rawInput);
    const sourceRoot = path.resolve(input.sourceVaultPath);

    let stat;
    try {
      stat = await fs.stat(sourceRoot);
    } catch {
      throw new VaultNotFoundError(`Source Obsidian vault folder does not exist: ${sourceRoot}`);
    }
    if (!stat.isDirectory()) {
      throw new VaultValidationError(`Source path is not a directory: ${sourceRoot}`);
    }

    const wsName = input.workspaceName?.trim() || path.basename(sourceRoot) || 'Imported Vault';
    const workspace = await this.createWorkspace({
      name: wsName,
      description: `Imported from ${sourceRoot}`,
      icon: '📚',
    });

    const wsRow = this.getWorkspaceRowOrThrow(workspace.id);
    const wsDir = path.join(this.getWorkspacesDir(), wsRow.folder_name);
    const warnings: string[] = [];

    const allFiles = await walkDirectoryFiles(sourceRoot);
    const mdFiles: string[] = [];
    const assetFiles: string[] = [];

    for (const file of allFiles) {
      if (file.toLowerCase().endsWith('.md')) {
        mdFiles.push(file);
      } else {
        assetFiles.push(file);
      }
    }

    // 1. Copy local attachments into Workspaces/<Name>/Attachments/imported/
    const assetNameMap = new Map<string, string>();
    let importedAttachments = 0;

    for (const srcAsset of assetFiles) {
      const relAsset = toPosixPath(path.relative(sourceRoot, srcAsset));
      const destAssetAbs = safeResolveInside(wsDir, 'Attachments', 'imported', relAsset);
      await atomicWriteFile(destAssetAbs, await fs.readFile(srcAsset));
      const destRel = toPosixPath(path.relative(wsDir, destAssetAbs));
      assetNameMap.set(path.basename(srcAsset), destRel);
      assetNameMap.set(relAsset, destRel);
      importedAttachments += 1;
    }

    // 2. Import Markdown notes & preserve folder nesting cleanly
    const folderToPageId = new Map<string, string>();
    const mdRelSorted = mdFiles
      .map((f) => ({
        abs: f,
        rel: toPosixPath(path.relative(sourceRoot, f)),
      }))
      .sort((a, b) => a.rel.split('/').length - b.rel.split('/').length);

    let importedPages = 0;

    for (const item of mdRelSorted) {
      const dirParts = path.posix.dirname(item.rel).split('/').filter((p) => p && p !== '.');
      let currentParentId: string | null = null;
      let prefixPath = '';

      for (const folder of dirParts) {
        prefixPath = prefixPath ? `${prefixPath}/${folder}` : folder;
        const existingContainerId = folderToPageId.get(prefixPath);
        if (existingContainerId) {
          currentParentId = existingContainerId;
        } else {
          const containerPage = await this.createPage(workspace.id, {
            title: folder,
            parentId: currentParentId,
            visibility: 'workspace',
          });
          folderToPageId.set(prefixPath, containerPage.id);
          currentParentId = containerPage.id;
          importedPages += 1;
        }
      }

      const rawMd = await fs.readFile(item.abs, 'utf-8');
      const parsed = parseYamlFrontmatter(rawMd);
      if (parsed.error) {
        warnings.push(`Note "${item.rel}" had frontmatter warning: ${parsed.error}`);
      }

      // Resolve Obsidian ![[attachment]] embeds to relative workspace Attachment paths
      const rewrittenBody = parsed.body.replace(/!\[\[([^\]]+)\]\]/g, (_m, target: string) => {
        const cleanTarget = target.split('|')[0]?.trim() ?? '';
        const mapped = assetNameMap.get(cleanTarget) ?? assetNameMap.get(path.basename(cleanTarget));
        if (mapped) {
          return `![${path.basename(cleanTarget)}](../${mapped})`;
        }
        return _m;
      });

      const titleFromFm =
        typeof parsed.data['title'] === 'string' && parsed.data['title'].trim()
          ? parsed.data['title'].trim()
          : path.posix.basename(item.rel, '.md');

      const createdPage = await this.createPage(workspace.id, {
        title: titleFromFm,
        parentId: currentParentId,
        visibility: 'workspace',
      });

      const pageRow = this.getPageRowOrThrow(createdPage.id);
      const customFm = extractCustomFrontmatter(parsed.data);
      const now = new Date().toISOString();
      const parsedBlocks = parseMarkdownToBlocks(rewrittenBody);

      this.sqlite.db
        .prepare('UPDATE pages SET frontmatter_json = ? WHERE id = ?')
        .run(JSON.stringify(customFm), createdPage.id);

      if (parsedBlocks.length > 0) {
        await this.savePageBlocks(createdPage.id, {
          expectedDocVersion: pageRow.doc_version,
          upserts: parsedBlocks.map((b, idx) => ({
            id: randomUUID(),
            parentBlockId: null,
            type: b.type,
            orderKey: `z${String(1000 + idx)}`,
            content: b.content,
            props: b.props,
            plainText: b.plainText,
          })),
          deleteIds: [],
        });
      } else {
        await this.writePageMarkdownFile(wsRow.folder_name, this.getPageRowOrThrow(createdPage.id), rewrittenBody);
        this.sqlite.syncPageFts(createdPage.id, workspace.id, titleFromFm, '');
      }

      // Register imported attachments on this page if referenced
      for (const [key, relAttach] of assetNameMap.entries()) {
        if (rewrittenBody.includes(relAttach)) {
          const absAsset = safeResolveInside(wsDir, relAttach);
          const statAsset = await fs.stat(absAsset);
          const attachId = randomUUID();
          this.sqlite.db
            .prepare(
              `INSERT OR IGNORE INTO attachments (
                 id, workspace_id, page_id, block_id, relative_path,
                 file_name, mime_type, size_bytes, media_kind, created_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              attachId,
              workspace.id,
              createdPage.id,
              randomUUID(),
              relAttach,
              path.basename(key),
              inferMimeFromExt(key),
              statAsset.size,
              inferMediaKindFromExt(key),
              now,
            );
        }
      }

      importedPages += 1;
    }

    return {
      workspaceId: workspace.id,
      workspaceName: workspace.name,
      importedPages,
      importedAttachments,
      warnings,
    };
  }

  async exportWorkspaceMarkdown(
    workspaceId: string,
    rawInput: { targetPath: string },
  ): Promise<WorkspaceExportResult> {
    const input = WorkspaceExportRequestSchema.parse(rawInput);
    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const destRoot = path.resolve(input.targetPath);

    await ensureDir(destRoot);

    const activePages = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE workspace_id = ? AND is_deleted = 0')
      .all(workspaceId) as unknown as SqlPageRow[];

    let exportedPages = 0;
    for (const page of activePages) {
      const srcAbs = safeResolveInside(wsDir, page.file_path);
      if (!(await pathExists(srcAbs))) continue;
      const relInsidePages = page.file_path.replace(/^Pages\/?/, '');
      const destAbs = safeResolveInside(destRoot, relInsidePages);
      await atomicWriteFile(destAbs, await fs.readFile(srcAbs, 'utf-8'));
      exportedPages += 1;
    }

    const srcAttachmentsDir = path.join(wsDir, 'Attachments');
    const attachmentFiles = await walkDirectoryFiles(srcAttachmentsDir);
    let exportedAttachments = 0;

    for (const srcAsset of attachmentFiles) {
      const relAsset = path.relative(srcAttachmentsDir, srcAsset);
      const destAsset = safeResolveInside(destRoot, 'Attachments', relAsset);
      await atomicWriteFile(destAsset, await fs.readFile(srcAsset));
      exportedAttachments += 1;
    }

    return {
      workspaceId,
      exportPath: destRoot,
      exportedPages,
      exportedAttachments,
    };
  }
}
