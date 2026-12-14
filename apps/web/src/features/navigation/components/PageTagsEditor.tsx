import * as React from 'react';
import { Check, Hash, Plus, Tag, X } from 'lucide-react';
import {
  normalizeTagList,
  normalizeTagName,
  type WorkspaceTagSummary,
} from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { useShellStore } from '@/stores/shell.store';
import { cn } from '@/lib/utils';

interface PageTagsEditorProps {
  pageId: string;
  pageTags: string[];
  workspaceTags: WorkspaceTagSummary[];
  onUpdatePageTags?: (pageId: string, tags: string[]) => Promise<unknown>;
}

export function PageTagsEditor({
  pageId,
  pageTags,
  workspaceTags,
  onUpdatePageTags,
}: PageTagsEditorProps) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState('');
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const selectedTags = useShellStore((s) => s.selectedTags);
  const toggleSelectedTag = useShellStore((s) => s.toggleSelectedTag);

  const assignedTags = React.useMemo(() => normalizeTagList(pageTags), [pageTags]);
  const assignedSet = React.useMemo(() => new Set(assignedTags), [assignedTags]);

  const normalizedQuery = React.useMemo(() => normalizeTagName(query), [query]);

  const filteredSuggestions = React.useMemo(() => {
    const q = query.trim().replace(/^#+/, '').toLowerCase();
    return workspaceTags.filter((item) => {
      if (!q) return true;
      return item.tag.includes(q);
    });
  }, [query, workspaceTags]);

  const hasExactExisting = React.useMemo(
    () =>
      Boolean(
        normalizedQuery &&
          workspaceTags.some((item) => item.tag === normalizedQuery),
      ),
    [normalizedQuery, workspaceTags],
  );

  const commitTags = React.useCallback(
    async (nextTags: string[]) => {
      if (!onUpdatePageTags) return;
      setErrorMsg(null);
      setIsSaving(true);
      try {
        await onUpdatePageTags(pageId, normalizeTagList(nextTags));
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to save tag update');
      } finally {
        setIsSaving(false);
      }
    },
    [onUpdatePageTags, pageId],
  );

  const handleToggleTag = React.useCallback(
    async (tag: string) => {
      const nextTags = assignedSet.has(tag)
        ? assignedTags.filter((t) => t !== tag)
        : [...assignedTags, tag];
      await commitTags(nextTags);
    },
    [assignedSet, assignedTags, commitTags],
  );

  const handleCreateOrAddFromInput = React.useCallback(async () => {
    if (!normalizedQuery) return;
    if (!assignedSet.has(normalizedQuery)) {
      await commitTags([...assignedTags, normalizedQuery]);
    }
    setQuery('');
  }, [assignedSet, assignedTags, commitTags, normalizedQuery]);

  if (!onUpdatePageTags && assignedTags.length === 0) {
    return null;
  }

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Page tags"
      data-testid="page-tags-bar"
    >
      {assignedTags.map((tag) => {
        const isFiltered = selectedTags.includes(tag);
        return (
          <span
            key={tag}
            className={cn(
              'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs transition-colors',
              isFiltered
                ? 'border-accent/40 bg-accent/10 text-foreground'
                : 'border-border bg-surface text-muted-foreground hover:text-foreground',
            )}
          >
            <button
              type="button"
              onClick={() => {
                toggleSelectedTag(tag);
              }}
              className="inline-flex items-center gap-1 font-medium"
              title={`Filter sidebar by #${tag}`}
            >
              <Hash className="h-3 w-3 text-muted-foreground" />
              <span>{tag}</span>
            </button>
            {onUpdatePageTags && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => {
                  void handleToggleTag(tag);
                }}
                className="ml-0.5 rounded p-0.5 text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
                aria-label={`Remove tag ${tag}`}
              >
                <X className="h-2.5 w-2.5" />
              </button>
            )}
          </span>
        );
      })}

      {onUpdatePageTags && (
        <Popover
          open={open}
          onOpenChange={(nextOpen) => {
            setOpen(nextOpen);
            if (!nextOpen) {
              setQuery('');
              setErrorMsg(null);
            }
          }}
        >
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              aria-label="Add tag"
            >
              <Plus className="h-3 w-3" />
              <span>{assignedTags.length === 0 ? 'Add tags' : 'Add tag'}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-64 p-2">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 px-1 text-[11px] font-medium text-muted-foreground">
                <Tag className="h-3 w-3" />
                <span>Select or create tags</span>
              </div>

              <Input
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && normalizedQuery) {
                    e.preventDefault();
                    void handleCreateOrAddFromInput();
                  } else if (e.key === 'Escape') {
                    setOpen(false);
                  }
                }}
                placeholder="Type tag name and press Enter..."
                aria-label="Tag name input"
                autoFocus
                className="h-8 text-xs"
              />

              {errorMsg && (
                <p className="px-1 text-[11px] text-destructive" role="alert">
                  {errorMsg}
                </p>
              )}

              {normalizedQuery && !hasExactExisting && (
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => {
                    void handleCreateOrAddFromInput();
                  }}
                  className="flex w-full items-center gap-2 rounded-md bg-surface px-2 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-surface-hover disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5 text-accent" />
                  <span>
                    Create &amp; add <strong>#{normalizedQuery}</strong>
                  </span>
                </button>
              )}

              <div className="max-h-44 space-y-0.5 overflow-y-auto">
                {filteredSuggestions.length === 0 && !normalizedQuery && (
                  <p className="px-2 py-3 text-center text-xs text-muted-foreground">
                    No tags yet. Type above to create one.
                  </p>
                )}

                {filteredSuggestions.map((item) => {
                  const isAssigned = assignedSet.has(item.tag);
                  return (
                    <button
                      key={item.tag}
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        void handleToggleTag(item.tag);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-surface-hover disabled:opacity-50',
                        isAssigned && 'bg-surface-hover/70 font-medium text-foreground',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <Hash className="h-3 w-3 shrink-0 text-muted-foreground" />
                        <span className="truncate">{item.tag}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>{item.pageCount}</span>
                        {isAssigned && <Check className="h-3 w-3 text-accent" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </PopoverContent>
        </Popover>
      )}
    </div>
  );
}
