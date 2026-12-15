import * as React from 'react';
import {
  AlertCircle,
  Download,
  File as FileIcon,
  Film,
  Image as ImageIcon,
  Loader2,
  Music,
  Trash2,
  Upload,
} from 'lucide-react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import type { MediaKind } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useEditorRuntime } from '@/features/editor/context/EditorContext';
import {
  createMediaSignedUrl,
  deletePageMedia,
  uploadPageMedia,
} from '@/features/editor/services/media.service';

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MediaBlockView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const { workspaceId, pageId } = useEditorRuntime();
  const editable = editor.isEditable;

  const rawMediaKind: unknown = node.attrs['mediaKind'];
  const mediaKind: MediaKind =
    rawMediaKind === 'image' ||
    rawMediaKind === 'video' ||
    rawMediaKind === 'audio' ||
    rawMediaKind === 'file'
      ? rawMediaKind
      : 'image';
  const fallbackBlockIdRef = React.useRef<string>(crypto.randomUUID());
  const rawBlockId: unknown = node.attrs['blockId'];
  const blockId =
    typeof rawBlockId === 'string' && rawBlockId
      ? rawBlockId
      : fallbackBlockIdRef.current;
  const mediaId = node.attrs['mediaId'] as string | null;
  const storagePath = node.attrs['storagePath'] as string | null;
  const fileName = node.attrs['fileName'] as string | null;
  const sizeBytes = node.attrs['sizeBytes'] as number | null;
  const caption = String(node.attrs['caption'] ?? '');

  const [signedUrl, setSignedUrl] = React.useState<string | null>(null);
  const [urlError, setUrlError] = React.useState<string | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    let active = true;
    if (!storagePath) {
      setSignedUrl(null);
      return;
    }

    createMediaSignedUrl(storagePath, 3600, workspaceId)
      .then((url) => {
        if (active) {
          setSignedUrl(url);
          setUrlError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setUrlError(
            err instanceof Error ? err.message : 'Unable to resolve attachment URL',
          );
        }
      });

    return () => {
      active = false;
    };
  }, [storagePath, workspaceId]);

  const handleFileSelected = async (file: File) => {
    setUploadError(null);
    setIsUploading(true);
    setUploadProgress(0);
    try {
      const uploaded = await uploadPageMedia({
        workspaceId,
        pageId,
        blockId,
        file,
        mediaKind,
        onProgress: setUploadProgress,
      });
      updateAttributes({
        blockId,
        mediaId: uploaded.id,
        storagePath: uploaded.storagePath,
        fileName: uploaded.fileName,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemove = async () => {
    if (storagePath) {
      try {
        await deletePageMedia(storagePath, mediaId ?? undefined);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : 'Could not delete stored file',
        );
        return;
      }
    }
    deleteNode();
  };

  const acceptMap: Record<MediaKind, string> = {
    image: 'image/png,image/jpeg,image/webp,image/gif,image/svg+xml',
    video: 'video/mp4,video/webm,video/quicktime',
    audio: 'audio/mpeg,audio/wav,audio/ogg,audio/webm',
    file: '*',
  };

  const kindIcons: Record<MediaKind, typeof ImageIcon> = {
    image: ImageIcon,
    video: Film,
    audio: Music,
    file: FileIcon,
  };
  const KindIcon = kindIcons[mediaKind];

  return (
    <NodeViewWrapper
      data-type="media-block"
      contentEditable={false}
      className="my-3 rounded-lg border border-border bg-surface/50 p-3"
    >
      {!storagePath ? (
        <div className="flex flex-col items-center justify-center gap-2.5 rounded-md border border-dashed border-border bg-background/60 px-4 py-6 text-center">
          <input
            ref={fileInputRef}
            type="file"
            accept={acceptMap[mediaKind]}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFileSelected(f);
              e.target.value = '';
            }}
          />
          <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-surface text-muted-foreground">
            {isUploading ? (
              <Loader2 className="h-4 w-4 animate-spin text-accent" />
            ) : (
              <KindIcon className="h-4 w-4" />
            )}
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-foreground capitalize">
              {isUploading ? `Uploading ${mediaKind} (${String(uploadProgress)}%)` : `Upload ${mediaKind}`}
            </p>
            <p className="text-[11px] text-muted-foreground">
              Stored locally inside this workspace&apos;s Attachments directory.
            </p>
          </div>
          {isUploading && (
            <div className="h-1.5 w-48 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-accent transition-all"
                style={{ width: `${String(uploadProgress)}%` }}
              />
            </div>
          )}
          {uploadError && (
            <div className="flex items-center gap-1.5 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{uploadError}</span>
            </div>
          )}
          {editable && !isUploading && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  fileInputRef.current?.click();
                }}
              >
                <Upload className="h-3.5 w-3.5" />
                Choose {mediaKind}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={deleteNode}>
                Remove
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {urlError && (
            <div className="flex items-center gap-1.5 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>{urlError}</span>
            </div>
          )}

          {signedUrl && mediaKind === 'image' && (
            <img
              src={signedUrl}
              alt={caption || fileName || 'Uploaded image'}
              className="max-h-[480px] w-full rounded-md object-contain bg-background"
            />
          )}

          {signedUrl && mediaKind === 'video' && (
            <video
              src={signedUrl}
              controls
              className="max-h-[440px] w-full rounded-md bg-black"
            />
          )}

          {signedUrl && mediaKind === 'audio' && (
            <audio src={signedUrl} controls className="w-full" />
          )}

          {(mediaKind === 'file' || !signedUrl) && (
            <div className="flex items-center justify-between gap-3 rounded-md border border-border-subtle bg-background px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <KindIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-medium text-foreground">
                    {fileName ?? 'Attachment'}
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    {formatBytes(sizeBytes)}
                  </div>
                </div>
              </div>
              {signedUrl && (
                <a
                  href={signedUrl}
                  download={fileName ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground hover:bg-surface-hover"
                >
                  <Download className="h-3 w-3" />
                  Download
                </a>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <Input
              value={caption}
              disabled={!editable}
              onChange={(e) => {
                updateAttributes({ caption: e.target.value });
              }}
              placeholder="Write a caption..."
              className="h-7 border-none bg-transparent px-1 text-xs text-muted-foreground shadow-none focus-visible:ring-0"
            />
            {editable && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                aria-label="Delete media block"
                onClick={() => {
                  void handleRemove();
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      )}
    </NodeViewWrapper>
  );
}
