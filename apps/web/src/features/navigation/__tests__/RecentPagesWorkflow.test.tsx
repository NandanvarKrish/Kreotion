import type * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PageNode, RecentPageEntry, WorkspaceSummary } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import { HomeDashboard } from '@/features/shell/components/HomeDashboard';
import { PageViewShell } from '@/features/shell/components/PageViewShell';
import { SidebarRecentSection } from '@/features/shell/components/SidebarRecentSection';
import { useShellStore } from '@/stores/shell.store';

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

const WS_ID = '11111111-1111-4111-8111-111111111111';
const PAGE_A = '22222222-2222-4222-8222-222222222221';
const PAGE_B = '22222222-2222-4222-8222-222222222222';

const WORKSPACE: WorkspaceSummary = {
  id: WS_ID,
  name: 'Engineering',
  description: 'Primary engineering vault',
  slug: 'engineering-123456',
  icon: 'E',
  role: 'owner',
  memberCount: 1,
};

const ACTIVE_PAGES: PageNode[] = [
  {
    id: PAGE_A,
    workspaceId: WS_ID,
    parentId: null,
    title: 'System Design Spec',
    icon: null,
    kind: 'document',
    visibility: 'workspace',
    isFavorite: false,
    isDeleted: false,
    orderKey: 'V',
    updatedAt: '2026-12-14T10:00:00.000Z',
    lastEditedBy: null,
    lastEditedByName: 'Local Vault',
    tags: ['architecture'],
  },
  {
    id: PAGE_B,
    workspaceId: WS_ID,
    parentId: PAGE_A,
    title: 'SQLite Indexing',
    icon: null,
    kind: 'document',
    visibility: 'workspace',
    isFavorite: true,
    isDeleted: false,
    orderKey: 'm',
    updatedAt: '2026-12-14T11:00:00.000Z',
    lastEditedBy: null,
    lastEditedByName: 'Local Vault',
    tags: [],
  },
];

const RECENT_ENTRIES: RecentPageEntry[] = [
  {
    pageId: PAGE_B,
    workspaceId: WS_ID,
    workspaceName: 'Engineering',
    title: 'SQLite Indexing',
    icon: null,
    kind: 'document',
    visibility: 'workspace',
    isFavorite: true,
    filePath: 'Pages/System Design Spec/SQLite Indexing.md',
    lastOpenedAt: new Date().toISOString(),
    lastEditedAt: '2026-12-14T11:00:00.000Z',
    tags: [],
  },
  {
    pageId: PAGE_A,
    workspaceId: WS_ID,
    workspaceName: 'Engineering',
    title: 'System Design Spec',
    icon: null,
    kind: 'document',
    visibility: 'workspace',
    isFavorite: false,
    filePath: 'Pages/System Design Spec.md',
    lastOpenedAt: new Date(Date.now() - 15 * 60_000).toISOString(),
    lastEditedAt: '2026-12-14T10:00:00.000Z',
    tags: ['architecture'],
  },
];

describe('Recent Pages Workflows', () => {
  beforeEach(() => {
    useShellStore.setState({
      activeRoute: { kind: 'home' },
      selectedTags: [],
    });
  });

  it('renders SidebarRecentSection with location context, supports opening, removing single item, and confirmed clear', async () => {
    const onRemoveRecentPage = vi.fn().mockResolvedValue([]);
    const onClearRecentPages = vi.fn().mockResolvedValue(undefined);

    const { rerender } = renderWithProviders(
      <SidebarRecentSection
        recentPages={[]}
        onRemoveRecentPage={onRemoveRecentPage}
        onClearRecentPages={onClearRecentPages}
      />,
    );
    expect(screen.getByText('No recently opened pages yet.')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <SidebarRecentSection
            recentPages={RECENT_ENTRIES}
            onRemoveRecentPage={onRemoveRecentPage}
            onClearRecentPages={onClearRecentPages}
          />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(
      screen.getByText(/Engineering \/ System Design Spec/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByText('SQLite Indexing'));
    expect(useShellStore.getState().activeRoute).toEqual({
      kind: 'page',
      pageId: PAGE_B,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Remove SQLite Indexing from recent' }));
    await waitFor(() => {
      expect(onRemoveRecentPage).toHaveBeenCalledWith(PAGE_B);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear recent history' }));
    expect(screen.getByText('Clear recent pages history?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    await waitFor(() => {
      expect(onClearRecentPages).toHaveBeenCalledTimes(1);
    });
  });

  it('integrates real recentVisitedPages in HomeDashboard including remove and clear history', async () => {
    const onRemoveRecentPage = vi.fn().mockResolvedValue([]);
    const onClearRecentPages = vi.fn().mockResolvedValue(undefined);

    const { rerender } = renderWithProviders(
      <HomeDashboard
        activeWorkspace={WORKSPACE}
        recentPages={ACTIVE_PAGES}
        recentVisitedPages={[]}
        favoritePages={[ACTIVE_PAGES[1] as PageNode]}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCreatePage={vi.fn()}
        onToggleFavorite={vi.fn()}
        onRemoveRecentPage={onRemoveRecentPage}
        onClearRecentPages={onClearRecentPages}
      />,
    );

    expect(screen.getByText('No recently opened pages yet')).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <HomeDashboard
            activeWorkspace={WORKSPACE}
            recentPages={ACTIVE_PAGES}
            recentVisitedPages={RECENT_ENTRIES}
            favoritePages={[ACTIVE_PAGES[1] as PageNode]}
            isLoading={false}
            error={null}
            onRetry={vi.fn()}
            onCreatePage={vi.fn()}
            onToggleFavorite={vi.fn()}
            onRemoveRecentPage={onRemoveRecentPage}
            onClearRecentPages={onClearRecentPages}
          />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('Engineering / System Design Spec')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove System Design Spec from recent' }));
    await waitFor(() => {
      expect(onRemoveRecentPage).toHaveBeenCalledWith(PAGE_A);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    const confirmButtons = screen.getAllByRole('button', { name: 'Clear history' });
    fireEvent.click(confirmButtons[confirmButtons.length - 1] as HTMLElement);
    await waitFor(() => {
      expect(onClearRecentPages).toHaveBeenCalledTimes(1);
    });
  });

  it('records open activity only when viewing a valid accessible page in PageViewShell', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({ data: { pageId: PAGE_A, docVersion: 1, blocks: [] } }),
          { status: 200 },
        ),
      ),
    );
    const onRecordPageOpen = vi.fn().mockResolvedValue(RECENT_ENTRIES[0]);

    const { rerender } = renderWithProviders(
      <PageViewShell
        workspaceId={WS_ID}
        pageId="99999999-9999-4999-8999-999999999999"
        activePages={ACTIVE_PAGES}
        getPageAncestors={() => []}
        onRenamePage={vi.fn()}
        onCreatePage={vi.fn()}
        onRecordPageOpen={onRecordPageOpen}
      />,
    );
    expect(onRecordPageOpen).not.toHaveBeenCalled();

    rerender(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <TooltipProvider>
          <PageViewShell
            workspaceId={WS_ID}
            pageId={PAGE_A}
            activePages={ACTIVE_PAGES}
            getPageAncestors={() => [ACTIVE_PAGES[0] as PageNode]}
            onRenamePage={vi.fn()}
            onCreatePage={vi.fn()}
            onRecordPageOpen={onRecordPageOpen}
          />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(onRecordPageOpen).toHaveBeenCalledWith(PAGE_A);
    });
    vi.unstubAllGlobals();
  });
});
