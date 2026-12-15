import * as React from 'react';
import { AppWindow, ExternalLink, Trash2 } from 'lucide-react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { isSafeLinkUrl } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

function isAllowedHttpUrl(rawUrl: string): boolean {
  if (!isSafeLinkUrl(rawUrl)) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (
      typeof window !== 'undefined' &&
      parsed.origin === window.location.origin
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function normalizeEmbedUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (
      (parsed.hostname === 'www.youtube.com' || parsed.hostname === 'youtube.com') &&
      parsed.searchParams.get('v')
    ) {
      return `https://www.youtube.com/embed/${encodeURIComponent(parsed.searchParams.get('v') ?? '')}`;
    }
    if (parsed.hostname === 'youtu.be' && parsed.pathname.length > 1) {
      return `https://www.youtube.com/embed/${encodeURIComponent(parsed.pathname.slice(1))}`;
    }
    if (parsed.hostname === 'vimeo.com' && /^\/\d+$/.test(parsed.pathname)) {
      return `https://player.vimeo.com/video/${encodeURIComponent(parsed.pathname.slice(1))}`;
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
}

export function EmbedBlockView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const url = String(node.attrs['url'] ?? '');
  const height = Number(node.attrs['height'] ?? 360);
  const editable = editor.isEditable;

  const [draftUrl, setDraftUrl] = React.useState(url);
  const [urlError, setUrlError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setDraftUrl(url);
  }, [url]);

  const handleSubmit = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isAllowedHttpUrl(draftUrl)) {
      setUrlError('Enter a valid external http(s):// URL to embed.');
      return;
    }
    setUrlError(null);
    updateAttributes({ url: normalizeEmbedUrl(draftUrl.trim()) });
  };

  return (
    <NodeViewWrapper
      data-type="embed-block"
      contentEditable={false}
      className="my-3 overflow-hidden rounded-lg border border-border bg-surface/50"
    >
      {!url ? (
        <form onSubmit={handleSubmit} className="space-y-2 p-3">
          <div className="flex items-center gap-2">
            <AppWindow className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input
              value={draftUrl}
              disabled={!editable}
              onChange={(e) => {
                setDraftUrl(e.target.value);
              }}
              placeholder="Paste embed URL (YouTube, Vimeo, Figma, or https://...)"
              className="h-8 flex-1 text-xs"
            />
            {editable && (
              <>
                <Button type="submit" size="sm">
                  Embed
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={deleteNode}>
                  Cancel
                </Button>
              </>
            )}
          </div>
          {urlError && <p className="text-xs text-destructive">{urlError}</p>}
        </form>
      ) : (
        <div>
          <div className="flex items-center justify-between border-b border-border-subtle px-3 py-1.5 text-xs text-muted-foreground">
            <span className="truncate">{url}</span>
            <div className="flex items-center gap-1">
              {isSafeLinkUrl(url) && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded p-1 hover:bg-surface-hover hover:text-foreground"
                  aria-label="Open embedded source"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {editable && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                  onClick={deleteNode}
                  aria-label="Delete embed"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          </div>
          {isAllowedHttpUrl(url) && (
            <iframe
              src={url}
              title="Embedded content"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              style={{ height: `${String(height)}px` }}
              className="w-full border-0 bg-background"
              loading="lazy"
            />
          )}
        </div>
      )}
    </NodeViewWrapper>
  );
}
