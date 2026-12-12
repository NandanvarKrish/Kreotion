import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { WorkspaceSummary } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import { WorkspaceSettingsPanel } from '@/features/workspace/components/WorkspaceSettingsPanel';
import * as workspaceService from '@/features/workspace/services/workspace.service';
import * as pagesService from '@/features/navigation/services/pages.service';
import * as mediaService from '@/features/editor/services/media.service';
import * as supabaseLib from '@/lib/supabase';
import { formatSupabaseError } from '@/lib/supabase-error';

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

describe('No-Login Workspace, Pages, Storage & Error Formatting', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('queries open workspaces and creates new workspaces via create_open_workspace without auth', async () => {
    const orderMock = vi.fn().mockResolvedValue({
      data: [
        {
          id: WORKSPACE.id,
          name: WORKSPACE.name,
          description: WORKSPACE.description,
          slug: WORKSPACE.slug,
          icon: WORKSPACE.icon,
          created_at: '2026-12-08T00:00:00.000Z',
          updated_at: '2026-12-08T00:00:00.000Z',
        },
      ],
      error: null,
    });
    const eqMock = vi.fn().mockReturnValue({ order: orderMock });
    const selectMock = vi.fn().mockReturnValue({ eq: eqMock });
    const rpcMock = vi.fn().mockResolvedValue({
      data: {
        id: '22222222-2222-4222-8222-222222222222',
        name: 'Research Notes',
        description: 'Daily notes',
        slug: 'research-notes-abc123',
        icon: '📚',
        created_at: '2026-12-08T00:00:00.000Z',
        updated_at: '2026-12-08T00:00:00.000Z',
      },
      error: null,
    });

    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue({
      from: vi.fn().mockReturnValue({ select: selectMock }),
      rpc: rpcMock,
    } as unknown as ReturnType<typeof supabaseLib.getSupabaseClient>);

    const list = await workspaceService.fetchOpenWorkspaces();
    expect(eqMock).toHaveBeenCalledWith('is_workspace_open', true);
    expect(list).toHaveLength(1);
    expect(list[0]?.name).toBe('Kreotion Core');

    const created = await workspaceService.createWorkspace({
      name: 'Research Notes',
      description: 'Daily notes',
      icon: '📚',
    });
    expect(rpcMock).toHaveBeenCalledWith('create_open_workspace', {
      p_name: 'Research Notes',
      p_description: 'Daily notes',
      p_icon: '📚',
    });
    expect(created.name).toBe('Research Notes');
  });

  it('enforces open page visibility (never private) and toggles favorites directly', async () => {
    const singleMock = vi.fn().mockResolvedValue({
      data: { id: '33333333-3333-4333-8333-333333333333' },
      error: null,
    });
    const selectAfterInsertMock = vi.fn().mockReturnValue({ single: singleMock });
    const insertMock = vi
      .fn()
      .mockReturnValue({ select: selectAfterInsertMock });

    const eqUpdateMock = vi.fn().mockResolvedValue({ error: null });
    const updateMock = vi.fn().mockReturnValue({ eq: eqUpdateMock });

    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue({
      from: vi.fn().mockReturnValue({
        insert: insertMock,
        update: updateMock,
      }),
    } as unknown as ReturnType<typeof supabaseLib.getSupabaseClient>);

    const created = await pagesService.createPageRecord({
      workspaceId: WORKSPACE.id,
      title: 'Meeting Notes',
      visibility: 'private',
    });

    expect(created.id).toBe('33333333-3333-4333-8333-333333333333');
    expect(insertMock).toHaveBeenCalledWith(
      expect.objectContaining({
        workspace_id: WORKSPACE.id,
        title: 'Meeting Notes',
        visibility: 'workspace',
        created_by: null,
        last_edited_by: null,
      }),
    );

    await pagesService.togglePageFavoriteRecord(created.id, false);
    expect(updateMock).toHaveBeenCalledWith({ is_favorite: true });
    expect(eqUpdateMock).toHaveBeenCalledWith('id', created.id);
  });

  it('persists page media via Supabase Storage without user auth IDs', async () => {
    const createSignedUploadUrl = vi.fn().mockResolvedValue({
      data: { signedUrl: 'https://example.supabase.co/storage/upload/signed' },
      error: null,
    });

    const singleMediaMock = vi.fn().mockResolvedValue({
      data: {
        id: '44444444-4444-4444-8444-444444444444',
        workspace_id: WORKSPACE.id,
        page_id: '33333333-3333-4333-8333-333333333333',
        block_id: '55555555-5555-4555-8555-555555555555',
        storage_path: 'workspaces/w/pages/p/b/asset.png',
        file_name: 'diagram.png',
        mime_type: 'image/png',
        size_bytes: 128,
        media_kind: 'image',
        uploaded_by: null,
        created_at: '2026-12-08T00:00:00.000Z',
      },
      error: null,
    });

    const insertMediaMock = vi.fn().mockReturnValue({
      select: () => ({ single: singleMediaMock }),
    });

    vi.spyOn(supabaseLib, 'getSupabaseClient').mockReturnValue({
      storage: {
        from: vi.fn().mockReturnValue({
          createSignedUploadUrl,
        }),
      },
      from: vi.fn().mockReturnValue({
        insert: insertMediaMock,
      }),
    } as unknown as ReturnType<typeof supabaseLib.getSupabaseClient>);

    class MockXHR {
      upload: { onprogress?: (e: ProgressEvent) => void } = {};
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      status = 200;
      open() {
        /* mock */
      }
      setRequestHeader() {
        /* mock */
      }
      send() {
        this.onload?.();
      }
    }
    vi.stubGlobal('XMLHttpRequest', MockXHR);

    const file = new File(['png-bytes'], 'diagram.png', { type: 'image/png' });
    const media = await mediaService.uploadPageMedia({
      workspaceId: WORKSPACE.id,
      pageId: '33333333-3333-4333-8333-333333333333',
      blockId: '55555555-5555-4555-8555-555555555555',
      file,
    });

    expect(createSignedUploadUrl).toHaveBeenCalledTimes(1);
    expect(insertMediaMock).toHaveBeenCalledWith(
      expect.objectContaining({
        uploaded_by: null,
        media_kind: 'image',
        file_name: 'diagram.png',
      }),
    );
    expect(media.uploadedBy).toBeNull();
    vi.unstubAllGlobals();
  });

  it('allows workspace rename and confirmed deletion in WorkspaceSettingsPanel and formats Supabase errors clearly', async () => {
    const onUpdateWorkspace = vi.fn().mockResolvedValue(undefined);
    const onDeleteWorkspace = vi.fn().mockResolvedValue(undefined);
    const onWorkspaceDeleted = vi.fn();

    renderWithProviders(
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

    expect(
      formatSupabaseError({
        code: 'PGRST205',
        message: "Could not find the table 'public.workspaces' in the schema cache",
      }),
    ).toContain('20261208000004_no_login_workspace_mode.sql');
  });
});
