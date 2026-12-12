import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  CornerDownLeft,
  FilePlus2,
  Home,
  Inbox,
  Search,
  Settings,
} from 'lucide-react';
import type { PageNode, PageVisibility, WorkspaceSummary } from '@kreotion/shared';
import { searchWorkspacePages } from '@/features/navigation/services/pages.service';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Badge } from '@/components/ui/badge';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { cn, formatRelativeTime } from '@/lib/utils';

type SearchResultItem =
  | {
      id: string;
      kind: 'page';
      title: string;
      subtitle: string;
      icon: React.ReactNode;
      badge?: string;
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

export function SearchCommandDialog({
  activeWorkspace,
  recentPages,
  onCreatePage,
}: SearchCommandDialogProps) {
  const searchOpen = useShellStore((s) => s.searchOpen);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const navigate = useShellStore((s) => s.navigate);
  const openSettings = useShellStore((s) => s.openSettings);

  const [query, setQuery] = React.useState('');
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  React.useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [searchOpen]);

  const trimmedQuery = query.trim();
  const ftsQuery = useQuery({
    queryKey: ['search', activeWorkspace.id, trimmedQuery],
    queryFn: () => searchWorkspacePages(activeWorkspace.id, trimmedQuery),
    enabled: searchOpen && trimmedQuery.length > 0,
    retry: false,
  });

  const items = React.useMemo<SearchResultItem[]>(() => {
    const q = trimmedQuery.toLowerCase();

    const remoteHits = ftsQuery.data;
    const matchingPages: SearchResultItem[] = remoteHits
      ? remoteHits.slice(0, 8).map((hit) => ({
          id: `page-${hit.pageId}`,
          kind: 'page',
          title: hit.title,
          subtitle: hit.snippet || `Edited ${formatRelativeTime(hit.updatedAt)}`,
          icon: <PageIcon icon={null} className="h-4 w-4 text-muted-foreground" />,
          badge: hit.visibility === 'shared' ? 'Shared' : 'Workspace',
          onSelect: () => {
            navigate({ kind: 'page', pageId: hit.pageId });
            setSearchOpen(false);
          },
        }))
      : recentPages
          .filter((page) => (!q ? true : page.title.toLowerCase().includes(q)))
          .slice(0, 8)
          .map<SearchResultItem>((page) => ({
            id: `page-${page.id}`,
            kind: 'page',
            title: page.title,
            subtitle: `Edited ${formatRelativeTime(page.updatedAt)} · ${page.lastEditedByName}`,
            icon: <PageIcon icon={page.icon} className="h-4 w-4 text-muted-foreground" />,
            badge: page.visibility === 'shared' ? 'Shared' : 'Workspace',
            onSelect: () => {
              navigate({ kind: 'page', pageId: page.id });
              setSearchOpen(false);
            },
          }));

    const allActions: SearchResultItem[] = [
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
        subtitle: 'Theme, workspace identity, and shortcuts',
        icon: <Settings className="h-4 w-4 text-muted-foreground" />,
        onSelect: () => {
          setSearchOpen(false);
          openSettings('appearance');
        },
      },
    ];

    const quickActions = allActions.filter((action) =>
      !q
        ? true
        : action.title.toLowerCase().includes(q) ||
          action.subtitle.toLowerCase().includes(q),
    );

    return [...matchingPages, ...quickActions];
  }, [
    ftsQuery.data,
    recentPages,
    trimmedQuery,
    activeWorkspace.name,
    navigate,
    setSearchOpen,
    onCreatePage,
    openSettings,
  ]);

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [items.length]);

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

  return (
    <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
      <DialogContent hideCloseButton className="max-w-xl gap-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">Quick Search</DialogTitle>
        <DialogDescription className="sr-only">
          Search workspace pages and commands
        </DialogDescription>

        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder={`Search ${activeWorkspace.name} pages or commands...`}
            className="h-8 border-none bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
            autoFocus
          />
          <Kbd>Esc</Kbd>
        </div>

        <div className="max-h-[360px] overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-foreground">No matching results</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try another keyword or clear your search query.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {items.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseEnter={() => {
                      setSelectedIndex(idx);
                    }}
                    onClick={item.onSelect}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                      isSelected ? 'bg-surface-hover' : 'hover:bg-surface-hover/60',
                    )}
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-background">
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13px] font-medium text-foreground">
                          {item.title}
                        </span>
                        {item.kind === 'page' && item.badge && (
                          <Badge variant="outline" className="text-[10px]">
                            {item.badge}
                          </Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {item.subtitle}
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
          <span>Local SQLite FTS5 search</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
