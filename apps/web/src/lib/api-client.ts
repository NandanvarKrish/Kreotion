import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@kreotion/shared';

const apiBaseUrl = import.meta.env.VITE_API_URL?.replace(/\/+$/, '') ?? '';

export function resolveApiUrl(path: string): string {
  return apiBaseUrl ? `${apiBaseUrl}${path}` : path;
}

export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<T> {
  let response: Response;
  try {
    const signal =
      typeof AbortSignal !== 'undefined' &&
      typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(15_000)
        : undefined;
    response = await fetch(resolveApiUrl(path), {
      method: options.method ?? 'GET',
      ...(options.body !== undefined
        ? {
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(options.body),
          }
        : {}),
      ...(signal ? { signal } : {}),
    });
  } catch {
    throw new Error(
      'Unable to reach the local KREOTION vault server (apps/api). Start it with "npm run dev" or "npm run dev:api".',
    );
  }

  let json: ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  try {
    json = (await response.json()) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;
  } catch {
    throw new ApiRequestError(
      response.status,
      'INTERNAL_ERROR',
      `Unexpected response from vault server (HTTP ${String(response.status)})`,
    );
  }

  if (!response.ok || 'error' in json) {
    const code = 'error' in json ? json.error.code : 'INTERNAL_ERROR';
    const message =
      'error' in json ? json.error.message : `Request failed with ${String(response.status)}`;
    throw new ApiRequestError(response.status, code, message);
  }

  return json.data;
}
