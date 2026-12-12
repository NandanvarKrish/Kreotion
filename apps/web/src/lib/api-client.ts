import type { ApiErrorEnvelope, ApiSuccessEnvelope } from '@kreotion/shared';

const apiBaseUrl = import.meta.env.VITE_API_URL?.replace(/\/+$/, '') ?? '';

export const isApiServerConfigured = apiBaseUrl.length > 0;

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<T> {
  if (!apiBaseUrl) {
    throw new Error('VITE_API_URL is not configured');
  }

  const response = await fetch(`${apiBaseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const json = (await response.json()) as ApiSuccessEnvelope<T> | ApiErrorEnvelope;

  if (!response.ok || 'error' in json) {
    const message =
      'error' in json ? json.error.message : `Request failed with ${String(response.status)}`;
    throw new Error(message);
  }

  return json.data;
}
