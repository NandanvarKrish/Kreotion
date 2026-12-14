import type * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { PageNode, WorkspaceTagSummary } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PageTagsEditor } from '@/features/navigation/components/PageTagsEditor';
import { SidebarTagsSection } from '@/features/shell/components/SidebarTagsSection';
import { useShellStore } from '@/stores/shell.store';

function renderWithTooltip(ui: React.ReactNode) {
  return render(<TooltipProvider>{ui}</TooltipProvider>);
}

const WS_ID = '11111111-1111-4111-8111-111111111111';
const FIRST_PAGE_ID = '22222222-2222-4222-8222-222222222221';

const PAGES: PageNode[] = [
  {
    id: FIRST_PAGE_ID,
    workspaceId: WS_ID,
    parentId: null,
    title: 'Machine Learning Notes',
    icon: null,
    kind: 'document',
    visibility: 'workspace',
    isFavorite: false,
    isDeleted: false,
    orderKey: 'V',
    updatedAt: '2026-12-14T10:00:00.000Z',
    lastEditedBy: null,
    lastEditedByName: 'Local Vault',
    tags: ['machine-learning', 'python'],
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    workspaceId: WS_ID,
    parentId: null,
    title: 'Python Tooling',
    icon: null,
    kind: 'document',
    visibility: 'workspace',
    isFavorite: false,
    isDeleted: false,
    orderKey: 'm',
    updatedAt: '2026-12-14T10:05:00.000Z',
    lastEditedBy: null,
    lastEditedByName: 'Local Vault',
    tags: ['python'],
  },
];

const WORKSPACE_TAGS: WorkspaceTagSummary[] = [
  { tag: 'machine-learning', pageCount: 1 },
  { tag: 'python', pageCount: 2 },
  { tag: 'research', pageCount: 0 },
];

describe('Kreotion Tags UI Workflows', () => {
  beforeEach(() => {
    useShellStore.setState({
      selectedTags: [],
      activeRoute: { kind: 'home' },
    });
  });

  it('displays tag counts, empty state, creates tags, renames globally, and requires confirmation to delete', async () => {
    const onCreateTag = vi.fn().mockResolvedValue(WORKSPACE_TAGS);
    const onRenameTag = vi.fn().mockResolvedValue(WORKSPACE_TAGS);
    const onDeleteTag = vi.fn().mockResolvedValue([]);

    const { rerender } = renderWithTooltip(
      <SidebarTagsSection
        tags={[]}
        activePages={PAGES}
        onCreateTag={onCreateTag}
        onRenameTag={onRenameTag}
        onDeleteTag={onDeleteTag}
      />,
    );

    expect(
      screen.getByText('No tags yet. Create one or add tags in a page.'),
    ).toBeInTheDocument();

    // Create a tag inline
    fireEvent.click(screen.getByRole('button', { name: 'Create tag' }));
    fireEvent.change(screen.getByLabelText('New tag name'), {
      target: { value: ' #Deep Learning ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save new tag' }));
    await waitFor(() => {
      expect(onCreateTag).toHaveBeenCalledWith('deep-learning');
    });

    // Render populated tag list
    rerender(
      <TooltipProvider>
        <SidebarTagsSection
          tags={WORKSPACE_TAGS}
          activePages={PAGES}
          onCreateTag={onCreateTag}
          onRenameTag={onRenameTag}
          onDeleteTag={onDeleteTag}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText('machine-learning')).toBeInTheDocument();
    expect(screen.getByText('python')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();

    // Multi-tag filtering: select python (matches 2 pages), then machine-learning (matches 1 page)
    fireEvent.click(screen.getByRole('button', { name: 'python' }));
    const panel = screen.getByTestId('filtered-pages-panel');
    expect(within(panel).getByText('Machine Learning Notes')).toBeInTheDocument();
    expect(within(panel).getByText('Python Tooling')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'machine-learning' }));
    expect(within(panel).getByText('Machine Learning Notes')).toBeInTheDocument();
    expect(within(panel).queryByText('Python Tooling')).not.toBeInTheDocument();

    // Navigate to matching filtered page
    fireEvent.click(within(panel).getByText('Machine Learning Notes'));
    expect(useShellStore.getState().activeRoute).toEqual({
      kind: 'page',
      pageId: FIRST_PAGE_ID,
    });

    // Clear filter
    fireEvent.click(screen.getByRole('button', { name: 'Clear tag filter' }));
    expect(screen.queryByTestId('filtered-pages-panel')).not.toBeInTheDocument();

    // Global rename
    fireEvent.click(screen.getByRole('button', { name: 'Rename tag python' }));
    fireEvent.change(screen.getByLabelText('Edit tag name python'), {
      target: { value: 'python3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save tag python' }));
    await waitFor(() => {
      expect(onRenameTag).toHaveBeenCalledWith('python', 'python3');
    });

    // Safe delete with confirmation dialog
    fireEvent.click(screen.getByRole('button', { name: 'Delete tag research' }));
    expect(screen.getByText('Delete tag #research?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete tag' }));
    await waitFor(() => {
      expect(onDeleteTag).toHaveBeenCalledWith('research');
    });
  });

  it('allows adding existing tags, creating new tags inline, and removing tags in PageTagsEditor', async () => {
    const onUpdatePageTags = vi.fn().mockResolvedValue(PAGES[0]);

    renderWithTooltip(
      <PageTagsEditor
        pageId={FIRST_PAGE_ID}
        pageTags={['machine-learning', 'python']}
        workspaceTags={WORKSPACE_TAGS}
        onUpdatePageTags={onUpdatePageTags}
      />,
    );

    // Remove existing tag
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag python' }));
    await waitFor(() => {
      expect(onUpdatePageTags).toHaveBeenCalledWith(FIRST_PAGE_ID, [
        'machine-learning',
      ]);
    });

    // Open popover, add existing tag (`research`) and create new tag inline
    fireEvent.click(screen.getByRole('button', { name: 'Add tag' }));
    fireEvent.click(screen.getByRole('button', { name: /research/i }));
    await waitFor(() => {
      expect(onUpdatePageTags).toHaveBeenCalledWith(FIRST_PAGE_ID, [
        'machine-learning',
        'python',
        'research',
      ]);
    });

    const input = screen.getByLabelText('Tag name input');
    fireEvent.change(input, { target: { value: ' Neural Nets ' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => {
      expect(onUpdatePageTags).toHaveBeenCalledWith(FIRST_PAGE_ID, [
        'machine-learning',
        'python',
        'neural-nets',
      ]);
    });
  });
});
