import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PageNode, VaultInfo, WorkspaceSummary } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import { SidebarPageTree } from '@/features/shell/components/SidebarPageTree';
import { VaultSettingsPanel } from '@/features/workspace/components/VaultSettingsPanel';
import { WorkspaceSettingsPanel } from '@/features/workspace/components/WorkspaceSettingsPanel';
import { formatRelativeTime } from '@/lib/utils';
import * as workspaceService from '@/features/workspace/services/workspace.service';
import * as pagesService from '@/features/navigation/services/pages.service';
import * as blocksService from '@/features/editor/services/blocks.service';
import * as mediaService from '@/features/editor/services/media.service';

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

const WORKSPACE: WorkspaceSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Kreotion Core',
  description: 'Primary knowledge workspace',
  slug: 'kreotion-core-123456',
  icon: 'K',
  role: 'owner',
  memberCount: 1,
};

const VAULT_INFO: VaultInfo = {
  vaultRoot: '/tmp/KreotionVault',
  configPath: '/tmp/KreotionVault/.kreotion/config.json',
  indexDbPath: '/tmp/KreotionVault/.kreotion/index.db',
  activeWorkspaceId: WORKSPACE.id,
  workspaceCount: 1,
  warnings: [],
};

describe('Local Vault Service API Clients, Media Validation & Workspace UI', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('dispatches workspace, page, and block requests to local vault HTTP API', async () => {
    const fetchMock = vi.fn().mockImplementation((input: string) => {
      if (input === '/api/workspaces') {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [WORKSPACE] }), { status: 200 }),
        );
      }
      if (input === `/api/workspaces/${WORKSPACE.id}/pages`) {
        return Promise.resolve(
          new Response(JSON.stringify({ data: [] }), { status: 200 }),
        );
      }
      if (input === '/api/pages/22222222-2222-4222-8222-222222222222/blocks') {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              data: {
                pageId: '22222222-2222-4222-8222-222222222222',
                docVersion: 1,
                blocks: [],
              },
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({ error: { code: 'NOT_FOUND', message: 'Not found', requestId: '1' } }),
          { status: 404 },
        ),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const workspaces = await workspaceService.fetchOpenWorkspaces();
    expect(workspaces).toHaveLength(1);
    expect(workspaces[0]?.name).toBe('Kreotion Core');

    const pages = await pagesService.fetchWorkspacePages(WORKSPACE.id);
    expect(pages).toEqual([]);

    const doc = await blocksService.fetchPageDocument('22222222-2222-4222-8222-222222222222');
    expect(doc.docVersion).toBe(1);

    const attachmentUrl = await mediaService.createMediaSignedUrl(
      'Attachments/p/img.png',
      3600,
      WORKSPACE.id,
    );
    expect(attachmentUrl).toBe(
      `/api/workspaces/${WORKSPACE.id}/attachments/content?path=Attachments%2Fp%2Fimg.png`,
    );

    vi.unstubAllGlobals();
  });

  it('allows workspace rename, confirmed delete, Obsidian import, and Markdown export in settings', async () => {
    const onUpdateWorkspace = vi.fn().mockResolvedValue(undefined);
    const onDeleteWorkspace = vi.fn().mockResolvedValue(undefined);
    const onWorkspaceDeleted = vi.fn();
    const onImportObsidian = vi.fn().mockResolvedValue({
      workspaceId: WORKSPACE.id,
      workspaceName: 'Imported Obsidian',
      importedPages: 4,
      importedAttachments: 2,
      warnings: [],
    });
    const onExportMarkdown = vi.fn().mockResolvedValue({
      workspaceId: WORKSPACE.id,
      exportPath: '/tmp/exported',
      exportedPages: 3,
      exportedAttachments: 1,
    });

    const { rerender } = renderWithProviders(
      <WorkspaceSettingsPanel
        workspace={WORKSPACE}
        isUpdating={false}
        isDeleting={false}
        onUpdateWorkspace={onUpdateWorkspace}
        onDeleteWorkspace={onDeleteWorkspace}
        onWorkspaceDeleted={onWorkspaceDeleted}
      />,
    );

    fireEvent.change(screen.getByLabelText('Workspace name'), {
      target: { value: 'Kreotion HQ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(onUpdateWorkspace).toHaveBeenCalledWith(WORKSPACE.id, {
        name: 'Kreotion HQ',
        description: WORKSPACE.description,
        icon: WORKSPACE.icon,
      });
    });

    fireEvent.change(screen.getByPlaceholderText(WORKSPACE.name), {
      target: { value: WORKSPACE.name },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete workspace' }));

    await waitFor(() => {
      expect(onDeleteWorkspace).toHaveBeenCalledWith(WORKSPACE.id);
      expect(onWorkspaceDeleted).toHaveBeenCalledTimes(1);
    });

    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <VaultSettingsPanel
            vaultInfo={VAULT_INFO}
            activeWorkspace={WORKSPACE}
            isSwitchingVault={false}
            isImportingObsidian={false}
            isExportingMarkdown={false}
            onSwitchVault={vi.fn()}
            onImportObsidian={onImportObsidian}
            onExportMarkdown={onExportMarkdown}
          />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    expect(screen.getByText('/tmp/KreotionVault')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Import Obsidian Vault Folder'), {
      target: { value: '/tmp/my-obsidian-vault' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Import Obsidian vault' }));

    await waitFor(() => {
      expect(onImportObsidian).toHaveBeenCalledWith({
        sourceVaultPath: '/tmp/my-obsidian-vault',
      });
      expect(screen.getByText(/Imported "Imported Obsidian"/)).toBeInTheDocument();
    });

    fireEvent.change(screen.getByPlaceholderText('/path/to/export-folder'), {
      target: { value: '/tmp/exported' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export Markdown' }));

    await waitFor(() => {
      expect(onExportMarkdown).toHaveBeenCalledWith(WORKSPACE.id, '/tmp/exported');
    });
  });

  it('guards formatRelativeTime on malformed dates and supports sidebar inline rename cleanly', async () => {
    expect(formatRelativeTime('invalid-date')).toBe('');
    const page: PageNode = {
      id: '22222222-2222-4222-8222-222222222222',
      workspaceId: WORKSPACE.id,
      parentId: null,
      title: 'Initial Note',
      icon: null,
      kind: 'document',
      visibility: 'workspace',
      isFavorite: false,
      isDeleted: false,
      orderKey: 'V',
      updatedAt: '2026-12-15T10:00:00.000Z',
      lastEditedBy: null,
      lastEditedByName: 'Local Vault',
    };
    const onRenamePage = vi.fn().mockResolvedValue(page);

    renderWithProviders(
      <SidebarPageTree
        pages={[page]}
        actions={{
          onCreatePage: vi.fn().mockResolvedValue(page),
          onRenamePage,
          onToggleFavorite: vi.fn().mockResolvedValue(page),
          onDuplicatePage: vi.fn().mockResolvedValue(page),
          onMovePageToTrash: vi.fn().mockResolvedValue(undefined),
        }}
      />,
    );

    fireEvent.pointerDown(screen.getByLabelText('More actions for Initial Note'));
    const renameItem = await screen.findByText('Rename');
    fireEvent.click(renameItem);

    const input = await screen.findByDisplayValue('Initial Note');
    fireEvent.change(input, { target: { value: 'Renamed Note' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => {
      expect(onRenamePage).toHaveBeenCalledWith(page.id, 'Renamed Note');
    });
  });
});
