import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ApiEnv } from './config/env.js';
import { createApiHandler } from './server.js';

const TEST_ENV: ApiEnv = {
  NODE_ENV: 'test',
  PORT: 4000,
  CORS_ORIGIN: 'http://localhost:5173',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'test-anon-key',
};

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
    let rawResponse = '';
    const res = {
      setHeader: vi.fn(),
      writeHead: (code: number) => {
        statusCode = code;
        return res;
      },
      end: (chunk?: string) => {
        rawResponse += chunk ?? '';
        resolve({
          statusCode,
          body: rawResponse ? (JSON.parse(rawResponse) as unknown) : null,
        });
      },
    } as unknown as ServerResponse;

    void handler(req, res);
  });
}

function createMockSupabase(): SupabaseClient {
  const orderMock = vi.fn().mockResolvedValue({
    data: [
      {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Kreotion Workspace',
        description: 'Open workspace',
        slug: 'kreotion-workspace-abc123',
        icon: 'K',
        created_at: '2026-12-08T00:00:00.000Z',
        updated_at: '2026-12-08T00:00:00.000Z',
      },
    ],
    error: null,
  });

  return {
    from: vi.fn().mockReturnValue({
      select: () => ({
        eq: () => ({
          order: orderMock,
        }),
      }),
    }),
    rpc: vi.fn().mockImplementation((fnName: string, params: Record<string, unknown>) => {
      if (fnName === 'create_open_workspace') {
        return Promise.resolve({
          data: {
            id: '22222222-2222-4222-8222-222222222222',
            name: params['p_name'],
            description: params['p_description'],
            slug: 'new-space-123456',
            icon: params['p_icon'],
            is_workspace_open: true,
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    }),
  } as unknown as SupabaseClient;
}

describe('KREOTION API Service (No-Login Open Workspace Mode)', () => {
  it('returns 200 for /health', async () => {
    const handler = createApiHandler(TEST_ENV);
    const res = await invokeHandler(handler, { method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    expect((res.body as { data: { status: string } }).data.status).toBe('ok');
  });

  it('lists open workspaces without requiring authentication headers', async () => {
    const mockClient = createMockSupabase();
    const handler = createApiHandler(TEST_ENV, () => mockClient);

    const res = await invokeHandler(handler, {
      method: 'GET',
      url: '/api/workspaces',
    });

    expect(res.statusCode).toBe(200);
    const rows = (res.body as { data: Array<{ name: string }> }).data;
    expect(rows[0]?.name).toBe('Kreotion Workspace');
  });

  it('validates workspace input and creates open workspace via create_open_workspace RPC', async () => {
    const mockClient = createMockSupabase();
    const handler = createApiHandler(TEST_ENV, () => mockClient);

    const invalidRes = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/workspaces',
      body: { name: '   ' },
    });
    expect(invalidRes.statusCode).toBe(400);

    const validRes = await invokeHandler(handler, {
      method: 'POST',
      url: '/api/workspaces',
      body: { name: 'Product Notes', description: 'Specs & docs', icon: '📚' },
    });
    expect(validRes.statusCode).toBe(201);
    const created = (validRes.body as { data: { name: string } }).data;
    expect(created.name).toBe('Product Notes');
  });
});
