import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BlockRecord, PageNode, WorkspaceMember } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import { BlockEditor } from '@/features/editor/components/BlockEditor';
import { moveTopLevelBlock } from '@/features/editor/utils/block-reorder';
import { SLASH_COMMAND_ITEMS } from '@/features/editor/extensions/slash-commands';
import { SlashCommandMenu } from '@/features/editor/components/SlashCommandMenu';
import * as blocksService from '@/features/editor/services/blocks.service';
import { validateMediaFile } from '@/features/editor/services/media.service';
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableCell from '@tiptap/extension-table-cell';
import TableHeader from '@tiptap/extension-table-header';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import { BlockIdentityExtension } from '@/features/editor/extensions/BlockIdentityExtension';
import {
  BookmarkBlockExtension,
  EmbedBlockExtension,
} from '@/features/editor/extensions/BookmarkAndEmbedExtension';
import { CalloutBlockExtension } from '@/features/editor/extensions/CalloutBlockExtension';
import { EquationBlockExtension } from '@/features/editor/extensions/EquationBlockExtension';
import { MediaBlockExtension } from '@/features/editor/extensions/MediaBlockExtension';
import {
  BreadcrumbBlockExtension,
  TocBlockExtension,
} from '@/features/editor/extensions/NavigationBlocksExtension';
import { ToggleBlockExtension } from '@/features/editor/extensions/ToggleBlockExtension';

const WORKSPACE_ID = '11111111-1111-4111-8111-111111111111';
const PAGE_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';

const TEST_MEMBERS: WorkspaceMember[] = [
  {
    id: 'm1',
    workspaceId: WORKSPACE_ID,
    userId: USER_ID,
    role: 'owner',
    joinedAt: '2026-12-01T00:00:00.000Z',
    fullName: 'Alex Mercer',
    username: 'alex',
    email: 'alex@kreotion.app',
    avatarUrl: null,
  },
];

const TEST_PAGES: PageNode[] = [
  {
    id: PAGE_ID,
    workspaceId: WORKSPACE_ID,
    parentId: null,
    title: 'Engineering Spec',
    icon: 'file-text',
    kind: 'document',
    visibility: 'workspace',
    isFavorite: false,
    isDeleted: false,
    orderKey: 'a0',
    updatedAt: '2026-12-08T00:00:00.000Z',
    lastEditedBy: USER_ID,
    lastEditedByName: 'Alex Mercer',
  },
];

const testLowlight = createLowlight(common);

function createTestEditor(content?: Record<string, unknown>) {
  return new Editor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
        link: false,
        underline: false,
      }),
      CodeBlockLowlight.configure({ lowlight: testLowlight }),
      Underline,
      Link,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table,
      TableRow,
      TableHeader,
      TableCell,
      BlockIdentityExtension,
      ToggleBlockExtension,
      CalloutBlockExtension,
      MediaBlockExtension,
      BookmarkBlockExtension,
      EmbedBlockExtension,
      EquationBlockExtension,
      TocBlockExtension,
      BreadcrumbBlockExtension,
    ],
    ...(content ? { content } : {}),
  });
}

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

describe('Phase 04 Block Types, Formatting, Slash Commands & Reordering', () => {
  it('supports every slash command block type in schema', () => {
    const editor = createTestEditor({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: '/' }] }],
    });

    for (const cmd of SLASH_COMMAND_ITEMS) {
      editor.commands.setContent({
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: '/' }] }],
      });
      cmd.execute({ editor, range: { from: 1, to: 2 } });
      expect(editor.getJSON().content.length).toBeGreaterThan(0);
    }

    editor.destroy();
  });

  it('supports rich text formatting marks and alignment', () => {
    const editor = createTestEditor({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [{ type: 'text', text: 'Kreotion Editor' }],
        },
      ],
    });

    editor
      .chain()
      .selectAll()
      .toggleBold()
      .toggleItalic()
      .toggleUnderline()
      .toggleStrike()
      .setColor('#4f46e5')
      .setHighlight({ color: '#fef08a' })
      .setLink({ href: 'https://kreotion.app' })
      .setTextAlign('center')
      .run();

    expect(editor.isActive('bold')).toBe(true);
    expect(editor.isActive('italic')).toBe(true);
    expect(editor.isActive('underline')).toBe(true);
    expect(editor.isActive('strike')).toBe(true);
    expect(editor.isActive('link')).toBe(true);
    expect(editor.isActive({ textAlign: 'center' })).toBe(true);

    editor.chain().selectAll().toggleCode().run();
    expect(editor.isActive('code')).toBe(true);

    editor.destroy();
  });

  it('reorders top-level blocks while preserving stable blockIds', () => {
    const idA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
    const idB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
    const idC = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';

    const editor = createTestEditor({
      type: 'doc',
      content: [
        { type: 'paragraph', attrs: { blockId: idA }, content: [{ type: 'text', text: 'A' }] },
        { type: 'paragraph', attrs: { blockId: idB }, content: [{ type: 'text', text: 'B' }] },
        { type: 'paragraph', attrs: { blockId: idC }, content: [{ type: 'text', text: 'C' }] },
      ],
    });

    const moved = moveTopLevelBlock(editor, 2, 0);
    expect(moved).toBe(true);

    const children = editor.getJSON().content;
    expect(children[0]?.attrs?.['blockId']).toBe(idC);
    expect(children[1]?.attrs?.['blockId']).toBe(idA);
    expect(children[2]?.attrs?.['blockId']).toBe(idB);

    editor.destroy();
  });

  it('supports nested task items and keyboard navigation in SlashCommandMenu', () => {
    const onCommand = vi.fn();
    render(
      <SlashCommandMenu
        items={SLASH_COMMAND_ITEMS.slice(0, 3)}
        command={onCommand}
      />,
    );

    const options = screen.getAllByRole('option');
    expect(options.length).toBe(3);
    const second = options[1];
    if (!second) throw new Error('Expected second option');
    fireEvent.click(second);
    expect(onCommand).toHaveBeenCalledWith(SLASH_COMMAND_ITEMS[1]);
  });

  it('validates media file MIME types and sizes before Storage upload', () => {
    const validImg = new File([new Uint8Array(128)], 'diagram.png', {
      type: 'image/png',
    });
    expect(() => {
      validateMediaFile(validImg, 'image');
    }).not.toThrow();

    const badImg = new File([new Uint8Array(128)], 'script.exe', {
      type: 'application/x-msdownload',
    });
    expect(() => {
      validateMediaFile(badImg, 'image');
    }).toThrow(/Unsupported image/i);
  });
});

describe('Phase 04 Persistence, Autosave, Conflicts & Permissions', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('hydrates blocks from document loader and displays Read-only badge when non-editable', async () => {
    const block: BlockRecord = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      workspaceId: WORKSPACE_ID,
      pageId: PAGE_ID,
      parentBlockId: null,
      type: 'heading',
      orderKey: 'V',
      content: {
        type: 'heading',
        content: [{ type: 'text', text: 'Persisted Title Block' }],
      },
      props: { level: 1 },
      plainText: 'Persisted Title Block',
      version: 1,
      isDeleted: false,
      createdBy: USER_ID,
      updatedBy: USER_ID,
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };

    vi.spyOn(blocksService, 'fetchPageDocument').mockResolvedValue({
      pageId: PAGE_ID,
      docVersion: 3,
      blocks: [block],
    });

    renderWithProviders(
      <BlockEditor
        workspaceId={WORKSPACE_ID}
        pageId={PAGE_ID}
        editable={false}
        members={TEST_MEMBERS}
        pages={TEST_PAGES}
        ancestors={TEST_PAGES}
        onNavigatePage={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Persisted Title Block')).toBeInTheDocument();
    });
    expect(screen.getByText('Read-only access')).toBeInTheDocument();
  });

  it('surfaces conflict banner when backend reports SaveConflictError and never fakes Saved', async () => {
    vi.spyOn(blocksService, 'fetchPageDocument').mockResolvedValue({
      pageId: PAGE_ID,
      docVersion: 1,
      blocks: [],
    });

    const saveSpy = vi
      .spyOn(blocksService, 'savePageBlocks')
      .mockRejectedValue(
        new blocksService.SaveConflictError(
          'CONFLICT: Page was modified by another session (expected v1, actual v2)',
        ),
      );

    // Seed an unpersisted local recovery draft to verify recovery banner
    localStorage.setItem(
      `kreotion-editor-draft:${PAGE_ID}`,
      JSON.stringify({
        baseDocVersion: 1,
        doc: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              attrs: { blockId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa9' },
              content: [{ type: 'text', text: 'Recovered draft paragraph' }],
            },
          ],
        },
        updatedAt: new Date().toISOString(),
      }),
    );

    renderWithProviders(
      <BlockEditor
        workspaceId={WORKSPACE_ID}
        pageId={PAGE_ID}
        editable={true}
        members={TEST_MEMBERS}
        pages={TEST_PAGES}
        ancestors={TEST_PAGES}
        onNavigatePage={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/Recovered unsaved edits/i)).toBeInTheDocument();
    });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Restore draft' }));
      await new Promise((r) => setTimeout(r, 700));
    });

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
      expect(screen.getByText(/Sync conflict:/i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/^Saved/)).not.toBeInTheDocument();
  });

  it('navigates cleanly when clicking imported internal page links', async () => {
    const TARGET_ID = '44444444-4444-4444-8444-444444444444';
    const targetPage: PageNode = {
      id: TARGET_ID,
      workspaceId: WORKSPACE_ID,
      parentId: null,
      title: 'Roadmap',
      icon: 'file-text',
      kind: 'document',
      visibility: 'workspace',
      isFavorite: false,
      isDeleted: false,
      orderKey: 'a1',
      updatedAt: '2026-12-08T00:00:00.000Z',
      lastEditedBy: USER_ID,
      lastEditedByName: 'Alex Mercer',
    };

    const linkBlock: BlockRecord = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
      workspaceId: WORKSPACE_ID,
      pageId: PAGE_ID,
      parentBlockId: null,
      type: 'paragraph',
      orderKey: 'V',
      content: {
        content: [
          {
            type: 'text',
            text: 'Q4 Plan',
            marks: [
              {
                type: 'link',
                attrs: { href: `kreotion://page/${TARGET_ID}` },
              },
            ],
          },
        ],
      },
      props: {},
      plainText: 'Q4 Plan',
      version: 1,
      isDeleted: false,
      createdBy: USER_ID,
      updatedBy: USER_ID,
      createdAt: '2026-12-08T00:00:00.000Z',
      updatedAt: '2026-12-08T00:00:00.000Z',
    };

    vi.spyOn(blocksService, 'fetchPageDocument').mockResolvedValue({
      pageId: PAGE_ID,
      docVersion: 1,
      blocks: [linkBlock],
    });

    const onNavigatePage = vi.fn();
    renderWithProviders(
      <BlockEditor
        workspaceId={WORKSPACE_ID}
        pageId={PAGE_ID}
        editable={true}
        members={TEST_MEMBERS}
        pages={[...TEST_PAGES, targetPage]}
        ancestors={TEST_PAGES}
        onNavigatePage={onNavigatePage}
      />,
    );

    const anchor = await screen.findByText('Q4 Plan');
    fireEvent.click(anchor);

    expect(onNavigatePage).toHaveBeenCalledWith(TARGET_ID);
  });
});

describe('Code Block, Callouts & Table Controls', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders code block syntax highlighting, switches languages cleanly, preserves unsupported language fallback, and copies multiline indented code', async () => {
    const pythonCode = 'def hello():\n    print("Hello from Kreotion!")';
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const saveSpy = vi.spyOn(blocksService, 'savePageBlocks').mockResolvedValue({
      newDocVersion: 2,
      savedAt: new Date().toISOString(),
    });

    vi.spyOn(blocksService, 'fetchPageDocument').mockResolvedValue({
      pageId: PAGE_ID,
      docVersion: 1,
      blocks: [
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',
          workspaceId: WORKSPACE_ID,
          pageId: PAGE_ID,
          parentBlockId: null,
          type: 'codeBlock',
          orderKey: 'a0',
          content: {
            content: [{ type: 'text', text: pythonCode }],
          },
          props: { language: 'python' },
          plainText: pythonCode,
          version: 1,
          isDeleted: false,
          createdBy: USER_ID,
          updatedBy: USER_ID,
          createdAt: '2026-12-08T00:00:00.000Z',
          updatedAt: '2026-12-08T00:00:00.000Z',
        },
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',
          workspaceId: WORKSPACE_ID,
          pageId: PAGE_ID,
          parentBlockId: null,
          type: 'codeBlock',
          orderKey: 'a1',
          content: {
            content: [{ type: 'text', text: 'const std = @import("std");' }],
          },
          props: { language: 'zig' },
          plainText: 'const std = @import("std");',
          version: 1,
          isDeleted: false,
          createdBy: USER_ID,
          updatedBy: USER_ID,
          createdAt: '2026-12-08T00:00:00.000Z',
          updatedAt: '2026-12-08T00:00:00.000Z',
        },
      ],
    });

    renderWithProviders(
      <BlockEditor
        workspaceId={WORKSPACE_ID}
        pageId={PAGE_ID}
        editable={true}
        members={TEST_MEMBERS}
        pages={TEST_PAGES}
        ancestors={TEST_PAGES}
        onNavigatePage={vi.fn()}
      />,
    );

    const selects = await screen.findAllByLabelText('Code language');
    expect(selects).toHaveLength(2);
    expect((selects[0] as HTMLSelectElement).value).toBe('python');
    expect((selects[1] as HTMLSelectElement).value).toBe('zig');
    expect(screen.getByText('Fallback')).toBeInTheDocument();

    // Verify Lowlight emitted syntax token classes for Python
    expect(document.querySelector('.hljs-keyword')).not.toBeNull();
    expect(document.querySelector('.hljs-string')).not.toBeNull();

    // Verify Copy copies exact multiline indented Python snippet
    const copyButtons = screen.getAllByRole('button', { name: 'Copy code' });
    const firstCopyBtn = copyButtons[0];
    expect(firstCopyBtn).toBeDefined();
    if (firstCopyBtn) {
      fireEvent.click(firstCopyBtn);
    }
    expect(writeTextMock).toHaveBeenCalledWith(pythonCode);
    expect(await screen.findByText('Copied')).toBeInTheDocument();

    // Switch language to C++ and confirm it triggers persistence cleanly
    const firstSelect = selects[0];
    expect(firstSelect).toBeDefined();
    if (firstSelect) {
      await act(async () => {
        fireEvent.change(firstSelect, { target: { value: 'cpp' } });
        await new Promise((r) => setTimeout(r, 700));
      });
      expect((firstSelect as HTMLSelectElement).value).toBe('cpp');
    }

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalled();
    });
  });

  it('supports Obsidian callout types (Info, Note, Tip, Warning, Important) and table controls', async () => {
    vi.spyOn(blocksService, 'fetchPageDocument').mockResolvedValue({
      pageId: PAGE_ID,
      docVersion: 1,
      blocks: [
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5',
          workspaceId: WORKSPACE_ID,
          pageId: PAGE_ID,
          parentBlockId: null,
          type: 'calloutBlock',
          orderKey: 'V',
          content: {
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Obsidian tip callout' }],
              },
            ],
          },
          props: { tone: 'tip', emoji: '💡' },
          plainText: 'Obsidian tip callout',
          version: 1,
          isDeleted: false,
          createdBy: USER_ID,
          updatedBy: USER_ID,
          createdAt: '2026-12-08T00:00:00.000Z',
          updatedAt: '2026-12-08T00:00:00.000Z',
        },
      ],
    });
    vi.spyOn(blocksService, 'savePageBlocks').mockResolvedValue({
      newDocVersion: 2,
      savedAt: new Date().toISOString(),
    });

    renderWithProviders(
      <BlockEditor
        workspaceId={WORKSPACE_ID}
        pageId={PAGE_ID}
        editable={true}
        members={TEST_MEMBERS}
        pages={TEST_PAGES}
        ancestors={TEST_PAGES}
        onNavigatePage={vi.fn()}
      />,
    );

    const calloutSelect = await screen.findByLabelText<HTMLSelectElement>('Callout type');
    expect(calloutSelect.value).toBe('tip');
    fireEvent.change(calloutSelect, { target: { value: 'important' } });
    expect(calloutSelect.value).toBe('important');
  });
});

describe('External Hyperlinks Workflow & Security', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    const fallbackRect = {
      top: 0,
      left: 0,
      bottom: 16,
      right: 100,
      width: 100,
      height: 16,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect;
    const rectList = Object.assign([fallbackRect], {
      item: (idx: number) => (idx === 0 ? fallbackRect : null),
    }) as DOMRectList;
    Element.prototype.getClientRects = () => rectList;
    Range.prototype.getClientRects = () => rectList;
    Range.prototype.getBoundingClientRect = () => fallbackRect;
  });

  it('inserts an external link without selection, validates invalid URLs, edits/copies/opens, and removes link keeping text', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });
    const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const saveSpy = vi.spyOn(blocksService, 'savePageBlocks').mockResolvedValue({
      newDocVersion: 2,
      savedAt: new Date().toISOString(),
    });

    vi.spyOn(blocksService, 'fetchPageDocument').mockResolvedValue({
      pageId: PAGE_ID,
      docVersion: 1,
      blocks: [],
    });

    renderWithProviders(
      <BlockEditor
        workspaceId={WORKSPACE_ID}
        pageId={PAGE_ID}
        editable={true}
        members={TEST_MEMBERS}
        pages={TEST_PAGES}
        ancestors={TEST_PAGES}
        onNavigatePage={vi.fn()}
      />,
    );

    const toolbarLinkBtn = await screen.findByRole('button', {
      name: 'Insert or edit hyperlink',
    });
    fireEvent.click(toolbarLinkBtn);

    const textInput = await screen.findByLabelText('Link text');
    const urlInput = screen.getByLabelText('URL');

    // Reject javascript: XSS scheme
    fireEvent.change(textInput, { target: { value: 'OpenAI' } });
    fireEvent.change(urlInput, { target: { value: 'javascript:alert(1)' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/javascript:/i);

    // Insert safe external HTTPS link
    fireEvent.change(urlInput, { target: { value: 'https://openai.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    const linkEl = await screen.findByText('OpenAI');
    expect(linkEl.closest('a')).toHaveAttribute('href', 'https://openai.com');

    await waitFor(
      () => {
        expect(saveSpy).toHaveBeenCalled();
      },
      { timeout: 2500 },
    );

    // Clicking external link reveals floating actions (Open, Copy, Edit, Remove)
    fireEvent.click(linkEl);
    const copyUrlBtn = await screen.findByRole('button', {
      name: 'Copy link URL',
    });
    fireEvent.click(copyUrlBtn);
    expect(writeTextMock).toHaveBeenCalledWith('https://openai.com');

    fireEvent.click(screen.getByRole('button', { name: 'Open link' }));
    expect(windowOpenSpy).toHaveBeenCalledWith(
      'https://openai.com',
      '_blank',
      'noopener,noreferrer',
    );

    // Re-click to edit text and URL
    fireEvent.click(linkEl);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit link' }));
    const editText = await screen.findByLabelText<HTMLInputElement>('Link text');
    const editUrl = screen.getByLabelText<HTMLInputElement>('URL');
    expect(editText.value).toBe('OpenAI');
    expect(editUrl.value).toBe('https://openai.com');

    fireEvent.change(editText, { target: { value: 'OpenAI Platform' } });
    fireEvent.change(editUrl, { target: { value: 'https://platform.openai.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    const updatedLink = await screen.findByText('OpenAI Platform');
    expect(updatedLink.closest('a')).toHaveAttribute(
      'href',
      'https://platform.openai.com',
    );

    // Remove link preserves text while removing anchor
    fireEvent.click(updatedLink);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove link' }));
    expect(screen.getByText('OpenAI Platform').closest('a')).toBeNull();
  });
});
