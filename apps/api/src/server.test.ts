import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiEnv } from './config/env.js';
import { createApiHandler, VaultManager } from './server.js';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'kreotion-api-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

function invokeHandler(
  handler: ReturnType<typeof createApiHandler>,
  options: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<{ statusCode: number; body: unknown }> {
  return new Promise((resolve) => {
    const bodyText =
      options.body !== undefined ? JSON.stringify(options.body) : '';
    const stream = Readable.from(bodyText ? [Buffer.from(bodyText, 'utf-8')] : []);
    const req = Object.assign(stream, {
      method: options.method,
      url: options.url,
      headers: options.headers ?? {},
    }) as unknown as IncomingMessage;

    let statusCode = 200;
    const chunks: Buffer[] = [];
    const res = {
      setHeader: vi.fn(),
      writeHead: (code: number) => {
        statusCode = code;
        return res;
      },
      end: (chunk?: string | Buffer) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf-8'));
        }
        const rawResponse = Buffer.concat(chunks).toString('utf-8');
        resolve({
          statusCode,
          body: rawResponse ? (JSON.parse(rawResponse) as unknown) : null,
        });
      },
    } as unknown as ServerResponse;

    void handler(req, res);
  });
}

describe('KREOTION Local Vault HTTP API', () => {
  it('initializes local vault, serves /health, and performs workspace/page/block CRUD', async () => {
    const vaultDir = await makeTempDir();
    const env: ApiEnv = {
      NODE_ENV: 'test',
      PORT: 4000,
      CORS_ORIGIN: 'http://localhost:5173',
      KREOTION_VAULT_PATH: vaultDir,
    };
    const manager = new VaultManager(vaultDir, null);
    const handler = createApiHandler(env, manager);

    const health = await invokeHandler(handler, { method: 'GET', url: '/health' });
    expect(health.statusCode).toBe(200);
    expect((health.body as { data: { vaultRoot: string } }).data.vaultRoot).toBe(
      path.resolve(vaultDir),
    );

    const createWs = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/workspaces',
      body: { name: 'Local Space', description: 'Notes', icon: 'K' },
    });
    expect(createWs.statusCode).toBe(201);
    const wsId = (createWs.body as { data: { id: string } }).data.id;

    const createPage = await invokeHandler(handler, {
      method: 'POST',
      url: `/api/workspaces/${wsId}/pages`,
      body: { title: 'Daily Note', visibility: 'workspace' },
    });
    expect(createPage.statusCode).toBe(201);
    const pageId = (createPage.body as { data: { id: string } }).data.id;

    const saveBlocks = await invokeHandler(handler, {
      method: 'POST',
      url: `/api/pages/${pageId}/blocks/save`,
      body: {
        expectedDocVersion: 1,
        upserts: [
          {
            id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
            parentBlockId: null,
            type: 'paragraph',
            orderKey: 'a0',
            content: { content: [{ type: 'text', text: 'Saved via HTTP API' }] },
            props: {},
            plainText: 'Saved via HTTP API',
          },
        ],
        deleteIds: [],
      },
    });
    expect(saveBlocks.statusCode).toBe(200);

    const search = await invokeHandler(handler, {
      method: 'GET',
      url: `/api/workspaces/${wsId}/search?q=HTTP`,
    });
    expect(search.statusCode).toBe(200);
    expect((search.body as { data: Array<{ pageId: string }> }).data).toHaveLength(1);

    manager.close();
  });

  it('returns 404 NOT_FOUND for unknown routes', async () => {
    const vaultDir = await makeTempDir();
    const env: ApiEnv = {
      NODE_ENV: 'test',
      PORT: 4000,
      CORS_ORIGIN: 'http://localhost:5173',
      KREOTION_VAULT_PATH: vaultDir,
    };
    const manager = new VaultManager(vaultDir, null);
    const handler = createApiHandler(env, manager);

    const res = await invokeHandler(handler, {
      method: 'GET',
      url: '/api/unknown',
    });
    expect(res.statusCode).toBe(404);
    expect((res.body as { error: { code: string } }).error.code).toBe('NOT_FOUND');

    manager.close();
  });

  it('rejects attachment reads outside Attachments/, disallows unsafe MIME uploads, and handles malformed URLs safely', async () => {
    const vaultDir = await makeTempDir();
    const env: ApiEnv = {
      NODE_ENV: 'test',
      PORT: 4000,
      CORS_ORIGIN: 'http://localhost:3000',
      KREOTION_VAULT_PATH: vaultDir,
    };
    const manager = new VaultManager(vaultDir, null);
    const handler = createApiHandler(env, manager);

    const createWs = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/workspaces',
      body: { name: 'Security Test Space', description: 'Checks', icon: 'S' },
    });
    const wsId = (createWs.body as { data: { id: string } }).data.id;

    // Reading workspace.json via attachment endpoint must fail
    const leakAttempt = await invokeHandler(handler, {
      method: 'GET',
      url: `/api/workspaces/${wsId}/attachments/content?path=workspace.json`,
    });
    expect([400, 404]).toContain(leakAttempt.statusCode);

    // Malformed URL encoding returns 400 rather than hanging/500
    const badTask = await invokeHandler(handler, {
      method: 'DELETE',
      url: `/api/workspaces/${wsId}/tasks/%E0%A4%A`,
    });
    expect(badTask.statusCode).toBe(400);

    // Disallowed MIME upload on attachment endpoint returns 400
    const createPage = await invokeHandler(handler, {
      method: 'POST',
      url: `/api/workspaces/${wsId}/pages`,
      body: { title: 'Attach Test', visibility: 'workspace' },
    });
    const pageId = (createPage.body as { data: { id: string } }).data.id;
    const badUpload = await invokeHandler(handler, {
      method: 'POST',
      url: `/api/workspaces/${wsId}/attachments?pageId=${pageId}&blockId=aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1&mediaKind=image&fileName=evil.html`,
      headers: { 'content-type': 'text/html' },
      body: '<script>alert(1)</script>',
    });
    expect(badUpload.statusCode).toBe(400);

    manager.close();
  });
});
