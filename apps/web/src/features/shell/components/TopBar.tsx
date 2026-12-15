import * as React from 'react';
import {
  ChevronRight,
  Command,
  Copy,
  Menu,
  Moon,
  MoreHorizontal,
  PanelLeftOpen,
  Search,
  Star,
  Sun,
  Timer,
  Trash2,
} from 'lucide-react';
import type { PageNode, WorkspaceSummary } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Kbd } from '@/components/ui/kbd';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { PageIcon } from '@/features/shell/components/PageIcon';
import {
  formatTimerClock,
  useProductivityStore,
} from '@/stores/productivity.store';
import { useShellStore } from '@/stores/shell.store';
import { useThemeStore } from '@/stores/theme.store';
import { cn, formatRelativeTime } from '@/lib/utils';

interface TopBarProps {
  activeWorkspace: WorkspaceSummary;
  activePages: PageNode[];
  getPageAncestors: (pageId: string) => PageNode[];
  onToggleFavorite: (page: PageNode) => Promise<unknown>;
  onDuplicatePage: (page: PageNode) => Promise<unknown>;
  onMovePageToTrash: (pageId: string) => Promise<unknown>;
}

function TopBarTimerChip() {
  const timerStatus = useProductivityStore((s) => s.status);
  const timerMode = useProductivityStore((s) => s.mode);
  const focusVariant = useProductivityStore((s) => s.focusVariant);
  const pomodoroPhase = useProductivityStore((s) => s.pomodoroPhase);
  const remainingSeconds = useProductivityStore((s) => s.remainingSeconds);
  const elapsedSeconds = useProductivityStore((s) => s.elapsedSeconds);
  const openTimer = useProductivityStore((s) => s.openTimer);

  if (timerStatus !== 'running' && timerStatus !== 'paused') {
    return null;
  }

  return (
    <Button
      variant="outline"
      size="sm"
      className="h-7 gap-1.5 px-2 font-mono text-xs text-foreground tabular-nums"
      onClick={() => {
        openTimer(timerMode);
      }}
      aria-label="Open active timer"
    >
      <Timer
        className={cn(
          'h-3.5 w-3.5 text-accent',
          timerStatus === 'running' && 'animate-pulse',
        )}
      />
      <span className="font-sans text-[11px] text-muted-foreground">
        {timerMode === 'pomodoro'
          ? pomodoroPhase === 'work'
            ? 'Work'
            : 'Break'
          : focusVariant === 'stopwatch'
            ? 'Stopwatch'
            : 'Focus'}
      </span>
      <span>
        {timerMode === 'focus' && focusVariant === 'stopwatch'
          ? formatTimerClock(elapsedSeconds)
          : formatTimerClock(remainingSeconds)}
      </span>
    </Button>
  );
}

export function TopBar({
  activeWorkspace,
  activePages,
  getPageAncestors,
  onToggleFavorite,
  onDuplicatePage,
  onMovePageToTrash,
}: TopBarProps) {
  const activeRoute = useShellStore((s) => s.activeRoute);
  const navigate = useShellStore((s) => s.navigate);
  const sidebarCollapsed = useShellStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useShellStore((s) => s.toggleSidebar);
  const setMobileSidebarOpen = useShellStore((s) => s.setMobileSidebarOpen);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const setCommandPaletteOpen = useShellStore((s) => s.setCommandPaletteOpen);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const setPreference = useThemeStore((s) => s.setPreference);

  const currentPage = React.useMemo(() => {
    if (activeRoute.kind !== 'page') return null;
    return activePages.find((p) => p.id === activeRoute.pageId) ?? null;
  }, [activePages, activeRoute]);

  const ancestors = React.useMemo(
    () => (currentPage ? getPageAncestors(currentPage.id) : []),
    [currentPage, getPageAncestors],
  );

  return (
    <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border-subtle bg-background/85 px-3 backdrop-blur-md sm:px-4">
      <div className="flex min-w-0 items-center gap-1.5">
        {/* Mobile Drawer Trigger */}
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          onClick={() => {
            setMobileSidebarOpen(true);
          }}
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </Button>

        {/* Desktop Sidebar Expand Trigger */}
        {sidebarCollapsed && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="hidden md:inline-flex"
                onClick={toggleSidebar}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Expand sidebar <Kbd className="ml-1">⌘\</Kbd>
            </TooltipContent>
          </Tooltip>
        )}

        {/* Breadcrumbs */}
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px]">
          {activeRoute.kind === 'home' && (
            <button
              type="button"
              onClick={() => {
                navigate({ kind: 'home' });
              }}
              className="truncate rounded px-1.5 py-0.5 font-medium text-foreground hover:bg-surface-hover"
            >
              {activeWorkspace.name} / Home
            </button>
          )}

          {activeRoute.kind === 'inbox' && (
            <span className="truncate rounded px-1.5 py-0.5 font-medium text-foreground">
              Inbox
            </span>
          )}

          {activeRoute.kind === 'tasks' && (
            <button
              type="button"
              onClick={() => {
                navigate({ kind: 'tasks' });
              }}
              className="truncate rounded px-1.5 py-0.5 font-medium text-foreground hover:bg-surface-hover"
            >
              {activeWorkspace.name} / Tasks
            </button>
          )}

          {activeRoute.kind === 'page' &&
            ancestors.map((crumb, index) => {
              const isLast = index === ancestors.length - 1;
              return (
                <React.Fragment key={crumb.id}>
                  {index > 0 && (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      navigate({ kind: 'page', pageId: crumb.id });
                    }}
                    className={cn(
                      'flex max-w-[160px] items-center gap-1.5 truncate rounded px-1.5 py-0.5 transition-colors hover:bg-surface-hover',
                      isLast
                        ? 'font-medium text-foreground'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <PageIcon icon={crumb.icon} className="h-3.5 w-3.5" />
                    <span className="truncate">{crumb.title}</span>
                  </button>
                </React.Fragment>
              );
            })}
        </nav>
      </div>

      {/* Right Action Cluster */}
      <div className="flex shrink-0 items-center gap-1">
        {currentPage && (
          <>
            <span className="mr-1 hidden text-xs text-muted-foreground lg:inline-block">
              Edited {formatRelativeTime(currentPage.updatedAt)}
            </span>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => {
                    void onToggleFavorite(currentPage);
                  }}
                  aria-label={
                    currentPage.isFavorite ? 'Remove from favorites' : 'Add to favorites'
                  }
                >
                  <Star
                    className={cn(
                      'h-4 w-4',
                      currentPage.isFavorite
                        ? 'fill-warning text-warning'
                        : 'text-muted-foreground',
                    )}
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {currentPage.isFavorite ? 'Remove favorite' : 'Favorite'}
              </TooltipContent>
            </Tooltip>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Page actions">
                  <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem
                  onSelect={() => {
                    void onDuplicatePage(currentPage);
                  }}
                >
                  <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                  Duplicate page
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  destructive
                  onSelect={() => {
                    void onMovePageToTrash(currentPage.id);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Move to trash
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}

        <TopBarTimerChip />

        <Button
          variant="outline"
          size="sm"
          className="hidden h-7 gap-2 px-2.5 text-xs text-muted-foreground sm:inline-flex"
          onClick={() => {
            setCommandPaletteOpen(true);
          }}
          aria-label="Open command palette"
        >
          <Command className="h-3.5 w-3.5" />
          <span>Commands</span>
          <Kbd className="h-4 px-1 text-[10px]">⌘K</Kbd>
        </Button>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setSearchOpen(true);
              }}
              aria-label="Open global search"
            >
              <Search className="h-4 w-4 text-muted-foreground" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            Global search <Kbd className="ml-1">⌘⇧F</Kbd>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setPreference(resolvedTheme === 'dark' ? 'light' : 'dark');
              }}
              aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4 text-muted-foreground" />
              ) : (
                <Moon className="h-4 w-4 text-muted-foreground" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            {resolvedTheme === 'dark' ? 'Light mode' : 'Dark mode'}
          </TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
}
