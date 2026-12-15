import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  ALLOWED_MEDIA_MIME_TYPES,
  MAX_MEDIA_BYTES,
  MediaKindSchema,
  OpenVaultInputSchema,
  type MediaKind,
} from '@kreotion/shared';
import { z, ZodError } from 'zod';
import { loadEnv, type ApiEnv } from './config/env.js';
import {
  ApiHttpError,
  applyCorsHeaders,
  readBinaryBody,
  readJsonBody,
  sendBinary,
  sendError,
  sendSuccess,
} from './http/response.js';
import { atomicWriteFile, ensureDir } from './vault/vault-fs.js';
import {
  KreotionVaultService,
  VaultConflictError,
  VaultNotFoundError,
  VaultValidationError,
} from './vault/vault-service.js';

interface HealthPayload {
  status: 'ok';
  service: 'kreotion-api';
  environment: string;
  vaultRoot: string;
  timestamp: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ActiveWorkspaceBodySchema = z.object({
  workspaceId: z.string().uuid().nullable(),
});

export class VaultManager {
  private service: KreotionVaultService | null = null;
  private activeVaultRoot: string;
  private readonly settingsPath: string | null;
  private writeQueue: Promise<void> = Promise.resolve();

  constructor(defaultVaultRoot: string, settingsPath?: string | null) {
    this.activeVaultRoot = path.resolve(defaultVaultRoot);
    this.settingsPath =
      settingsPath === undefined
        ? path.join(os.homedir(), '.kreotion', 'app-settings.json')
        : settingsPath;
  }

  async withLock<T>(operation: () => Promise<T>): Promise<T> {
    const previous = this.writeQueue;
    let releaseLock: () => void = () => undefined;
    this.writeQueue = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    await previous;
    try {
      return await operation();
    } finally {
      releaseLock();
    }
  }

  async getService(): Promise<KreotionVaultService> {
    if (this.service) return this.service;

    if (this.settingsPath) {
      try {
        const raw = await fs.readFile(this.settingsPath, 'utf-8');
        const parsed = JSON.parse(raw) as { vaultPath?: unknown };
        if (typeof parsed.vaultPath === 'string' && parsed.vaultPath.trim()) {
          this.activeVaultRoot = path.resolve(parsed.vaultPath);
        }
      } catch {
        // Use default vault path when app-settings.json is absent or unreadable
      }
    }

    this.service = await KreotionVaultService.open(this.activeVaultRoot);
    return this.service;
  }

  async switchVault(nextVaultPath: string): Promise<KreotionVaultService> {
    const resolvedNext = path.resolve(nextVaultPath);
    const nextService = await KreotionVaultService.open(resolvedNext);

    if (this.service) {
      this.service.close();
    }
    this.service = nextService;
    this.activeVaultRoot = resolvedNext;

    if (this.settingsPath) {
      await ensureDir(path.dirname(this.settingsPath));
      await atomicWriteFile(
        this.settingsPath,
        `${JSON.stringify({ vaultPath: resolvedNext, updatedAt: new Date().toISOString() }, null, 2)}\n`,
      );
    }

    return this.service;
  }

  close(): void {
    this.service?.close();
    this.service = null;
  }
}

function assertUuid(value: string | undefined, label: string): string {
  if (!value || !UUID_REGEX.test(value)) {
    throw new ApiHttpError(400, 'VALIDATION_ERROR', `Invalid ${label}`);
  }
  return value;
}

function mapVaultError(err: unknown): unknown {
  if (err instanceof ApiHttpError) return err;
  if (err instanceof VaultNotFoundError) {
    return new ApiHttpError(404, 'NOT_FOUND', err.message);
  }
  if (err instanceof VaultConflictError) {
    return new ApiHttpError(409, 'CONFLICT', err.message);
  }
  if (err instanceof VaultValidationError) {
    return new ApiHttpError(400, 'VALIDATION_ERROR', err.message);
  }
  if (err instanceof ZodError) {
    return new ApiHttpError(
      400,
      'VALIDATION_ERROR',
      err.issues[0]?.message ?? 'Invalid request payload',
      err.flatten(),
    );
  }
  return err;
}

export function createApiHandler(
  env: ApiEnv,
  vaultManager: VaultManager = new VaultManager(env.KREOTION_VAULT_PATH),
) {
  return async function handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const requestId = randomUUID();
    const method = req.method ?? 'GET';
    const rawUrl = req.url ?? '/';

    if (method === 'OPTIONS') {
      applyCorsHeaders(res, env.CORS_ORIGIN);
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      let url: URL;
      try {
        url = new URL(rawUrl, 'http://localhost');
      } catch {
        throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Malformed request URL');
      }
      const pathname = url.pathname;

      const dispatch = async (): Promise<void> => {
        if (method === 'GET' && pathname === '/health') {
        const vault = await vaultManager.getService();
        const payload: HealthPayload = {
          status: 'ok',
          service: 'kreotion-api',
          environment: env.NODE_ENV,
          vaultRoot: vault.getVaultRoot(),
          timestamp: new Date().toISOString(),
        };
        sendSuccess(res, env.CORS_ORIGIN, 200, payload);
        return;
      }

      if (method === 'GET' && pathname === '/api/vault') {
        const vault = await vaultManager.getService();
        await vault.reconcileVault();
        sendSuccess(res, env.CORS_ORIGIN, 200, await vault.getVaultInfo());
        return;
      }

      if (method === 'POST' && pathname === '/api/vault/open') {
        const body = OpenVaultInputSchema.parse(await readJsonBody(req));
        const vault = await vaultManager.switchVault(body.vaultPath);
        sendSuccess(res, env.CORS_ORIGIN, 200, await vault.getVaultInfo());
        return;
      }

      if (method === 'POST' && pathname === '/api/vault/active-workspace') {
        const vault = await vaultManager.getService();
        const body = ActiveWorkspaceBodySchema.parse(await readJsonBody(req));
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.setActiveWorkspace(body.workspaceId),
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/vault/obsidian/import') {
        const vault = await vaultManager.getService();
        const body = (await readJsonBody(req)) as {
          sourceVaultPath: string;
          workspaceName?: string;
        };
        sendSuccess(res, env.CORS_ORIGIN, 201, await vault.importObsidianVault(body));
        return;
      }

      if (method === 'GET' && pathname === '/api/workspaces') {
        const vault = await vaultManager.getService();
        sendSuccess(res, env.CORS_ORIGIN, 200, vault.listWorkspaces());
        return;
      }

      if (method === 'POST' && pathname === '/api/workspaces') {
        const vault = await vaultManager.getService();
        const body = (await readJsonBody(req)) as Parameters<
          KreotionVaultService['createWorkspace']
        >[0];
        sendSuccess(res, env.CORS_ORIGIN, 201, await vault.createWorkspace(body));
        return;
      }

      const wsMatch = pathname.match(/^\/api\/workspaces\/([^/]+)$/);
      if (wsMatch) {
        const workspaceId = assertUuid(wsMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        if (method === 'PATCH') {
          const body = (await readJsonBody(req)) as Parameters<
            KreotionVaultService['updateWorkspace']
          >[1];
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            200,
            await vault.updateWorkspace(workspaceId, body),
          );
          return;
        }
        if (method === 'DELETE') {
          await vault.deleteWorkspace(workspaceId);
          sendSuccess(res, env.CORS_ORIGIN, 200, { deleted: true });
          return;
        }
      }

      const wsExportMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/export$/);
      if (method === 'POST' && wsExportMatch) {
        const workspaceId = assertUuid(wsExportMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        const body = (await readJsonBody(req)) as { targetPath: string };
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.exportWorkspaceMarkdown(workspaceId, body),
        );
        return;
      }

      const wsImportPreviewMatch = pathname.match(
        /^\/api\/workspaces\/([^/]+)\/import\/preview$/,
      );
      if (method === 'POST' && wsImportPreviewMatch) {
        const workspaceId = assertUuid(wsImportPreviewMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        const body = (await readJsonBody(req, 15 * 1024 * 1024)) as Parameters<
          KreotionVaultService['previewMarkdownImport']
        >[1];
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.previewMarkdownImport(workspaceId, body),
        );
        return;
      }

      const wsImportExecuteMatch = pathname.match(
        /^\/api\/workspaces\/([^/]+)\/import\/execute$/,
      );
      if (method === 'POST' && wsImportExecuteMatch) {
        const workspaceId = assertUuid(wsImportExecuteMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        const body = (await readJsonBody(req, 55 * 1024 * 1024)) as Parameters<
          KreotionVaultService['executeMarkdownImport']
        >[1];
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.executeMarkdownImport(workspaceId, body),
        );
        return;
      }

      const wsPagesMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/pages$/);
      if (wsPagesMatch) {
        const workspaceId = assertUuid(wsPagesMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        if (method === 'GET') {
          const tagsParam = url.searchParams.get('tags');
          const filterTags = tagsParam
            ? tagsParam
                .split(',')
                .map((t) => t.trim())
                .filter(Boolean)
            : undefined;
          sendSuccess(res, env.CORS_ORIGIN, 200, vault.listPages(workspaceId, filterTags));
          return;
        }
        if (method === 'POST') {
          const body = (await readJsonBody(req)) as Parameters<
            KreotionVaultService['createPage']
          >[1];
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            201,
            await vault.createPage(workspaceId, body),
          );
          return;
        }
      }

      const wsTagsMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/tags$/);
      if (wsTagsMatch) {
        const workspaceId = assertUuid(wsTagsMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        if (method === 'GET') {
          sendSuccess(res, env.CORS_ORIGIN, 200, await vault.listWorkspaceTags(workspaceId));
          return;
        }
        if (method === 'POST') {
          const body = (await readJsonBody(req)) as { tag: string };
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            201,
            await vault.createWorkspaceTag(workspaceId, body),
          );
          return;
        }
        if (method === 'PATCH') {
          const body = (await readJsonBody(req)) as { oldTag: string; newTag: string };
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            200,
            await vault.renameWorkspaceTag(workspaceId, body),
          );
          return;
        }
        if (method === 'DELETE') {
          const tagParam = url.searchParams.get('tag') ?? '';
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            200,
            await vault.deleteWorkspaceTag(workspaceId, tagParam),
          );
          return;
        }
      }

      if (method === 'GET' && pathname === '/api/search') {
        const vault = await vaultManager.getService();
        const query = url.searchParams.get('q') ?? '';
        const rawWsId = url.searchParams.get('workspaceId');
        const workspaceId = rawWsId ? assertUuid(rawWsId, 'workspace ID') : undefined;
        const rawLimitParam = url.searchParams.get('limit');
        const parsedLimit =
          rawLimitParam && rawLimitParam.trim() !== '' ? Number(rawLimitParam) : 30;
        const limit = Number.isFinite(parsedLimit) ? parsedLimit : 30;
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.searchPagesGlobal({
            query,
            ...(workspaceId ? { workspaceId } : {}),
            limit,
          }),
        );
        return;
      }

      if (method === 'POST' && pathname === '/api/search/rebuild') {
        const vault = await vaultManager.getService();
        sendSuccess(res, env.CORS_ORIGIN, 200, await vault.rebuildSearchIndex());
        return;
      }

      const wsSearchMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/search$/);
      if (method === 'GET' && wsSearchMatch) {
        const workspaceId = assertUuid(wsSearchMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        const query = url.searchParams.get('q') ?? '';
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.searchPagesGlobal({ query, workspaceId }),
        );
        return;
      }

      const wsRecentMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/recent$/);
      if (wsRecentMatch) {
        const workspaceId = assertUuid(wsRecentMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        if (method === 'GET') {
          const rawLimitParam = url.searchParams.get('limit');
          const parsedLimit =
            rawLimitParam && rawLimitParam.trim() !== '' ? Number(rawLimitParam) : 25;
          const limit = Number.isFinite(parsedLimit) ? parsedLimit : 25;
          sendSuccess(res, env.CORS_ORIGIN, 200, await vault.listRecentPages(workspaceId, limit));
          return;
        }
        if (method === 'DELETE') {
          await vault.clearRecentPages(workspaceId);
          sendSuccess(res, env.CORS_ORIGIN, 200, { cleared: true });
          return;
        }
      }

      const wsRecentItemMatch = pathname.match(
        /^\/api\/workspaces\/([^/]+)\/recent\/([^/]+)$/,
      );
      if (method === 'DELETE' && wsRecentItemMatch) {
        const workspaceId = assertUuid(wsRecentItemMatch[1], 'workspace ID');
        const pageId = assertUuid(wsRecentItemMatch[2], 'page ID');
        const vault = await vaultManager.getService();
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.removeRecentPage(workspaceId, pageId),
        );
        return;
      }

      const wsTasksMatch = pathname.match(/^\/api\/workspaces\/([^/]+)\/tasks$/);
      if (wsTasksMatch) {
        const workspaceId = assertUuid(wsTasksMatch[1], 'workspace ID');
        const vault = await vaultManager.getService();
        if (method === 'GET') {
          sendSuccess(res, env.CORS_ORIGIN, 200, vault.listWorkspaceTasks(workspaceId));
          return;
        }
        if (method === 'POST') {
          const body = await readJsonBody(req);
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            201,
            await vault.createWorkspaceTask(workspaceId, body),
          );
          return;
        }
      }

      const wsTaskItemMatch = pathname.match(
        /^\/api\/workspaces\/([^/]+)\/tasks\/([^/]+)$/,
      );
      if (wsTaskItemMatch) {
        const workspaceId = assertUuid(wsTaskItemMatch[1], 'workspace ID');
        let taskId: string;
        try {
          taskId = decodeURIComponent(wsTaskItemMatch[2] ?? '');
        } catch {
          throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Invalid task ID encoding');
        }
        const vault = await vaultManager.getService();
        if (method === 'PATCH') {
          const body = await readJsonBody(req);
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            200,
            await vault.updateWorkspaceTask(workspaceId, taskId, body),
          );
          return;
        }
        if (method === 'DELETE') {
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            200,
            await vault.deleteWorkspaceTask(workspaceId, taskId),
          );
          return;
        }
      }

      const pageMatch = pathname.match(/^\/api\/pages\/([^/]+)$/);
      if (pageMatch) {
        const pageId = assertUuid(pageMatch[1], 'page ID');
        const vault = await vaultManager.getService();
        if (method === 'PATCH') {
          const body = (await readJsonBody(req)) as Parameters<
            KreotionVaultService['updatePage']
          >[1];
          sendSuccess(
            res,
            env.CORS_ORIGIN,
            200,
            await vault.updatePage(pageId, body),
          );
          return;
        }
        if (method === 'DELETE') {
          await vault.deletePage(pageId);
          sendSuccess(res, env.CORS_ORIGIN, 200, { deleted: true });
          return;
        }
      }

      const pageDuplicateMatch = pathname.match(/^\/api\/pages\/([^/]+)\/duplicate$/);
      if (method === 'POST' && pageDuplicateMatch) {
        const pageId = assertUuid(pageDuplicateMatch[1], 'page ID');
        const vault = await vaultManager.getService();
        sendSuccess(res, env.CORS_ORIGIN, 201, await vault.duplicatePage(pageId));
        return;
      }

      const pageOpenMatch = pathname.match(/^\/api\/pages\/([^/]+)\/open$/);
      if (method === 'POST' && pageOpenMatch) {
        const pageId = assertUuid(pageOpenMatch[1], 'page ID');
        const vault = await vaultManager.getService();
        sendSuccess(res, env.CORS_ORIGIN, 200, await vault.recordPageOpen(pageId));
        return;
      }

      const pageBlocksMatch = pathname.match(/^\/api\/pages\/([^/]+)\/blocks$/);
      if (method === 'GET' && pageBlocksMatch) {
        const pageId = assertUuid(pageBlocksMatch[1], 'page ID');
        const vault = await vaultManager.getService();
        sendSuccess(res, env.CORS_ORIGIN, 200, await vault.getPageDocument(pageId));
        return;
      }

      const pageBlocksSaveMatch = pathname.match(
        /^\/api\/pages\/([^/]+)\/blocks\/save$/,
      );
      if (method === 'POST' && pageBlocksSaveMatch) {
        const pageId = assertUuid(pageBlocksSaveMatch[1], 'page ID');
        const vault = await vaultManager.getService();
        const body = (await readJsonBody(req)) as Parameters<
          KreotionVaultService['savePageBlocks']
        >[1];
        sendSuccess(
          res,
          env.CORS_ORIGIN,
          200,
          await vault.savePageBlocks(pageId, body),
        );
        return;
      }

      const wsAttachUploadMatch = pathname.match(
        /^\/api\/workspaces\/([^/]+)\/attachments$/,
      );
      if (method === 'POST' && wsAttachUploadMatch) {
        const workspaceId = assertUuid(wsAttachUploadMatch[1], 'workspace ID');
        const pageId = assertUuid(url.searchParams.get('pageId') ?? '', 'page ID');
        const blockId = assertUuid(url.searchParams.get('blockId') ?? '', 'block ID');
        const fileName = (url.searchParams.get('fileName')?.trim() || 'attachment').slice(
          0,
          180,
        );
        const rawMediaKind = url.searchParams.get('mediaKind') ?? 'file';
        const mediaKind: MediaKind = MediaKindSchema.parse(rawMediaKind);
        const mimeType =
          req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() ||
          'application/octet-stream';

        const allowedMimes = ALLOWED_MEDIA_MIME_TYPES[mediaKind];
        if (!allowedMimes.includes(mimeType)) {
          throw new ApiHttpError(
            400,
            'VALIDATION_ERROR',
            `Unsupported file type (${mimeType}) for ${mediaKind}`,
          );
        }

        const bytes = await readBinaryBody(req, MAX_MEDIA_BYTES[mediaKind]);
        if (bytes.byteLength === 0) {
          throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Uploaded file cannot be empty');
        }

        const vault = await vaultManager.getService();
        const media = await vault.saveAttachment(workspaceId, {
          pageId,
          blockId,
          fileName,
          mimeType,
          mediaKind,
          bytes,
        });
        sendSuccess(res, env.CORS_ORIGIN, 201, media);
        return;
      }

      const wsAttachReadMatch = pathname.match(
        /^\/api\/workspaces\/([^/]+)\/attachments\/content$/,
      );
      if (method === 'GET' && wsAttachReadMatch) {
        const workspaceId = assertUuid(wsAttachReadMatch[1], 'workspace ID');
        const relPath = url.searchParams.get('path') ?? '';
        if (!relPath) {
          throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Attachment path is required');
        }
        const vault = await vaultManager.getService();
        const file = await vault.readAttachmentByRelativePath(workspaceId, relPath);
        sendBinary(res, env.CORS_ORIGIN, file.buffer, file.mimeType, file.fileName);
        return;
      }

      const attachDeleteMatch = pathname.match(/^\/api\/attachments\/([^/]+)$/);
      if (method === 'DELETE' && attachDeleteMatch) {
        const attachmentId = assertUuid(attachDeleteMatch[1], 'attachment ID');
        const vault = await vaultManager.getService();
        await vault.deleteAttachment(attachmentId);
        sendSuccess(res, env.CORS_ORIGIN, 200, { deleted: true });
        return;
      }

      throw new ApiHttpError(404, 'NOT_FOUND', `Route ${method} ${pathname} not found`);
      };

      // Serialize all vault access through withLock so mutating GETs and switchVault cannot race
      await vaultManager.withLock(dispatch);
    } catch (err) {
      sendError(res, env.CORS_ORIGIN, requestId, mapVaultError(err));
    }
  };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const env = loadEnv();
  const vaultManager = new VaultManager(env.KREOTION_VAULT_PATH);
  const handler = createApiHandler(env, vaultManager);
  const server = createServer((req, res) => {
    void handler(req, res);
  });

  const host = env.HOST ?? '127.0.0.1';
  server.listen(env.PORT, host, () => {
    console.log(
      `[kreotion-api] listening on http://${host}:${String(env.PORT)} (vault: ${env.KREOTION_VAULT_PATH})`,
    );
  });

  const shutdown = (signal: string): void => {
    console.log(`[kreotion-api] received ${signal}, shutting down gracefully...`);
    server.close(() => {
      vaultManager.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}
