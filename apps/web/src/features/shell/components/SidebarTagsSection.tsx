import * as React from 'react';
import {
  Check,
  ChevronRight,
  Hash,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  normalizeTagName,
  type PageNode,
  type WorkspaceTagSummary,
} from '@kreotion/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { cn } from '@/lib/utils';

interface SidebarTagsSectionProps {
  tags: WorkspaceTagSummary[];
  activePages: PageNode[];
  onCreateTag?: (tag: string) => Promise<unknown>;
  onRenameTag?: (oldTag: string, newTag: string) => Promise<unknown>;
  onDeleteTag?: (tag: string) => Promise<unknown>;
}

export function SidebarTagsSection({
  tags,
  activePages,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
}: SidebarTagsSectionProps) {
  const selectedTags = useShellStore((s) => s.selectedTags);
  const toggleSelectedTag = useShellStore((s) => s.toggleSelectedTag);
  const clearSelectedTags = useShellStore((s) => s.clearSelectedTags);
  const navigate = useShellStore((s) => s.navigate);
  const activeRoute = useShellStore((s) => s.activeRoute);

  const [expanded, setExpanded] = React.useState(true);
  const [creating, setCreating] = React.useState(false);
  const [newTagInput, setNewTagInput] = React.useState('');
  const [editingTag, setEditingTag] = React.useState<string | null>(null);
  const [renameValue, setRenameValue] = React.useState('');
  const [confirmDeleteTag, setConfirmDeleteTag] =
    React.useState<WorkspaceTagSummary | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const filteredPages = React.useMemo(() => {
    if (selectedTags.length === 0) return [];
    return activePages.filter((page) => {
      const pageTagSet = new Set(page.tags ?? []);
      return selectedTags.every((selected) => pageTagSet.has(selected));
    });
  }, [activePages, selectedTags]);

  const handleCreateSubmit = React.useCallback(
    async (e: React.SyntheticEvent) => {
      e.preventDefault();
      const normalized = normalizeTagName(newTagInput);
      if (!normalized || !onCreateTag) return;
      setErrorMsg(null);
      setBusy(true);
      try {
        await onCreateTag(normalized);
        setNewTagInput('');
        setCreating(false);
        setExpanded(true);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to create tag');
      } finally {
        setBusy(false);
      }
    },
    [newTagInput, onCreateTag],
  );

  const handleRenameSubmit = React.useCallback(
    async (oldTag: string) => {
      const normalized = normalizeTagName(renameValue);
      if (!normalized || !onRenameTag) {
        setEditingTag(null);
        return;
      }
      if (normalized === oldTag) {
        setEditingTag(null);
        return;
      }
      setErrorMsg(null);
      setBusy(true);
      try {
        await onRenameTag(oldTag, normalized);
        setEditingTag(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to rename tag');
      } finally {
        setBusy(false);
      }
    },
    [onRenameTag, renameValue],
  );

  const handleConfirmDelete = React.useCallback(async () => {
    if (!confirmDeleteTag || !onDeleteTag) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await onDeleteTag(confirmDeleteTag.tag);
      setConfirmDeleteTag(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete tag');
    } finally {
      setBusy(false);
    }
  }, [confirmDeleteTag, onDeleteTag]);

  return (
    <section aria-label="Tags">
      <div className="mb-1 flex items-center justify-between px-2">
        <button
          type="button"
          onClick={() => {
            setExpanded((prev) => !prev);
          }}
          className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted hover:text-foreground"
        >
          <ChevronRight
            className={cn(
              'h-3 w-3 transition-transform',
              expanded && 'rotate-90',
            )}
          />
          <span>Tags</span>
          {tags.length > 0 && (
            <span className="ml-0.5 text-[10px] font-normal text-sidebar-muted">
              ({tags.length})
            </span>
          )}
        </button>

        <div className="flex items-center gap-1">
          {selectedTags.length > 0 && (
            <button
              type="button"
              onClick={clearSelectedTags}
              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-accent hover:bg-sidebar-hover"
              aria-label="Clear tag filter"
            >
              Clear
            </button>
          )}
          {onCreateTag && (
            <button
              type="button"
              onClick={() => {
                setExpanded(true);
                setCreating((prev) => !prev);
                setErrorMsg(null);
              }}
              aria-label="Create tag"
              className="rounded p-0.5 text-sidebar-muted hover:bg-sidebar-hover hover:text-foreground"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {expanded && (
        <div className="space-y-1 px-1">
          {creating && onCreateTag && (
            <form
              onSubmit={(e) => {
                void handleCreateSubmit(e);
              }}
              className="flex items-center gap-1 px-1 pb-1"
            >
              <Input
                value={newTagInput}
                onChange={(e) => {
                  setNewTagInput(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setCreating(false);
                    setNewTagInput('');
                  }
                }}
                placeholder="New tag name..."
                aria-label="New tag name"
                autoFocus
                className="h-7 text-xs"
              />
              <Button
                type="submit"
                size="icon-sm"
                variant="secondary"
                disabled={busy || !normalizeTagName(newTagInput)}
                aria-label="Save new tag"
                className="h-7 w-7 shrink-0"
              >
                <Check className="h-3.5 w-3.5" />
              </Button>
            </form>
          )}

          {errorMsg && (
            <p className="px-2 text-[11px] text-destructive" role="alert">
              {errorMsg}
            </p>
          )}

          {tags.length === 0 ? (
            <p className="px-2 py-1.5 text-xs text-sidebar-muted">
              No tags yet. Create one or add tags in a page.
            </p>
          ) : (
            <div className="space-y-0.5">
              {tags.map((item) => {
                const isSelected = selectedTags.includes(item.tag);
                const isEditing = editingTag === item.tag;

                if (isEditing) {
                  return (
                    <div key={item.tag} className="flex items-center gap-1 px-1 py-0.5">
                      <Input
                        value={renameValue}
                        onChange={(e) => {
                          setRenameValue(e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleRenameSubmit(item.tag);
                          } else if (e.key === 'Escape') {
                            setEditingTag(null);
                          }
                        }}
                        aria-label={`Edit tag name ${item.tag}`}
                        autoFocus
                        className="h-7 text-xs"
                      />
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="secondary"
                        disabled={busy}
                        onClick={() => {
                          void handleRenameSubmit(item.tag);
                        }}
                        aria-label={`Save tag ${item.tag}`}
                        className="h-7 w-7 shrink-0"
                      >
                        <Check className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        onClick={() => {
                          setEditingTag(null);
                        }}
                        aria-label="Cancel rename"
                        className="h-7 w-7 shrink-0"
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.tag}
                    className={cn(
                      'group flex items-center justify-between gap-1 rounded-md px-2 py-1 text-xs transition-colors',
                      isSelected
                        ? 'bg-sidebar-active font-medium text-foreground'
                        : 'text-sidebar-foreground hover:bg-sidebar-hover',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        toggleSelectedTag(item.tag);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                      aria-pressed={isSelected}
                      title={
                        isSelected
                          ? `Remove #${item.tag} from filter`
                          : `Filter pages by #${item.tag}`
                      }
                    >
                      <Hash
                        className={cn(
                          'h-3 w-3 shrink-0',
                          isSelected ? 'text-accent' : 'text-sidebar-muted',
                        )}
                      />
                      <span className="truncate">{item.tag}</span>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      {(onRenameTag || onDeleteTag) && (
                        <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
                          {onRenameTag && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTag(item.tag);
                                setRenameValue(item.tag);
                                setErrorMsg(null);
                              }}
                              aria-label={`Rename tag ${item.tag}`}
                              className="rounded p-0.5 text-sidebar-muted hover:bg-surface-active hover:text-foreground"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                          {onDeleteTag && (
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteTag(item);
                                setErrorMsg(null);
                              }}
                              aria-label={`Delete tag ${item.tag}`}
                              className="rounded p-0.5 text-sidebar-muted hover:bg-destructive/10 hover:text-destructive"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      )}
                      <Badge
                        variant={isSelected ? 'accent' : 'secondary'}
                        className="h-4 min-w-[1.25rem] justify-center px-1 text-[10px]"
                      >
                        {item.pageCount}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Filtered Pages Panel */}
          {selectedTags.length > 0 && (
            <div
              className="mt-2 space-y-1 rounded-md border border-border bg-surface/60 p-2"
              data-testid="filtered-pages-panel"
            >
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Filtered pages ({filteredPages.length})</span>
                <span>{selectedTags.map((t) => `#${t}`).join(' + ')}</span>
              </div>

              {filteredPages.length === 0 ? (
                <p className="py-1 text-xs text-muted-foreground">
                  No pages match all selected tags.
                </p>
              ) : (
                <div className="space-y-0.5">
                  {filteredPages.map((page) => {
                    const isCurrent =
                      activeRoute.kind === 'page' && activeRoute.pageId === page.id;
                    return (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => {
                          navigate({ kind: 'page', pageId: page.id });
                        }}
                        className={cn(
                          'flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-xs transition-colors',
                          isCurrent
                            ? 'bg-sidebar-active font-medium text-foreground'
                            : 'text-foreground hover:bg-sidebar-hover',
                        )}
                      >
                        <PageIcon
                          icon={page.icon}
                          className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                        />
                        <span className="truncate">{page.title}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Safe Tag Deletion Confirmation Dialog */}
      <Dialog
        open={Boolean(confirmDeleteTag)}
        onOpenChange={(open) => {
          if (!open) setConfirmDeleteTag(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete tag #{confirmDeleteTag?.tag}?</DialogTitle>
            <DialogDescription>
              This will safely remove <strong>#{confirmDeleteTag?.tag}</strong> from{' '}
              {confirmDeleteTag?.pageCount ?? 0} page
              {(confirmDeleteTag?.pageCount ?? 0) === 1 ? '' : 's'} and update their Markdown
              YAML frontmatter. Your page notes and content will not be deleted.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmDeleteTag(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => {
                void handleConfirmDelete();
              }}
            >
              Delete tag
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
