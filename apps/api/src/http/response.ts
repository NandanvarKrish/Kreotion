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

  const message = err instanceof Error ? err.message : 'Unexpected server error';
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

const MAX_BODY_BYTES = 64 * 1024;

export async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    totalBytes += buf.length;
    if (totalBytes > MAX_BODY_BYTES) {
      throw new ApiHttpError(413, 'VALIDATION_ERROR', 'Request payload too large');
    }
    chunks.push(buf);
  }

  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) return {};

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    throw new ApiHttpError(400, 'VALIDATION_ERROR', 'Malformed JSON body');
  }
}
