import * as React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { useNotifications } from '@/features/collaboration/hooks/useNotifications';
import { CommandPaletteDialog } from '@/features/commands/CommandPaletteDialog';
import { useWorkspacePages } from '@/features/navigation/hooks/useWorkspacePages';
import { useWorkspaceTasks } from '@/features/productivity/hooks/useWorkspaceTasks';
import { ProductivityTimerDialog } from '@/features/productivity/ProductivityTimerDialog';
import { TimerCompletionBanner } from '@/features/productivity/TimerCompletionBanner';
import { HomeDashboard } from '@/features/shell/components/HomeDashboard';
import { InboxView } from '@/features/shell/components/InboxView';
import { PageViewShell } from '@/features/shell/components/PageViewShell';
import { SearchCommandDialog } from '@/features/shell/components/SearchCommandDialog';
import { Sidebar } from '@/features/shell/components/Sidebar';
import { TopBar } from '@/features/shell/components/TopBar';
import { WorkspaceEmptyOnboarding } from '@/features/workspace/components/WorkspaceEmptyOnboarding';
import { useWorkspaces } from '@/features/workspace/hooks/useWorkspaces';
import { useShellStore } from '@/stores/shell.store';
import { useThemeStore } from '@/stores/theme.store';
import { cn } from '@/lib/utils';

const LazySettingsDialog = React.lazy(() =>
  import('@/features/shell/components/SettingsDialog').then((m) => ({
    default: m.SettingsDialog,
  })),
);
const LazyImportMarkdownDialog = React.lazy(() =>
  import('@/features/workspace/components/ImportMarkdownDialog').then((m) => ({
    default: m.ImportMarkdownDialog,
  })),
);
const LazyTasksView = React.lazy(() =>
  import('@/features/productivity/TasksView').then((m) => ({
    default: m.TasksView,
  })),
);

export function AppShell() {
  const sidebarCollapsed = useShellStore((s) => s.sidebarCollapsed);
  const mobileSidebarOpen = useShellStore((s) => s.mobileSidebarOpen);
  const setMobileSidebarOpen = useShellStore((s) => s.setMobileSidebarOpen);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const setCommandPaletteOpen = useShellStore((s) => s.setCommandPaletteOpen);
  const toggleSidebar = useShellStore((s) => s.toggleSidebar);
  const activeRoute = useShellStore((s) => s.activeRoute);
  const syncResolvedTheme = useThemeStore((s) => s.syncResolvedTheme);

  const workspaceQuery = useWorkspaces();
  const activeWorkspace = workspaceQuery.activeWorkspace;
  const pageQuery = useWorkspacePages(activeWorkspace?.id ?? null);
  const taskQuery = useWorkspaceTasks(activeWorkspace?.id ?? null);
  const notificationQuery = useNotifications(activeWorkspace?.id ?? null);

  // Sync system theme changes live when preference === 'system'
  React.useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)') as
      | MediaQueryList
      | undefined;
    if (!media || typeof media.addEventListener !== 'function') return;
    const handler = () => {
      syncResolvedTheme();
    };
    media.addEventListener('change', handler);
    return () => {
      media.removeEventListener('change', handler);
    };
  }, [syncResolvedTheme]);

  // Global keyboard shortcuts:
  // - Cmd/Ctrl + K (Command Palette; skips Shift+K so editor Hyperlink keeps Cmd+Shift+K)
  // - Cmd/Ctrl + Shift + F (Global Search)
  // - Cmd/Ctrl + \ (Sidebar)
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const lower = e.key.toLowerCase();
      if (lower === 'k' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        const shellState = useShellStore.getState();
        const nextOpen = !shellState.commandPaletteOpen;
        if (nextOpen) {
          setSearchOpen(false);
        }
        setCommandPaletteOpen(nextOpen);
      } else if (lower === 'f' && e.shiftKey && !e.altKey) {
        e.preventDefault();
        setCommandPaletteOpen(false);
        setSearchOpen(true);
      } else if (e.key === '\\') {
        e.preventDefault();
        if (typeof window !== 'undefined' && window.innerWidth < 768) {
          setMobileSidebarOpen(!useShellStore.getState().mobileSidebarOpen);
        } else {
          toggleSidebar();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [setCommandPaletteOpen, setMobileSidebarOpen, setSearchOpen, toggleSidebar]);

  const pageTreeActions = React.useMemo(
    () => ({
      onCreatePage: pageQuery.createPage,
      onRenamePage: pageQuery.renamePage,
      onToggleFavorite: pageQuery.toggleFavorite,
      onDuplicatePage: pageQuery.duplicatePage,
      onMovePageToTrash: pageQuery.movePageToTrash,
    }),
    [
      pageQuery.createPage,
      pageQuery.duplicatePage,
      pageQuery.movePageToTrash,
      pageQuery.renamePage,
      pageQuery.toggleFavorite,
    ],
  );

  if (workspaceQuery.isLoading) {
    return (
      <div className="flex h-screen w-full bg-background">
        <div className="hidden w-64 space-y-3 border-r border-border bg-sidebar p-3 md:block">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-full" />
          <Skeleton className="h-7 w-full" />
        </div>
        <div className="flex-1 space-y-4 p-8">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((slot) => (
              <Skeleton key={slot} className="h-32 w-full rounded-lg" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (workspaceQuery.error) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-6">
        <EmptyState
          icon={<AlertTriangle className="h-4 w-4 text-destructive" />}
          title="Unable to load workspaces"
          description={workspaceQuery.error.message}
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void workspaceQuery.refetch();
              }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  if (!activeWorkspace) {
    return (
      <WorkspaceEmptyOnboarding
        isCreating={workspaceQuery.isCreatingWorkspace}
        onCreateWorkspace={(input) => workspaceQuery.createWorkspace(input)}
      />
    );
  }

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      {/* Desktop Collapsible Sidebar */}
      <div
        className={cn(
          'hidden h-full shrink-0 overflow-hidden border-sidebar-border transition-[width] duration-200 ease-out md:block',
          sidebarCollapsed ? 'w-0 border-r-0' : 'w-64 border-r',
        )}
        aria-hidden={sidebarCollapsed}
        inert={sidebarCollapsed}
      >
        <div className="h-full w-64">
          <Sidebar
            workspaces={workspaceQuery.workspaces}
            activeWorkspace={activeWorkspace}
            activePages={pageQuery.activePages}
            trashedPages={pageQuery.trashedPages}
            favoritePages={pageQuery.favoritePages}
            pagesLoading={pageQuery.isLoading}
            unreadInboxCount={notificationQuery.unreadCount}
            onSwitchWorkspace={workspaceQuery.switchActiveWorkspace}
            onCreateWorkspace={(input) => workspaceQuery.createWorkspace(input)}
            pageActions={pageTreeActions}
            onRestorePage={pageQuery.restorePageFromTrash}
            onPermanentlyDeletePage={pageQuery.permanentlyDeletePage}
            tags={pageQuery.workspaceTags}
            onCreateTag={pageQuery.createTag}
            onRenameTag={pageQuery.renameTag}
            onDeleteTag={pageQuery.deleteTag}
            recentVisitedPages={pageQuery.recentVisitedPages}
            onRemoveRecentPage={pageQuery.removeRecentPage}
            onClearRecentPages={pageQuery.clearRecentPages}
            openTaskCount={taskQuery.openTasks.length}
          />
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
        <SheetContent side="left" className="p-0">
          <Sidebar
            isMobileDrawer
            workspaces={workspaceQuery.workspaces}
            activeWorkspace={activeWorkspace}
            activePages={pageQuery.activePages}
            trashedPages={pageQuery.trashedPages}
            favoritePages={pageQuery.favoritePages}
            pagesLoading={pageQuery.isLoading}
            unreadInboxCount={notificationQuery.unreadCount}
            onSwitchWorkspace={workspaceQuery.switchActiveWorkspace}
            onCreateWorkspace={(input) => workspaceQuery.createWorkspace(input)}
            pageActions={pageTreeActions}
            onRestorePage={pageQuery.restorePageFromTrash}
            onPermanentlyDeletePage={pageQuery.permanentlyDeletePage}
            tags={pageQuery.workspaceTags}
            onCreateTag={pageQuery.createTag}
            onRenameTag={pageQuery.renameTag}
            onDeleteTag={pageQuery.deleteTag}
            recentVisitedPages={pageQuery.recentVisitedPages}
            onRemoveRecentPage={pageQuery.removeRecentPage}
            onClearRecentPages={pageQuery.clearRecentPages}
            openTaskCount={taskQuery.openTasks.length}
          />
        </SheetContent>
      </Sheet>

      {/* Main Content Stage */}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeWorkspace={activeWorkspace}
          activePages={pageQuery.activePages}
          getPageAncestors={pageQuery.getPageAncestors}
          onToggleFavorite={pageQuery.toggleFavorite}
          onDuplicatePage={pageQuery.duplicatePage}
          onMovePageToTrash={pageQuery.movePageToTrash}
        />
        <main className="flex-1 overflow-y-auto">
          <ErrorBoundary>
            {activeRoute.kind === 'home' && (
              <HomeDashboard
                activeWorkspace={activeWorkspace}
                recentPages={pageQuery.recentPages}
                recentVisitedPages={pageQuery.recentVisitedPages}
                favoritePages={pageQuery.favoritePages}
                isLoading={pageQuery.isLoading}
                error={pageQuery.error}
                onRetry={() => {
                  void pageQuery.refetch();
                }}
                onCreatePage={pageQuery.createPage}
                onToggleFavorite={pageQuery.toggleFavorite}
                onRemoveRecentPage={pageQuery.removeRecentPage}
                onClearRecentPages={pageQuery.clearRecentPages}
                tasks={taskQuery.tasks}
                dueTodayTasks={taskQuery.dueTodayTasks}
                overdueTasks={taskQuery.overdueTasks}
                upcomingTasks={taskQuery.upcomingTasks}
                completedTasks={taskQuery.completedTasks}
                onToggleTask={taskQuery.toggleTask}
              />
            )}
            {activeRoute.kind === 'tasks' && (
              <React.Suspense
                fallback={
                  <div className="mx-auto max-w-4xl space-y-4 p-8">
                    <Skeleton className="h-8 w-48" />
                    <Skeleton className="h-64 w-full rounded-lg" />
                  </div>
                }
              >
                <LazyTasksView
                  activeWorkspace={activeWorkspace}
                  activePages={pageQuery.activePages}
                  tasks={taskQuery.tasks}
                  todayTasks={taskQuery.todayTasks}
                  upcomingTasks={taskQuery.upcomingTasks}
                  completedTasks={taskQuery.completedTasks}
                  isLoading={taskQuery.isLoading}
                  error={taskQuery.error}
                  onRetry={() => {
                    void taskQuery.refetch();
                  }}
                  onCreateTask={taskQuery.createTask}
                  onUpdateTask={taskQuery.updateTask}
                  onToggleTask={taskQuery.toggleTask}
                  onDeleteTask={taskQuery.deleteTask}
                />
              </React.Suspense>
            )}
            {activeRoute.kind === 'inbox' && (
              <InboxView
                items={notificationQuery.items}
                unreadCount={notificationQuery.unreadCount}
                isLoading={notificationQuery.isLoading}
                error={notificationQuery.error}
                onRetry={() => {
                  void notificationQuery.refetch();
                }}
                onMarkRead={notificationQuery.markRead}
                onMarkAllRead={notificationQuery.markAllRead}
              />
            )}
            {activeRoute.kind === 'page' && (
              <PageViewShell
                workspaceId={activeWorkspace.id}
                pageId={activeRoute.pageId}
                activePages={pageQuery.activePages}
                getPageAncestors={pageQuery.getPageAncestors}
                onRenamePage={pageQuery.renamePage}
                onCreatePage={pageQuery.createPage}
                workspaceTags={pageQuery.workspaceTags}
                onUpdatePageTags={pageQuery.updatePageTags}
                onRecordPageOpen={pageQuery.recordPageOpen}
              />
            )}
          </ErrorBoundary>
        </main>
      </div>

      {/* Global Shell Modals */}
      <CommandPaletteDialog
        activeWorkspace={activeWorkspace}
        workspaces={workspaceQuery.workspaces}
        activePages={pageQuery.activePages}
        favoritePages={pageQuery.favoritePages}
        recentVisitedPages={pageQuery.recentVisitedPages}
        onSwitchWorkspace={workspaceQuery.switchActiveWorkspace}
        onCreatePage={pageQuery.createPage}
        onDuplicatePage={pageQuery.duplicatePage}
        onToggleFavorite={pageQuery.toggleFavorite}
      />
      <SearchCommandDialog
        activeWorkspace={activeWorkspace}
        recentPages={pageQuery.recentPages}
        onCreatePage={pageQuery.createPage}
      />
      <ProductivityTimerDialog />
      <TimerCompletionBanner floating />
      <React.Suspense fallback={null}>
        <LazySettingsDialog
          activeWorkspace={activeWorkspace}
          vaultInfo={workspaceQuery.vaultInfo}
          isUpdatingWorkspace={workspaceQuery.isUpdatingWorkspace}
          isDeletingWorkspace={workspaceQuery.isDeletingWorkspace}
          isSwitchingVault={workspaceQuery.isSwitchingVault}
          isImportingObsidian={workspaceQuery.isImportingObsidian}
          isExportingMarkdown={workspaceQuery.isExportingMarkdown}
          onUpdateWorkspace={workspaceQuery.updateWorkspace}
          onDeleteWorkspace={workspaceQuery.deleteWorkspace}
          onSwitchVault={workspaceQuery.switchVault}
          onImportObsidian={workspaceQuery.importObsidian}
          onExportMarkdown={workspaceQuery.exportMarkdown}
        />
        <LazyImportMarkdownDialog
          workspaces={workspaceQuery.workspaces}
          activeWorkspace={activeWorkspace}
          onCreateWorkspace={workspaceQuery.createWorkspace}
          onPreviewImport={workspaceQuery.previewImport}
          onExecuteImport={workspaceQuery.executeImport}
        />
      </React.Suspense>
    </div>
  );
}
