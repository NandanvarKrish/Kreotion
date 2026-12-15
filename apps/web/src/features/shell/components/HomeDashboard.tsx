import * as React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckSquare,
  Clock,
  FilePlus2,
  Hash,
  Palette,
  RotateCcw,
  Search,
  Settings,
  Square,
  Star,
  X,
} from 'lucide-react';
import type {
  PageNode,
  PageVisibility,
  RecentPageEntry,
  WorkspaceSummary,
  WorkspaceTask,
} from '@kreotion/shared';
import {
  formatDueDateLabel,
  getLocalTodayIso,
} from '@/features/productivity/hooks/useWorkspaceTasks';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { useThemeStore } from '@/stores/theme.store';
import {
  cn,
  formatPageLocation,
  formatRelativeTime,
  getGreeting,
} from '@/lib/utils';

interface HomeDashboardProps {
  activeWorkspace: WorkspaceSummary;
  recentPages: PageNode[];
  recentVisitedPages?: RecentPageEntry[];
  favoritePages: PageNode[];
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  onCreatePage: (input?: { visibility?: PageVisibility }) => Promise<unknown>;
  onToggleFavorite: (page: PageNode) => Promise<unknown>;
  onRemoveRecentPage?: (pageId: string) => Promise<unknown>;
  onClearRecentPages?: () => Promise<unknown>;
  tasks?: WorkspaceTask[];
  dueTodayTasks?: WorkspaceTask[];
  overdueTasks?: WorkspaceTask[];
  upcomingTasks?: WorkspaceTask[];
  completedTasks?: WorkspaceTask[];
  onToggleTask?: (task: WorkspaceTask) => Promise<unknown>;
}

export function HomeDashboard({
  activeWorkspace,
  recentPages,
  recentVisitedPages = [],
  favoritePages,
  isLoading,
  error,
  onRetry,
  onCreatePage,
  onToggleFavorite,
  onRemoveRecentPage,
  onClearRecentPages,
  tasks,
  dueTodayTasks = [],
  overdueTasks = [],
  upcomingTasks = [],
  completedTasks = [],
  onToggleTask,
}: HomeDashboardProps) {
  const navigate = useShellStore((s) => s.navigate);
  const openTasksView = useShellStore((s) => s.openTasksView);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const openSettings = useShellStore((s) => s.openSettings);
  const selectedTags = useShellStore((s) => s.selectedTags);
  const clearSelectedTags = useShellStore((s) => s.clearSelectedTags);
  const toggleSelectedTag = useShellStore((s) => s.toggleSelectedTag);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setPreference = useThemeStore((s) => s.setPreference);
  const [confirmClearRecentOpen, setConfirmClearRecentOpen] = React.useState(false);

  const visibleRecentPages = React.useMemo(() => {
    if (selectedTags.length === 0) return recentPages;
    return recentPages.filter((page) => {
      const pageTagSet = new Set(page.tags ?? []);
      return selectedTags.every((t) => pageTagSet.has(t));
    });
  }, [recentPages, selectedTags]);

  const visibleVisitedPages = React.useMemo(() => {
    if (selectedTags.length === 0) return recentVisitedPages;
    return recentVisitedPages.filter((entry) => {
      const pageTagSet = new Set(entry.tags ?? []);
      return selectedTags.every((t) => pageTagSet.has(t));
    });
  }, [recentVisitedPages, selectedTags]);

  const pageById = React.useMemo(
    () => new Map(recentPages.map((p) => [p.id, p])),
    [recentPages],
  );

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  }).format(new Date());

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8 sm:px-8 sm:py-10">
      {/* Greeting Header */}
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {formattedDate} · {activeWorkspace.name}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {getGreeting()}
          </h1>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              void onCreatePage({ visibility: 'workspace' });
            }}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            New page
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearchOpen(true);
            }}
          >
            <Search className="h-3.5 w-3.5" />
            Quick search
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPreference(resolvedTheme === 'dark' ? 'light' : 'dark');
            }}
          >
            <Palette className="h-3.5 w-3.5" />
            {resolvedTheme === 'dark' ? 'Light theme' : 'Dark theme'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              openSettings('appearance');
            }}
          >
            <Settings className="h-3.5 w-3.5" />
            Settings
          </Button>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-2.5 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Failed to load workspace pages: {error.message}</span>
            </div>
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Recently Visited */}
      <section aria-labelledby="recent-visited-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              id="recent-visited-heading"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              <Clock className="h-3.5 w-3.5" />
              {selectedTags.length > 0 ? 'Filtered by tags' : 'Recently visited'}
            </h2>
            {selectedTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  toggleSelectedTag(tag);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent/10 px-2 py-0.5 text-xs font-medium text-foreground"
                aria-label={`Remove filter ${tag}`}
              >
                <Hash className="h-3 w-3 text-accent" />
                <span>{tag}</span>
                <X className="h-2.5 w-2.5 text-muted-foreground" />
              </button>
            ))}
            {selectedTags.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearSelectedTags}
                className="h-6 px-2 text-xs text-muted-foreground"
              >
                Clear filters
              </Button>
            )}
          </div>
          {!isLoading && (
            <div className="flex items-center gap-2">
              {visibleVisitedPages.length > 0 && onClearRecentPages && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setConfirmClearRecentOpen(true);
                  }}
                  className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
                >
                  Clear history
                </Button>
              )}
              <span className="text-xs text-muted-foreground">
                {visibleVisitedPages.length}{' '}
                {visibleVisitedPages.length === 1 ? 'visit' : 'visits'}
              </span>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((slot) => (
              <Card key={slot}>
                <CardContent className="space-y-3 p-4">
                  <Skeleton className="h-8 w-8 rounded-md" />
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : recentPages.length === 0 ? (
          <EmptyState
            icon={<FilePlus2 className="h-4 w-4" />}
            title="No pages in this workspace yet"
            description="Create your first page to begin organizing your workspace."
            action={
              <Button
                size="sm"
                onClick={() => {
                  void onCreatePage({ visibility: 'workspace' });
                }}
              >
                Create first page
              </Button>
            }
          />
        ) : visibleVisitedPages.length === 0 ? (
          <EmptyState
            icon={<Clock className="h-4 w-4" />}
            title={
              selectedTags.length > 0
                ? 'No recent visits match selected tags'
                : 'No recently opened pages yet'
            }
            description={
              selectedTags.length > 0
                ? 'Clear one or more tag filters to see recent visits.'
                : 'Open any page from the sidebar to track recent visits here.'
            }
            action={
              selectedTags.length > 0 ? (
                <Button size="sm" variant="outline" onClick={clearSelectedTags}>
                  Clear tag filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visibleVisitedPages.slice(0, 4).map((entry) => {
              const livePage = pageById.get(entry.pageId);
              return (
                <Card
                  key={entry.pageId}
                  className="group cursor-pointer transition-all hover:border-foreground/20 hover:bg-surface-hover/50"
                  onClick={() => {
                    navigate({ kind: 'page', pageId: entry.pageId });
                  }}
                >
                  <CardContent className="flex h-full flex-col justify-between p-4">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border-subtle bg-surface text-foreground">
                          <PageIcon icon={entry.icon} className="h-4 w-4" />
                        </div>
                        <div className="flex items-center gap-0.5">
                          {livePage && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onToggleFavorite(livePage).catch(() => undefined);
                              }}
                              className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-surface-active group-hover:opacity-100 group-focus-within:opacity-100"
                              aria-label={
                                livePage.isFavorite
                                  ? 'Remove favorite'
                                  : 'Add to favorites'
                              }
                            >
                              <Star
                                className={cn(
                                  'h-3.5 w-3.5',
                                  livePage.isFavorite &&
                                    'fill-warning text-warning opacity-100',
                                )}
                              />
                            </button>
                          )}
                          {onRemoveRecentPage && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onRemoveRecentPage(entry.pageId).catch(() => undefined);
                              }}
                              className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-surface-active hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100"
                              aria-label={`Remove ${entry.title} from recent`}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate({ kind: 'page', pageId: entry.pageId });
                        }}
                        className="mt-3 block w-full text-left focus-visible:outline-none focus-visible:underline"
                      >
                        <h3 className="line-clamp-1 text-[13px] font-semibold text-foreground">
                          {entry.title}
                        </h3>
                      </button>
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {formatPageLocation(entry.filePath, entry.workspaceName)}
                      </p>
                      {(entry.tags ?? []).length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {(entry.tags ?? []).slice(0, 3).map((tag) => (
                            <span
                              key={tag}
                              className="inline-flex items-center gap-0.5 rounded bg-surface px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Opened {formatRelativeTime(entry.lastOpenedAt)}</span>
                      <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <Dialog open={confirmClearRecentOpen} onOpenChange={setConfirmClearRecentOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear recent pages history?</DialogTitle>
            <DialogDescription>
              This clears your recently opened pages log across the dashboard and sidebar.
              Your workspace pages and Markdown files are untouched.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmClearRecentOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!onClearRecentPages) return;
                void onClearRecentPages().then(() => {
                  setConfirmClearRecentOpen(false);
                });
              }}
            >
              Clear history
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tasks Overview (real task metrics) */}
      {!isLoading && tasks !== undefined && (
        <section aria-labelledby="tasks-overview-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="tasks-overview-heading"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              Tasks overview
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                openTasksView('all');
              }}
              className="h-6 px-2 text-xs text-muted-foreground hover:text-foreground"
            >
              Open Task Manager
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {(
              [
                { label: 'Due today', count: dueTodayTasks.length, tab: 'today' as const, highlight: false },
                { label: 'Overdue', count: overdueTasks.length, tab: 'today' as const, highlight: overdueTasks.length > 0 },
                { label: 'Upcoming', count: upcomingTasks.length, tab: 'upcoming' as const, highlight: false },
                { label: 'Completed', count: completedTasks.length, tab: 'completed' as const, highlight: false },
              ] as const
            ).map((stat) => (
              <button
                key={stat.label}
                type="button"
                onClick={() => {
                  openTasksView(stat.tab);
                }}
                className={cn(
                  'rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-surface-hover',
                  stat.highlight && 'border-destructive/40 bg-destructive/5',
                )}
              >
                <div
                  className={cn(
                    'text-lg font-semibold',
                    stat.highlight ? 'text-destructive' : 'text-foreground',
                  )}
                >
                  {stat.count}
                </div>
                <div className="text-[11px] text-muted-foreground">{stat.label}</div>
              </button>
            ))}
          </div>

          {(overdueTasks.length > 0 || dueTodayTasks.length > 0) && (
            <Card>
              <CardContent className="divide-y divide-border-subtle p-0">
                {[...overdueTasks, ...dueTodayTasks].slice(0, 5).map((task) => {
                  const due = formatDueDateLabel(task.dueDate, getLocalTodayIso());
                  return (
                    <div
                      key={task.id}
                      className="flex items-center justify-between gap-3 px-4 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        {onToggleTask && (
                          <button
                            type="button"
                            onClick={() => {
                              void onToggleTask(task);
                            }}
                            aria-label={`Complete "${task.title}"`}
                            className="shrink-0 text-muted-foreground hover:text-accent"
                          >
                            {task.completed ? (
                              <CheckSquare className="h-4 w-4 text-accent" />
                            ) : (
                              <Square className="h-4 w-4" />
                            )}
                          </button>
                        )}
                        <span className="truncate text-[13px] font-medium text-foreground">
                          {task.title}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={cn(
                            'text-[10px]',
                            due.status === 'overdue' &&
                              'border-destructive/40 bg-destructive/10 text-destructive',
                          )}
                        >
                          {due.label}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px] capitalize">
                          {task.priority}
                        </Badge>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </section>
      )}

      {/* Favorites Strip */}
      {!isLoading && favoritePages.length > 0 && (
        <section aria-labelledby="favorites-heading" className="space-y-3">
          <h2
            id="favorites-heading"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            <Star className="h-3.5 w-3.5" />
            Favorites
          </h2>
          <div className="flex flex-wrap gap-2">
            {favoritePages.map((page) => (
              <button
                key={page.id}
                type="button"
                onClick={() => {
                  navigate({ kind: 'page', pageId: page.id });
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-[13px] font-medium text-foreground shadow-subtle transition-colors hover:bg-surface-hover"
              >
                <PageIcon
                  icon={page.icon}
                  className="h-3.5 w-3.5 text-muted-foreground"
                />
                <span>{page.title}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Recently Edited Content */}
      {!isLoading && visibleRecentPages.length > 0 && (
        <section aria-labelledby="recently-edited-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="recently-edited-heading"
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Recently edited
            </h2>
            <span className="text-xs text-muted-foreground">Live workspace records</span>
          </div>

          <Card>
            <CardContent className="divide-y divide-border-subtle p-0">
              {visibleRecentPages.slice(0, 8).map((page) => (
                <button
                  key={page.id}
                  type="button"
                  onClick={() => {
                    navigate({ kind: 'page', pageId: page.id });
                  }}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-hover/50"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-surface text-muted-foreground">
                      <PageIcon icon={page.icon} className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-foreground">
                        {page.title}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        Edited by {page.lastEditedByName}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {(page.tags ?? []).slice(0, 2).map((tag) => (
                      <Badge key={tag} variant="secondary" className="text-[10px]">
                        #{tag}
                      </Badge>
                    ))}
                    <Badge
                      variant={page.visibility === 'workspace' ? 'outline' : 'secondary'}
                      className="capitalize"
                    >
                      {page.visibility}
                    </Badge>
                    <span className="w-16 text-right text-xs text-muted-foreground">
                      {formatRelativeTime(page.updatedAt)}
                    </span>
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>
        </section>
      )}
    </div>
  );
}
