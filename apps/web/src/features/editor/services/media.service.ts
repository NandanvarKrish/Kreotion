import {
  ALLOWED_MEDIA_MIME_TYPES,
  MAX_MEDIA_BYTES,
  type ApiErrorEnvelope,
  type ApiSuccessEnvelope,
  type MediaKind,
  type PageMedia,
} from '@kreotion/shared';
import { apiRequest, resolveApiUrl } from '@/lib/api-client';

export function inferMediaKind(mimeType: string): MediaKind {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'file';
}

export function validateMediaFile(file: File, kind: MediaKind): void {
  const allowed = ALLOWED_MEDIA_MIME_TYPES[kind];
  if (!allowed.includes(file.type)) {
    throw new Error(
      `Unsupported ${kind} file type (${file.type || 'unknown'}). Allowed: ${allowed.join(', ')}`,
    );
  }
  const maxBytes = MAX_MEDIA_BYTES[kind];
  if (file.size <= 0 || file.size > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`File size must be between 1 byte and ${String(maxMb)} MB.`);
  }
}

export interface UploadPageMediaInput {
  workspaceId: string;
  pageId: string;
  blockId: string;
  file: File;
  mediaKind?: MediaKind;
  onProgress?: (percent: number) => void;
}

export async function uploadPageMedia(
  input: UploadPageMediaInput,
): Promise<PageMedia> {
  const mediaKind = input.mediaKind ?? inferMediaKind(input.file.type);
  validateMediaFile(input.file, mediaKind);

  const params = new URLSearchParams({
    pageId: input.pageId,
    blockId: input.blockId,
    fileName: input.file.name,
    mediaKind,
  });
  const url = resolveApiUrl(
    `/api/workspaces/${input.workspaceId}/attachments?${params.toString()}`,
  );

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader(
      'Content-Type',
      input.file.type || 'application/octet-stream',
    );

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && input.onProgress) {
        input.onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as
          | ApiSuccessEnvelope<PageMedia>
          | ApiErrorEnvelope;
        if (xhr.status >= 200 && xhr.status < 300 && 'data' in parsed) {
          input.onProgress?.(100);
          resolve(parsed.data);
          return;
        }
        const message =
          'error' in parsed
            ? parsed.error.message
            : `Upload failed with status ${String(xhr.status)}`;
        reject(new Error(message));
      } catch {
        reject(new Error(`Upload failed with status ${String(xhr.status)}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading attachment to local vault'));
    };

    xhr.send(input.file);
  });
}

export async function createMediaSignedUrl(
  storagePath: string,
  _expiresInSeconds = 3600,
  workspaceId?: string,
): Promise<string> {
  if (/^https?:\/\//i.test(storagePath)) {
    return Promise.resolve(storagePath);
  }
  if (!workspaceId) {
    return Promise.reject(
      new Error('Workspace ID is required to resolve local vault attachment'),
    );
  }
  const url = resolveApiUrl(
    `/api/workspaces/${workspaceId}/attachments/content?path=${encodeURIComponent(storagePath)}`,
  );
  return Promise.resolve(url);
}

export async function deletePageMedia(
  _storagePath: string,
  mediaId?: string,
): Promise<void> {
  if (!mediaId) return;
  await apiRequest<{ deleted: boolean }>(`/api/attachments/${mediaId}`, {
    method: 'DELETE',
  });
}
