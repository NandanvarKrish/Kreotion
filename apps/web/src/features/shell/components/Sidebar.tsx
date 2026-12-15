import * as React from 'react';
import {
  CheckSquare,
  ChevronDown,
  Command,
  Home,
  Inbox,
  PanelLeftClose,
  Plus,
  Search,
  Settings,
  SquarePen,
  Timer,
  Upload,
} from 'lucide-react';
import type {
  CreateWorkspaceInput,
  PageNode,
  RecentPageEntry,
  WorkspaceSummary,
  WorkspaceTagSummary,
} from '@kreotion/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { NavItem } from '@/components/ui/nav-item';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { PageIcon } from '@/features/shell/components/PageIcon';
import {
  SidebarPageTree,
  type PageTreeActions,
} from '@/features/shell/components/SidebarPageTree';
import { SidebarRecentSection } from '@/features/shell/components/SidebarRecentSection';
import { SidebarTagsSection } from '@/features/shell/components/SidebarTagsSection';
import { TrashPopover } from '@/features/shell/components/TrashPopover';
import { WorkspaceSwitcher } from '@/features/shell/components/WorkspaceSwitcher';
import {
  formatTimerClock,
  useProductivityStore,
} from '@/stores/productivity.store';
import { useShellStore } from '@/stores/shell.store';
import { cn } from '@/lib/utils';

interface SidebarProps {
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  activePages: PageNode[];
  trashedPages: PageNode[];
  favoritePages: PageNode[];
  pagesLoading: boolean;
  unreadInboxCount: number;
  onSwitchWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (input: CreateWorkspaceInput) => Promise<unknown>;
  pageActions: PageTreeActions;
  onRestorePage: (pageId: string) => Promise<unknown>;
  onPermanentlyDeletePage: (pageId: string) => Promise<unknown>;
  tags?: WorkspaceTagSummary[];
  onCreateTag?: (tag: string) => Promise<unknown>;
  onRenameTag?: (oldTag: string, newTag: string) => Promise<unknown>;
  onDeleteTag?: (tag: string) => Promise<unknown>;
  recentVisitedPages?: RecentPageEntry[];
  onRemoveRecentPage?: (pageId: string) => Promise<unknown>;
  onClearRecentPages?: () => Promise<unknown>;
  openTaskCount?: number;
  isMobileDrawer?: boolean;
}

function SidebarTimerBadge() {
  const timerStatus = useProductivityStore((s) => s.status);
  const timerMode = useProductivityStore((s) => s.mode);
  const focusVariant = useProductivityStore((s) => s.focusVariant);
  const remainingSeconds = useProductivityStore((s) => s.remainingSeconds);
  const elapsedSeconds = useProductivityStore((s) => s.elapsedSeconds);

  if (timerStatus !== 'running' && timerStatus !== 'paused') {
    return null;
  }

  return (
    <Badge
      variant={timerStatus === 'running' ? 'accent' : 'secondary'}
      className="px-1.5 font-mono text-[10px] tabular-nums"
    >
      {timerMode === 'focus' && focusVariant === 'stopwatch'
        ? formatTimerClock(elapsedSeconds)
        : formatTimerClock(remainingSeconds)}
    </Badge>
  );
}

export function Sidebar({
  workspaces,
  activeWorkspace,
  activePages,
  trashedPages,
  favoritePages,
  pagesLoading,
  unreadInboxCount,
  onSwitchWorkspace,
  onCreateWorkspace,
  pageActions,
  onRestorePage,
  onPermanentlyDeletePage,
  tags = [],
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  recentVisitedPages = [],
  onRemoveRecentPage,
  onClearRecentPages,
  openTaskCount = 0,
  isMobileDrawer = false,
}: SidebarProps) {
  const activeRoute = useShellStore((s) => s.activeRoute);
  const navigate = useShellStore((s) => s.navigate);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const setCommandPaletteOpen = useShellStore((s) => s.setCommandPaletteOpen);
  const openSettings = useShellStore((s) => s.openSettings);
  const setImportOpen = useShellStore((s) => s.setImportOpen);
  const toggleSidebar = useShellStore((s) => s.toggleSidebar);
  const setTimerOpen = useProductivityStore((s) => s.setTimerOpen);

  const [favoritesOpen, setFavoritesOpen] = React.useState(true);
  const [workspaceOpen, setWorkspaceOpen] = React.useState(true);
  const [sharedOpen, setSharedOpen] = React.useState(true);

  const workspacePages = React.useMemo(
    () => activePages.filter((p) => p.visibility === 'workspace'),
    [activePages],
  );
  const sharedPages = React.useMemo(
    () => activePages.filter((p) => p.visibility === 'shared'),
    [activePages],
  );

  return (
    <aside
      aria-label="Workspace sidebar"
      className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground select-none"
    >
      {/* Top Workspace Header */}
      <div
        className={cn(
          'flex items-center gap-1 px-2 pt-2.5 pb-1.5',
          isMobileDrawer && 'pr-10',
        )}
      >
        <div className="min-w-0 flex-1">
          <WorkspaceSwitcher
            workspaces={workspaces}
            activeWorkspace={activeWorkspace}
            onSwitchWorkspace={onSwitchWorkspace}
            onCreateWorkspace={onCreateWorkspace}
          />
        </div>

        {!isMobileDrawer && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={toggleSidebar}
                aria-label="Collapse sidebar"
                className="shrink-0 text-sidebar-muted hover:bg-sidebar-hover hover:text-foreground"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">
              Collapse sidebar <Kbd className="ml-1">⌘\</Kbd>
            </TooltipContent>
          </Tooltip>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                void pageActions.onCreatePage({ visibility: 'workspace' });
              }}
              aria-label="Create new page"
              className="shrink-0 text-sidebar-muted hover:bg-sidebar-hover hover:text-foreground"
            >
              <SquarePen className="h-4 w-4" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">New page</TooltipContent>
        </Tooltip>
      </div>

      {/* Primary Utility Navigation */}
      <div className="space-y-0.5 px-2 pb-2">
        <NavItem
          icon={<Command className="h-4 w-4" />}
          label="Command palette"
          onClick={() => {
            setCommandPaletteOpen(true);
          }}
          trailing={<Kbd>⌘K</Kbd>}
        />
        <NavItem
          icon={<Search className="h-4 w-4" />}
          label="Quick search"
          onClick={() => {
            setSearchOpen(true);
          }}
          trailing={<Kbd>⌘⇧F</Kbd>}
        />
        <NavItem
          icon={<Home className="h-4 w-4" />}
          label="Home"
          active={activeRoute.kind === 'home'}
          onClick={() => {
            navigate({ kind: 'home' });
          }}
        />
        <NavItem
          icon={<CheckSquare className="h-4 w-4" />}
          label="Tasks"
          active={activeRoute.kind === 'tasks'}
          onClick={() => {
            navigate({ kind: 'tasks' });
          }}
          badge={
            openTaskCount > 0 ? (
              <Badge variant="secondary" className="px-1.5 text-[10px]">
                {openTaskCount}
              </Badge>
            ) : undefined
          }
        />
        <NavItem
          icon={<Timer className="h-4 w-4" />}
          label="Focus timer"
          onClick={() => {
            setTimerOpen(true);
          }}
          badge={<SidebarTimerBadge />}
        />
        <NavItem
          icon={<Inbox className="h-4 w-4" />}
          label="Inbox"
          active={activeRoute.kind === 'inbox'}
          onClick={() => {
            navigate({ kind: 'inbox' });
          }}
          badge={
            unreadInboxCount > 0 ? (
              <Badge variant="accent" className="px-1.5 text-[10px]">
                {unreadInboxCount}
              </Badge>
            ) : undefined
          }
        />
        <NavItem
          icon={<Settings className="h-4 w-4" />}
          label="Settings"
          onClick={() => {
            openSettings('appearance');
          }}
        />
      </div>

      <Separator />

      {/* Scrollable Page Hierarchy */}
      <div className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
        {pagesLoading ? (
          <div className="space-y-2 px-1" aria-label="Loading pages">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-5/6" />
            <Skeleton className="h-7 w-4/5" />
          </div>
        ) : (
          <>
            {favoritePages.length > 0 && (
              <section aria-label="Favorites">
                <SidebarSectionHeader
                  label="Favorites"
                  open={favoritesOpen}
                  onToggle={() => {
                    setFavoritesOpen((v) => !v);
                  }}
                />
                {favoritesOpen && (
                  <div className="mt-1 space-y-0.5">
                    {favoritePages.map((page) => {
                      const isActive =
                        activeRoute.kind === 'page' && activeRoute.pageId === page.id;
                      return (
                        <NavItem
                          key={page.id}
                          icon={<PageIcon icon={page.icon} className="h-3.5 w-3.5" />}
                          label={page.title}
                          active={isActive}
                          className="h-7"
                          onClick={() => {
                            navigate({ kind: 'page', pageId: page.id });
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            <SidebarRecentSection
              recentPages={recentVisitedPages}
              {...(onRemoveRecentPage ? { onRemoveRecentPage } : {})}
              {...(onClearRecentPages ? { onClearRecentPages } : {})}
            />

            <section aria-label="Workspace pages">
              <SidebarSectionHeader
                label="Workspace"
                open={workspaceOpen}
                onToggle={() => {
                  setWorkspaceOpen((v) => !v);
                }}
                onAdd={() => {
                  void pageActions.onCreatePage({ visibility: 'workspace' });
                }}
                addLabel="New workspace page"
              />
              {workspaceOpen && (
                <div className="mt-1">
                  <SidebarPageTree
                    pages={workspacePages}
                    actions={pageActions}
                    emptyLabel="No workspace pages yet."
                  />
                </div>
              )}
            </section>

            <section aria-label="Shared pages">
              <SidebarSectionHeader
                label="Shared"
                open={sharedOpen}
                onToggle={() => {
                  setSharedOpen((v) => !v);
                }}
                onAdd={() => {
                  void pageActions.onCreatePage({ visibility: 'shared' });
                }}
                addLabel="New shared page"
              />
              {sharedOpen && (
                <div className="mt-1">
                  <SidebarPageTree
                    pages={sharedPages}
                    actions={pageActions}
                    emptyLabel="No shared pages yet."
                  />
                </div>
              )}
            </section>

            {/* Tags Section */}
            <SidebarTagsSection
              tags={tags}
              activePages={activePages}
              {...(onCreateTag ? { onCreateTag } : {})}
              {...(onRenameTag ? { onRenameTag } : {})}
              {...(onDeleteTag ? { onDeleteTag } : {})}
            />
          </>
        )}
      </div>

      <Separator />

      {/* Bottom Utilities */}
      <div className="space-y-1 p-2">
        <TrashPopover
          trashedPages={trashedPages}
          onRestorePage={onRestorePage}
          onPermanentlyDeletePage={onPermanentlyDeletePage}
        />
        <NavItem
          icon={<Upload className="h-4 w-4" />}
          label="Import"
          onClick={() => {
            setImportOpen(true);
          }}
        />
        <NavItem
          icon={<Settings className="h-4 w-4" />}
          label="Workspace settings"
          onClick={() => {
            openSettings('workspace');
          }}
        />
      </div>
    </aside>
  );
}

interface SidebarSectionHeaderProps {
  label: string;
  open: boolean;
  onToggle: () => void;
  onAdd?: () => void;
  addLabel?: string;
}

function SidebarSectionHeader({
  label,
  open,
  onToggle,
  onAdd,
  addLabel,
}: SidebarSectionHeaderProps) {
  return (
    <div className="group flex items-center justify-between px-1.5 py-0.5">
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted transition-colors hover:text-foreground"
      >
        <span>{label}</span>
        <ChevronDown
          className={cn(
            'h-3 w-3 transition-transform duration-150',
            !open && '-rotate-90',
          )}
        />
      </button>
      {onAdd && (
        <button
          type="button"
          onClick={onAdd}
          aria-label={addLabel ?? `Create ${label.toLowerCase()} page`}
          className="flex h-5 w-5 items-center justify-center rounded text-sidebar-muted opacity-0 transition-opacity hover:bg-sidebar-hover hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
