import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  extractMarkdownReferences,
  extractTagsFromFrontmatter,
  generateSequentialOrderKeys,
  ImportExecuteRequestSchema,
  ImportPreviewRequestSchema,
  parseMarkdownToBlocks,
  parseYamlFrontmatter,
  setTagsInFrontmatter,
  type CreatePageRequest,
  type ImportConflictItem,
  type ImportExecuteRequest,
  type ImportExecuteResult,
  type ImportPreviewRequest,
  type ImportPreviewResult,
  type MediaKind,
  type PageNode,
  type SavePageBlocksRequest,
} from '@kreotion/shared';
import {
  atomicWriteFile,
  pathExists,
  safeResolveInside,
  sanitizeFsName,
  walkDirectoryFiles,
} from './vault-fs.js';
import type {
  SqlPageRow,
  SqlWorkspaceRow,
  VaultSqliteIndex,
} from './vault-sqlite.js';

export interface VaultImportHost {
  readonly sqlite: VaultSqliteIndex;
  readonly workspacesDir: string;
  getWorkspaceRow(workspaceId: string): SqlWorkspaceRow;
  getPageRow(pageId: string): SqlPageRow;
  createPage(workspaceId: string, input: CreatePageRequest): Promise<PageNode>;
  savePageBlocks(
    pageId: string,
    input: SavePageBlocksRequest,
  ): Promise<{ newDocVersion: number; savedAt: string }>;
  writePageMarkdownFile(
    wsFolderName: string,
    page: SqlPageRow,
    bodyMarkdown: string,
  ): Promise<string>;
}

const RESERVED_FM_KEYS = new Set([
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

function extractCustomFrontmatter(data: Record<string, unknown>): Record<string, unknown> {
  const extra: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (!RESERVED_FM_KEYS.has(key)) {
      extra[key] = value;
    }
  }
  return extra;
}

function toPosixPath(p: string): string {
  return p.split(path.sep).join('/');
}

function inferMediaKindFromName(fileName: string): MediaKind {
  const lower = fileName.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'image';
  if (/\.(mp4|webm|mov)$/.test(lower)) return 'video';
  if (/\.(mp3|wav|ogg)$/.test(lower)) return 'audio';
  return 'file';
}

function inferMimeFromName(fileName: string): string {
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
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.json')) return 'application/json';
  return 'application/octet-stream';
}

export function normalizeImportRelativePath(rawPath: string): {
  cleanPath: string;
  isHiddenOrConfig: boolean;
  isObsidianConfig: boolean;
} {
  const normalized = path.posix
    .normalize(rawPath.replace(/\\/g, '/').replace(/^\/+/, ''))
    .replace(/^\.\//, '');

  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === '..')) {
    throw new Error(`Invalid relative import path: ${rawPath}`);
  }

  const isObsidianConfig = segments.some((s) => s === '.obsidian');
  const isHiddenOrConfig =
    isObsidianConfig ||
    segments.some(
      (s) => s === '.git' || s === '.kreotion' || s === '.DS_Store' || s.startsWith('._'),
    );

  return {
    cleanPath: segments.join('/'),
    isHiddenOrConfig,
    isObsidianConfig,
  };
}

function resolveRelativeRef(noteDir: string, ref: string): string {
  const cleanRef = ref.replace(/\\/g, '/').split('#')[0]?.trim() ?? '';
  if (!cleanRef) return '';
  if (noteDir && noteDir !== '.') {
    return path.posix.normalize(`${noteDir}/${cleanRef}`).replace(/^\.\//, '');
  }
  return path.posix.normalize(cleanRef).replace(/^\.\//, '');
}

function mergeTagsFrontmatter(
  extraFm: Record<string, unknown>,
  inlineTags: string[],
): Record<string, unknown> {
  const existing = extractTagsFromFrontmatter(extraFm);
  if (inlineTags.length === 0 && existing.length === 0) {
    return setTagsInFrontmatter(extraFm, []);
  }
  return setTagsInFrontmatter(extraFm, [...existing, ...inlineTags]);
}

function deriveNoteTitle(cleanRelPath: string, frontmatter: Record<string, unknown>): string {
  const fmTitle = frontmatter['title'];
  if (typeof fmTitle === 'string' && fmTitle.trim().length > 0) {
    return fmTitle.trim();
  }
  const base = path.posix.basename(cleanRelPath);
  return base.replace(/\.(md|markdown)$/i, '') || 'Untitled';
}

function buildExpectedKreotionRelPath(cleanRelPath: string, title: string): string {
  const dir = path.posix.dirname(cleanRelPath);
  const parts = dir === '.' ? [] : dir.split('/').map((s) => sanitizeFsName(s, 'Folder'));
  const fileName = `${sanitizeFsName(title, 'Untitled')}.md`;
  return ['Pages', ...parts, fileName].join('/');
}

function findMatchingExistingPage(
  cleanRelPath: string,
  title: string,
  existingPages: SqlPageRow[],
  existingById: Map<string, SqlPageRow>,
): SqlPageRow | undefined {
  const rawPagesPath = `Pages/${cleanRelPath}`.toLowerCase();
  const sanitizedKreotionPath = buildExpectedKreotionRelPath(cleanRelPath, title).toLowerCase();

  // Compute expected parent title chain from directory segments
  const dir = path.posix.dirname(cleanRelPath);
  const expectedParentChain = dir === '.' ? [] : dir.split('/').map((s) => s.toLowerCase());

  for (const page of existingPages) {
    const pagePathLower = page.file_path.toLowerCase();
    if (pagePathLower === rawPagesPath || pagePathLower === sanitizedKreotionPath) {
      return page;
    }

    if (page.title.toLowerCase() === title.toLowerCase()) {
      const chain: string[] = [];
      let curParentId = page.parent_id;
      const visited = new Set<string>();
      while (curParentId && !visited.has(curParentId)) {
        visited.add(curParentId);
        const p = existingById.get(curParentId);
        if (!p) break;
        chain.unshift(p.title.toLowerCase());
        curParentId = p.parent_id;
      }
      if (
        chain.length === expectedParentChain.length &&
        chain.every((seg, idx) => seg === expectedParentChain[idx])
      ) {
        return page;
      }
    }
  }

  return undefined;
}

function collectIncomingNoteLookupKeys(
  notes: Array<{ cleanRel: string; title: string }>,
): Set<string> {
  const keys = new Set<string>();
  for (const n of notes) {
    const noExt = n.cleanRel.replace(/\.(md|markdown)$/i, '').toLowerCase();
    const baseNoExt = path.posix.basename(noExt).toLowerCase();
    keys.add(n.cleanRel.toLowerCase());
    keys.add(noExt);
    keys.add(baseNoExt);
    keys.add(n.title.toLowerCase());
  }
  return keys;
}

function collectExistingPageLookup(
  existingPages: SqlPageRow[],
): Map<string, SqlPageRow> {
  const map = new Map<string, SqlPageRow>();
  for (const page of existingPages) {
    const relFromPages = page.file_path.replace(/^Pages\/?/i, '');
    const noExt = relFromPages.replace(/\.(md|markdown)$/i, '').toLowerCase();
    const baseNoExt = path.posix.basename(noExt).toLowerCase();
    if (!map.has(page.title.toLowerCase())) map.set(page.title.toLowerCase(), page);
    if (!map.has(noExt)) map.set(noExt, page);
    if (!map.has(baseNoExt)) map.set(baseNoExt, page);
    if (!map.has(relFromPages.toLowerCase())) map.set(relFromPages.toLowerCase(), page);
  }
  return map;
}

export function buildWorkspacePageHrefResolver(
  sqlite: VaultSqliteIndex,
  workspaceId: string,
  fromPageFilePath: string,
): (targetPageId: string) => string | null {
  const rows = sqlite.db
    .prepare('SELECT id, file_path FROM pages WHERE workspace_id = ? AND is_deleted = 0')
    .all(workspaceId) as unknown as Array<{ id: string; file_path: string }>;
  const idToFile = new Map(rows.map((r) => [r.id, r.file_path]));
  const fromDir = path.posix.dirname(fromPageFilePath);

  return (targetPageId: string): string | null => {
    const targetFile = idToFile.get(targetPageId);
    if (!targetFile) return null;
    const rel = path.posix.relative(fromDir, targetFile);
    return rel.startsWith('.') ? rel : `./${rel}`;
  };
}

export async function previewMarkdownImport(
  host: VaultImportHost,
  workspaceId: string,
  rawInput: ImportPreviewRequest,
): Promise<ImportPreviewResult> {
  const input = ImportPreviewRequestSchema.parse(rawInput);
  const ws = host.getWorkspaceRow(workspaceId);
  const wsDir = path.join(host.workspacesDir, ws.folder_name);

  const existingPages = host.sqlite.db
    .prepare('SELECT * FROM pages WHERE workspace_id = ? AND is_deleted = 0')
    .all(workspaceId) as unknown as SqlPageRow[];
  const existingById = new Map(existingPages.map((p) => [p.id, p]));
  const existingTargetMap = collectExistingPageLookup(existingPages);

  // Build attachment lookup from incoming paths + existing workspace Attachments dir
  const knownAssets = new Set<string>();
  let isObsidianVault = input.hasObsidianConfig;

  for (const attPath of input.attachmentPaths) {
    const norm = normalizeImportRelativePath(attPath);
    if (norm.isObsidianConfig) isObsidianVault = true;
    if (norm.isHiddenOrConfig) continue;
    knownAssets.add(norm.cleanPath.toLowerCase());
    knownAssets.add(path.posix.basename(norm.cleanPath).toLowerCase());
  }

  const existingAssetsOnDisk = await walkDirectoryFiles(path.join(wsDir, 'Attachments'));
  for (const abs of existingAssetsOnDisk) {
    const rel = toPosixPath(path.relative(wsDir, abs));
    knownAssets.add(rel.toLowerCase());
    knownAssets.add(path.posix.basename(rel).toLowerCase());
  }

  const normalizedNotes: Array<{
    cleanRel: string;
    title: string;
    body: string;
    refs: ReturnType<typeof extractMarkdownReferences>;
  }> = [];
  const treeEntries = new Set<string>();
  const duplicates: ImportConflictItem[] = [];

  for (const file of input.markdownFiles) {
    const norm = normalizeImportRelativePath(file.relativePath);
    if (norm.isObsidianConfig) isObsidianVault = true;
    if (norm.isHiddenOrConfig) continue;

    const parsed = parseYamlFrontmatter(file.content);
    const title = deriveNoteTitle(norm.cleanPath, parsed.data);
    const refs = extractMarkdownReferences(parsed.body);
    if (refs.hasObsidianSyntax) isObsidianVault = true;

    normalizedNotes.push({ cleanRel: norm.cleanPath, title, body: parsed.body, refs });

    const dir = path.posix.dirname(norm.cleanPath);
    if (dir !== '.') {
      const parts = dir.split('/');
      let acc = '';
      for (const part of parts) {
        acc = acc ? `${acc}/${part}` : part;
        treeEntries.add(`${acc}/`);
      }
    }
    treeEntries.add(norm.cleanPath);

    const existing = findMatchingExistingPage(
      norm.cleanPath,
      title,
      existingPages,
      existingById,
    );
    if (existing) {
      duplicates.push({
        relativePath: norm.cleanPath,
        targetPageTitle: title,
        existingPageId: existing.id,
        existingTitle: existing.title,
        existingFilePath: existing.file_path,
      });
    }
  }

  const incomingLookup = collectIncomingNoteLookupKeys(normalizedNotes);
  const missingAttachments: Array<{ notePath: string; reference: string }> = [];
  const missingSet = new Set<string>();
  const detectedLinks: Array<{ sourcePath: string; targetRef: string; resolved: boolean }> = [];

  for (const note of normalizedNotes) {
    const noteDir = path.posix.dirname(note.cleanRel);
    for (const ref of note.refs.attachmentRefs) {
      const resolvedRel = resolveRelativeRef(noteDir, ref).toLowerCase();
      const cleanRef = ref.replace(/\\/g, '/').toLowerCase();
      const baseRef = path.posix.basename(cleanRef).toLowerCase();
      const found =
        knownAssets.has(resolvedRel) ||
        knownAssets.has(cleanRef) ||
        knownAssets.has(baseRef);
      if (!found) {
        const dedupeKey = `${note.cleanRel}::${ref}`;
        if (!missingSet.has(dedupeKey)) {
          missingSet.add(dedupeKey);
          missingAttachments.push({ notePath: note.cleanRel, reference: ref });
        }
      }
    }

    for (const linkRef of note.refs.pageLinkRefs) {
      const resolvedRel = resolveRelativeRef(noteDir, linkRef).replace(/\.(md|markdown)$/i, '').toLowerCase();
      const cleanNoExt = linkRef.replace(/\.(md|markdown)$/i, '').toLowerCase();
      const baseNoExt = path.posix.basename(cleanNoExt).toLowerCase();
      const resolved =
        incomingLookup.has(resolvedRel) ||
        incomingLookup.has(cleanNoExt) ||
        incomingLookup.has(baseNoExt) ||
        existingTargetMap.has(resolvedRel) ||
        existingTargetMap.has(cleanNoExt) ||
        existingTargetMap.has(baseNoExt);
      detectedLinks.push({
        sourcePath: note.cleanRel,
        targetRef: linkRef,
        resolved,
      });
    }
  }

  return {
    isObsidianVault,
    markdownCount: normalizedNotes.length,
    attachmentCount: input.attachmentPaths.filter(
      (p) => !normalizeImportRelativePath(p).isHiddenOrConfig,
    ).length,
    folderTree: [...treeEntries].sort((a, b) => a.localeCompare(b)),
    duplicates,
    missingAttachments,
    detectedLinks,
  };
}

interface StagedImportedNote {
  pageId: string;
  cleanRel: string;
  noteDir: string;
  title: string;
  rewrittenBody: string;
  rawLinkRefs: string[];
  action: 'created' | 'replaced' | 'copied';
}

function rewriteLinkMarksInContent(
  nodes: unknown,
  noteDir: string,
  targetMap: Map<string, string>,
): { resolvedCount: number; links: Array<{ targetId: string | null; linkText: string }> } {
  let resolvedCount = 0;
  const links: Array<{ targetId: string | null; linkText: string }> = [];

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const obj = value as Record<string, unknown>;

    if (Array.isArray(obj['marks'])) {
      for (const mark of obj['marks']) {
        if (!mark || typeof mark !== 'object') continue;
        const m = mark as Record<string, unknown>;
        if (m['type'] === 'link' && m['attrs'] && typeof m['attrs'] === 'object') {
          const attrs = m['attrs'] as Record<string, unknown>;
          const href = typeof attrs['href'] === 'string' ? attrs['href'] : '';
          let rawTarget: string | null = null;
          if (href.startsWith('kreotion://note/')) {
            const rawSlice = href.slice('kreotion://note/'.length);
            try {
              rawTarget = decodeURIComponent(rawSlice);
            } catch {
              rawTarget = rawSlice;
            }
          } else if (
            href &&
            !/^https?:\/\//i.test(href) &&
            !href.startsWith('mailto:') &&
            !href.startsWith('kreotion://page/') &&
            /\.md(#.*)?$/i.test(href)
          ) {
            const stripped = href.split('#')[0] ?? href;
            try {
              rawTarget = decodeURIComponent(stripped);
            } catch {
              rawTarget = stripped;
            }
          }

          if (rawTarget !== null) {
            const cleanTarget = rawTarget.trim();
            const relCandidate = resolveRelativeRef(noteDir, cleanTarget)
              .replace(/\.(md|markdown)$/i, '')
              .toLowerCase();
            const plainNoExt = cleanTarget
              .replace(/\.(md|markdown)$/i, '')
              .toLowerCase();
            const baseNoExt = path.posix.basename(plainNoExt).toLowerCase();

            const targetId =
              targetMap.get(relCandidate) ??
              targetMap.get(plainNoExt) ??
              targetMap.get(baseNoExt) ??
              null;

            if (targetId) {
              attrs['href'] = `kreotion://page/${targetId}`;
              resolvedCount += 1;
            }
            links.push({ targetId, linkText: cleanTarget });
          }
        }
      }
    }

    if (obj['content'] !== undefined) {
      visit(obj['content']);
    }
  };

  visit(nodes);
  return { resolvedCount, links };
}

function collectReferencedAttachmentPaths(
  blocks: Array<{ props: Record<string, unknown> }>,
): string[] {
  const paths: string[] = [];
  for (const b of blocks) {
    const sp = b.props['storagePath'];
    if (typeof sp === 'string' && sp.startsWith('Attachments/')) {
      paths.push(sp);
    }
  }
  return paths;
}

export async function executeMarkdownImport(
  host: VaultImportHost,
  workspaceId: string,
  rawInput: ImportExecuteRequest,
): Promise<ImportExecuteResult> {
  const input = ImportExecuteRequestSchema.parse(rawInput);
  const ws = host.getWorkspaceRow(workspaceId);
  const wsDir = path.join(host.workspacesDir, ws.folder_name);

  // Snapshot pre-existing workspace pages before mutating anything
  const preExistingPages = host.sqlite.db
    .prepare('SELECT * FROM pages WHERE workspace_id = ? AND is_deleted = 0')
    .all(workspaceId) as unknown as SqlPageRow[];
  const preExistingById = new Map(preExistingPages.map((p) => [p.id, p]));
  const warnings: string[] = [];
  const failures: Array<{ relativePath: string; reason: string }> = [];

  // 1. Copy incoming attachments into Workspaces/<ws>/Attachments/imported/<rel>
  const assetMap = new Map<string, string>();
  let importedAttachments = 0;

  const existingDiskAssets = await walkDirectoryFiles(path.join(wsDir, 'Attachments'));
  for (const abs of existingDiskAssets) {
    const wsRel = toPosixPath(path.relative(wsDir, abs));
    assetMap.set(wsRel.toLowerCase(), wsRel);
    assetMap.set(path.posix.basename(wsRel).toLowerCase(), wsRel);
  }

  for (const att of input.attachments) {
    try {
      const norm = normalizeImportRelativePath(att.relativePath);
      if (norm.isHiddenOrConfig) continue;

      const destAbs = safeResolveInside(wsDir, 'Attachments', 'imported', norm.cleanPath);
      const buffer = Buffer.from(att.base64Data, 'base64');
      await atomicWriteFile(destAbs, buffer);

      const wsRel = toPosixPath(path.relative(wsDir, destAbs));
      assetMap.set(norm.cleanPath.toLowerCase(), wsRel);
      assetMap.set(path.posix.basename(norm.cleanPath).toLowerCase(), wsRel);
      assetMap.set(wsRel.toLowerCase(), wsRel);
      importedAttachments += 1;
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Failed to store attachment';
      failures.push({ relativePath: att.relativePath, reason });
    }
  }

  // 2. Sort markdown files shallowest-first so folder pages are resolved before nested notes
  const validMdInputs = input.markdownFiles
    .map((f) => ({
      ...f,
      norm: normalizeImportRelativePath(f.relativePath),
    }))
    .filter((f) => !f.norm.isHiddenOrConfig)
    .sort((a, b) => a.norm.cleanPath.split('/').length - b.norm.cleanPath.split('/').length);

  const folderToPageId = new Map<string, string>();
  // Pre-seed folderToPageId with pre-existing workspace pages keyed by relative folder path under Pages/
  for (const existing of preExistingPages) {
    const relNoExt = existing.file_path.replace(/^Pages\/?/i, '').replace(/\.md$/i, '');
    folderToPageId.set(relNoExt.toLowerCase(), existing.id);
  }

  const targetResolutionMap = new Map<string, string>();
  for (const [k, page] of collectExistingPageLookup(preExistingPages).entries()) {
    targetResolutionMap.set(k, page.id);
  }

  const stagedNotes: StagedImportedNote[] = [];
  const missingAttachments: Array<{ notePath: string; reference: string }> = [];
  const missingDedup = new Set<string>();

  let createdCount = 0;
  let replacedCount = 0;
  let copiedCount = 0;
  let skippedCount = 0;

  // Helper to ensure folder hierarchy exists cleanly without duplicating folder pages
  const ensureFolderParentId = async (folderParts: string[]): Promise<string | null> => {
    let parentId: string | null = null;
    let prefix = '';
    for (const folderName of folderParts) {
      prefix = prefix ? `${prefix}/${folderName}` : folderName;
      const existingCached = folderToPageId.get(prefix.toLowerCase());
      if (existingCached) {
        parentId = existingCached;
        continue;
      }

      // Check SQLite live in case a sibling branch or existing folder exists under same parent
      const row = (
        parentId
          ? host.sqlite.db
              .prepare(
                'SELECT id FROM pages WHERE workspace_id = ? AND is_deleted = 0 AND parent_id = ? AND LOWER(title) = LOWER(?) LIMIT 1',
              )
              .get(workspaceId, parentId, folderName)
          : host.sqlite.db
              .prepare(
                'SELECT id FROM pages WHERE workspace_id = ? AND is_deleted = 0 AND parent_id IS NULL AND LOWER(title) = LOWER(?) LIMIT 1',
              )
              .get(workspaceId, folderName)
      ) as { id: string } | undefined;

      if (row) {
        folderToPageId.set(prefix.toLowerCase(), row.id);
        parentId = row.id;
        continue;
      }

      const containerPage = await host.createPage(workspaceId, {
        title: folderName,
        parentId,
        visibility: 'workspace',
      });
      folderToPageId.set(prefix.toLowerCase(), containerPage.id);
      targetResolutionMap.set(prefix.toLowerCase(), containerPage.id);
      createdCount += 1;
      parentId = containerPage.id;
    }
    return parentId;
  };

  // Helper to compute unique copy title when strategy === 'copy'
  const allocateCopyTitle = (baseTitle: string, parentId: string | null): string => {
    const siblingRows = (
      parentId
        ? host.sqlite.db
            .prepare(
              'SELECT title FROM pages WHERE workspace_id = ? AND is_deleted = 0 AND parent_id = ?',
            )
            .all(workspaceId, parentId)
        : host.sqlite.db
            .prepare(
              'SELECT title FROM pages WHERE workspace_id = ? AND is_deleted = 0 AND parent_id IS NULL',
            )
            .all(workspaceId)
    ) as unknown as Array<{ title: string }>;
    const existingLower = new Set(siblingRows.map((r) => r.title.toLowerCase()));
    let candidate = `${baseTitle} (Copy)`;
    let idx = 2;
    while (existingLower.has(candidate.toLowerCase())) {
      candidate = `${baseTitle} (Copy ${String(idx)})`;
      idx += 1;
    }
    return candidate;
  };

  // Pass 1: Create / Replace / Copy / Skip notes & rewrite local attachment references
  for (const item of validMdInputs) {
    const cleanRel = item.norm.cleanPath;
    try {
      const parsed = parseYamlFrontmatter(item.content);
      if (parsed.error) {
        warnings.push(`Note "${cleanRel}" had YAML frontmatter warning: ${parsed.error}`);
      }

      const baseTitle = deriveNoteTitle(cleanRel, parsed.data);
      const refs = extractMarkdownReferences(parsed.body);
      const customFm = mergeTagsFrontmatter(extractCustomFrontmatter(parsed.data), refs.tags);
      const noteDir = path.posix.dirname(cleanRel);
      const dirParts = noteDir === '.' ? [] : noteDir.split('/');

      // Resolve attachments inside body before block parsing
      const findAsset = (rawRef: string): string | null => {
        const resolvedRel = resolveRelativeRef(noteDir, rawRef).toLowerCase();
        const directLower = rawRef.replace(/\\/g, '/').trim().toLowerCase();
        const baseLower = path.posix.basename(directLower).toLowerCase();
        return (
          assetMap.get(resolvedRel) ??
          assetMap.get(directLower) ??
          assetMap.get(baseLower) ??
          null
        );
      };

      const recordMissingAsset = (rawRef: string): void => {
        const key = `${cleanRel}::${rawRef}`;
        if (!missingDedup.has(key)) {
          missingDedup.add(key);
          missingAttachments.push({ notePath: cleanRel, reference: rawRef });
          warnings.push(`Missing attachment "${rawRef}" referenced by "${cleanRel}".`);
        }
      };

      // Rewrite Obsidian ![[embed|alt]]
      let rewrittenBody = parsed.body.replace(
        /!\[\[([^\]]+)\]\]/g,
        (fullMatch: string, inner: string) => {
          const [rawTarget = '', altText] = inner.split('|');
          const cleanTarget = rawTarget.trim();
          const mapped = findAsset(cleanTarget);
          if (mapped) {
            const label = altText?.trim() || path.posix.basename(cleanTarget);
            return `![${label}](${mapped})`;
          }
          recordMissingAsset(cleanTarget);
          return fullMatch;
        },
      );

      // Rewrite standard Markdown local images ![alt](src)
      rewrittenBody = rewrittenBody.replace(
        /!\[([^\]]*)\]\(([^)]+)\)/g,
        (fullMatch: string, alt: string, rawSrc: string) => {
          const trimmed = rawSrc.trim();
          if (!trimmed || /^https?:\/\//i.test(trimmed) || trimmed.startsWith('data:')) {
            return fullMatch;
          }
          const mapped = findAsset(trimmed);
          if (mapped) {
            return `![${alt}](${mapped})`;
          }
          recordMissingAsset(trimmed);
          return fullMatch;
        },
      );

      // Rewrite local attachment links [label](path.pdf)
      rewrittenBody = rewrittenBody.replace(
        /(?<!!)\[([^\]]+)\]\(([^)]+)\)/g,
        (fullMatch: string, label: string, rawSrc: string) => {
          const trimmed = rawSrc.trim();
          if (
            !trimmed ||
            /^https?:\/\//i.test(trimmed) ||
            trimmed.startsWith('mailto:') ||
            trimmed.startsWith('kreotion://') ||
            /\.md(#.*)?$/i.test(trimmed)
          ) {
            return fullMatch;
          }
          if (
            /\.(png|jpe?g|webp|gif|svg|pdf|mp4|webm|mov|mp3|wav|ogg|csv|txt|zip|docx?|xlsx?)$/i.test(
              trimmed,
            )
          ) {
            const mapped = findAsset(trimmed);
            if (mapped) {
              return `[${label}](${mapped})`;
            }
            recordMissingAsset(trimmed);
          }
          return fullMatch;
        },
      );

      const duplicate = findMatchingExistingPage(
        cleanRel,
        baseTitle,
        preExistingPages,
        preExistingById,
      );

      let pageId: string;
      let finalTitle = baseTitle;
      let action: 'created' | 'replaced' | 'copied' = 'created';

      if (duplicate) {
        if (input.duplicateStrategy === 'skip') {
          skippedCount += 1;
          continue;
        } else if (input.duplicateStrategy === 'replace') {
          pageId = duplicate.id;
          action = 'replaced';
          replacedCount += 1;
          const now = new Date().toISOString();
          host.sqlite.db
            .prepare(
              'UPDATE pages SET title = ?, frontmatter_json = ?, updated_at = ? WHERE id = ?',
            )
            .run(finalTitle, JSON.stringify(customFm), now, pageId);
        } else {
          const parentId = await ensureFolderParentId(dirParts);
          finalTitle = allocateCopyTitle(baseTitle, parentId);
          const created = await host.createPage(workspaceId, {
            title: finalTitle,
            parentId,
            visibility: 'workspace',
          });
          pageId = created.id;
          action = 'copied';
          copiedCount += 1;
          host.sqlite.db
            .prepare('UPDATE pages SET frontmatter_json = ? WHERE id = ?')
            .run(JSON.stringify(customFm), pageId);
        }
      } else {
        const parentId = await ensureFolderParentId(dirParts);
        const created = await host.createPage(workspaceId, {
          title: finalTitle,
          parentId,
          visibility: 'workspace',
        });
        pageId = created.id;
        action = 'created';
        createdCount += 1;
        host.sqlite.db
          .prepare('UPDATE pages SET frontmatter_json = ? WHERE id = ?')
          .run(JSON.stringify(customFm), pageId);
      }

      host.sqlite.syncPageTags(pageId, workspaceId, extractTagsFromFrontmatter(customFm));

      const relNoExt = cleanRel.replace(/\.(md|markdown)$/i, '').toLowerCase();
      const baseNoExt = path.posix.basename(relNoExt).toLowerCase();
      targetResolutionMap.set(cleanRel.toLowerCase(), pageId);
      targetResolutionMap.set(relNoExt, pageId);
      if (action !== 'copied' || !targetResolutionMap.has(baseNoExt)) {
        targetResolutionMap.set(baseNoExt, pageId);
      }
      targetResolutionMap.set(finalTitle.toLowerCase(), pageId);
      folderToPageId.set(relNoExt, pageId);

      stagedNotes.push({
        pageId,
        cleanRel,
        noteDir: noteDir === '.' ? '' : noteDir,
        title: finalTitle,
        rewrittenBody,
        rawLinkRefs: refs.pageLinkRefs,
        action,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Failed to stage note';
      failures.push({ relativePath: cleanRel, reason });
    }
  }

  // Pass 2: Resolve internal links, save blocks + .md files, and update SQLite page_links & attachments
  let resolvedLinks = 0;

  for (const staged of stagedNotes) {
    try {
      const parsedBlocks = parseMarkdownToBlocks(staged.rewrittenBody);
      const { resolvedCount, links } = rewriteLinkMarksInContent(
        parsedBlocks,
        staged.noteDir,
        targetResolutionMap,
      );
      resolvedLinks += resolvedCount;

      const pageRow = host.getPageRow(staged.pageId);
      const existingBlockRows = host.sqlite.db
        .prepare('SELECT id FROM blocks WHERE page_id = ? AND is_deleted = 0')
        .all(staged.pageId) as unknown as Array<{ id: string }>;
      const deleteIds = existingBlockRows.map((r) => r.id);

      const orderKeys = generateSequentialOrderKeys(parsedBlocks.length);
      if (parsedBlocks.length > 0 || deleteIds.length > 0) {
        await host.savePageBlocks(staged.pageId, {
          expectedDocVersion: pageRow.doc_version,
          upserts: parsedBlocks.map((b, idx) => ({
            id: randomUUID(),
            parentBlockId: null,
            type: b.type,
            orderKey: orderKeys[idx] ?? `z${String(1000 + idx)}`,
            content: b.content,
            props: b.props,
            plainText: b.plainText,
          })),
          deleteIds,
        });
      } else {
        await host.writePageMarkdownFile(ws.folder_name, pageRow, '');
        let pageTags: string[] = [];
        try {
          const parsedFm = JSON.parse(pageRow.frontmatter_json) as Record<string, unknown>;
          pageTags = extractTagsFromFrontmatter(parsedFm);
        } catch {
          pageTags = [];
        }
        host.sqlite.syncPageFts({
          pageId: staged.pageId,
          workspaceId,
          workspaceName: ws.name,
          title: staged.title,
          filePath: pageRow.file_path,
          tags: pageTags,
          bodyText: '',
        });
      }

      // Refresh page_links index
      host.sqlite.db
        .prepare('DELETE FROM page_links WHERE source_page_id = ?')
        .run(staged.pageId);
      const insertLink = host.sqlite.db.prepare(
        'INSERT OR REPLACE INTO page_links (source_page_id, target_page_id, link_text) VALUES (?, ?, ?)',
      );
      for (const l of links) {
        insertLink.run(staged.pageId, l.targetId, l.linkText);
      }

      // Register referenced local attachments in attachments table
      const referencedAssets = collectReferencedAttachmentPaths(
        parsedBlocks.map((b) => ({ props: b.props })),
      );
      const now = new Date().toISOString();
      for (const relAttach of referencedAssets) {
        const absAttach = safeResolveInside(wsDir, relAttach);
        if (!(await pathExists(absAttach))) continue;
        const fileStat = await fs.stat(absAttach);
        const fileName = path.posix.basename(relAttach);
        host.sqlite.db
          .prepare(
            `INSERT OR IGNORE INTO attachments (
               id, workspace_id, page_id, block_id, relative_path,
               file_name, mime_type, size_bytes, media_kind, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            randomUUID(),
            workspaceId,
            staged.pageId,
            randomUUID(),
            relAttach,
            fileName,
            inferMimeFromName(fileName),
            fileStat.size,
            inferMediaKindFromName(fileName),
            now,
          );
      }
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Failed to save imported note';
      failures.push({ relativePath: staged.cleanRel, reason });
    }
  }

  return {
    workspaceId: ws.id,
    workspaceName: ws.name,
    createdCount,
    replacedCount,
    copiedCount,
    skippedCount,
    importedAttachments,
    resolvedLinks,
    missingAttachments,
    failures,
    warnings,
  };
}
