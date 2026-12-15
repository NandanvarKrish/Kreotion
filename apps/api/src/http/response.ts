import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@kreotion/shared';

type ErrorCode = ApiErrorEnvelope['error']['code'];

export class ApiHttpError extends Error {
  readonly statusCode: number;
  readonly code: ErrorCode;
  readonly details?: unknown;

  constructor(
    statusCode: number,
    code: ErrorCode,
    message: string,
    details?: unknown,
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function applyCorsHeaders(
  res: ServerResponse,
  corsOrigin: string,
): void {
  res.setHeader('Access-Control-Allow-Origin', corsOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export function sendSuccess(
  res: ServerResponse,
  corsOrigin: string,
  statusCode: number,
  data: unknown,
): void {
  applyCorsHeaders(res, corsOrigin);
  const payload: ApiSuccessEnvelope<unknown> = { data };
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

const SANDBOXED_BINARY_MIME_TYPES = new Set([
  'image/svg+xml',
  'text/html',
  'application/xhtml+xml',
  'application/xml',
  'text/xml',
]);

export function sendBinary(
  res: ServerResponse,
  corsOrigin: string,
  buffer: Buffer,
  mimeType: string,
  fileName: string,
): void {
  applyCorsHeaders(res, corsOrigin);
  const safeDispositionName = fileName.replace(/["\r\n]/g, '_');
  const normalizedMime = mimeType.split(';')[0]?.trim().toLowerCase() || 'application/octet-stream';
  const requiresSandbox = SANDBOXED_BINARY_MIME_TYPES.has(normalizedMime);
  res.writeHead(200, {
    'Content-Type': mimeType,
    'Content-Length': String(buffer.byteLength),
    'Content-Disposition': `${requiresSandbox ? 'attachment' : 'inline'}; filename="${safeDispositionName}"`,
    ...(requiresSandbox
      ? { 'Content-Security-Policy': "sandbox; default-src 'none'" }
      : {}),
    'Cache-Control': 'private, max-age=300',
  });
  res.end(buffer);
}

export function sendError(
  res: ServerResponse,
  corsOrigin: string,
  requestId: string,
  err: unknown,
): void {
  applyCorsHeaders(res, corsOrigin);
  if (err instanceof ApiHttpError) {
    const payload: ApiErrorEnvelope = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        requestId,
      },
    };
    res.writeHead(err.statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
    });
    res.end(JSON.stringify(payload));
    return;
  }

  const message =
    process.env['NODE_ENV'] === 'production'
      ? 'Internal server error'
      : 'Internal server error';
  if (err instanceof Error && process.env['NODE_ENV'] !== 'test') {
    console.error(`[kreotion-api] ${requestId}:`, err);
  }
  const payload: ApiErrorEnvelope = {
    error: {
      code: 'INTERNAL_ERROR',
      message,
      requestId,
    },
  };
  res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

const MAX_JSON_BODY_BYTES = 2 * 1024 * 1024;
const MAX_BINARY_BODY_BYTES = 55 * 1024 * 1024;

export async function readBinaryBody(
  req: IncomingMessage,
  maxBytes = MAX_BINARY_BODY_BYTES,
): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > maxBytes) {
      throw new ApiHttpError(413, 'VALIDATION_ERROR', 'Request payload too large');
    }
    chunks.push(buf);
  }

  return Buffer.concat(chunks);
}

export async function readJsonBody(
  req: IncomingMessage,
  maxBytes = MAX_JSON_BODY_BYTES,
): Promise<unknown> {
  const buffer = await readBinaryBody(req, maxBytes);
  const raw = buffer.toString('utf-8').trim();
  if (!raw) return {};

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Invalid JSON request body');
  }
}
