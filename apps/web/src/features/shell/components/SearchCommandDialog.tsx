import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CornerDownLeft,
  FilePlus2,
  Home,
  Inbox,
  Loader2,
  RefreshCw,
  Search,
  Settings,
} from 'lucide-react';
import type {
  PageNode,
  PageVisibility,
  SearchResultPage,
  WorkspaceSummary,
} from '@kreotion/shared';
import {
  rebuildSearchIndexRecord,
  searchGlobalPages,
} from '@/features/navigation/services/pages.service';
import { persistActiveWorkspace } from '@/features/workspace/services/workspace.service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { cn, formatPageLocation, formatRelativeTime } from '@/lib/utils';

type SearchScope = 'all' | 'current';

type SearchResultItem =
  | {
      id: string;
      kind: 'page';
      workspaceId: string;
      workspaceName: string;
      title: string;
      filePath?: string;
      snippet: string;
      iconName: string | null;
      badge?: string;
      matchedIn?: SearchResultPage['matchedIn'];
      onSelect: () => void;
    }
  | {
      id: string;
      kind: 'action';
      title: string;
      subtitle: string;
      icon: React.ReactNode;
      onSelect: () => void;
    };

interface SearchCommandDialogProps {
  activeWorkspace: WorkspaceSummary;
  recentPages: PageNode[];
  onCreatePage: (input?: { visibility?: PageVisibility }) => Promise<unknown>;
}

const HIGHLIGHT_SPLIT_RE = /(<<KM>>[\s\S]*?<<\/KM>>)/g;

function HighlightedText({
  text,
  query,
  preferInlineTokens = false,
}: {
  text: string;
  query: string;
  preferInlineTokens?: boolean;
}) {
  if (!text) return null;

  if (preferInlineTokens && text.includes('<<KM>>')) {
    const segments = text.split(HIGHLIGHT_SPLIT_RE);
    return (
      <>
        {segments.map((seg, i) => {
          if (seg.startsWith('<<KM>>') && seg.endsWith('<</KM>>')) {
            const inner = seg.slice(6, -7);
            return (
              <mark
                key={i}
                className="rounded bg-accent/25 px-0.5 font-medium text-foreground"
              >
                {inner}
              </mark>
            );
          }
          return <React.Fragment key={i}>{seg}</React.Fragment>;
        })}
      </>
    );
  }

  const cleanText = text.replace(/<<KM>>|<\/KM>>/g, '');
  const terms = [
    ...new Set(
      query
        .trim()
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0),
    ),
  ].sort((a, b) => b.length - a.length);

  if (terms.length === 0) {
    return <>{cleanText}</>;
  }

  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const splitRe = new RegExp(`(${escaped.join('|')})`, 'gi');
  const lowerTermSet = new Set(terms.map((t) => t.toLowerCase()));
  const parts = cleanText.split(splitRe);

  return (
    <>
      {parts.map((part, i) =>
        lowerTermSet.has(part.toLowerCase()) ? (
          <mark
            key={i}
            className="rounded bg-accent/25 px-0.5 font-medium text-foreground"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={i}>{part}</React.Fragment>
        ),
      )}
    </>
  );
}

const MATCH_SOURCE_LABELS: Record<
  NonNullable<SearchResultPage['matchedIn']>[number],
  string
> = {
  title: 'Title',
  filename: 'File',
  folder: 'Folder',
  workspace: 'Workspace',
  tags: 'Tag',
  content: 'Content',
};

export function SearchCommandDialog({
  activeWorkspace,
  recentPages,
  onCreatePage,
}: SearchCommandDialogProps) {
  const searchOpen = useShellStore((s) => s.searchOpen);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const navigate = useShellStore((s) => s.navigate);
  const openPageInWorkspace = useShellStore((s) => s.openPageInWorkspace);
  const openSettings = useShellStore((s) => s.openSettings);
  const queryClient = useQueryClient();

  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [scope, setScope] = React.useState<SearchScope>('all');
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [isRebuilding, setIsRebuilding] = React.useState(false);
  const [rebuildNote, setRebuildNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setDebouncedQuery('');
      setScope('all');
      setSelectedIndex(0);
      setRebuildNote(null);
    }
  }, [searchOpen]);

  React.useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 150);
    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  const trimmedInput = query.trim();
  const isWaitingDebounce = trimmedInput.length > 0 && trimmedInput !== debouncedQuery;

  const ftsQuery = useQuery({
    queryKey: [
      'search',
      scope === 'current' ? activeWorkspace.id : 'all',
      debouncedQuery,
    ],
    queryFn: () =>
      searchGlobalPages(
        debouncedQuery,
        scope === 'current' ? activeWorkspace.id : undefined,
        30,
      ),
    enabled: searchOpen && debouncedQuery.length > 0,
    retry: false,
  });

  const handleOpenHit = React.useCallback(
    (hit: SearchResultPage) => {
      if (hit.workspaceId !== activeWorkspace.id) {
        openPageInWorkspace(hit.workspaceId, hit.pageId);
        void persistActiveWorkspace(hit.workspaceId)
          .then(() => {
            void queryClient.invalidateQueries({ queryKey: ['vault'] });
          })
          .catch(() => undefined);
      } else {
        navigate({ kind: 'page', pageId: hit.pageId });
      }
      setSearchOpen(false);
    },
    [
      activeWorkspace.id,
      navigate,
      openPageInWorkspace,
      queryClient,
      setSearchOpen,
    ],
  );

  const pageItems = React.useMemo<Extract<SearchResultItem, { kind: 'page' }>[]>(() => {
    if (debouncedQuery.length > 0) {
      const hits = ftsQuery.data ?? [];
      return hits.map((hit) => ({
        id: `page-${hit.pageId}`,
        kind: 'page',
        workspaceId: hit.workspaceId,
        workspaceName: hit.workspaceName ?? activeWorkspace.name,
        title: hit.title,
        ...(hit.filePath ? { filePath: hit.filePath } : {}),
        snippet:
          hit.snippet ||
          `${hit.workspaceName ?? activeWorkspace.name} · Edited ${formatRelativeTime(hit.updatedAt)}`,
        iconName: hit.icon ?? null,
        badge: hit.visibility === 'shared' ? 'Shared' : 'Workspace',
        ...(hit.matchedIn ? { matchedIn: hit.matchedIn } : {}),
        onSelect: () => {
          handleOpenHit(hit);
        },
      }));
    }

    const qLower = trimmedInput.toLowerCase();
    return recentPages
      .filter((page) => (!qLower ? true : page.title.toLowerCase().includes(qLower)))
      .slice(0, 6)
      .map((page) => ({
        id: `page-${page.id}`,
        kind: 'page',
        workspaceId: page.workspaceId,
        workspaceName: activeWorkspace.name,
        title: page.title,
        snippet: `Edited ${formatRelativeTime(page.updatedAt)} · ${page.lastEditedByName}`,
        iconName: page.icon,
        badge: page.visibility === 'shared' ? 'Shared' : 'Workspace',
        onSelect: () => {
          navigate({ kind: 'page', pageId: page.id });
          setSearchOpen(false);
        },
      }));
  }, [
    debouncedQuery,
    ftsQuery.data,
    trimmedInput,
    recentPages,
    activeWorkspace.name,
    handleOpenHit,
    navigate,
    setSearchOpen,
  ]);

  const actionItems = React.useMemo<Extract<SearchResultItem, { kind: 'action' }>[]>(() => {
    const qLower = trimmedInput.toLowerCase();
    const allActions: Extract<SearchResultItem, { kind: 'action' }>[] = [
      {
        id: 'action-new-page',
        kind: 'action',
        title: 'Create new page',
        subtitle: `Add a page to ${activeWorkspace.name}`,
        icon: <FilePlus2 className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => {
          void onCreatePage({ visibility: 'workspace' });
          setSearchOpen(false);
        },
      },
      {
        id: 'action-home',
        kind: 'action',
        title: 'Go to Home dashboard',
        subtitle: 'Overview and recent workspace pages',
        icon: <Home className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => {
          navigate({ kind: 'home' });
          setSearchOpen(false);
        },
      },
      {
        id: 'action-inbox',
        kind: 'action',
        title: 'Open Inbox',
        subtitle: 'Notifications and mentions',
        icon: <Inbox className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => {
          navigate({ kind: 'inbox' });
          setSearchOpen(false);
        },
      },
      {
        id: 'action-settings',
        kind: 'action',
        title: 'Open Settings',
        subtitle: 'Theme, workspace identity, and vault indexing',
        icon: <Settings className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => {
          setSearchOpen(false);
          openSettings('appearance');
        },
      },
    ];

    return allActions.filter((action) =>
      !qLower
        ? true
        : action.title.toLowerCase().includes(qLower) ||
          action.subtitle.toLowerCase().includes(qLower),
    );
  }, [
    trimmedInput,
    activeWorkspace.name,
    onCreatePage,
    setSearchOpen,
    navigate,
    openSettings,
  ]);

  const items = React.useMemo<SearchResultItem[]>(
    () => [...pageItems, ...actionItems],
    [pageItems, actionItems],
  );

  const groupedPageEntries = React.useMemo(() => {
    const groups: Array<{
      workspaceId: string;
      workspaceName: string;
      entries: Array<{ item: Extract<SearchResultItem, { kind: 'page' }>; flatIndex: number }>;
    }> = [];
    const byWs = new Map<string, number>();

    pageItems.forEach((item, flatIndex) => {
      const existingIdx = byWs.get(item.workspaceId);
      if (existingIdx === undefined) {
        byWs.set(item.workspaceId, groups.length);
        groups.push({
          workspaceId: item.workspaceId,
          workspaceName: item.workspaceName,
          entries: [{ item, flatIndex }],
        });
      } else {
        groups[existingIdx]?.entries.push({ item, flatIndex });
      }
    });

    return groups;
  }, [pageItems]);

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [debouncedQuery, items.length, scope]);

  const handleRebuildIndex = async () => {
    setIsRebuilding(true);
    setRebuildNote(null);
    try {
      const res = await rebuildSearchIndexRecord();
      setRebuildNote(`Re-indexed ${String(res.indexedPages)} pages`);
      void queryClient.invalidateQueries({ queryKey: ['search'] });
    } catch (err) {
      setRebuildNote(err instanceof Error ? err.message : 'Index rebuild failed');
    } finally {
      setIsRebuilding(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (items.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      items[selectedIndex]?.onSelect();
    }
  };

  const isSearching =
    debouncedQuery.length > 0 && (ftsQuery.isFetching || isWaitingDebounce);
  const workspaceCount = groupedPageEntries.length;

  return (
    <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
      <DialogContent hideCloseButton className="max-w-2xl gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Global Search</DialogTitle>
        <DialogDescription className="sr-only">
          Search across filenames, workspace folders, Markdown content, code blocks, and tags
        </DialogDescription>

        {/* Search Input & Scope Switcher */}
        <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
          {isSearching ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search filenames, headings, code blocks, tags, or Markdown content..."
            aria-label="Global search query"
            className="h-8 border-none bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
            autoFocus
          />
          <div className="flex shrink-0 items-center gap-1 rounded-md border border-border bg-surface p-0.5">
            <button
              type="button"
              onClick={() => {
                setScope('all');
              }}
              className={cn(
                'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                scope === 'all'
                  ? 'bg-background text-foreground shadow-subtle'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              All workspaces
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('current');
              }}
              className={cn(
                'rounded px-2 py-0.5 text-[11px] font-medium transition-colors',
                scope === 'current'
                  ? 'bg-background text-foreground shadow-subtle'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {activeWorkspace.name}
            </button>
          </div>
          <Kbd>Esc</Kbd>
        </div>

        {/* Result Count & Error Banner */}
        {(debouncedQuery.length > 0 || ftsQuery.error) && (
          <div className="flex items-center justify-between border-b border-border-subtle bg-surface/50 px-3.5 py-1.5 text-[11px] text-muted-foreground">
            {ftsQuery.error ? (
              <span className="text-destructive">
                Search failed: {ftsQuery.error.message}
              </span>
            ) : isSearching ? (
              <span>Searching files and Markdown contents...</span>
            ) : (
              <span>
                {pageItems.length}{' '}
                {pageItems.length === 1 ? 'result' : 'results'}
                {scope === 'all' && workspaceCount > 1
                  ? ` across ${String(workspaceCount)} workspaces`
                  : ''}
              </span>
            )}
          </div>
        )}

        {/* Search Results & Actions List */}
        <div className="max-h-[380px] overflow-y-auto p-2">
          {debouncedQuery.length > 0 && isSearching && pageItems.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Searching indexed Markdown files...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-foreground">No matching results</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try another keyword, filename, code symbol, or switch search scope.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {groupedPageEntries.length > 0 && (
                <div className="space-y-2">
                  {groupedPageEntries.map((group) => (
                    <div key={group.workspaceId} className="space-y-1">
                      {(scope === 'all' || groupedPageEntries.length > 1) && (
                        <div className="px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          {group.workspaceName} ({group.entries.length})
                        </div>
                      )}
                      {group.entries.map(({ item, flatIndex }) => {
                        const isSelected = flatIndex === selectedIndex;
                        const locationLabel = item.filePath
                          ? `${formatPageLocation(item.filePath, item.workspaceName)} / ${item.filePath.split('/').pop() ?? ''}`
                          : item.workspaceName;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => {
                              setSelectedIndex(flatIndex);
                            }}
                            onClick={item.onSelect}
                            className={cn(
                              'flex w-full items-start gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                              isSelected
                                ? 'bg-surface-hover'
                                : 'hover:bg-surface-hover/60',
                            )}
                          >
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-background">
                              <PageIcon
                                icon={item.iconName}
                                className="h-4 w-4 text-muted-foreground"
                              />
                            </div>
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-[13px] font-medium text-foreground">
                                  <HighlightedText
                                    text={item.title}
                                    query={debouncedQuery || trimmedInput}
                                  />
                                </span>
                                {item.matchedIn?.map((source) => (
                                  <Badge
                                    key={source}
                                    variant="secondary"
                                    className="h-4 px-1 text-[9px]"
                                  >
                                    {MATCH_SOURCE_LABELS[source]}
                                  </Badge>
                                ))}
                              </div>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {locationLabel}
                              </p>
                              <p className="line-clamp-2 text-xs text-muted-foreground">
                                <HighlightedText
                                  text={item.snippet}
                                  query={debouncedQuery || trimmedInput}
                                  preferInlineTokens
                                />
                              </p>
                            </div>
                            {isSelected && (
                              <ArrowRight className="mt-2 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

              {actionItems.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Quick actions
                  </div>
                  {actionItems.map((action, idx) => {
                    const flatIndex = pageItems.length + idx;
                    const isSelected = flatIndex === selectedIndex;
                    return (
                      <button
                        key={action.id}
                        type="button"
                        onMouseEnter={() => {
                          setSelectedIndex(flatIndex);
                        }}
                        onClick={action.onSelect}
                        className={cn(
                          'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                          isSelected
                            ? 'bg-surface-hover'
                            : 'hover:bg-surface-hover/60',
                        )}
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-background">
                          {action.icon}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-foreground">
                            {action.title}
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {action.subtitle}
                          </p>
                        </div>
                        {isSelected && (
                          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border-subtle bg-surface px-3.5 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> Navigate
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" /> Open
            </span>
          </div>
          <div className="flex items-center gap-2">
            {rebuildNote && (
              <span className="text-[11px] font-medium text-foreground">
                {rebuildNote}
              </span>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isRebuilding}
              onClick={() => {
                void handleRebuildIndex();
              }}
              className="h-6 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
              aria-label="Rebuild search index"
            >
              <RefreshCw
                className={cn('h-3 w-3', isRebuilding && 'animate-spin')}
              />
              <span>{isRebuilding ? 'Rebuilding...' : 'Rebuild index'}</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
