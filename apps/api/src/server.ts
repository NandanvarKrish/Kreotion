import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { CreateWorkspaceInputSchema } from '@kreotion/shared';
import { loadEnv, type ApiEnv } from './config/env.js';
import {
  ApiHttpError,
  applyCorsHeaders,
  readJsonBody,
  sendError,
  sendSuccess,
} from './http/response.js';
import {
  createPublicSupabaseClient,
  type SupabaseApiClientFactory,
} from './lib/supabase.js';

interface HealthPayload {
  status: 'ok';
  service: 'kreotion-api';
  environment: string;
  timestamp: string;
}

export function createApiHandler(
  env: ApiEnv,
  clientFactory: SupabaseApiClientFactory = createPublicSupabaseClient,
) {
  return async function handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
  ): Promise<void> {
    const requestId = randomUUID();
    const method = req.method ?? 'GET';
    const rawUrl = req.url ?? '/';
    const pathname = rawUrl.split('?')[0] ?? '/';

    if (method === 'OPTIONS') {
      applyCorsHeaders(res, env.CORS_ORIGIN);
      res.writeHead(204);
      res.end();
      return;
    }

    try {
      if (method === 'GET' && pathname === '/health') {
        const payload: HealthPayload = {
          status: 'ok',
          service: 'kreotion-api',
          environment: env.NODE_ENV,
          timestamp: new Date().toISOString(),
        };
        sendSuccess(res, env.CORS_ORIGIN, 200, payload);
        return;
      }

      if (method === 'GET' && pathname === '/api/workspaces') {
        const supabase = clientFactory(env);
        if (!supabase) {
          throw new ApiHttpError(
            500,
            'INTERNAL_ERROR',
            'Supabase API environment variables are not configured',
          );
        }

        const { data, error } = await supabase
          .from('workspaces')
          .select('id, name, description, slug, icon, created_at, updated_at')
          .eq('is_workspace_open', true)
          .order('created_at', { ascending: true });

        if (error) {
          throw new ApiHttpError(500, 'INTERNAL_ERROR', error.message);
        }

        sendSuccess(res, env.CORS_ORIGIN, 200, data);
        return;
      }

      if (method === 'POST' && pathname === '/api/workspaces') {
        const supabase = clientFactory(env);
        if (!supabase) {
          throw new ApiHttpError(
            500,
            'INTERNAL_ERROR',
            'Supabase API environment variables are not configured',
          );
        }

        const rawBody = await readJsonBody(req);
        const parsed = CreateWorkspaceInputSchema.safeParse(rawBody);
        if (!parsed.success) {
          throw new ApiHttpError(
            400,
            'VALIDATION_ERROR',
            parsed.error.issues[0]?.message ?? 'Invalid workspace payload',
            parsed.error.flatten(),
          );
        }

        const rpcResult = (await supabase.rpc('create_open_workspace', {
          p_name: parsed.data.name,
          p_description: parsed.data.description,
          p_icon: parsed.data.icon ?? null,
        })) as { data: Record<string, unknown> | null; error: { message: string } | null };

        if (rpcResult.error || !rpcResult.data) {
          throw new ApiHttpError(
            400,
            'VALIDATION_ERROR',
            rpcResult.error?.message ?? 'Unable to create workspace',
          );
        }

        sendSuccess(res, env.CORS_ORIGIN, 201, rpcResult.data);
        return;
      }

      throw new ApiHttpError(404, 'NOT_FOUND', `Route ${method} ${pathname} not found`);
    } catch (err) {
      sendError(res, env.CORS_ORIGIN, requestId, err);
    }
  };
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  const env = loadEnv();
  const handler = createApiHandler(env);
  const server = createServer((req, res) => {
    void handler(req, res);
  });

  server.listen(env.PORT, () => {
    console.log(`[kreotion-api] listening on http://localhost:${String(env.PORT)}`);
  });

  const shutdown = (signal: string): void => {
    console.log(`[kreotion-api] received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}
