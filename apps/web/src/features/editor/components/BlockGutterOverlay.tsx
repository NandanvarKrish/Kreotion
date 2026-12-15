import * as React from 'react';
import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  IndentDecrease,
  IndentIncrease,
  Link,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { moveTopLevelBlock } from '@/features/editor/utils/block-reorder';
import { cn } from '@/lib/utils';

interface BlockInfo {
  index: number;
  pos: number;
  nodeSize: number;
  blockId: string;
  top: number;
  height: number;
}

interface BlockGutterOverlayProps {
  editor: Editor;
  containerRef: React.RefObject<HTMLDivElement | null>;
}

export function BlockGutterOverlay({
  editor,
  containerRef,
}: BlockGutterOverlayProps) {
  const [hoveredBlock, setHoveredBlock] = React.useState<BlockInfo | null>(null);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [draggedIndex, setDraggedIndex] = React.useState<number | null>(null);
  const [dropIndicatorTop, setDropIndicatorTop] = React.useState<number | null>(null);
  const [dropTargetIndex, setDropTargetIndex] = React.useState<number | null>(null);
  const hoveredBlockRef = React.useRef<BlockInfo | null>(null);
  hoveredBlockRef.current = hoveredBlock;
  const dragCleanupRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    return () => {
      dragCleanupRef.current?.();
      dragCleanupRef.current = null;
    };
  }, []);

  const resolveTopBlocks = React.useCallback((): BlockInfo[] => {
    const container = containerRef.current;
    if (!container) return [];
    const containerRect = container.getBoundingClientRect();
    const result: BlockInfo[] = [];

    editor.state.doc.forEach((node, offset, index) => {
      const dom = editor.view.nodeDOM(offset);
      if (!(dom instanceof HTMLElement)) return;
      const rect = dom.getBoundingClientRect();
      result.push({
        index,
        pos: offset,
        nodeSize: node.nodeSize,
        blockId: String(node.attrs['blockId'] ?? index),
        top: rect.top - containerRect.top,
        height: rect.height,
      });
    });

    return result;
  }, [containerRef, editor]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || !editor.isEditable) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (draggedIndex !== null || menuOpen) return;
      const containerRect = container.getBoundingClientRect();
      const relY = e.clientY - containerRect.top;
      const blocks = resolveTopBlocks();
      const match = blocks.find(
        (b) => relY >= b.top - 4 && relY <= b.top + b.height + 4,
      );
      const prev = hoveredBlockRef.current;
      if (
        (prev?.blockId ?? null) === (match?.blockId ?? null) &&
        (prev?.pos ?? null) === (match?.pos ?? null)
      ) {
        return;
      }
      setHoveredBlock(match ?? null);
    };

    const handleMouseLeave = () => {
      if (draggedIndex === null && !menuOpen) {
        setHoveredBlock(null);
      }
    };

    container.addEventListener('mousemove', handleMouseMove);
    container.addEventListener('mouseleave', handleMouseLeave);
    return () => {
      container.removeEventListener('mousemove', handleMouseMove);
      container.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [containerRef, draggedIndex, editor.isEditable, menuOpen, resolveTopBlocks]);

  if (!editor.isEditable) return null;

  const insertBlockBelow = (block: BlockInfo) => {
    const insertPos = block.pos + block.nodeSize;
    editor
      .chain()
      .focus()
      .insertContentAt(insertPos, {
        type: 'paragraph',
        content: [{ type: 'text', text: '/' }],
      })
      .setTextSelection(insertPos + 2)
      .run();
  };

  const duplicateBlock = (block: BlockInfo) => {
    const node = editor.state.doc.nodeAt(block.pos);
    if (!node) return;
    const copy = node.type.create(
      { ...node.attrs, blockId: crypto.randomUUID(), orderKey: null },
      node.content,
      node.marks,
    );
    const insertPos = block.pos + block.nodeSize;
    const tr = editor.state.tr.insert(insertPos, copy);
    tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + 1)));
    editor.view.dispatch(tr.scrollIntoView());
  };

  const deleteBlock = (block: BlockInfo) => {
    const tr = editor.state.tr.delete(block.pos, block.pos + block.nodeSize);
    editor.view.dispatch(tr);
    setHoveredBlock(null);
  };

  const NON_TEXT_CONVERTIBLE_TYPES = new Set([
    'mediaBlock',
    'equationBlock',
    'table',
    'horizontalRule',
    'bookmarkBlock',
    'embedBlock',
    'tocBlock',
    'breadcrumbBlock',
  ]);

  const convertBlock = (block: BlockInfo, target: string) => {
    const node = editor.state.doc.nodeAt(block.pos);
    if (!node || NON_TEXT_CONVERTIBLE_TYPES.has(node.type.name)) {
      return;
    }
    const targetPos = Math.min(block.pos + 1, editor.state.doc.content.size);
    const resolved = editor.state.doc.resolve(targetPos);
    const sel = TextSelection.near(resolved);
    editor.view.dispatch(editor.state.tr.setSelection(sel));
    const chain = editor.chain().focus();
    switch (target) {
      case 'paragraph':
        chain.setParagraph().run();
        break;
      case 'h1':
        chain.setHeading({ level: 1 }).run();
        break;
      case 'h2':
        chain.setHeading({ level: 2 }).run();
        break;
      case 'h3':
        chain.setHeading({ level: 3 }).run();
        break;
      case 'bulletList':
        chain.toggleBulletList().run();
        break;
      case 'orderedList':
        chain.toggleOrderedList().run();
        break;
      case 'taskList':
        chain.toggleTaskList().run();
        break;
      case 'blockquote':
        chain.toggleBlockquote().run();
        break;
      case 'codeBlock':
        chain.toggleCodeBlock().run();
        break;
    }
  };

  return (
    <>
      {/* Drop target indicator line during drag-and-drop */}
      {dropIndicatorTop !== null && (
        <div
          aria-hidden="true"
          style={{ top: `${String(dropIndicatorTop)}px` }}
          className="pointer-events-none absolute right-0 left-0 z-20 h-0.5 bg-accent"
        />
      )}

      {hoveredBlock && (
        <div
          style={{ top: `${String(Math.max(0, hoveredBlock.top + 2))}px` }}
          className="absolute -left-14 z-10 hidden items-center gap-0.5 sm:flex"
          onDragOver={(e) => {
            e.preventDefault();
          }}
        >
          <button
            type="button"
            onClick={() => {
              insertBlockBelow(hoveredBlock);
            }}
            aria-label="Insert block below"
            title="Add block below"
            className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>

          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                draggable
                onDragStart={(e) => {
                  setMenuOpen(false);
                  dragCleanupRef.current?.();
                  setDraggedIndex(hoveredBlock.index);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', hoveredBlock.blockId);

                  const container = containerRef.current;
                  if (!container) return;
                  const onDragOverDoc = (ev: DragEvent) => {
                    ev.preventDefault();
                    const rect = container.getBoundingClientRect();
                    const relY = ev.clientY - rect.top;
                    const blocks = resolveTopBlocks();
                    const over = blocks.find(
                      (b) => relY >= b.top - 6 && relY <= b.top + b.height + 6,
                    );
                    if (over) {
                      setDropTargetIndex(over.index);
                      setDropIndicatorTop(
                        over.index > hoveredBlock.index
                          ? over.top + over.height
                          : over.top,
                      );
                    }
                  };
                  const onDropEnd = () => {
                    container.removeEventListener('dragover', onDragOverDoc);
                    window.removeEventListener('dragend', onDropEnd);
                    dragCleanupRef.current = null;
                  };
                  container.addEventListener('dragover', onDragOverDoc);
                  window.addEventListener('dragend', onDropEnd);
                  dragCleanupRef.current = onDropEnd;
                }}
                onDragEnd={() => {
                  dragCleanupRef.current?.();
                  dragCleanupRef.current = null;
                  if (draggedIndex !== null && dropTargetIndex !== null) {
                    moveTopLevelBlock(editor, draggedIndex, dropTargetIndex);
                  }
                  setDraggedIndex(null);
                  setDropTargetIndex(null);
                  setDropIndicatorTop(null);
                }}
                aria-label="Block actions and drag handle"
                title="Drag to move or click for options"
                className={cn(
                  'flex h-6 w-5 cursor-grab items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground active:cursor-grabbing',
                )}
              >
                <GripVertical className="h-3.5 w-3.5" />
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuLabel>Block actions</DropdownMenuLabel>

              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Turn into</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'paragraph');
                    }}
                  >
                    Text
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'h1');
                    }}
                  >
                    Heading 1
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'h2');
                    }}
                  >
                    Heading 2
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'h3');
                    }}
                  >
                    Heading 3
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'bulletList');
                    }}
                  >
                    Bulleted list
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'orderedList');
                    }}
                  >
                    Numbered list
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'taskList');
                    }}
                  >
                    To-do list
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'blockquote');
                    }}
                  >
                    Quote
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      convertBlock(hoveredBlock, 'codeBlock');
                    }}
                  >
                    Code block
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>

              <DropdownMenuItem
                onSelect={() => {
                  moveTopLevelBlock(
                    editor,
                    hoveredBlock.index,
                    hoveredBlock.index - 1,
                  );
                }}
                disabled={hoveredBlock.index === 0}
              >
                <ArrowUp className="h-3.5 w-3.5 text-muted-foreground" />
                Move up
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => {
                  moveTopLevelBlock(
                    editor,
                    hoveredBlock.index,
                    hoveredBlock.index + 1,
                  );
                }}
                disabled={hoveredBlock.index >= editor.state.doc.childCount - 1}
              >
                <ArrowDown className="h-3.5 w-3.5 text-muted-foreground" />
                Move down
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => {
                  const targetNode = editor.state.doc.nodeAt(hoveredBlock.pos);
                  const isTaskList = targetNode?.type.name === 'taskList';
                  const listType = isTaskList ? 'taskItem' : 'listItem';
                  const innerPos = Math.min(
                    hoveredBlock.pos + 2,
                    editor.state.doc.content.size,
                  );
                  editor
                    .chain()
                    .focus()
                    .setTextSelection(innerPos)
                    .sinkListItem(listType)
                    .run();
                }}
                disabled={
                  !(
                    editor.can().sinkListItem('listItem') ||
                    editor.can().sinkListItem('taskItem') ||
                    ['bulletList', 'orderedList', 'taskList'].includes(
                      editor.state.doc.nodeAt(hoveredBlock.pos)?.type.name ?? '',
                    )
                  )
                }
              >
                <IndentIncrease className="h-3.5 w-3.5 text-muted-foreground" />
                Indent
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => {
                  const targetNode = editor.state.doc.nodeAt(hoveredBlock.pos);
                  const isTaskList = targetNode?.type.name === 'taskList';
                  const listType = isTaskList ? 'taskItem' : 'listItem';
                  const innerPos = Math.min(
                    hoveredBlock.pos + 2,
                    editor.state.doc.content.size,
                  );
                  editor
                    .chain()
                    .focus()
                    .setTextSelection(innerPos)
                    .liftListItem(listType)
                    .run();
                }}
                disabled={
                  !(
                    editor.can().liftListItem('listItem') ||
                    editor.can().liftListItem('taskItem') ||
                    ['bulletList', 'orderedList', 'taskList'].includes(
                      editor.state.doc.nodeAt(hoveredBlock.pos)?.type.name ?? '',
                    )
                  )
                }
              >
                <IndentDecrease className="h-3.5 w-3.5 text-muted-foreground" />
                Outdent
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => {
                  duplicateBlock(hoveredBlock);
                }}
              >
                <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                Duplicate
              </DropdownMenuItem>

              <DropdownMenuItem
                onSelect={() => {
                  const anchor = `${window.location.origin}${window.location.pathname}#block-${hoveredBlock.blockId}`;
                  void navigator.clipboard.writeText(anchor);
                }}
              >
                <Link className="h-3.5 w-3.5 text-muted-foreground" />
                Copy link to block
              </DropdownMenuItem>

              <DropdownMenuSeparator />

              <DropdownMenuItem
                destructive
                onSelect={() => {
                  deleteBlock(hoveredBlock);
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete block
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
    </>
  );
}
