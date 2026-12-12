import {
  AlertTriangle,
  ArrowUpRight,
  Clock,
  FilePlus2,
  Palette,
  RotateCcw,
  Search,
  Settings,
  Star,
} from 'lucide-react';
import type {
  PageNode,
  PageVisibility,
  WorkspaceSummary,
} from '@kreotion/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { useThemeStore } from '@/stores/theme.store';
import { cn, formatRelativeTime, getGreeting } from '@/lib/utils';

interface HomeDashboardProps {
  activeWorkspace: WorkspaceSummary;
  recentPages: PageNode[];
  favoritePages: PageNode[];
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  onCreatePage: (input?: { visibility?: PageVisibility }) => Promise<unknown>;
  onToggleFavorite: (page: PageNode) => Promise<unknown>;
}

export function HomeDashboard({
  activeWorkspace,
  recentPages,
  favoritePages,
  isLoading,
  error,
  onRetry,
  onCreatePage,
  onToggleFavorite,
}: HomeDashboardProps) {
  const navigate = useShellStore((s) => s.navigate);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const openSettings = useShellStore((s) => s.openSettings);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setPreference = useThemeStore((s) => s.setPreference);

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
        <div className="flex items-center justify-between">
          <h2
            id="recent-visited-heading"
            className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            <Clock className="h-3.5 w-3.5" />
            Recently visited
          </h2>
          {!isLoading && (
            <span className="text-xs text-muted-foreground">
              {recentPages.length} {recentPages.length === 1 ? 'page' : 'pages'}
            </span>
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
            description="Create your first page in Supabase PostgreSQL to begin organizing your workspace."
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
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recentPages.slice(0, 4).map((page) => (
              <Card
                key={page.id}
                className="group cursor-pointer transition-all hover:border-foreground/20 hover:bg-surface-hover/50"
                onClick={() => {
                  navigate({ kind: 'page', pageId: page.id });
                }}
              >
                <CardContent className="flex h-full flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border-subtle bg-surface text-foreground">
                        <PageIcon icon={page.icon} className="h-4 w-4" />
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onToggleFavorite(page);
                        }}
                        className="rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:bg-surface-active group-hover:opacity-100"
                        aria-label={
                          page.isFavorite ? 'Remove favorite' : 'Add to favorites'
                        }
                      >
                        <Star
                          className={cn(
                            'h-3.5 w-3.5',
                            page.isFavorite && 'fill-warning text-warning opacity-100',
                          )}
                        />
                      </button>
                    </div>
                    <h3 className="mt-3 line-clamp-1 text-[13px] font-semibold text-foreground">
                      {page.title}
                    </h3>
                    <p className="mt-1 text-xs capitalize text-muted-foreground">
                      {page.visibility} · {page.kind}
                    </p>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>{formatRelativeTime(page.updatedAt)}</span>
                    <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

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
      {!isLoading && recentPages.length > 0 && (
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
              {recentPages.slice(0, 8).map((page) => (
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
