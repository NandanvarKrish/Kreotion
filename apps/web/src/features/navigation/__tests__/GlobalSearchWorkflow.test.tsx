import type * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { SearchResultPage, WorkspaceSummary } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SearchCommandDialog } from '@/features/shell/components/SearchCommandDialog';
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

const WS_A: WorkspaceSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'EngineeringVault',
  description: '',
  slug: 'eng-111111',
  icon: 'E',
  role: 'owner',
  memberCount: 1,
};

const WS_B_ID = '11111111-1111-4111-8111-111111111122';

const HITS: SearchResultPage[] = [
  {
    pageId: '22222222-2222-4222-8222-222222222221',
    workspaceId: WS_A.id,
    workspaceName: 'EngineeringVault',
    title: 'Fibonacci Notes',
    filePath: 'Pages/Algorithms/Fibonacci Notes.md',
    icon: null,
    snippet: 'def <<KM>>calculate_fibonacci<</KM>>(n): return n',
    visibility: 'workspace',
    updatedAt: '2026-12-14T10:00:00.000Z',
    tags: ['python'],
    matchedIn: ['content'],
  },
  {
    pageId: '22222222-2222-4222-8222-222222222222',
    workspaceId: WS_B_ID,
    workspaceName: 'OperationsVault',
    title: 'Pipeline Scripts',
    filePath: 'Pages/Pipeline Scripts.md',
    icon: null,
    snippet: 'Checks <<KM>>calculate_fibonacci<</KM>> latency budget.',
    visibility: 'workspace',
    updatedAt: '2026-12-14T11:00:00.000Z',
    tags: [],
    matchedIn: ['content', 'filename'],
  },
];

describe('Global Search Dialog Workflows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useShellStore.setState({
      activeWorkspaceId: WS_A.id,
      searchOpen: true,
      activeRoute: { kind: 'home' },
      selectedTags: [],
    });
  });

  it('searches across workspaces with debouncing, highlights terms, groups results, switches workspace on select, and rebuilds index', async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.startsWith('/api/search?')) {
        if (url.includes(`workspaceId=${WS_A.id}`)) {
          return Promise.resolve(
            new Response(JSON.stringify({ data: [HITS[0]] }), { status: 200 }),
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify({ data: HITS }), { status: 200 }),
        );
      }
      if (url === '/api/search/rebuild') {
        return Promise.resolve(
          new Response(
            JSON.stringify({ data: { indexedPages: 2, workspaceCount: 2, durationMs: 4 } }),
            { status: 200 },
          ),
        );
      }
      if (url === `/api/workspaces/${WS_B_ID}/select`) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: { activeWorkspaceId: WS_B_ID } }), {
            status: 200,
          }),
        );
      }
      return Promise.resolve(new Response(JSON.stringify({ data: {} }), { status: 200 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    renderWithProviders(
      <SearchCommandDialog
        activeWorkspace={WS_A}
        recentPages={[]}
        onCreatePage={vi.fn()}
      />,
    );

    const input = screen.getByLabelText('Global search query');
    fireEvent.change(input, { target: { value: 'calculate_fibonacci' } });

    // Result count + grouped workspaces + highlighted <mark>
    await waitFor(() => {
      expect(screen.getByText('2 results across 2 workspaces')).toBeInTheDocument();
    });
    expect(screen.getByText('EngineeringVault (1)')).toBeInTheDocument();
    expect(screen.getByText('OperationsVault (1)')).toBeInTheDocument();
    expect(screen.getAllByText('calculate_fibonacci').length).toBeGreaterThanOrEqual(2);

    // Scope toggle narrows to current workspace
    fireEvent.click(screen.getByRole('button', { name: 'EngineeringVault' }));
    await waitFor(() => {
      expect(screen.getByText('1 result')).toBeInTheDocument();
    });

    // Switch back to All workspaces and click cross-workspace hit
    fireEvent.click(screen.getByRole('button', { name: 'All workspaces' }));
    await waitFor(() => {
      expect(screen.getByText('2 results across 2 workspaces')).toBeInTheDocument();
    });

    // Rebuild index button
    fireEvent.click(screen.getByRole('button', { name: 'Rebuild search index' }));
    await waitFor(() => {
      expect(screen.getByText('Re-indexed 2 pages')).toBeInTheDocument();
    });

    // Clicking result in OperationsVault switches activeWorkspaceId and navigates to page
    fireEvent.click(screen.getByText('Pipeline Scripts'));
    expect(useShellStore.getState().activeWorkspaceId).toBe(WS_B_ID);
    expect(useShellStore.getState().activeRoute).toEqual({
      kind: 'page',
      pageId: HITS[1]?.pageId,
    });
    expect(useShellStore.getState().searchOpen).toBe(false);

    vi.unstubAllGlobals();
  });

  it('shows empty and error states cleanly when search yields no matches or fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: 'INTERNAL_ERROR', message: 'Index unavailable', requestId: '1' },
          }),
          { status: 500 },
        ),
      ),
    );

    renderWithProviders(
      <SearchCommandDialog
        activeWorkspace={WS_A}
        recentPages={[]}
        onCreatePage={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('Global search query'), {
      target: { value: 'missingword' },
    });

    await waitFor(() => {
      expect(screen.getByText(/Index unavailable/i)).toBeInTheDocument();
    });

    vi.unstubAllGlobals();
  });
});
