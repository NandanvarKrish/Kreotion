import {
  ALLOWED_MEDIA_MIME_TYPES,
  MAX_MEDIA_BYTES,
  type MediaKind,
  type PageMedia,
} from '@kreotion/shared';
import { getSupabaseClient } from '@/lib/supabase';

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

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'asset';
}

function uploadViaSignedUrlWithProgress(
  signedUrl: string,
  file: File,
  onProgress?: (percent: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', signedUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100);
        resolve();
      } else {
        reject(new Error(`Storage upload failed with status ${String(xhr.status)}`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error during file upload'));
    };

    xhr.send(file);
  });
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

  const supabase = getSupabaseClient();
  const safeName = sanitizeFileName(input.file.name);
  const storagePath = `workspaces/${input.workspaceId}/pages/${input.pageId}/${input.blockId}/${crypto.randomUUID()}-${safeName}`;

  const { data: signedData, error: signError } = await supabase.storage
    .from('workspace-assets')
    .createSignedUploadUrl(storagePath);

  if (signError) throw signError;

  await uploadViaSignedUrlWithProgress(
    signedData.signedUrl,
    input.file,
    input.onProgress,
  );

  const { data: mediaRow, error: insertError } = await supabase
    .from('page_media')
    .insert({
      workspace_id: input.workspaceId,
      page_id: input.pageId,
      block_id: input.blockId,
      storage_path: storagePath,
      file_name: input.file.name,
      mime_type: input.file.type || 'application/octet-stream',
      size_bytes: input.file.size,
      media_kind: mediaKind,
      uploaded_by: null,
    })
    .select('*')
    .single();

  if (insertError) {
    await supabase.storage.from('workspace-assets').remove([storagePath]);
    throw insertError;
  }

  return {
    id: mediaRow.id,
    workspaceId: mediaRow.workspace_id,
    pageId: mediaRow.page_id,
    blockId: mediaRow.block_id,
    storagePath: mediaRow.storage_path,
    fileName: mediaRow.file_name,
    mimeType: mediaRow.mime_type,
    sizeBytes: mediaRow.size_bytes,
    mediaKind: mediaRow.media_kind,
    uploadedBy: mediaRow.uploaded_by,
    createdAt: mediaRow.created_at,
  };
}

export async function createMediaSignedUrl(
  storagePath: string,
  expiresInSeconds = 3600,
): Promise<string> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.storage
    .from('workspace-assets')
    .createSignedUrl(storagePath, expiresInSeconds);

  if (error) throw error;
  return data.signedUrl;
}

export async function deletePageMedia(
  storagePath: string,
  mediaId?: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error: storageError } = await supabase.storage
    .from('workspace-assets')
    .remove([storagePath]);
  if (storageError) throw storageError;

  if (mediaId) {
    const { error: dbError } = await supabase
      .from('page_media')
      .delete()
      .eq('id', mediaId);
    if (dbError) throw dbError;
  }
}
