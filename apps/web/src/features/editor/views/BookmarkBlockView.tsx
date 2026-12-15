import * as React from 'react';
import { ExternalLink, Globe, Trash2 } from 'lucide-react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { isSafeLinkUrl } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function BookmarkBlockView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const url = String(node.attrs['url'] ?? '');
  const title = String(node.attrs['title'] ?? '');
  const description = String(node.attrs['description'] ?? '');
  const editable = editor.isEditable;

  const [draftUrl, setDraftUrl] = React.useState(url);
  const [urlError, setUrlError] = React.useState<string | null>(null);

  React.useEffect(() => {
    setDraftUrl(url);
  }, [url]);

  const handleSaveUrl = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = draftUrl.trim();
    if (!isSafeLinkUrl(trimmed) || !/^https?:\/\//i.test(trimmed)) {
      setUrlError('Enter a valid http:// or https:// URL.');
      return;
    }
    setUrlError(null);
    const parsed = new URL(trimmed);
    updateAttributes({
      url: parsed.toString(),
      title: title || parsed.hostname,
    });
  };

  if (!url) {
    return (
      <NodeViewWrapper
        data-type="bookmark-block"
        contentEditable={false}
        className="my-2 rounded-lg border border-border bg-surface/60 p-3"
      >
        <form onSubmit={handleSaveUrl} className="space-y-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
            <Input
              value={draftUrl}
              disabled={!editable}
              onChange={(e) => {
                setDraftUrl(e.target.value);
              }}
              placeholder="Paste URL (https://...) to create bookmark"
              className="h-8 flex-1 text-xs"
            />
            {editable && (
              <>
                <Button type="submit" size="sm">
                  Save
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={deleteNode}>
                  Cancel
                </Button>
              </>
            )}
          </div>
          {urlError && <p className="text-xs text-destructive">{urlError}</p>}
        </form>
      </NodeViewWrapper>
    );
  }

  let hostname = url;
  try {
    hostname = new URL(url).hostname;
  } catch {
    // Keep raw URL fallback
  }

  return (
    <NodeViewWrapper
      data-type="bookmark-block"
      contentEditable={false}
      className="my-2 flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-subtle transition-colors hover:bg-surface-hover/50"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <input
          type="text"
          disabled={!editable}
          value={title || hostname}
          onChange={(e) => {
            updateAttributes({ title: e.target.value });
          }}
          aria-label="Bookmark title"
          className="w-full bg-transparent text-[13px] font-semibold text-foreground outline-none"
        />
        <input
          type="text"
          disabled={!editable}
          value={description}
          onChange={(e) => {
            updateAttributes({ description: e.target.value });
          }}
          placeholder="Add a description..."
          aria-label="Bookmark description"
          className="w-full bg-transparent text-xs text-muted-foreground outline-none placeholder:text-muted-foreground/70"
        />
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Globe className="h-3 w-3" />
          <span className="truncate">{url}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {isSafeLinkUrl(url) && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            aria-label="Open bookmark URL"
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
            aria-label="Delete bookmark"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    </NodeViewWrapper>
  );
}
