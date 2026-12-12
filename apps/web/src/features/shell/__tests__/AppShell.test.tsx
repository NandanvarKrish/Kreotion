import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PageNode, WorkspaceSummary } from '@kreotion/shared';
import { AppShell } from '@/features/shell/components/AppShell';
import { TooltipProvider } from '@/components/ui/tooltip';
import { HomeDashboard } from '@/features/shell/components/HomeDashboard';
import { InboxView } from '@/features/shell/components/InboxView';
import { SearchCommandDialog } from '@/features/shell/components/SearchCommandDialog';
import { SettingsDialog } from '@/features/shell/components/SettingsDialog';
import { Sidebar } from '@/features/shell/components/Sidebar';
import { TopBar } from '@/features/shell/components/TopBar';
import * as workspaceService from '@/features/workspace/services/workspace.service';
import * as pagesService from '@/features/navigation/services/pages.service';
import { useShellStore } from '@/stores/shell.store';
import { useThemeStore } from '@/stores/theme.store';

function renderWithProviders(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

const TEST_WORKSPACE: WorkspaceSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Engineering',
  description: 'Engineering workspace',
  slug: 'engineering-abc123',
  icon: 'E',
  role: 'owner',
  memberCount: 1,
};

describe('KREOTION Application Shell', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
    useThemeStore.getState().setPreference('light');
    useShellStore.setState({
      activeWorkspaceId: null,
      sidebarCollapsed: false,
      mobileSidebarOpen: false,
      searchOpen: false,
      settingsOpen: false,
      trashOpen: false,
      activeRoute: { kind: 'home' },
      expandedPageIds: {},
    });
  });

  it('displays connection guidance if vault server is unavailable and opens directly into vault workspaces when loaded', async () => {
    const fetchVaultSpy = vi
      .spyOn(workspaceService, 'fetchVaultInfo')
      .mockRejectedValueOnce(new Error('Unable to reach local KREOTION vault server'))
      .mockResolvedValue({
        vaultRoot: '/tmp/KreotionVault',
        configPath: '/tmp/KreotionVault/.kreotion/config.json',
        indexDbPath: '/tmp/KreotionVault/.kreotion/index.db',
        activeWorkspaceId: null,
        workspaceCount: 0,
        warnings: [],
      });

    const fetchWorkspacesSpy = vi
      .spyOn(workspaceService, 'fetchOpenWorkspaces')
      .mockRejectedValueOnce(new Error('Unable to reach local KREOTION vault server'))
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([TEST_WORKSPACE]);
    const fetchPagesSpy = vi
      .spyOn(pagesService, 'fetchWorkspacePages')
      .mockResolvedValue([]);

    const firstRender = renderWithProviders(<AppShell />);
    expect(
      await screen.findByText('Unable to load workspaces'),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Unable to reach local KREOTION vault server/i),
    ).toBeInTheDocument();
    firstRender.unmount();

    const onboardingRender = renderWithProviders(<AppShell />);
    expect(
      await screen.findByText('Create your first workspace'),
    ).toBeInTheDocument();
    onboardingRender.unmount();

    renderWithProviders(<AppShell />);
    expect(
      await screen.findByText(/No pages in this workspace yet/i),
    ).toBeInTheDocument();
    expect(screen.getByText('Engineering')).toBeInTheDocument();

    fetchVaultSpy.mockRestore();
    fetchWorkspacesSpy.mockRestore();
    fetchPagesSpy.mockRestore();
  });

  it('renders HomeDashboard empty state when workspace has zero pages', () => {
    const onCreatePage = vi.fn().mockResolvedValue({});
    renderWithProviders(
      <HomeDashboard
        activeWorkspace={TEST_WORKSPACE}
        recentPages={[]}
        favoritePages={[]}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCreatePage={onCreatePage}
        onToggleFavorite={vi.fn()}
      />,
    );

    expect(screen.getByText(/No pages in this workspace yet/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Create first page' }));
    expect(onCreatePage).toHaveBeenCalledWith({ visibility: 'workspace' });
  });

  it('renders loading skeletons and error retry state on HomeDashboard', () => {
    const onRetry = vi.fn();
    const { rerender } = renderWithProviders(
      <HomeDashboard
        activeWorkspace={TEST_WORKSPACE}
        recentPages={[]}
        favoritePages={[]}
        isLoading={true}
        error={null}
        onRetry={onRetry}
        onCreatePage={vi.fn()}
        onToggleFavorite={vi.fn()}
      />,
    );
    expect(screen.queryByText(/No pages in this workspace yet/i)).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <HomeDashboard
            activeWorkspace={TEST_WORKSPACE}
            recentPages={[]}
            favoritePages={[]}
            isLoading={false}
            error={new Error('Connection refused')}
            onRetry={onRetry}
            onCreatePage={vi.fn()}
            onToggleFavorite={vi.fn()}
          />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText(/Connection refused/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('renders InboxView empty state, Workspace/Shared sidebar sections, and TopBar theme toggle', () => {
    const page: PageNode = {
      id: '22222222-2222-4222-8222-222222222222',
      workspaceId: TEST_WORKSPACE.id,
      parentId: null,
      title: 'Architecture Spec',
      icon: 'file-text',
      kind: 'document',
      visibility: 'workspace',
      isFavorite: false,
      isDeleted: false,
      orderKey: 'a0',
      updatedAt: '2026-12-05T12:00:00.000Z',
      lastEditedBy: null,
      lastEditedByName: 'Workspace',
    };

    renderWithProviders(
      <>
        <TopBar
          activeWorkspace={TEST_WORKSPACE}
          activePages={[page]}
          getPageAncestors={() => [page]}
          onToggleFavorite={vi.fn()}
          onDuplicatePage={vi.fn()}
          onMovePageToTrash={vi.fn()}
        />
        <Sidebar
          workspaces={[TEST_WORKSPACE]}
          activeWorkspace={TEST_WORKSPACE}
          activePages={[page]}
          trashedPages={[]}
          favoritePages={[]}
          pagesLoading={false}
          unreadInboxCount={0}
          onSwitchWorkspace={vi.fn()}
          onCreateWorkspace={vi.fn()}
          pageActions={{
            onCreatePage: vi.fn(),
            onRenamePage: vi.fn(),
            onToggleFavorite: vi.fn(),
            onDuplicatePage: vi.fn(),
            onMovePageToTrash: vi.fn(),
          }}
          onRestorePage={vi.fn()}
          onPermanentlyDeletePage={vi.fn()}
        />
        <InboxView
          items={[]}
          unreadCount={0}
          isLoading={false}
          error={null}
          onRetry={vi.fn()}
          onMarkRead={vi.fn()}
          onMarkAllRead={vi.fn()}
        />
        <SearchCommandDialog
          activeWorkspace={TEST_WORKSPACE}
          recentPages={[page]}
          onCreatePage={vi.fn()}
        />
        <SettingsDialog activeWorkspace={TEST_WORKSPACE} />
      </>,
    );

    expect(screen.getByText('Your inbox is empty')).toBeInTheDocument();
    expect(screen.getByText('Architecture Spec')).toBeInTheDocument();
    expect(screen.queryByText('Private')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Switch to dark theme/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(useShellStore.getState().sidebarCollapsed).toBe(true);
  });
});
