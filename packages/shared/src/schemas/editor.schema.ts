import { z } from 'zod';

export const BlockTypeSchema = z.enum([
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'taskList',
  'toggleBlock',
  'blockquote',
  'calloutBlock',
  'horizontalRule',
  'codeBlock',
  'mediaBlock',
  'bookmarkBlock',
  'embedBlock',
  'table',
  'equationBlock',
  'tocBlock',
  'breadcrumbBlock',
]);
export type BlockType = z.infer<typeof BlockTypeSchema>;

export const MediaKindSchema = z.enum(['image', 'video', 'audio', 'file']);
export type MediaKind = z.infer<typeof MediaKindSchema>;

export const BlockRecordSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  pageId: z.string().uuid(),
  parentBlockId: z.string().uuid().nullable(),
  type: z.string().min(1).max(64),
  orderKey: z.string().min(1),
  content: z.record(z.unknown()),
  props: z.record(z.unknown()),
  plainText: z.string(),
  version: z.number().int().positive(),
  isDeleted: z.boolean(),
  createdBy: z.string().uuid().nullable(),
  updatedBy: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type BlockRecord = z.infer<typeof BlockRecordSchema>;

export const BlockUpsertPayloadSchema = z.object({
  id: z.string().uuid(),
  parentBlockId: z.string().uuid().nullable(),
  type: z.string().min(1).max(64),
  orderKey: z.string().min(1),
  content: z.record(z.unknown()),
  props: z.record(z.unknown()),
  plainText: z.string(),
});
export type BlockUpsertPayload = z.infer<typeof BlockUpsertPayloadSchema>;

export const PageMediaSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  pageId: z.string().uuid(),
  blockId: z.string().uuid(),
  storagePath: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  sizeBytes: z.number().int().positive(),
  mediaKind: MediaKindSchema,
  uploadedBy: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
});
export type PageMedia = z.infer<typeof PageMediaSchema>;

export const ALLOWED_MEDIA_MIME_TYPES: Record<MediaKind, readonly string[]> = {
  image: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  audio: ['audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm'],
  file: [
    'application/pdf',
    'text/plain',
    'text/markdown',
    'text/csv',
    'application/json',
    'application/zip',
    'image/png',
    'image/jpeg',
    'image/webp',
  ],
};

export const MAX_MEDIA_BYTES: Record<MediaKind, number> = {
  image: 10 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  audio: 25 * 1024 * 1024,
  file: 25 * 1024 * 1024,
};

export function isSafeLinkUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

/**
 * Normalizes and validates user-entered external URLs.
 * Supports explicit http(s)/mailto URLs and bare hostnames (e.g. "openai.com"),
 * while rejecting javascript:, data:, vbscript:, file:, and malformed inputs.
 */
export function normalizeExternalLinkUrl(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;

  // Reject any explicit dangerous or unsupported scheme immediately
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    const scheme = (schemeMatch[1] ?? '').toLowerCase();
    if (scheme !== 'http' && scheme !== 'https' && scheme !== 'mailto') {
      return null;
    }
    return isSafeLinkUrl(trimmed) ? trimmed : null;
  }

  // Allow bare domains like "openai.com/docs" by defaulting to https://
  if (/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:[/:?#].*)?$/.test(trimmed)) {
    const withHttps = `https://${trimmed}`;
    return isSafeLinkUrl(withHttps) ? withHttps : null;
  }

  return null;
}
