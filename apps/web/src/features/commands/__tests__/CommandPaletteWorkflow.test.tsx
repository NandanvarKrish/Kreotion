import type * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PageNode, RecentPageEntry, WorkspaceSummary } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  buildCommandRegistry,
  executeCommandById,
  filterPaletteCommands,
  type CommandContext,
} from '@/features/commands/command-registry';
import { CommandPaletteDialog } from '@/features/commands/CommandPaletteDialog';
import { ProductivityTimerDialog } from '@/features/productivity/ProductivityTimerDialog';
import { AppShell } from '@/features/shell/components/AppShell';
import * as pagesService from '@/features/navigation/services/pages.service';
import * as workspaceService from '@/features/workspace/services/workspace.service';
import { useEditorActionsStore } from '@/stores/editor-actions.store';
import { useProductivityStore } from '@/stores/productivity.store';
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
  name: 'PrimaryWS',
  description: '',
  slug: 'primary-111111',
  icon: 'P',
  role: 'owner',
  memberCount: 1,
};

const WS_B: WorkspaceSummary = {
  id: '11111111-1111-4111-8111-111111111122',
  name: 'DesignWS',
  description: '',
  slug: 'design-111122',
  icon: 'D',
  role: 'owner',
  memberCount: 1,
};

const PAGE_1: PageNode = {
  id: '22222222-2222-4222-8222-222222222221',
  workspaceId: WS_A.id,
  parentId: null,
  title: 'Architecture Spec',
  icon: null,
  kind: 'document',
  visibility: 'workspace',
  isFavorite: true,
  isDeleted: false,
  orderKey: 'V',
  updatedAt: '2026-12-14T10:00:00.000Z',
  lastEditedBy: null,
  lastEditedByName: 'Local Vault',
};

const RECENT_1: RecentPageEntry = {
  pageId: PAGE_1.id,
  workspaceId: WS_A.id,
  workspaceName: WS_A.name,
  title: PAGE_1.title,
  icon: null,
  kind: 'document',
  visibility: 'workspace',
  isFavorite: true,
  filePath: 'Pages/Architecture Spec.md',
  lastOpenedAt: '2026-12-14T10:05:00.000Z',
  lastEditedAt: '2026-12-14T10:00:00.000Z',
};

describe('Command Palette Architecture, Shortcuts & Workflows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useShellStore.setState({
      activeWorkspaceId: WS_A.id,
      activeRoute: { kind: 'home' },
      lastActivePageId: null,
      commandPaletteOpen: false,
      searchOpen: false,
      selectedTags: [],
    });
    useEditorActionsStore.setState({ activeEditor: null });
    useProductivityStore.setState({
      timerOpen: false,
      mode: 'focus',
      status: 'idle',
      focusDurationMinutes: 25,
      remainingSeconds: 1500,
      targetEndMs: null,
    });
  });

  it('enforces context gating and safe execution for invalid or unavailable editor commands', async () => {
    const baseCtx: CommandContext = {
      activeWorkspace: WS_A,
      workspaces: [WS_A, WS_B],
      activePages: [PAGE_1],
      favoritePages: [PAGE_1],
      recentVisitedPages: [RECENT_1],
      activeRoute: { kind: 'home' },
      lastActivePageId: null,
      editorActions: null,
      navigate: vi.fn(),
      switchWorkspace: vi.fn(),
      createPage: vi.fn(),
      duplicatePage: vi.fn(),
      toggleFavorite: vi.fn(),
      openGlobalSearch: vi.fn(),
      openTaskManager: vi.fn(),
      openTimer: vi.fn(),
      openSettings: vi.fn(),
    };

    const nonEditorCommands = buildCommandRegistry(baseCtx);
    expect(nonEditorCommands.some((c) => c.category === 'Editor')).toBe(false);
    expect(
      await executeCommandById(nonEditorCommands, 'editor.insert-code-block', baseCtx),
    ).toBe(false);
    expect(
      await executeCommandById(nonEditorCommands, 'invalid.nonexistent', baseCtx),
    ).toBe(false);

    // Partial & case-insensitive filter
    const timerMatches = filterPaletteCommands(nonEditorCommands, 'pomod');
    expect(timerMatches.map((c) => c.id)).toContain('productivity.pomodoro-timer');

    // When editor context is active, all 5 editor commands become available and execute cleanly
    const insertCodeBlock = vi.fn();
    const editorCtx: CommandContext = {
      ...baseCtx,
      activeRoute: { kind: 'page', pageId: PAGE_1.id },
      editorActions: {
        pageId: PAGE_1.id,
        insertHeading: vi.fn(),
        insertCodeBlock,
        insertChecklist: vi.fn(),
        insertTable: vi.fn(),
        openHyperlinkDialog: vi.fn(),
        focusEditor: vi.fn(),
      },
    };
    const editorCommands = buildCommandRegistry(editorCtx);
    expect(editorCommands.filter((c) => c.category === 'Editor')).toHaveLength(5);
    expect(
      await executeCommandById(editorCommands, 'editor.insert-code-block', editorCtx),
    ).toBe(true);
    expect(insertCodeBlock).toHaveBeenCalledTimes(1);
  });

  it('opens with Cmd/Ctrl + K without conflicting with Cmd/Ctrl + Shift + K, and closes with Escape', async () => {
    vi.spyOn(workspaceService, 'fetchVaultInfo').mockResolvedValue({
      vaultRoot: '/tmp/Vault',
      configPath: '/tmp/Vault/.kreotion/config.json',
      indexDbPath: '/tmp/Vault/.kreotion/index.db',
      activeWorkspaceId: WS_A.id,
      workspaceCount: 2,
      warnings: [],
    });
    vi.spyOn(workspaceService, 'fetchOpenWorkspaces').mockResolvedValue([WS_A, WS_B]);
    vi.spyOn(pagesService, 'fetchWorkspacePages').mockResolvedValue([PAGE_1]);
    vi.spyOn(pagesService, 'fetchWorkspaceTags').mockResolvedValue([]);
    vi.spyOn(pagesService, 'fetchRecentPages').mockResolvedValue([RECENT_1]);
    vi.spyOn(pagesService, 'fetchWorkspaceTasks').mockResolvedValue([]);

    renderWithProviders(<AppShell />);
    await screen.findAllByText('Architecture Spec');

    // Cmd+Shift+K (Hyperlink shortcut) must NOT open Command Palette
    fireEvent.keyDown(window, { key: 'k', metaKey: true, shiftKey: true });
    expect(useShellStore.getState().commandPaletteOpen).toBe(false);

    // Ctrl+K opens Command Palette
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(useShellStore.getState().commandPaletteOpen).toBe(true);
    expect(screen.getByLabelText('Command palette search')).toBeInTheDocument();

    // Escape closes Command Palette
    fireEvent.keyDown(screen.getByLabelText('Command palette search'), { key: 'Escape' });
    expect(useShellStore.getState().commandPaletteOpen).toBe(false);

    // Cmd+K toggles Command Palette open again on macOS
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(useShellStore.getState().commandPaletteOpen).toBe(true);
  });

  it('searches commands, navigates with Arrow keys, executes Editor/Productivity actions, and handles empty results', async () => {
    const insertTable = vi.fn();
    useShellStore.setState({
      activeWorkspaceId: WS_A.id,
      activeRoute: { kind: 'page', pageId: PAGE_1.id },
      commandPaletteOpen: true,
    });
    useEditorActionsStore.setState({
      activeEditor: {
        pageId: PAGE_1.id,
        insertHeading: vi.fn(),
        insertCodeBlock: vi.fn(),
        insertChecklist: vi.fn(),
        insertTable,
        openHyperlinkDialog: vi.fn(),
        focusEditor: vi.fn(),
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            data: [
              {
                taskKey: 'b1:0',
                workspaceId: WS_A.id,
                pageId: PAGE_1.id,
                pageTitle: PAGE_1.title,
                filePath: 'Pages/Architecture Spec.md',
                blockId: '33333333-3333-4333-8333-333333333331',
                itemPath: [0],
                text: 'Review telemetry spec',
                checked: false,
                updatedAt: '2026-12-14T10:00:00.000Z',
              },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    renderWithProviders(
      <>
        <CommandPaletteDialog
          activeWorkspace={WS_A}
          workspaces={[WS_A, WS_B]}
          activePages={[PAGE_1]}
          favoritePages={[PAGE_1]}
          recentVisitedPages={[RECENT_1]}
          onSwitchWorkspace={vi.fn()}
          onCreatePage={vi.fn()}
          onDuplicatePage={vi.fn()}
          onToggleFavorite={vi.fn()}
        />
        <ProductivityTimerDialog />
      </>,
    );

    const searchInput = screen.getByLabelText('Command palette search');

    // Empty results state
    fireEvent.change(searchInput, { target: { value: 'zzzzunknowncmd' } });
    expect(screen.getByText('No matching commands')).toBeInTheDocument();

    // Filter to editor command, arrow-navigate, and press Enter
    fireEvent.change(searchInput, { target: { value: 'insert' } });
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(searchInput, { key: 'ArrowDown' });
    fireEvent.keyDown(searchInput, { key: 'Enter' });

    expect(insertTable).toHaveBeenCalledTimes(1);
    expect(useShellStore.getState().commandPaletteOpen).toBe(false);

    // Reopen and execute "Open Pomodoro Timer"
    act(() => {
      useShellStore.getState().setCommandPaletteOpen(true);
    });
    const reopenedInput = await screen.findByLabelText('Command palette search');
    fireEvent.change(reopenedInput, { target: { value: 'pomodoro' } });
    fireEvent.keyDown(reopenedInput, { key: 'Enter' });
    expect(useProductivityStore.getState().timerOpen).toBe(true);
    expect(useProductivityStore.getState().mode).toBe('pomodoro');
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('25:00');

    // Reopen and execute "Open task manager" -> navigates to TasksView route
    act(() => {
      useProductivityStore.getState().setTimerOpen(false);
      useShellStore.getState().setCommandPaletteOpen(true);
    });
    const taskCmdInput = await screen.findByLabelText('Command palette search');
    fireEvent.change(taskCmdInput, {
      target: { value: 'task manager' },
    });
    fireEvent.keyDown(taskCmdInput, { key: 'Enter' });

    await waitFor(() => {
      expect(useShellStore.getState().activeRoute).toEqual({ kind: 'tasks' });
    });

    vi.unstubAllGlobals();
  });
});
