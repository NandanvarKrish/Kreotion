import * as React from 'react';
import {
  EditorContent,
  ReactNodeViewRenderer,
  useEditor,
} from '@tiptap/react';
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
import Placeholder from '@tiptap/extension-placeholder';
import { common, createLowlight } from 'lowlight';
import {
  AlertTriangle,
  Check,
  CloudOff,
  Loader2,
  Redo2,
  RefreshCw,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import type { PageNode, ProseMirrorJSONDoc, WorkspaceMember } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EditorRuntimeContext } from '@/features/editor/context/EditorContext';
import { BlockIdentityExtension } from '@/features/editor/extensions/BlockIdentityExtension';
import {
  BookmarkBlockExtension,
  EmbedBlockExtension,
} from '@/features/editor/extensions/BookmarkAndEmbedExtension';
import { CalloutBlockExtension } from '@/features/editor/extensions/CalloutBlockExtension';
import { EquationBlockExtension } from '@/features/editor/extensions/EquationBlockExtension';
import { MediaBlockExtension } from '@/features/editor/extensions/MediaBlockExtension';
import { createMentionExtension } from '@/features/editor/extensions/MentionExtension';
import {
  BreadcrumbBlockExtension,
  TocBlockExtension,
} from '@/features/editor/extensions/NavigationBlocksExtension';
import { SlashCommandExtension } from '@/features/editor/extensions/SlashCommandExtension';
import { ToggleBlockExtension } from '@/features/editor/extensions/ToggleBlockExtension';
import { BlockGutterOverlay } from '@/features/editor/components/BlockGutterOverlay';
import { EditorBubbleMenu } from '@/features/editor/components/EditorBubbleMenu';
import type { MentionCandidate } from '@/features/editor/components/MentionList';
import { TableControlsBar } from '@/features/editor/components/TableControlsBar';
import { usePageBlocks } from '@/features/editor/hooks/usePageBlocks';
import { CodeBlockView } from '@/features/editor/views/CodeBlockView';
import { formatRelativeTime } from '@/lib/utils';

const lowlight = createLowlight(common);

interface BlockEditorProps {
  workspaceId: string;
  pageId: string;
  editable?: boolean;
  members?: WorkspaceMember[];
  pages: PageNode[];
  ancestors: PageNode[];
  onNavigatePage: (pageId: string) => void;
}

export function BlockEditor(props: BlockEditorProps) {
  const {
    workspaceId,
    pageId,
    editable = true,
    members = [],
    pages,
    ancestors,
    onNavigatePage,
  } = props;

  const blockSync = usePageBlocks(pageId);

  if (blockSync.isLoading) {
    return (
      <div className="space-y-3 py-4" aria-label="Loading document blocks">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-3/4" />
      </div>
    );
  }

  if (blockSync.loadError || !blockSync.initialDoc) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-xs text-destructive">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Unable to load page blocks:{' '}
            {blockSync.loadError?.message ?? 'Document unavailable'}
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void blockSync.reloadFromServer();
          }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retry
        </Button>
      </div>
    );
  }

  return (
    <EditorRuntimeContext.Provider
      value={{
        workspaceId,
        pageId,
        editable,
        members,
        pages,
        ancestors,
        onNavigatePage,
      }}
    >
      <BlockEditorCanvas
        key={pageId}
        initialDoc={blockSync.initialDoc}
        editable={editable}
        members={members}
        pages={pages}
        onNavigatePage={onNavigatePage}
        blockSync={blockSync}
      />
    </EditorRuntimeContext.Provider>
  );
}

interface BlockEditorCanvasProps {
  initialDoc: ProseMirrorJSONDoc;
  editable: boolean;
  members: WorkspaceMember[];
  pages: PageNode[];
  onNavigatePage: (pageId: string) => void;
  blockSync: ReturnType<typeof usePageBlocks>;
}

function BlockEditorCanvas({
  initialDoc,
  editable,
  members,
  pages,
  onNavigatePage,
  blockSync,
}: BlockEditorCanvasProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mentionCandidatesRef = React.useRef<MentionCandidate[]>([]);
  const pagesRef = React.useRef(pages);
  pagesRef.current = pages;
  const onNavigatePageRef = React.useRef(onNavigatePage);
  onNavigatePageRef.current = onNavigatePage;

  React.useEffect(() => {
    const memberItems: MentionCandidate[] = members.map((m) => ({
      id: m.userId,
      label: m.fullName,
      subtitle: m.email,
      kind: 'user',
    }));
    const pageItems: MentionCandidate[] = pages.map((p) => ({
      id: p.id,
      label: p.title,
      subtitle: `Page · ${p.visibility}`,
      kind: 'page',
    }));
    mentionCandidatesRef.current = [...memberItems, ...pageItems];
  }, [members, pages]);

  const editor = useEditor(
    {
      editable,
      content: initialDoc,
      extensions: [
        StarterKit.configure({
          codeBlock: false,
          link: false,
          underline: false,
        }),
        Underline,
        Link.configure({
          openOnClick: false,
          autolink: true,
          protocols: ['kreotion'],
          isAllowedUri: (url, ctx) => {
            if (
              url.startsWith('kreotion://') ||
              (!/^https?:\/\//i.test(url) && /\.md(#.*)?$/i.test(url))
            ) {
              return true;
            }
            return ctx.defaultValidate(url);
          },
          HTMLAttributes: {
            rel: 'noopener noreferrer',
            target: '_blank',
            class: 'text-accent underline underline-offset-4 cursor-pointer',
          },
        }),
        TextStyle,
        Color,
        Highlight.configure({ multicolor: true }),
        TextAlign.configure({
          types: ['heading', 'paragraph'],
        }),
        TaskList,
        TaskItem.configure({ nested: true }),
        Table.configure({ resizable: false }),
        TableRow,
        TableHeader,
        TableCell,
        CodeBlockLowlight.extend({
          addNodeView() {
            return ReactNodeViewRenderer(CodeBlockView);
          },
          addKeyboardShortcuts() {
            const parentShortcuts = this.parent?.() ?? {};
            return {
              ...parentShortcuts,
              Enter: ({ editor: ed }) => {
                const { state } = ed;
                const { selection } = state;
                const { $from } = selection;
                if ($from.parent.type.name !== this.name) return false;
                if ($from.parent.textContent.endsWith('\n\n') && $from.parentOffset === $from.parent.content.size) {
                  return parentShortcuts['Enter'] ? parentShortcuts['Enter']({ editor: ed }) : false;
                }
                const offsetInNode = $from.parentOffset;
                const textBeforeCursor = $from.parent.textBetween(0, offsetInNode, '\n', '\n');
                const currentLine = textBeforeCursor.split('\n').pop() ?? '';
                const indentMatch = currentLine.match(/^([ \t]+)/);
                const indent = indentMatch?.[1] ?? '';
                if (!indent) return false;
                return ed.commands.insertContent(`\n${indent}`);
              },
            };
          },
        }).configure({
          lowlight,
          defaultLanguage: 'plaintext',
          enableTabIndentation: true,
          tabSize: 4,
        }),
        Placeholder.configure({
          placeholder: ({ node }) => {
            if (node.type.name === 'heading') {
              return `Heading ${String(node.attrs['level'] ?? 1)}`;
            }
            return "Type '/' for commands, '@' to mention...";
          },
        }),
        BlockIdentityExtension,
        ToggleBlockExtension,
        CalloutBlockExtension,
        MediaBlockExtension,
        BookmarkBlockExtension,
        EmbedBlockExtension,
        EquationBlockExtension,
        TocBlockExtension,
        BreadcrumbBlockExtension,
        SlashCommandExtension,
        createMentionExtension(mentionCandidatesRef),
      ],
      editorProps: {
        attributes: {
          class:
            'kreotion-prose min-h-[360px] focus:outline-none text-[15px] leading-relaxed text-foreground',
        },
      },
      onUpdate: ({ editor: ed }) => {
        if (!ed.isEditable) return;
        blockSync.scheduleSave(ed.getJSON() as ProseMirrorJSONDoc);
      },
    },
    [editable],
  );

  const handleRestoreDraft = () => {
    if (!blockSync.pendingRecoveryDraft) return;
    editor.commands.setContent(blockSync.pendingRecoveryDraft.doc);
    blockSync.scheduleSave(blockSync.pendingRecoveryDraft.doc);
    blockSync.discardRecoveryDraft();
  };

  return (
    <div className="space-y-3">
      {/* Editor Status & Undo/Redo Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2 text-xs">
        <div className="flex items-center gap-1">
          {editable && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={!editor.can().undo()}
                onClick={() => {
                  editor.chain().focus().undo().run();
                }}
                aria-label="Undo"
                title="Undo (⌘Z)"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                disabled={!editor.can().redo()}
                onClick={() => {
                  editor.chain().focus().redo().run();
                }}
                aria-label="Redo"
                title="Redo (⌘⇧Z)"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </Button>
            </>
          )}
          {!editable && (
            <span className="rounded bg-surface px-2 py-0.5 text-[11px] text-muted-foreground">
              Read-only access
            </span>
          )}
        </div>

        {/* Save Status Indicator — shows Saved ONLY after DB confirms persistence */}
        <div className="flex items-center gap-2">
          {blockSync.saveStatus === 'dirty' && (
            <span className="text-muted-foreground">Unsaved changes...</span>
          )}
          {blockSync.saveStatus === 'saving' && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Saving to vault...
            </span>
          )}
          {blockSync.saveStatus === 'saved' && (
            <span className="inline-flex items-center gap-1 text-success">
              <Check className="h-3 w-3" />
              Saved{' '}
              {blockSync.lastSavedAt
                ? `· ${formatRelativeTime(blockSync.lastSavedAt)}`
                : ''}
            </span>
          )}
          {blockSync.saveStatus === 'error' && (
            <div className="inline-flex items-center gap-1.5 text-destructive">
              <CloudOff className="h-3.5 w-3.5" />
              <span>Save failed</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px]"
                onClick={() => {
                  void blockSync.flushSaveNow();
                }}
              >
                Retry
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Interrupted-Save Recovery Banner */}
      {blockSync.pendingRecoveryDraft && editable && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs">
          <span className="text-foreground">
            Recovered unsaved edits from{' '}
            {formatRelativeTime(blockSync.pendingRecoveryDraft.updatedAt)}.
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[11px]"
              onClick={handleRestoreDraft}
            >
              Restore draft
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[11px]"
              onClick={blockSync.discardRecoveryDraft}
            >
              Discard
            </Button>
          </div>
        </div>
      )}

      {/* Conflict Resolution Banner */}
      {blockSync.saveStatus === 'conflict' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Sync conflict: this page was updated in another session. Reload remote
              changes or overwrite with your version.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs"
              onClick={() => {
                void blockSync.reloadFromServer();
              }}
            >
              <RefreshCw className="h-3 w-3" />
              Reload server
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="h-7 px-2.5 text-xs"
              onClick={() => {
                void blockSync.forceOverwriteSave();
              }}
            >
              Overwrite server
            </Button>
          </div>
        </div>
      )}

      {/* Realtime Remote Update Notice */}
      {blockSync.remoteUpdateAvailable &&
        blockSync.saveStatus !== 'conflict' && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-accent/25 bg-accent/5 px-3 py-2 text-xs">
            <span className="text-foreground">
              Newer updates are available from another session.
            </span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[11px]"
              onClick={() => {
                void blockSync.reloadFromServer();
              }}
            >
              <RefreshCw className="h-3 w-3" />
              Refresh
            </Button>
          </div>
        )}

      {/* Main Editor Stage */}
      <div ref={containerRef} className="relative">
        <TableControlsBar editor={editor} />
        <EditorBubbleMenu editor={editor} />
        <BlockGutterOverlay editor={editor} containerRef={containerRef} />
        <EditorContent
          editor={editor}
          onClick={(event) => {
            const anchor = (event.target as HTMLElement | null)?.closest('a');
            const href = anchor?.getAttribute('href');
            if (!href) return;

            if (href.startsWith('kreotion://page/')) {
              event.preventDefault();
              onNavigatePageRef.current(href.slice('kreotion://page/'.length));
              return;
            }

            let targetName: string | null = null;
            if (href.startsWith('kreotion://note/')) {
              targetName = href.slice('kreotion://note/'.length);
            } else if (
              !/^https?:\/\//i.test(href) &&
              !href.startsWith('mailto:') &&
              /\.md(#.*)?$/i.test(href)
            ) {
              const clean = href.split('#')[0] ?? href;
              targetName =
                clean.split('/').pop()?.replace(/\.(md|markdown)$/i, '') ?? null;
            }

            if (targetName) {
              const normalized = targetName.trim().toLowerCase();
              const match = pagesRef.current.find(
                (p) => !p.isDeleted && p.title.toLowerCase() === normalized,
              );
              if (match) {
                event.preventDefault();
                onNavigatePageRef.current(match.id);
              }
            }
          }}
        />
      </div>
    </div>
  );
}
