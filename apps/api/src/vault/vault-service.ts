import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  blocksToMarkdownBody,
  CreateWorkspaceInputSchema,
  CreatePageRequestSchema,
  CreateWorkspaceTaskInputSchema,
  CreateWorkspaceTagRequestSchema,
  DeleteWorkspaceTagRequestSchema,
  extractPlainTextFromNode,
  extractTagsFromFrontmatter,
  markdownToBlockRecords,
  normalizeTagList,
  normalizeTagName,
  ObsidianImportRequestSchema,
  parseMarkdownToBlocks,
  parseYamlFrontmatter,
  RenameWorkspaceTagRequestSchema,
  SavePageBlocksRequestSchema,
  setTagsInFrontmatter,
  stringifyYamlFrontmatter,
  UpdatePageRequestSchema,
  UpdateWorkspaceInputSchema,
  UpdateWorkspaceTaskInputSchema,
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
  type ProseMirrorJSONNode,
  type RecentPageEntry,
  type SavePageBlocksRequest,
  type SearchIndexRebuildResult,
  type SearchMatchSource,
  type SearchResultPage,
  type UpdatePageRequest,
  type UpdateWorkspaceInput,
  type VaultInfo,
  type WorkspaceExportResult,
  type WorkspaceSummary,
  type WorkspaceTagSummary,
  type WorkspaceTask,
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
  tagCatalog?: string[];
  createdAt: string;
  updatedAt: string;
}

function parseFrontmatterJson(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function extractSearchMetadata(frontmatterJson: string): {
  tags: string[];
  metadataText: string;
} {
  const fm = parseFrontmatterJson(frontmatterJson);
  const tags = extractTagsFromFrontmatter(fm);
  const metaParts: string[] = [];

  for (const [key, value] of Object.entries(fm)) {
    if (key === 'tags' || key === 'tag') continue;
    if (typeof value === 'string' && value.trim()) {
      metaParts.push(`${key} ${value.trim()}`);
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      metaParts.push(`${key} ${String(value)}`);
    } else if (Array.isArray(value)) {
      const joined = value
        .filter((v): v is string | number => typeof v === 'string' || typeof v === 'number')
        .map(String)
        .join(' ');
      if (joined) metaParts.push(`${key} ${joined}`);
    }
  }

  return { tags, metadataText: metaParts.join(' ') };
}

function buildFtsBodyText(bodyMarkdown: string, blockTexts: readonly string[]): string {
  const cleanedMd = bodyMarkdown.trim();
  if (cleanedMd) {
    return cleanedMd;
  }
  return blockTexts.filter(Boolean).join('\n');
}

function highlightMatchesInText(text: string, lowerTerms: readonly string[]): string {
  const uniqueTerms = [...new Set(lowerTerms.filter((t) => t.length > 0))].sort(
    (a, b) => b.length - a.length,
  );
  if (uniqueTerms.length === 0 || !text) return text;
  const escaped = uniqueTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  return text.replace(regex, '<<KM>>$1<</KM>>');
}

function buildContextualSnippet(
  bodyText: string,
  filePath: string,
  tags: readonly string[],
  lowerTerms: readonly string[],
): string {
  const compactBody = bodyText.replace(/\s+/g, ' ').trim();
  if (compactBody) {
    const lowerBody = compactBody.toLowerCase();
    let firstIdx = -1;
    for (const term of lowerTerms) {
      const idx = lowerBody.indexOf(term);
      if (idx !== -1 && (firstIdx === -1 || idx < firstIdx)) {
        firstIdx = idx;
      }
    }
    if (firstIdx !== -1) {
      const start = Math.max(0, firstIdx - 48);
      const end = Math.min(compactBody.length, firstIdx + 120);
      const prefix = start > 0 ? '...' : '';
      const suffix = end < compactBody.length ? '...' : '';
      return `${prefix}${highlightMatchesInText(compactBody.slice(start, end), lowerTerms)}${suffix}`;
    }
  }

  const tagLine = tags.map((t) => `#${t}`).join(' ');
  const combinedMeta = [filePath, tagLine].filter(Boolean).join(' · ');
  if (combinedMeta) {
    return highlightMatchesInText(combinedMeta, lowerTerms);
  }
  return '';
}

function computeMatchedSources(
  row: {
    title: string;
    filePath: string;
    workspaceName: string;
    tags: readonly string[];
    metadataText: string;
    bodyText: string;
  },
  lowerTerms: readonly string[],
): SearchMatchSource[] {
  const matched = new Set<SearchMatchSource>();
  const fileName = path.posix.basename(row.filePath).toLowerCase();
  const folder = path.posix.dirname(row.filePath).toLowerCase();
  const titleLower = row.title.toLowerCase();
  const wsLower = row.workspaceName.toLowerCase();
  const tagsLower = `${row.tags.join(' ')} ${row.metadataText}`.toLowerCase();
  const bodyLower = row.bodyText.toLowerCase();

  for (const term of lowerTerms) {
    if (titleLower.includes(term)) matched.add('title');
    if (fileName.includes(term)) matched.add('filename');
    if (folder !== '.' && folder.includes(term)) matched.add('folder');
    if (wsLower.includes(term)) matched.add('workspace');
    if (tagsLower.includes(term)) matched.add('tags');
    if (bodyLower.includes(term)) matched.add('content');
  }

  return [...matched];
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
    tags: extractTagsFromFrontmatter(parseFrontmatterJson(row.frontmatter_json)),
  };
}

function parsePlainObjectJson(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function escapeSqlLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function mapSqlBlockToRecord(row: SqlBlockRow): BlockRecord {
  const content = parsePlainObjectJson(row.content_json);
  const props = parsePlainObjectJson(row.props_json);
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

  private addWarning(message: string): void {
    if (!this.warnings.includes(message)) {
      this.warnings.push(message);
      if (this.warnings.length > 100) {
        this.warnings.shift();
      }
    }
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
        this.addWarning('Recovered corrupted .kreotion/config.json safely.');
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
    this.warnings = [];

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const wsDir = path.join(workspacesDir, entry.name);
      const wsJsonPath = path.join(wsDir, 'workspace.json');
      if (!(await pathExists(wsJsonPath))) {
        continue;
      }

      let parsedRaw: unknown;
      try {
        parsedRaw = JSON.parse(await fs.readFile(wsJsonPath, 'utf-8'));
      } catch {
        this.addWarning(
          `Skipped unreadable workspace metadata in Workspaces/${entry.name}/workspace.json`,
        );
        continue;
      }

      if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
        this.addWarning(
          `Skipped invalid workspace metadata in Workspaces/${entry.name}/workspace.json`,
        );
        continue;
      }
      const parsedWs = parsedRaw as Partial<WorkspaceMetadataJson>;

      if (
        typeof parsedWs.id !== 'string' ||
        !UUID_V4_REGEX.test(parsedWs.id) ||
        typeof parsedWs.name !== 'string' ||
        !parsedWs.name.trim()
      ) {
        this.addWarning(
          `Skipped invalid workspace metadata in Workspaces/${entry.name}/workspace.json`,
        );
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

    await this.hydrateRecentPagesFromMetadata();
    await this.hydrateAllWorkspaceTasksFromDisk();

    if (this.sqlite.needsFtsRebuild) {
      await this.rebuildSearchIndexOnly();
      this.sqlite.needsFtsRebuild = false;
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
    const usedPageIds = new Set<string>();
    const now = new Date().toISOString();

    for (const absPath of diskFiles) {
      const relPath = toPosixPath(path.relative(wsDir, absPath));
      const rawContent = await fs.readFile(absPath, 'utf-8');
      const contentHash = sha256Hex(rawContent);
      const parsed = parseYamlFrontmatter(rawContent);
      if (parsed.error) {
        this.addWarning(`Malformed YAML frontmatter in ${relPath}: ${parsed.error}`);
      }

      const fm = parsed.data;
      const existingRow = existingByPath.get(relPath);
      const fmId = typeof fm['id'] === 'string' && UUID_V4_REGEX.test(fm['id']) ? fm['id'] : null;
      let pageId = fmId ?? existingRow?.id ?? deterministicUuid(`${workspaceId}:${relPath}`);
      if (usedPageIds.has(pageId)) {
        pageId = deterministicUuid(`${workspaceId}:dup:${relPath}`);
      }
      usedPageIds.add(pageId);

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
    const pageById = new Map(parsedPages.map((p) => [p.id, p]));

    // Topologically order parents before children (breaking cycles safely) so FK `parent_id REFERENCES pages(id)` holds regardless of folder depth
    const orderedPages: ParsedDiskPage[] = [];
    const visitedTopo = new Set<string>();
    const visitingTopo = new Set<string>();

    const resolveEffectiveParentId = (page: ParsedDiskPage): string | null => {
      if (
        page.rawParentId &&
        validPageIds.has(page.rawParentId) &&
        page.rawParentId !== page.id
      ) {
        return page.rawParentId;
      }
      const parentFolder = path.posix.dirname(page.relPath);
      if (parentFolder !== 'Pages') {
        const candidateId = pathToPageId.get(`${parentFolder}.md`);
        if (candidateId && candidateId !== page.id) {
          return candidateId;
        }
      }
      return null;
    };

    const visitTopo = (page: ParsedDiskPage): void => {
      if (visitedTopo.has(page.id) || visitingTopo.has(page.id)) return;
      visitingTopo.add(page.id);
      const pId = resolveEffectiveParentId(page);
      if (pId) {
        const parentPage = pageById.get(pId);
        if (parentPage && !visitingTopo.has(parentPage.id)) {
          visitTopo(parentPage);
        }
      }
      visitingTopo.delete(page.id);
      visitedTopo.add(page.id);
      orderedPages.push(page);
    };

    const depthSorted = [...parsedPages].sort(
      (a, b) => a.relPath.split('/').length - b.relPath.split('/').length,
    );
    for (const p of depthSorted) {
      visitTopo(p);
    }

    const wsRow = this.getWorkspaceRowOrThrow(workspaceId);
    const removedRowIds: string[] = [];

    this.sqlite.runTransaction(() => {
      // Remove deleted rows and stage relocated file paths before updating so UNIQUE(workspace_id, file_path) handles path swaps safely
      for (const row of existingRows) {
        if (!validPageIds.has(row.id)) {
          this.sqlite.removePageTags(row.id);
          this.sqlite.db.prepare('DELETE FROM pages WHERE id = ?').run(row.id);
          this.sqlite.removePageFts(row.id);
          existingById.delete(row.id);
          removedRowIds.push(row.id);
        }
      }

      for (const page of orderedPages) {
        const existingRow = existingById.get(page.id);
        if (existingRow && existingRow.file_path !== page.relPath) {
          this.sqlite.db
            .prepare('UPDATE pages SET file_path = ? WHERE id = ?')
            .run(`__pending__/${page.id}.md`, page.id);
        }
      }

      const ancestorVisited = new Set<string>();
      for (const page of orderedPages) {
        let resolvedParentId = resolveEffectiveParentId(page);
        if (resolvedParentId) {
          ancestorVisited.clear();
          ancestorVisited.add(page.id);
          let cur: string | null = resolvedParentId;
          while (cur) {
            if (ancestorVisited.has(cur)) {
              resolvedParentId = null;
              break;
            }
            ancestorVisited.add(cur);
            const curPage = pageById.get(cur);
            cur = curPage ? resolveEffectiveParentId(curPage) : null;
          }
        }

        // Remove stale conflicting row with same file_path under old ID if frontmatter ID changed
        const oldPathRow = this.sqlite.db
          .prepare('SELECT id FROM pages WHERE workspace_id = ? AND file_path = ?')
          .get(workspaceId, page.relPath) as { id: string } | undefined;
        if (oldPathRow && oldPathRow.id !== page.id) {
          this.sqlite.removePageTags(oldPathRow.id);
          this.sqlite.db.prepare('DELETE FROM pages WHERE id = ?').run(oldPathRow.id);
          this.sqlite.removePageFts(oldPathRow.id);
          existingById.delete(oldPathRow.id);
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

        this.sqlite.syncPageTags(
          page.id,
          workspaceId,
          extractTagsFromFrontmatter(page.extraFrontmatter),
        );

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

          const bodyText = buildFtsBodyText(
            page.body,
            blocks.map((b) => b.plainText),
          );
          const { tags: fmTags, metadataText } = extractSearchMetadata(
            JSON.stringify(page.extraFrontmatter),
          );
          if (!page.isDeleted) {
            this.sqlite.syncPageFts({
              pageId: page.id,
              workspaceId,
              workspaceName: wsRow.name,
              title: page.title,
              filePath: page.relPath,
              tags: fmTags,
              metadataText,
              bodyText,
            });
          } else {
            this.sqlite.removePageFts(page.id);
            this.sqlite.removePageTags(page.id);
          }
        } else if (!page.isDeleted) {
          const hasFts = this.sqlite.db
            .prepare('SELECT 1 FROM pages_fts WHERE page_id = ? LIMIT 1')
            .get(page.id);
          if (!hasFts) {
            const { tags: fmTags, metadataText } = extractSearchMetadata(
              JSON.stringify(page.extraFrontmatter),
            );
            this.sqlite.syncPageFts({
              pageId: page.id,
              workspaceId,
              workspaceName: wsRow.name,
              title: page.title,
              filePath: page.relPath,
              tags: fmTags,
              metadataText,
              bodyText: page.body.trim(),
            });
          }
        }
      }
    });

    for (const removedId of removedRowIds) {
      await fs.rm(safeResolveInside(wsDir, 'Attachments', removedId), {
        recursive: true,
        force: true,
      });
    }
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

  private async readWorkspaceTagCatalog(row: SqlWorkspaceRow): Promise<string[]> {
    const wsMetaPath = path.join(this.getWorkspacesDir(), row.folder_name, 'workspace.json');
    try {
      const raw = JSON.parse(await fs.readFile(wsMetaPath, 'utf-8')) as Partial<WorkspaceMetadataJson>;
      return Array.isArray(raw.tagCatalog) ? normalizeTagList(raw.tagCatalog) : [];
    } catch {
      return [];
    }
  }

  private async persistWorkspaceMetadataFiles(
    row: SqlWorkspaceRow,
    explicitTagCatalog?: readonly string[],
  ): Promise<void> {
    const tagCatalog =
      explicitTagCatalog !== undefined
        ? normalizeTagList(explicitTagCatalog)
        : await this.readWorkspaceTagCatalog(row);
    const metadata: WorkspaceMetadataJson = {
      id: row.id,
      name: row.name,
      description: row.description,
      slug: row.slug,
      icon: row.icon,
      ...(tagCatalog.length > 0 ? { tagCatalog } : {}),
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
        const oldDir = path.join(this.getWorkspacesDir(), existing.folder_name);
        if (candidateFolder.toLowerCase() === existing.folder_name.toLowerCase()) {
          const newDir = path.join(this.getWorkspacesDir(), candidateFolder);
          if (await pathExists(oldDir)) {
            const tempDir = path.join(this.getWorkspacesDir(), `.rename-${randomUUID()}`);
            await fs.rename(oldDir, tempDir);
            await fs.rename(tempDir, newDir);
          }
          nextFolderName = candidateFolder;
        } else {
          const allocated = await allocateUniqueEntryName(
            this.getWorkspacesDir(),
            candidateFolder,
            '',
          );
          const newDir = path.join(this.getWorkspacesDir(), allocated);
          if (await pathExists(oldDir)) {
            await fs.rename(oldDir, newDir);
          }
          nextFolderName = allocated;
        }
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

    if (updated.name !== existing.name) {
      const wsPages = this.sqlite.db
        .prepare('SELECT * FROM pages WHERE workspace_id = ? AND is_deleted = 0')
        .all(workspaceId) as unknown as SqlPageRow[];
      for (const p of wsPages) {
        const ftsBodyRow = this.sqlite.db
          .prepare('SELECT body_text FROM pages_fts WHERE page_id = ?')
          .get(p.id) as { body_text?: string } | undefined;
        const { tags: pTags, metadataText } = extractSearchMetadata(p.frontmatter_json);
        this.sqlite.syncPageFts({
          pageId: p.id,
          workspaceId,
          workspaceName: updated.name,
          title: p.title,
          filePath: p.file_path,
          tags: pTags,
          metadataText,
          bodyText: ftsBodyRow?.body_text ?? '',
        });
      }
    }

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

  listPages(workspaceId: string, filterTags?: readonly string[]): PageNode[] {
    this.getWorkspaceRowOrThrow(workspaceId);
    const normalizedFilters = filterTags ? normalizeTagList(filterTags) : [];
    const rows = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE workspace_id = ? ORDER BY order_key ASC')
      .all(workspaceId) as unknown as SqlPageRow[];

    const nodes = rows.map(mapSqlPageToNode);
    if (normalizedFilters.length === 0) {
      return nodes;
    }

    const matchingPageIds = new Set(
      (
        this.sqlite.db
          .prepare(
            `SELECT page_id
             FROM page_tags
             WHERE workspace_id = ?
               AND tag IN (${normalizedFilters.map(() => '?').join(', ')})
             GROUP BY page_id
             HAVING COUNT(DISTINCT tag) = ?`,
          )
          .all(workspaceId, ...normalizedFilters, normalizedFilters.length) as unknown as Array<{
          page_id: string;
        }>
      ).map((r) => r.page_id),
    );

    return nodes.filter((node) => matchingPageIds.has(node.id));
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
      this.sqlite.syncPageFts({
        pageId: pageRow.id,
        workspaceId,
        workspaceName: ws.name,
        title: pageRow.title,
        filePath: pageRow.file_path,
        tags: [],
        bodyText: '',
      });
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

    const baseCandidateFile = `${sanitizeFsName(targetTitle, 'untitled')}.md`;
    const isCaseOnlySameDirRename =
      nextParentDirAbs === path.dirname(oldAbsFile) &&
      baseCandidateFile.toLowerCase() === path.basename(oldAbsFile).toLowerCase() &&
      baseCandidateFile !== path.basename(oldAbsFile);

    const newFileName = isCaseOnlySameDirRename
      ? baseCandidateFile
      : await allocateUniqueEntryName(nextParentDirAbs, targetTitle, '.md');
    const newAbsFile = path.join(nextParentDirAbs, newFileName);
    const newRelFile = toPosixPath(path.relative(wsDir, newAbsFile));
    const newSubDirRel = newRelFile.replace(/\.md$/i, '');
    const newSubDirAbs = safeResolveInside(wsDir, newSubDirRel);

    if (await pathExists(oldAbsFile)) {
      if (isCaseOnlySameDirRename) {
        const tempFile = path.join(nextParentDirAbs, `.rename-${randomUUID()}.md`);
        await fs.rename(oldAbsFile, tempFile);
        await fs.rename(tempFile, newAbsFile);
      } else {
        await fs.rename(oldAbsFile, newAbsFile);
      }
    }

    const updates: Array<{ id: string; filePath: string }> = [
      { id: page.id, filePath: newRelFile },
    ];

    if (await pathExists(oldSubDirAbs)) {
      if (isCaseOnlySameDirRename) {
        const tempSubDir = path.join(nextParentDirAbs, `.rename-${randomUUID()}`);
        await fs.rename(oldSubDirAbs, tempSubDir);
        await fs.rename(tempSubDir, newSubDirAbs);
      } else {
        await fs.rename(oldSubDirAbs, newSubDirAbs);
      }
      const descendants = this.sqlite.db
        .prepare(
          "SELECT id, file_path FROM pages WHERE workspace_id = ? AND file_path LIKE ? ESCAPE '\\'",
        )
        .all(
          page.workspace_id,
          `${escapeSqlLikePattern(oldSubDirRel)}/%`,
        ) as unknown as Array<{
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

    // Walk candidate parent's ancestor chain to reject circular moves before modifying disk/DB
    if (nextParentId !== null) {
      const visitedAncestors = new Set<string>([pageId]);
      let ancestorCursor: string | null = nextParentId;
      while (ancestorCursor) {
        if (visitedAncestors.has(ancestorCursor)) {
          throw new VaultValidationError(
            'Cannot move a page inside one of its own descendants',
          );
        }
        visitedAncestors.add(ancestorCursor);
        const ancestorRow = this.getPageRowOrThrow(ancestorCursor);
        ancestorCursor = ancestorRow.parent_id;
      }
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

    const nextFrontmatter =
      input.tags !== undefined
        ? setTagsInFrontmatter(parseFrontmatterJson(existing.frontmatter_json), input.tags)
        : parseFrontmatterJson(existing.frontmatter_json);
    const nextFrontmatterJson = JSON.stringify(nextFrontmatter);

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
      frontmatter_json: nextFrontmatterJson,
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
             frontmatter_json = ?,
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
          updated.frontmatter_json,
          updated.updated_at,
          pageId,
        );

      this.sqlite.syncPageTags(
        pageId,
        updated.workspace_id,
        extractTagsFromFrontmatter(nextFrontmatter),
      );

      for (const pathUpdate of pathUpdates) {
        if (pathUpdate.id !== pageId) {
          this.sqlite.db
            .prepare('UPDATE pages SET file_path = ? WHERE id = ?')
            .run(pathUpdate.filePath, pathUpdate.id);
          const childRow = this.getPageRowOrThrow(pathUpdate.id);
          const childFtsRow = this.sqlite.db
            .prepare('SELECT body_text FROM pages_fts WHERE page_id = ?')
            .get(childRow.id) as { body_text?: string } | undefined;
          const childMeta = extractSearchMetadata(childRow.frontmatter_json);
          this.sqlite.syncPageFts({
            pageId: childRow.id,
            workspaceId: childRow.workspace_id,
            workspaceName: ws.name,
            title: childRow.title,
            filePath: pathUpdate.filePath,
            tags: childMeta.tags,
            metadataText: childMeta.metadataText,
            bodyText: childFtsRow?.body_text ?? '',
          });
        }
      }

      const blockTexts = this.sqlite.db
        .prepare('SELECT plain_text FROM blocks WHERE page_id = ? AND is_deleted = 0 ORDER BY order_key')
        .all(pageId) as unknown as Array<{ plain_text: string }>;
      const pageMeta = extractSearchMetadata(updated.frontmatter_json);
      if (updated.is_deleted === 1) {
        this.sqlite.removePageFts(pageId);
        this.sqlite.removePageTags(pageId);
      } else {
        this.sqlite.syncPageFts({
          pageId,
          workspaceId: updated.workspace_id,
          workspaceName: ws.name,
          title: updated.title,
          filePath: updated.file_path,
          tags: pageMeta.tags,
          metadataText: pageMeta.metadataText,
          bodyText: buildFtsBodyText(
            bodyMarkdown,
            blockTexts.map((b) => b.plain_text),
          ),
        });
      }
    });

    await this.writePageMarkdownFile(ws.folder_name, updated, bodyMarkdown);
    return mapSqlPageToNode(updated);
  }

  async duplicatePage(pageId: string): Promise<PageNode> {
    const source = this.getPageRowOrThrow(pageId);
    const sourceTags = extractTagsFromFrontmatter(parseFrontmatterJson(source.frontmatter_json));
    const maxPrefixLen = 240 - ' (Copy)'.length;
    const baseTitle =
      source.title.length > maxPrefixLen
        ? source.title.slice(0, maxPrefixLen).trimEnd()
        : source.title;
    const created = await this.createPage(source.workspace_id, {
      title: `${baseTitle} (Copy)`,
      parentId: source.parent_id,
      visibility: source.visibility,
      kind: source.kind,
      icon: source.icon,
    });
    if (sourceTags.length > 0) {
      await this.updatePage(created.id, { tags: sourceTags });
    }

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
      .prepare(
        "SELECT id FROM pages WHERE workspace_id = ? AND file_path LIKE ? ESCAPE '\\'",
      )
      .all(
        existing.workspace_id,
        `${escapeSqlLikePattern(subDirRel)}/%`,
      ) as unknown as Array<{ id: string }>;

    this.sqlite.runTransaction(() => {
      this.sqlite.removePageFts(pageId);
      this.sqlite.removePageTags(pageId);
      for (const child of descendantIds) {
        this.sqlite.removePageFts(child.id);
        this.sqlite.removePageTags(child.id);
      }
      this.sqlite.db.prepare('DELETE FROM pages WHERE id = ?').run(pageId);
    });

    await fs.rm(absFile, { force: true });
    await fs.rm(subDirAbs, { recursive: true, force: true });
    await fs.rm(safeResolveInside(wsDir, 'Attachments', pageId), {
      recursive: true,
      force: true,
    });
    for (const child of descendantIds) {
      await fs.rm(safeResolveInside(wsDir, 'Attachments', child.id), {
        recursive: true,
        force: true,
      });
    }
    await this.syncRecentActivityMetadataFile();
    await this.persistWorkspaceTasksFiles(existing.workspace_id);
  }

  private async rebuildSearchIndexOnly(): Promise<SearchIndexRebuildResult> {
    const startMs = Date.now();
    const workspaces = this.sqlite.db
      .prepare('SELECT * FROM workspaces')
      .all() as unknown as SqlWorkspaceRow[];
    const wsMap = new Map(workspaces.map((w) => [w.id, w]));

    const activePages = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE is_deleted = 0')
      .all() as unknown as SqlPageRow[];

    const preparedEntries: Array<{
      pageId: string;
      workspaceId: string;
      workspaceName: string;
      title: string;
      filePath: string;
      tags: string[];
      metadataText: string;
      bodyText: string;
    }> = [];

    for (const page of activePages) {
      const ws = wsMap.get(page.workspace_id);
      if (!ws) continue;
      const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
      const absFile = safeResolveInside(wsDir, page.file_path);
      if (!(await pathExists(absFile))) continue;

      let bodyMarkdown = '';
      try {
        const parsed = parseYamlFrontmatter(await fs.readFile(absFile, 'utf-8'));
        bodyMarkdown = parsed.body;
      } catch {
        bodyMarkdown = '';
      }

      const blockTexts = (
        this.sqlite.db
          .prepare('SELECT plain_text FROM blocks WHERE page_id = ? AND is_deleted = 0 ORDER BY order_key')
          .all(page.id) as unknown as Array<{ plain_text: string }>
      ).map((b) => b.plain_text);

      const { tags, metadataText } = extractSearchMetadata(page.frontmatter_json);
      preparedEntries.push({
        pageId: page.id,
        workspaceId: page.workspace_id,
        workspaceName: ws.name,
        title: page.title,
        filePath: page.file_path,
        tags,
        metadataText,
        bodyText: buildFtsBodyText(bodyMarkdown, blockTexts),
      });
    }

    this.sqlite.runTransaction(() => {
      this.sqlite.recreateFtsTable();
      for (const entry of preparedEntries) {
        this.sqlite.syncPageFts(entry);
      }
    });

    return {
      indexedPages: preparedEntries.length,
      workspaceCount: workspaces.length,
      durationMs: Math.max(0, Date.now() - startMs),
    };
  }

  async rebuildSearchIndex(): Promise<SearchIndexRebuildResult> {
    await this.reconcileVault();
    const res = await this.rebuildSearchIndexOnly();
    this.sqlite.needsFtsRebuild = false;
    return res;
  }

  private querySearchIndex(options: {
    query: string;
    workspaceId?: string;
    limit?: number;
  }): Array<SearchResultPage & { wsFolderName: string; filePath: string }> {
    const maxLimit = Math.max(1, Math.min(50, Math.floor(options.limit ?? 30)));
    const trimmed = options.query.trim();

    if (!trimmed) {
      const sql = options.workspaceId
        ? `SELECT p.id AS pageId, p.workspace_id AS workspaceId, w.name AS workspaceName,
                  w.folder_name AS wsFolderName, p.title AS title, p.file_path AS filePath,
                  p.icon AS icon, p.frontmatter_json AS frontmatterJson,
                  '' AS snippet, p.visibility AS visibility, p.updated_at AS updatedAt
           FROM pages p
           JOIN workspaces w ON w.id = p.workspace_id
           WHERE p.workspace_id = ? AND p.is_deleted = 0
           ORDER BY p.updated_at DESC
           LIMIT ?`
        : `SELECT p.id AS pageId, p.workspace_id AS workspaceId, w.name AS workspaceName,
                  w.folder_name AS wsFolderName, p.title AS title, p.file_path AS filePath,
                  p.icon AS icon, p.frontmatter_json AS frontmatterJson,
                  '' AS snippet, p.visibility AS visibility, p.updated_at AS updatedAt
           FROM pages p
           JOIN workspaces w ON w.id = p.workspace_id
           WHERE p.is_deleted = 0
           ORDER BY p.updated_at DESC
           LIMIT ?`;
      const rows = (
        options.workspaceId
          ? this.sqlite.db.prepare(sql).all(options.workspaceId, maxLimit)
          : this.sqlite.db.prepare(sql).all(maxLimit)
      ) as unknown as Array<{
        pageId: string;
        workspaceId: string;
        workspaceName: string;
        wsFolderName: string;
        title: string;
        filePath: string;
        icon: string | null;
        frontmatterJson: string;
        snippet: string;
        visibility: SqlPageRow['visibility'];
        updatedAt: string;
      }>;

      return rows.map((r) => ({
        pageId: r.pageId,
        workspaceId: r.workspaceId,
        workspaceName: r.workspaceName,
        wsFolderName: r.wsFolderName,
        title: r.title,
        filePath: r.filePath,
        icon: r.icon,
        snippet: '',
        visibility: r.visibility,
        updatedAt: r.updatedAt,
        tags: extractTagsFromFrontmatter(parseFrontmatterJson(r.frontmatterJson)),
      }));
    }

    const terms = trimmed.split(/\s+/).filter(Boolean);
    const lowerTerms = terms.map((t) => t.toLowerCase());
    const ftsQuery = terms
      .map((term) => term.replace(/[^\p{L}\p{N}_-]+/gu, ''))
      .filter(Boolean)
      .map((term) => `"${term}"*`)
      .join(' ');

    interface RawSearchRow {
      pageId: string;
      workspaceId: string;
      workspaceName: string;
      wsFolderName: string;
      title: string;
      filePath: string;
      icon: string | null;
      frontmatterJson: string;
      rawSnippet: string;
      bodyText: string;
      visibility: SqlPageRow['visibility'];
      updatedAt: string;
    }

    const seenPageIds = new Set<string>();
    const results: Array<SearchResultPage & { wsFolderName: string; filePath: string }> = [];

    const appendRow = (row: RawSearchRow): void => {
      if (seenPageIds.has(row.pageId) || results.length >= maxLimit) return;
      seenPageIds.add(row.pageId);
      const { tags, metadataText } = extractSearchMetadata(row.frontmatterJson);
      const matchedIn = computeMatchedSources(
        {
          title: row.title,
          filePath: row.filePath,
          workspaceName: row.workspaceName,
          tags,
          metadataText,
          bodyText: row.bodyText,
        },
        lowerTerms,
      );
      const snippet =
        row.rawSnippet.trim() ||
        buildContextualSnippet(row.bodyText, row.filePath, tags, lowerTerms);

      results.push({
        pageId: row.pageId,
        workspaceId: row.workspaceId,
        workspaceName: row.workspaceName,
        wsFolderName: row.wsFolderName,
        title: row.title,
        filePath: row.filePath,
        icon: row.icon,
        snippet,
        visibility: row.visibility,
        updatedAt: row.updatedAt,
        tags,
        matchedIn,
      });
    };

    if (ftsQuery) {
      try {
        const wsFilter = options.workspaceId ? 'AND pages_fts.workspace_id = ?' : '';
        const params = options.workspaceId
          ? [options.workspaceId, ftsQuery, maxLimit]
          : [ftsQuery, maxLimit];
        const ftsRows = this.sqlite.db
          .prepare(
            `SELECT p.id AS pageId, p.workspace_id AS workspaceId, w.name AS workspaceName,
                    w.folder_name AS wsFolderName, p.title AS title, p.file_path AS filePath,
                    p.icon AS icon, p.frontmatter_json AS frontmatterJson,
                    snippet(pages_fts, 6, '<<KM>>', '<</KM>>', '...', 18) AS rawSnippet,
                    pages_fts.body_text AS bodyText,
                    p.visibility AS visibility, p.updated_at AS updatedAt
             FROM pages_fts
             JOIN pages p ON p.id = pages_fts.page_id
             JOIN workspaces w ON w.id = p.workspace_id
             WHERE p.is_deleted = 0
               ${wsFilter}
               AND pages_fts MATCH ?
             ORDER BY bm25(pages_fts, 0.0, 0.0, 10.0, 6.0, 3.0, 5.0, 1.0), p.updated_at DESC
             LIMIT ?`,
          )
          .all(...params) as unknown as RawSearchRow[];
        for (const r of ftsRows) {
          appendRow(r);
        }
      } catch {
        // Fallback to parameterized LIKE substring search below
      }
    }

    if (results.length < maxLimit && lowerTerms.length > 0) {
      const wsFilter = options.workspaceId ? 'AND p.workspace_id = ?' : '';
      const likeClauses = lowerTerms
        .map(
          () =>
            "LOWER(p.title || ' ' || p.file_path || ' ' || w.name || ' ' || COALESCE(f.tags_text, '') || ' ' || COALESCE(f.body_text, '')) LIKE ? ESCAPE '\\'",
        )
        .join(' AND ');
      const likeParams = lowerTerms.map((t) => `%${escapeSqlLikePattern(t)}%`);
      const params = options.workspaceId
        ? [options.workspaceId, ...likeParams, maxLimit]
        : [...likeParams, maxLimit];

      const fallbackRows = this.sqlite.db
        .prepare(
          `SELECT p.id AS pageId, p.workspace_id AS workspaceId, w.name AS workspaceName,
                  w.folder_name AS wsFolderName, p.title AS title, p.file_path AS filePath,
                  p.icon AS icon, p.frontmatter_json AS frontmatterJson,
                  '' AS rawSnippet,
                  COALESCE(f.body_text, '') AS bodyText,
                  p.visibility AS visibility, p.updated_at AS updatedAt
           FROM pages p
           JOIN workspaces w ON w.id = p.workspace_id
           LEFT JOIN pages_fts f ON f.page_id = p.id
           WHERE p.is_deleted = 0
             ${wsFilter}
             AND ${likeClauses}
           ORDER BY p.updated_at DESC
           LIMIT ?`,
        )
        .all(...params) as unknown as RawSearchRow[];

      for (const r of fallbackRows) {
        appendRow(r);
      }
    }

    return results;
  }

  searchPages(workspaceId: string, query: string): SearchResultPage[] {
    this.getWorkspaceRowOrThrow(workspaceId);
    return this.querySearchIndex({ query, workspaceId, limit: 25 }).map(
      ({ wsFolderName: _wsFolderName, ...rest }) => rest,
    );
  }

  async searchPagesGlobal(options: {
    query: string;
    workspaceId?: string;
    limit?: number;
  }): Promise<SearchResultPage[]> {
    if (options.workspaceId) {
      this.getWorkspaceRowOrThrow(options.workspaceId);
    }

    const candidates = this.querySearchIndex(options);
    const verified: SearchResultPage[] = [];
    const staleIds: string[] = [];

    for (const item of candidates) {
      let existsOnDisk = false;
      try {
        const abs = safeResolveInside(
          path.join(this.getWorkspacesDir(), item.wsFolderName),
          item.filePath,
        );
        existsOnDisk = await pathExists(abs);
      } catch {
        existsOnDisk = false;
      }

      if (!existsOnDisk) {
        staleIds.push(item.pageId);
        continue;
      }

      const { wsFolderName: _wsFolderName, ...publicItem } = item;
      verified.push(publicItem);
    }

    if (staleIds.length > 0) {
      this.sqlite.runTransaction(() => {
        for (const id of staleIds) {
          this.sqlite.removePageFts(id);
          this.sqlite.removePageTags(id);
        }
      });
    }

    return verified;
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

    const ftsBody = buildFtsBodyText(
      bodyMarkdown,
      activeBlocks.map((b) => b.plainText),
    );
    const { tags: pageTags, metadataText } = extractSearchMetadata(
      refreshedPage.frontmatter_json,
    );
    this.sqlite.syncPageFts({
      pageId,
      workspaceId: refreshedPage.workspace_id,
      workspaceName: ws.name,
      title: refreshedPage.title,
      filePath: refreshedPage.file_path,
      tags: pageTags,
      metadataText,
      bodyText: ftsBody,
    });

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
    const attachmentsDir = path.join(wsDir, 'Attachments');
    const cleanRel = relativePath.replace(/^\/+/, '').replace(/\\/g, '/');
    const subPath = cleanRel.startsWith('Attachments/')
      ? cleanRel.slice('Attachments/'.length)
      : cleanRel;
    if (!subPath) {
      throw new VaultValidationError('Invalid attachment path');
    }
    const absFile = safeResolveInside(attachmentsDir, subPath);
    const normalizedDbRel = `Attachments/${toPosixPath(path.relative(attachmentsDir, absFile))}`;

    if (!(await pathExists(absFile))) {
      throw new VaultNotFoundError('Attachment not found on disk');
    }

    const row = this.sqlite.db
      .prepare(
        'SELECT mime_type, file_name FROM attachments WHERE workspace_id = ? AND relative_path = ?',
      )
      .get(workspaceId, normalizedDbRel) as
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
      const rawCustomFm = extractCustomFrontmatter(parsed.data);
      const customFm = setTagsInFrontmatter(
        rawCustomFm,
        extractTagsFromFrontmatter(rawCustomFm),
      );
      const now = new Date().toISOString();
      const parsedBlocks = parseMarkdownToBlocks(rewrittenBody);

      this.sqlite.db
        .prepare('UPDATE pages SET frontmatter_json = ? WHERE id = ?')
        .run(JSON.stringify(customFm), createdPage.id);
      this.sqlite.syncPageTags(
        createdPage.id,
        workspace.id,
        extractTagsFromFrontmatter(customFm),
      );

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
        const refreshed = this.getPageRowOrThrow(createdPage.id);
        await this.writePageMarkdownFile(wsRow.folder_name, refreshed, rewrittenBody);
        const { tags: importedTags, metadataText } = extractSearchMetadata(
          refreshed.frontmatter_json,
        );
        this.sqlite.syncPageFts({
          pageId: createdPage.id,
          workspaceId: workspace.id,
          workspaceName: wsRow.name,
          title: titleFromFm,
          filePath: refreshed.file_path,
          tags: importedTags,
          metadataText,
          bodyText: rewrittenBody.trim(),
        });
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

  // =========================================================================
  // TAG MANAGEMENT (YAML FRONTMATTER + DERIVED SQLITE INDEX)
  // =========================================================================

  async listWorkspaceTags(workspaceId: string): Promise<WorkspaceTagSummary[]> {
    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const rows = this.sqlite.db
      .prepare(
        `SELECT pt.tag AS tag, COUNT(DISTINCT pt.page_id) AS pageCount
         FROM page_tags pt
         JOIN pages p ON p.id = pt.page_id
         WHERE pt.workspace_id = ? AND p.is_deleted = 0
         GROUP BY pt.tag`,
      )
      .all(workspaceId) as unknown as Array<{ tag: string; pageCount: number }>;

    const counts = new Map<string, number>();
    for (const row of rows) {
      counts.set(row.tag, row.pageCount);
    }

    const catalog = await this.readWorkspaceTagCatalog(ws);
    for (const catalogTag of catalog) {
      if (!counts.has(catalogTag)) {
        counts.set(catalogTag, 0);
      }
    }

    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([tag, pageCount]) => ({ tag, pageCount }));
  }

  async createWorkspaceTag(
    workspaceId: string,
    rawInput: { tag: string },
  ): Promise<WorkspaceTagSummary[]> {
    const parsed = CreateWorkspaceTagRequestSchema.parse(rawInput);
    const normalized = normalizeTagName(parsed.tag);
    if (!normalized) {
      throw new VaultValidationError('Tag name cannot be blank or contain only # symbols');
    }

    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const existingCatalog = await this.readWorkspaceTagCatalog(ws);
    if (!existingCatalog.includes(normalized)) {
      await this.persistWorkspaceMetadataFiles(ws, [...existingCatalog, normalized]);
    }
    return this.listWorkspaceTags(workspaceId);
  }

  async renameWorkspaceTag(
    workspaceId: string,
    rawInput: { oldTag: string; newTag: string },
  ): Promise<WorkspaceTagSummary[]> {
    const parsed = RenameWorkspaceTagRequestSchema.parse(rawInput);
    const oldTag = normalizeTagName(parsed.oldTag);
    const newTag = normalizeTagName(parsed.newTag);
    if (!oldTag || !newTag) {
      throw new VaultValidationError('Both source and target tag names must be valid');
    }

    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    if (oldTag === newTag) {
      return this.listWorkspaceTags(workspaceId);
    }

    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const pageRows = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE workspace_id = ?')
      .all(workspaceId) as unknown as SqlPageRow[];

    const now = new Date().toISOString();
    const touched: Array<{ updatedRow: SqlPageRow; bodyMarkdown: string; nextTags: string[] }> = [];

    for (const row of pageRows) {
      const fm = parseFrontmatterJson(row.frontmatter_json);
      const currentTags = extractTagsFromFrontmatter(fm);
      if (!currentTags.includes(oldTag)) {
        continue;
      }

      const nextTags = normalizeTagList(currentTags.map((t) => (t === oldTag ? newTag : t)));
      const nextFm = setTagsInFrontmatter(fm, nextTags);
      const updatedRow: SqlPageRow = {
        ...row,
        frontmatter_json: JSON.stringify(nextFm),
        updated_at: now,
      };

      const absFile = safeResolveInside(wsDir, row.file_path);
      let bodyMarkdown = '';
      if (await pathExists(absFile)) {
        bodyMarkdown = parseYamlFrontmatter(await fs.readFile(absFile, 'utf-8')).body;
      }
      touched.push({ updatedRow, bodyMarkdown, nextTags });
    }

    if (touched.length > 0) {
      this.sqlite.runTransaction(() => {
        const updateStmt = this.sqlite.db.prepare(
          'UPDATE pages SET frontmatter_json = ?, updated_at = ? WHERE id = ?',
        );
        for (const item of touched) {
          updateStmt.run(item.updatedRow.frontmatter_json, now, item.updatedRow.id);
          this.sqlite.syncPageTags(item.updatedRow.id, workspaceId, item.nextTags);
        }
      });

      for (const item of touched) {
        await this.writePageMarkdownFile(ws.folder_name, item.updatedRow, item.bodyMarkdown);
        const meta = extractSearchMetadata(item.updatedRow.frontmatter_json);
        this.sqlite.syncPageFts({
          pageId: item.updatedRow.id,
          workspaceId,
          workspaceName: ws.name,
          title: item.updatedRow.title,
          filePath: item.updatedRow.file_path,
          tags: item.nextTags,
          metadataText: meta.metadataText,
          bodyText: item.bodyMarkdown.trim(),
        });
      }
    }

    const catalog = await this.readWorkspaceTagCatalog(ws);
    if (catalog.includes(oldTag)) {
      const nextCatalog = normalizeTagList(catalog.map((t) => (t === oldTag ? newTag : t)));
      await this.persistWorkspaceMetadataFiles(ws, nextCatalog);
    }

    return this.listWorkspaceTags(workspaceId);
  }

  async deleteWorkspaceTag(
    workspaceId: string,
    rawTag: string,
  ): Promise<WorkspaceTagSummary[]> {
    const parsed = DeleteWorkspaceTagRequestSchema.parse({ tag: rawTag });
    const targetTag = normalizeTagName(parsed.tag);
    if (!targetTag) {
      throw new VaultValidationError('Tag name must be valid');
    }

    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const pageRows = this.sqlite.db
      .prepare('SELECT * FROM pages WHERE workspace_id = ?')
      .all(workspaceId) as unknown as SqlPageRow[];

    const now = new Date().toISOString();
    const touched: Array<{ updatedRow: SqlPageRow; bodyMarkdown: string; nextTags: string[] }> = [];

    for (const row of pageRows) {
      const fm = parseFrontmatterJson(row.frontmatter_json);
      const currentTags = extractTagsFromFrontmatter(fm);
      if (!currentTags.includes(targetTag)) {
        continue;
      }

      const nextTags = currentTags.filter((t) => t !== targetTag);
      const nextFm = setTagsInFrontmatter(fm, nextTags);
      const updatedRow: SqlPageRow = {
        ...row,
        frontmatter_json: JSON.stringify(nextFm),
        updated_at: now,
      };

      const absFile = safeResolveInside(wsDir, row.file_path);
      let bodyMarkdown = '';
      if (await pathExists(absFile)) {
        bodyMarkdown = parseYamlFrontmatter(await fs.readFile(absFile, 'utf-8')).body;
      }
      touched.push({ updatedRow, bodyMarkdown, nextTags });
    }

    if (touched.length > 0) {
      this.sqlite.runTransaction(() => {
        const updateStmt = this.sqlite.db.prepare(
          'UPDATE pages SET frontmatter_json = ?, updated_at = ? WHERE id = ?',
        );
        for (const item of touched) {
          updateStmt.run(item.updatedRow.frontmatter_json, now, item.updatedRow.id);
          this.sqlite.syncPageTags(item.updatedRow.id, workspaceId, item.nextTags);
        }
      });

      for (const item of touched) {
        await this.writePageMarkdownFile(ws.folder_name, item.updatedRow, item.bodyMarkdown);
        const meta = extractSearchMetadata(item.updatedRow.frontmatter_json);
        this.sqlite.syncPageFts({
          pageId: item.updatedRow.id,
          workspaceId,
          workspaceName: ws.name,
          title: item.updatedRow.title,
          filePath: item.updatedRow.file_path,
          tags: item.nextTags,
          metadataText: meta.metadataText,
          bodyText: item.bodyMarkdown.trim(),
        });
      }
    }

    const catalog = await this.readWorkspaceTagCatalog(ws);
    if (catalog.includes(targetTag)) {
      await this.persistWorkspaceMetadataFiles(
        ws,
        catalog.filter((t) => t !== targetTag),
      );
    }

    return this.listWorkspaceTags(workspaceId);
  }

  // =========================================================================
  // RECENT PAGES ACTIVITY TRACKING (SQLITE + METADATA BACKING)
  // =========================================================================

  private getRecentActivityFilePath(): string {
    return path.join(this.getMetadataDir(), 'recent-activity.json');
  }

  private async syncRecentActivityMetadataFile(): Promise<void> {
    const rows = this.sqlite.db
      .prepare(
        `SELECT rp.page_id AS pageId, rp.workspace_id AS workspaceId, rp.last_opened_at AS lastOpenedAt
         FROM recent_pages rp
         JOIN pages p ON p.id = rp.page_id
         WHERE p.is_deleted = 0
         ORDER BY rp.last_opened_at DESC
         LIMIT 100`,
      )
      .all() as unknown as Array<{
      pageId: string;
      workspaceId: string;
      lastOpenedAt: string;
    }>;

    await atomicWriteFile(
      this.getRecentActivityFilePath(),
      `${JSON.stringify(rows, null, 2)}\n`,
    );
  }

  private async hydrateRecentPagesFromMetadata(): Promise<void> {
    const filePath = this.getRecentActivityFilePath();
    if (!(await pathExists(filePath))) {
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(await fs.readFile(filePath, 'utf-8'));
    } catch {
      return;
    }

    if (!Array.isArray(parsed)) {
      return;
    }

    const insert = this.sqlite.db.prepare(
      `INSERT OR IGNORE INTO recent_pages (page_id, workspace_id, last_opened_at)
       VALUES (?, ?, ?)`,
    );

    this.sqlite.runTransaction(() => {
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const entry = item as {
          pageId?: unknown;
          workspaceId?: unknown;
          lastOpenedAt?: unknown;
        };
        if (
          typeof entry.pageId !== 'string' ||
          typeof entry.workspaceId !== 'string' ||
          typeof entry.lastOpenedAt !== 'string' ||
          !UUID_V4_REGEX.test(entry.pageId) ||
          !UUID_V4_REGEX.test(entry.workspaceId)
        ) {
          continue;
        }
        const pageExists = this.sqlite.db
          .prepare('SELECT id FROM pages WHERE id = ? AND workspace_id = ?')
          .get(entry.pageId, entry.workspaceId);
        if (pageExists) {
          insert.run(entry.pageId, entry.workspaceId, entry.lastOpenedAt);
        }
      }
    });
  }

  async recordPageOpen(pageId: string): Promise<RecentPageEntry> {
    const page = this.getPageRowOrThrow(pageId);
    if (page.is_deleted === 1) {
      throw new VaultNotFoundError('Page is in Trash and cannot be opened as active recent page');
    }

    const ws = this.getWorkspaceRowOrThrow(page.workspace_id);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const absFile = safeResolveInside(wsDir, page.file_path);
    if (!(await pathExists(absFile))) {
      throw new VaultNotFoundError('Page Markdown file not found on disk');
    }

    const now = new Date().toISOString();
    this.sqlite.db
      .prepare(
        `INSERT INTO recent_pages (page_id, workspace_id, last_opened_at)
         VALUES (?, ?, ?)
         ON CONFLICT(page_id) DO UPDATE SET
           workspace_id = excluded.workspace_id,
           last_opened_at = excluded.last_opened_at`,
      )
      .run(page.id, page.workspace_id, now);

    await this.syncRecentActivityMetadataFile();

    return {
      pageId: page.id,
      workspaceId: page.workspace_id,
      workspaceName: ws.name,
      title: page.title,
      icon: page.icon,
      kind: page.kind,
      visibility: page.visibility,
      isFavorite: page.is_favorite === 1,
      filePath: page.file_path,
      lastOpenedAt: now,
      lastEditedAt: page.updated_at,
      tags: extractTagsFromFrontmatter(parseFrontmatterJson(page.frontmatter_json)),
    };
  }

  async listRecentPages(workspaceId: string, limit = 25): Promise<RecentPageEntry[]> {
    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const wsDir = path.join(this.getWorkspacesDir(), ws.folder_name);
    const clampedLimit = Math.max(1, Math.min(50, Math.floor(limit)));

    const rows = this.sqlite.db
      .prepare(
        `SELECT
           rp.page_id AS pageId,
           rp.workspace_id AS workspaceId,
           w.name AS workspaceName,
           p.title AS title,
           p.icon AS icon,
           p.kind AS kind,
           p.visibility AS visibility,
           p.is_favorite AS isFavoriteInt,
           p.file_path AS filePath,
           p.frontmatter_json AS frontmatterJson,
           rp.last_opened_at AS lastOpenedAt,
           p.updated_at AS lastEditedAt
         FROM recent_pages rp
         JOIN pages p ON p.id = rp.page_id
         JOIN workspaces w ON w.id = rp.workspace_id
         WHERE rp.workspace_id = ?
           AND p.is_deleted = 0
         ORDER BY rp.last_opened_at DESC
         LIMIT ?`,
      )
      .all(workspaceId, clampedLimit) as unknown as Array<{
      pageId: string;
      workspaceId: string;
      workspaceName: string;
      title: string;
      icon: string | null;
      kind: SqlPageRow['kind'];
      visibility: SqlPageRow['visibility'];
      isFavoriteInt: number;
      filePath: string;
      frontmatterJson: string;
      lastOpenedAt: string;
      lastEditedAt: string;
    }>;

    const validEntries: RecentPageEntry[] = [];
    const staleIds: string[] = [];

    for (const row of rows) {
      let existsOnDisk = false;
      try {
        const absFile = safeResolveInside(wsDir, row.filePath);
        existsOnDisk = await pathExists(absFile);
      } catch {
        existsOnDisk = false;
      }

      if (!existsOnDisk) {
        staleIds.push(row.pageId);
        continue;
      }

      validEntries.push({
        pageId: row.pageId,
        workspaceId: row.workspaceId,
        workspaceName: row.workspaceName,
        title: row.title,
        icon: row.icon,
        kind: row.kind,
        visibility: row.visibility,
        isFavorite: row.isFavoriteInt === 1,
        filePath: row.filePath,
        lastOpenedAt: row.lastOpenedAt,
        lastEditedAt: row.lastEditedAt,
        tags: extractTagsFromFrontmatter(parseFrontmatterJson(row.frontmatterJson)),
      });
    }

    if (staleIds.length > 0) {
      const del = this.sqlite.db.prepare('DELETE FROM recent_pages WHERE page_id = ?');
      this.sqlite.runTransaction(() => {
        for (const id of staleIds) {
          del.run(id);
        }
      });
      await this.syncRecentActivityMetadataFile();
    }

    return validEntries;
  }

  async removeRecentPage(workspaceId: string, pageId: string): Promise<RecentPageEntry[]> {
    this.getWorkspaceRowOrThrow(workspaceId);
    this.sqlite.db
      .prepare('DELETE FROM recent_pages WHERE workspace_id = ? AND page_id = ?')
      .run(workspaceId, pageId);
    await this.syncRecentActivityMetadataFile();
    return this.listRecentPages(workspaceId);
  }

  async clearRecentPages(workspaceId: string): Promise<void> {
    this.getWorkspaceRowOrThrow(workspaceId);
    this.sqlite.db.prepare('DELETE FROM recent_pages WHERE workspace_id = ?').run(workspaceId);
    await this.syncRecentActivityMetadataFile();
  }

  // =========================================================================
  // WORKSPACE TASK MANAGER (DATABASES/TASKS.JSON + MARKDOWN TASKLIST INTEROP)
  // =========================================================================

  private getWorkspaceTasksJsonPath(wsFolderName: string): string {
    return path.join(this.getWorkspacesDir(), wsFolderName, 'Databases', 'tasks.json');
  }

  private getMarkdownTaskMetaJsonPath(wsFolderName: string): string {
    return path.join(
      this.getWorkspacesDir(),
      wsFolderName,
      'Databases',
      'markdown-task-meta.json',
    );
  }

  private async persistWorkspaceTasksFiles(workspaceId: string): Promise<void> {
    const ws = this.getWorkspaceRowOrThrow(workspaceId);
    const standaloneRows = this.sqlite.db
      .prepare(
        `SELECT id, workspace_id AS workspaceId, page_id AS pageId, title, description,
                completed, priority, due_date AS dueDate, created_at AS createdAt, updated_at AS updatedAt
         FROM workspace_tasks
         WHERE workspace_id = ?
         ORDER BY created_at ASC`,
      )
      .all(workspaceId) as unknown as Array<{
      id: string;
      workspaceId: string;
      pageId: string | null;
      title: string;
      description: string;
      completed: number;
      priority: 'low' | 'medium' | 'high';
      dueDate: string | null;
      createdAt: string;
      updatedAt: string;
    }>;

    const standalonePayload = standaloneRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspaceId,
      pageId: r.pageId,
      title: r.title,
      description: r.description,
      completed: r.completed === 1,
      priority: r.priority,
      dueDate: r.dueDate,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    const metaRows = this.sqlite.db
      .prepare(
        `SELECT task_key AS taskKey, page_id AS pageId, description, priority,
                due_date AS dueDate, created_at AS createdAt, updated_at AS updatedAt
         FROM markdown_task_meta
         WHERE workspace_id = ?`,
      )
      .all(workspaceId) as unknown as Array<{
      taskKey: string;
      pageId: string;
      description: string;
      priority: 'low' | 'medium' | 'high';
      dueDate: string | null;
      createdAt: string;
      updatedAt: string;
    }>;

    await atomicWriteFile(
      this.getWorkspaceTasksJsonPath(ws.folder_name),
      `${JSON.stringify(standalonePayload, null, 2)}\n`,
    );
    await atomicWriteFile(
      this.getMarkdownTaskMetaJsonPath(ws.folder_name),
      `${JSON.stringify(metaRows, null, 2)}\n`,
    );
  }

  private async hydrateAllWorkspaceTasksFromDisk(): Promise<void> {
    const workspaces = this.sqlite.db
      .prepare('SELECT id, folder_name FROM workspaces')
      .all() as unknown as Array<{ id: string; folder_name: string }>;

    for (const ws of workspaces) {
      const tasksPath = this.getWorkspaceTasksJsonPath(ws.folder_name);
      if (await pathExists(tasksPath)) {
        try {
          const parsed = JSON.parse(await fs.readFile(tasksPath, 'utf-8')) as unknown;
          if (Array.isArray(parsed)) {
            const insertTask = this.sqlite.db.prepare(
              `INSERT OR IGNORE INTO workspace_tasks (
                 id, workspace_id, page_id, title, description, completed, priority,
                 due_date, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            );
            this.sqlite.runTransaction(() => {
              for (const raw of parsed) {
                if (!raw || typeof raw !== 'object') continue;
                const item = raw as Record<string, unknown>;
                if (typeof item['id'] !== 'string' || typeof item['title'] !== 'string') {
                  continue;
                }
                const pageIdRaw =
                  typeof item['pageId'] === 'string' && UUID_V4_REGEX.test(item['pageId'])
                    ? item['pageId']
                    : null;
                const validPageId =
                  pageIdRaw &&
                  this.sqlite.db.prepare('SELECT id FROM pages WHERE id = ?').get(pageIdRaw)
                    ? pageIdRaw
                    : null;
                const prio =
                  item['priority'] === 'low' ||
                  item['priority'] === 'high' ||
                  item['priority'] === 'medium'
                    ? item['priority']
                    : 'medium';
                const now = new Date().toISOString();
                insertTask.run(
                  item['id'],
                  ws.id,
                  validPageId,
                  item['title'],
                  typeof item['description'] === 'string' ? item['description'] : '',
                  item['completed'] === true ? 1 : 0,
                  prio,
                  typeof item['dueDate'] === 'string' ? item['dueDate'] : null,
                  typeof item['createdAt'] === 'string' ? item['createdAt'] : now,
                  typeof item['updatedAt'] === 'string' ? item['updatedAt'] : now,
                );
              }
            });
          }
        } catch {
          // Ignore corrupted tasks.json gracefully
        }
      }

      const metaPath = this.getMarkdownTaskMetaJsonPath(ws.folder_name);
      if (await pathExists(metaPath)) {
        try {
          const parsedMeta = JSON.parse(await fs.readFile(metaPath, 'utf-8')) as unknown;
          if (Array.isArray(parsedMeta)) {
            const insertMeta = this.sqlite.db.prepare(
              `INSERT OR IGNORE INTO markdown_task_meta (
                 task_key, workspace_id, page_id, description, priority, due_date, created_at, updated_at
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            );
            this.sqlite.runTransaction(() => {
              for (const raw of parsedMeta) {
                if (!raw || typeof raw !== 'object') continue;
                const m = raw as Record<string, unknown>;
                if (typeof m['taskKey'] !== 'string' || typeof m['pageId'] !== 'string') {
                  continue;
                }
                if (!this.sqlite.db.prepare('SELECT id FROM pages WHERE id = ?').get(m['pageId'])) {
                  continue;
                }
                const prio =
                  m['priority'] === 'low' || m['priority'] === 'high' || m['priority'] === 'medium'
                    ? m['priority']
                    : 'medium';
                const now = new Date().toISOString();
                insertMeta.run(
                  m['taskKey'],
                  ws.id,
                  m['pageId'],
                  typeof m['description'] === 'string' ? m['description'] : '',
                  prio,
                  typeof m['dueDate'] === 'string' ? m['dueDate'] : null,
                  typeof m['createdAt'] === 'string' ? m['createdAt'] : now,
                  typeof m['updatedAt'] === 'string' ? m['updatedAt'] : now,
                );
              }
            });
          }
        } catch {
          // Ignore corrupted markdown-task-meta.json gracefully
        }
      }
    }
  }

  listWorkspaceTasks(workspaceId: string): WorkspaceTask[] {
    this.getWorkspaceRowOrThrow(workspaceId);

    const standaloneRows = this.sqlite.db
      .prepare(
        `SELECT t.id AS id, t.workspace_id AS workspaceId, t.page_id AS pageId,
                CASE WHEN p.id IS NOT NULL AND p.is_deleted = 0 THEN p.title ELSE NULL END AS pageTitle,
                CASE WHEN p.id IS NOT NULL AND p.is_deleted = 0 THEN t.page_id ELSE NULL END AS effectivePageId,
                t.title AS title, t.description AS description, t.completed AS completed,
                t.priority AS priority, t.due_date AS dueDate,
                t.created_at AS createdAt, t.updated_at AS updatedAt
         FROM workspace_tasks t
         LEFT JOIN pages p ON p.id = t.page_id
         WHERE t.workspace_id = ?`,
      )
      .all(workspaceId) as unknown as Array<{
      id: string;
      workspaceId: string;
      pageId: string | null;
      pageTitle: string | null;
      effectivePageId: string | null;
      title: string;
      description: string;
      completed: number;
      priority: 'low' | 'medium' | 'high';
      dueDate: string | null;
      createdAt: string;
      updatedAt: string;
    }>;

    const tasks: WorkspaceTask[] = standaloneRows.map((r) => ({
      id: r.id,
      workspaceId: r.workspaceId,
      source: 'standalone',
      title: r.title,
      description: r.description,
      completed: r.completed === 1,
      priority: r.priority,
      dueDate: r.dueDate,
      pageId: r.effectivePageId,
      pageTitle: r.pageTitle,
      blockId: null,
      itemPath: null,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));

    const metaRows = this.sqlite.db
      .prepare(
        `SELECT task_key AS taskKey, description, priority, due_date AS dueDate,
                created_at AS createdAt, updated_at AS updatedAt
         FROM markdown_task_meta
         WHERE workspace_id = ?`,
      )
      .all(workspaceId) as unknown as Array<{
      taskKey: string;
      description: string;
      priority: 'low' | 'medium' | 'high';
      dueDate: string | null;
      createdAt: string;
      updatedAt: string;
    }>;
    const metaByKey = new Map(metaRows.map((m) => [m.taskKey, m]));

    const mdBlockRows = this.sqlite.db
      .prepare(
        `SELECT b.id AS blockId, b.page_id AS pageId, b.content_json AS contentJson,
                b.created_at AS createdAt, b.updated_at AS updatedAt,
                p.title AS pageTitle
         FROM blocks b
         JOIN pages p ON p.id = b.page_id
         WHERE b.workspace_id = ?
           AND b.is_deleted = 0
           AND p.is_deleted = 0
           AND b.type = 'taskList'
         ORDER BY b.updated_at DESC, b.order_key ASC`,
      )
      .all(workspaceId) as unknown as Array<{
      blockId: string;
      pageId: string;
      contentJson: string;
      createdAt: string;
      updatedAt: string;
      pageTitle: string;
    }>;

    const readTextFromNode = (node: Record<string, unknown>): string => {
      if (typeof node['text'] === 'string') return node['text'];
      const content = node['content'];
      if (!Array.isArray(content)) return '';
      return content
        .filter((child): child is Record<string, unknown> => Boolean(child && typeof child === 'object'))
        .map((child) => {
          if (
            child['type'] === 'taskList' ||
            child['type'] === 'bulletList' ||
            child['type'] === 'orderedList'
          ) {
            return '';
          }
          return readTextFromNode(child);
        })
        .join('');
    };

    const collectMarkdownTasks = (
      listNode: Record<string, unknown>,
      prefixPath: number[],
      row: (typeof mdBlockRows)[number],
    ): void => {
      const children = listNode['content'];
      if (!Array.isArray(children)) return;

      children.forEach((rawItem, idx) => {
        if (!rawItem || typeof rawItem !== 'object') return;
        const item = rawItem as Record<string, unknown>;
        if (item['type'] === 'taskItem') {
          const itemPath = [...prefixPath, idx];
          const attrs = (item['attrs'] as Record<string, unknown> | undefined) ?? {};
          const completed = attrs['checked'] === true;
          const text = readTextFromNode(item).trim();
          const taskKey = `${row.blockId}:${itemPath.join('.')}`;
          const meta = metaByKey.get(taskKey);

          if (text) {
            tasks.push({
              id: taskKey,
              workspaceId,
              source: 'markdown',
              title: text,
              description: meta?.description ?? '',
              completed,
              priority: meta?.priority ?? 'medium',
              dueDate: meta?.dueDate ?? null,
              pageId: row.pageId,
              pageTitle: row.pageTitle,
              blockId: row.blockId,
              itemPath,
              createdAt: meta?.createdAt ?? row.createdAt,
              updatedAt: meta?.updatedAt ?? row.updatedAt,
            });
          }

          const nested = item['content'];
          if (Array.isArray(nested)) {
            nested.forEach((child, cIdx) => {
              if (child && typeof child === 'object') {
                const cObj = child as Record<string, unknown>;
                if (cObj['type'] === 'taskList') {
                  collectMarkdownTasks(cObj, [...itemPath, cIdx], row);
                }
              }
            });
          }
        }
      });
    };

    for (const row of mdBlockRows) {
      try {
        const parsed = JSON.parse(row.contentJson) as Record<string, unknown>;
        collectMarkdownTasks(parsed, [], row);
      } catch {
        // Ignore malformed block JSON
      }
    }

    const priorityRank: Record<'high' | 'medium' | 'low', number> = {
      high: 0,
      medium: 1,
      low: 2,
    };

    return tasks.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      if (a.dueDate && !b.dueDate) return -1;
      if (!a.dueDate && b.dueDate) return 1;
      if (priorityRank[a.priority] !== priorityRank[b.priority]) {
        return priorityRank[a.priority] - priorityRank[b.priority];
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }

  async createWorkspaceTask(
    workspaceId: string,
    rawInput: unknown,
  ): Promise<WorkspaceTask[]> {
    const input = CreateWorkspaceTaskInputSchema.parse(rawInput);
    this.getWorkspaceRowOrThrow(workspaceId);

    let validatedPageId: string | null = null;
    if (input.pageId) {
      const p = this.getPageRowOrThrow(input.pageId);
      if (p.workspace_id !== workspaceId || p.is_deleted === 1) {
        throw new VaultValidationError('Associated page not found in workspace');
      }
      validatedPageId = p.id;
    }

    const id = randomUUID();
    const now = new Date().toISOString();

    this.sqlite.db
      .prepare(
        `INSERT INTO workspace_tasks (
           id, workspace_id, page_id, title, description, completed, priority,
           due_date, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        workspaceId,
        validatedPageId,
        input.title,
        input.description ?? '',
        input.completed === true ? 1 : 0,
        input.priority ?? 'medium',
        input.dueDate ?? null,
        now,
        now,
      );

    await this.persistWorkspaceTasksFiles(workspaceId);
    return this.listWorkspaceTasks(workspaceId);
  }

  async updateWorkspaceTask(
    workspaceId: string,
    taskId: string,
    rawInput: unknown,
  ): Promise<WorkspaceTask[]> {
    const input = UpdateWorkspaceTaskInputSchema.parse(rawInput);
    this.getWorkspaceRowOrThrow(workspaceId);
    const now = new Date().toISOString();

    // Check standalone task first
    const standalone = this.sqlite.db
      .prepare('SELECT * FROM workspace_tasks WHERE id = ? AND workspace_id = ?')
      .get(taskId, workspaceId) as
      | {
          id: string;
          workspace_id: string;
          page_id: string | null;
          title: string;
          description: string;
          completed: number;
          priority: 'low' | 'medium' | 'high';
          due_date: string | null;
          created_at: string;
          updated_at: string;
        }
      | undefined;

    if (standalone) {
      let nextPageId = standalone.page_id;
      if (input.pageId !== undefined) {
        if (input.pageId === null) {
          nextPageId = null;
        } else {
          const p = this.getPageRowOrThrow(input.pageId);
          if (p.workspace_id !== workspaceId || p.is_deleted === 1) {
            throw new VaultValidationError('Associated page not found in workspace');
          }
          nextPageId = p.id;
        }
      }

      this.sqlite.db
        .prepare(
          `UPDATE workspace_tasks SET
             title = ?,
             description = ?,
             completed = ?,
             priority = ?,
             due_date = ?,
             page_id = ?,
             updated_at = ?
           WHERE id = ? AND workspace_id = ?`,
        )
        .run(
          input.title ?? standalone.title,
          input.description ?? standalone.description,
          input.completed !== undefined
            ? input.completed
              ? 1
              : 0
            : standalone.completed,
          input.priority ?? standalone.priority,
          input.dueDate !== undefined ? input.dueDate : standalone.due_date,
          nextPageId,
          now,
          taskId,
          workspaceId,
        );

      await this.persistWorkspaceTasksFiles(workspaceId);
      return this.listWorkspaceTasks(workspaceId);
    }

    // Handle Markdown-sourced task (`<blockId>:<path>`)
    const parts = taskId.split(':');
    const blockId = parts[0] ?? '';
    const itemPath = (parts[1] ?? '')
      .split('.')
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0);

    if (!UUID_V4_REGEX.test(blockId) || itemPath.length === 0) {
      throw new VaultNotFoundError('Task not found');
    }

    const blockRow = this.sqlite.db
      .prepare('SELECT * FROM blocks WHERE id = ? AND workspace_id = ? AND is_deleted = 0')
      .get(blockId, workspaceId) as unknown as SqlBlockRow | undefined;
    if (!blockRow) {
      throw new VaultNotFoundError('Markdown task block not found');
    }

    const page = this.getPageRowOrThrow(blockRow.page_id);
    if (page.is_deleted === 1) {
      throw new VaultNotFoundError('Associated page is in Trash');
    }

    // Update Markdown block content on disk if title or completed changed
    if (input.title !== undefined || input.completed !== undefined) {
      const doc = parsePlainObjectJson(blockRow.content_json);
      let cursor: Record<string, unknown> = doc;
      for (const segment of itemPath) {
        const children = cursor['content'];
        if (!Array.isArray(children) || segment < 0 || segment >= children.length) {
          throw new VaultValidationError('Task item path does not exist in block');
        }
        const nextNode: unknown = children[segment];
        if (!nextNode || typeof nextNode !== 'object') {
          throw new VaultValidationError('Task item path does not exist in block');
        }
        cursor = nextNode as Record<string, unknown>;
      }

      if (cursor['type'] !== 'taskItem') {
        throw new VaultValidationError('Target node is not a task item');
      }

      if (input.completed !== undefined) {
        const existingAttrs =
          cursor['attrs'] && typeof cursor['attrs'] === 'object'
            ? (cursor['attrs'] as Record<string, unknown>)
            : {};
        cursor['attrs'] = {
          ...existingAttrs,
          checked: input.completed,
        };
      }

      if (input.title !== undefined) {
        const itemChildren = Array.isArray(cursor['content'])
          ? (cursor['content'] as Array<Record<string, unknown>>)
          : [];
        const nestedLists = itemChildren.filter(
          (c) =>
            c['type'] === 'taskList' ||
            c['type'] === 'bulletList' ||
            c['type'] === 'orderedList',
        );
        cursor['content'] = [
          {
            type: 'paragraph',
            content: [{ type: 'text', text: input.title }],
          },
          ...nestedLists,
        ];
      }

      const props = parseFrontmatterJson(blockRow.props_json);
      const updatedPlainText = extractPlainTextFromNode({
        ...(doc as unknown as ProseMirrorJSONNode),
        type: blockRow.type,
      });
      await this.savePageBlocks(blockRow.page_id, {
        expectedDocVersion: page.doc_version,
        upserts: [
          {
            id: blockRow.id,
            parentBlockId: blockRow.parent_block_id,
            type: blockRow.type,
            orderKey: blockRow.order_key,
            content: doc,
            props,
            plainText: updatedPlainText || blockRow.plain_text,
          },
        ],
        deleteIds: [],
      });
    }

    // Update structured Markdown task metadata if priority, dueDate, description, or timestamp changed
    if (
      input.description !== undefined ||
      input.priority !== undefined ||
      input.dueDate !== undefined ||
      input.title !== undefined ||
      input.completed !== undefined
    ) {
      const existingMeta = this.sqlite.db
        .prepare('SELECT * FROM markdown_task_meta WHERE task_key = ?')
        .get(taskId) as
        | {
            description: string;
            priority: 'low' | 'medium' | 'high';
            due_date: string | null;
            created_at: string;
          }
        | undefined;

      this.sqlite.db
        .prepare(
          `INSERT INTO markdown_task_meta (
             task_key, workspace_id, page_id, description, priority, due_date, created_at, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(task_key) DO UPDATE SET
             description = excluded.description,
             priority = excluded.priority,
             due_date = excluded.due_date,
             updated_at = excluded.updated_at`,
        )
        .run(
          taskId,
          workspaceId,
          blockRow.page_id,
          input.description ?? existingMeta?.description ?? '',
          input.priority ?? existingMeta?.priority ?? 'medium',
          input.dueDate !== undefined ? input.dueDate : (existingMeta?.due_date ?? null),
          existingMeta?.created_at ?? now,
          now,
        );

      await this.persistWorkspaceTasksFiles(workspaceId);
    }

    return this.listWorkspaceTasks(workspaceId);
  }

  async deleteWorkspaceTask(workspaceId: string, taskId: string): Promise<WorkspaceTask[]> {
    this.getWorkspaceRowOrThrow(workspaceId);

    const delStandalone = this.sqlite.db
      .prepare('DELETE FROM workspace_tasks WHERE id = ? AND workspace_id = ?')
      .run(taskId, workspaceId);

    if (Number(delStandalone.changes) > 0) {
      await this.persistWorkspaceTasksFiles(workspaceId);
      return this.listWorkspaceTasks(workspaceId);
    }

    // Delete Markdown-sourced taskItem from its taskList block & .md file
    const parts = taskId.split(':');
    const blockId = parts[0] ?? '';
    const itemPath = (parts[1] ?? '')
      .split('.')
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0);

    if (!UUID_V4_REGEX.test(blockId) || itemPath.length === 0) {
      throw new VaultNotFoundError('Task not found');
    }

    const blockRow = this.sqlite.db
      .prepare('SELECT * FROM blocks WHERE id = ? AND workspace_id = ? AND is_deleted = 0')
      .get(blockId, workspaceId) as unknown as SqlBlockRow | undefined;
    if (!blockRow) {
      throw new VaultNotFoundError('Task not found');
    }

    const page = this.getPageRowOrThrow(blockRow.page_id);
    const doc = parsePlainObjectJson(blockRow.content_json);
    const ancestors: Array<{ parent: Record<string, unknown>; index: number }> = [];
    let parentList: Record<string, unknown> = doc;
    for (let i = 0; i < itemPath.length - 1; i++) {
      const seg = itemPath[i] ?? 0;
      const children = parentList['content'];
      if (!Array.isArray(children) || seg < 0 || seg >= children.length) {
        throw new VaultValidationError('Task item path does not exist');
      }
      const child: unknown = children[seg];
      if (!child || typeof child !== 'object') {
        throw new VaultValidationError('Task item path does not exist');
      }
      ancestors.push({ parent: parentList, index: seg });
      parentList = child as Record<string, unknown>;
    }

    const listContent = parentList['content'];
    const targetIdx = itemPath[itemPath.length - 1] ?? -1;
    if (!Array.isArray(listContent) || targetIdx < 0 || targetIdx >= listContent.length) {
      throw new VaultValidationError('Task item index out of range');
    }

    listContent.splice(targetIdx, 1);
    // Prune empty nested taskList inside parent taskItem if last nested item was deleted
    if (ancestors.length > 0 && listContent.length === 0) {
      const immediateOwner = ancestors[ancestors.length - 1];
      const ownerChildren = immediateOwner?.parent['content'];
      if (immediateOwner && Array.isArray(ownerChildren)) {
        ownerChildren.splice(immediateOwner.index, 1);
      }
    }

    const props = parseFrontmatterJson(blockRow.props_json);
    if (Array.isArray(doc['content']) && doc['content'].length === 0) {
      await this.savePageBlocks(blockRow.page_id, {
        expectedDocVersion: page.doc_version,
        upserts: [],
        deleteIds: [blockRow.id],
      });
    } else {
      const updatedPlainText = extractPlainTextFromNode({
        ...(doc as unknown as ProseMirrorJSONNode),
        type: blockRow.type,
      });
      await this.savePageBlocks(blockRow.page_id, {
        expectedDocVersion: page.doc_version,
        upserts: [
          {
            id: blockRow.id,
            parentBlockId: blockRow.parent_block_id,
            type: blockRow.type,
            orderKey: blockRow.order_key,
            content: doc,
            props,
            plainText: updatedPlainText,
          },
        ],
        deleteIds: [],
      });
    }

    const parentPrefix = itemPath.slice(0, -1);
    const metaRowsForBlock = this.sqlite.db
      .prepare(
        `SELECT task_key, page_id, description, priority, due_date, created_at, updated_at
         FROM markdown_task_meta
         WHERE workspace_id = ? AND task_key LIKE ?`,
      )
      .all(workspaceId, `${blockId}:%`) as unknown as Array<{
      task_key: string;
      page_id: string;
      description: string;
      priority: string;
      due_date: string | null;
      created_at: string;
      updated_at: string;
    }>;

    const shiftedRows: Array<{
      nextKey: string;
      row: (typeof metaRowsForBlock)[number];
    }> = [];

    for (const row of metaRowsForBlock) {
      const keyPath = (row.task_key.split(':')[1] ?? '')
        .split('.')
        .map((n) => Number(n));
      if (keyPath.length <= parentPrefix.length) continue;

      const sameParent = parentPrefix.every((seg, idx) => keyPath[idx] === seg);
      if (!sameParent) continue;

      const siblingIdx = keyPath[parentPrefix.length];
      if (siblingIdx === undefined) continue;

      if (siblingIdx > targetIdx) {
        const nextPath = [...keyPath];
        nextPath[parentPrefix.length] = siblingIdx - 1;
        shiftedRows.push({
          nextKey: `${blockId}:${nextPath.join('.')}`,
          row,
        });
      }
    }

    this.sqlite.runTransaction(() => {
      this.sqlite.db
        .prepare(
          `DELETE FROM markdown_task_meta
           WHERE workspace_id = ? AND (task_key = ? OR task_key LIKE ?)`,
        )
        .run(workspaceId, taskId, `${taskId}.%`);

      for (const { row } of shiftedRows) {
        this.sqlite.db
          .prepare('DELETE FROM markdown_task_meta WHERE task_key = ? AND workspace_id = ?')
          .run(row.task_key, workspaceId);
      }

      const insertMeta = this.sqlite.db.prepare(
        `INSERT INTO markdown_task_meta (
           task_key, workspace_id, page_id, description, priority, due_date, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const { nextKey, row } of shiftedRows) {
        insertMeta.run(
          nextKey,
          workspaceId,
          row.page_id,
          row.description,
          row.priority,
          row.due_date,
          row.created_at,
          row.updated_at,
        );
      }
    });

    await this.persistWorkspaceTasksFiles(workspaceId);

    return this.listWorkspaceTasks(workspaceId);
  }
}
