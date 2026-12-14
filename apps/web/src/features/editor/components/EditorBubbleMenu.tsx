import * as React from 'react';
import type { Editor } from '@tiptap/react';
import { BubbleMenu } from '@tiptap/react/menus';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Highlighter,
  Italic,
  Link2,
  Palette,
  Strikethrough,
  Underline,
  Unlink,
} from 'lucide-react';
import { isSafeLinkUrl } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

const TEXT_COLORS = [
  { label: 'Default', value: '' },
  { label: 'Slate', value: '#64748b' },
  { label: 'Indigo', value: '#4f46e5' },
  { label: 'Emerald', value: '#059669' },
  { label: 'Amber', value: '#d97706' },
  { label: 'Crimson', value: '#dc2626' },
];

const HIGHLIGHT_COLORS = [
  { label: 'None', value: '' },
  { label: 'Yellow', value: '#fef08a' },
  { label: 'Blue', value: '#bfdbfe' },
  { label: 'Green', value: '#bbf7d0' },
  { label: 'Rose', value: '#fecdd3' },
  { label: 'Purple', value: '#e9d5ff' },
];

interface EditorBubbleMenuProps {
  editor: Editor;
}

export function EditorBubbleMenu({ editor }: EditorBubbleMenuProps) {
  const [linkUrl, setLinkUrl] = React.useState('');
  const [linkOpen, setLinkOpen] = React.useState(false);

  const openLinkEditor = (open: boolean) => {
    setLinkOpen(open);
    if (open) {
      const currentHref = editor.getAttributes('link')['href'] as string | undefined;
      setLinkUrl(currentHref ?? '');
    }
  };

  const applyLink = (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setLinkOpen(false);
      return;
    }
    if (!isSafeLinkUrl(trimmed)) return;
    editor.chain().focus().setLink({ href: trimmed }).run();
    setLinkOpen(false);
  };

  return (
    <BubbleMenu
      editor={editor}
      shouldShow={({ editor: ed, state }) => {
        if (!ed.isEditable) return false;
        if (state.selection.empty) return false;
        if (ed.isActive('codeBlock')) return false;
        return true;
      }}
      updateDelay={100}
    >
      <div className="flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-popover">
        {/* Turn Into Selector */}
        <select
          aria-label="Turn block into"
          value={
            editor.isActive('heading', { level: 1 })
              ? 'h1'
              : editor.isActive('heading', { level: 2 })
                ? 'h2'
                : editor.isActive('heading', { level: 3 })
                  ? 'h3'
                  : editor.isActive('bulletList')
                    ? 'bulletList'
                    : editor.isActive('orderedList')
                      ? 'orderedList'
                      : editor.isActive('blockquote')
                        ? 'blockquote'
                        : 'paragraph'
          }
          onChange={(e) => {
            const val = e.target.value;
            const chain = editor.chain().focus();
            if (val === 'paragraph') chain.setParagraph().run();
            else if (val === 'h1') chain.setHeading({ level: 1 }).run();
            else if (val === 'h2') chain.setHeading({ level: 2 }).run();
            else if (val === 'h3') chain.setHeading({ level: 3 }).run();
            else if (val === 'bulletList') chain.toggleBulletList().run();
            else if (val === 'orderedList') chain.toggleOrderedList().run();
            else if (val === 'blockquote') chain.toggleBlockquote().run();
          }}
          className="mr-1 h-7 rounded bg-transparent px-1.5 text-xs font-medium text-foreground outline-none hover:bg-surface-hover"
        >
          <option value="paragraph">Text</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="bulletList">Bulleted list</option>
          <option value="orderedList">Numbered list</option>
          <option value="blockquote">Quote</option>
        </select>

        <ToolbarButton
          active={editor.isActive('bold')}
          label="Bold"
          tooltip="Bold (⌘B)"
          onClick={() => {
            editor.chain().focus().toggleBold().run();
          }}
        >
          <Bold className="h-3.5 w-3.5" />
        </ToolbarButton>

        <ToolbarButton
          active={editor.isActive('italic')}
          label="Italic"
          tooltip="Italic (⌘I)"
          onClick={() => {
            editor.chain().focus().toggleItalic().run();
          }}
        >
          <Italic className="h-3.5 w-3.5" />
        </ToolbarButton>

        <ToolbarButton
          active={editor.isActive('underline')}
          label="Underline"
          tooltip="Underline (⌘U)"
          onClick={() => {
            editor.chain().focus().toggleUnderline().run();
          }}
        >
          <Underline className="h-3.5 w-3.5" />
        </ToolbarButton>

        <ToolbarButton
          active={editor.isActive('strike')}
          label="Strikethrough"
          tooltip="Strikethrough (⌘⇧S)"
          onClick={() => {
            editor.chain().focus().toggleStrike().run();
          }}
        >
          <Strikethrough className="h-3.5 w-3.5" />
        </ToolbarButton>

        <ToolbarButton
          active={editor.isActive('code')}
          label="Inline code"
          tooltip="Inline code (⌘E)"
          onClick={() => {
            editor.chain().focus().toggleCode().run();
          }}
        >
          <Code className="h-3.5 w-3.5" />
        </ToolbarButton>

        <ToolbarButton
          active={editor.isActive('highlight')}
          label="Highlight"
          tooltip="Highlight (⌘⇧H)"
          onClick={() => {
            editor.chain().focus().toggleHighlight({ color: '#fef08a' }).run();
          }}
        >
          <Highlighter className="h-3.5 w-3.5" />
        </ToolbarButton>

        <div className="mx-0.5 h-4 w-px bg-border-subtle" />

        {/* Link Popover */}
        <Popover open={linkOpen} onOpenChange={openLinkEditor}>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Hyperlink"
              className={cn(
                'flex h-7 w-7 items-center justify-center rounded transition-colors',
                editor.isActive('link')
                  ? 'bg-accent/15 text-accent'
                  : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
              )}
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-72 p-2.5">
            <form onSubmit={applyLink} className="flex items-center gap-1.5">
              <Input
                value={linkUrl}
                onChange={(e) => {
                  setLinkUrl(e.target.value);
                }}
                placeholder="https://..."
                className="h-7 flex-1 text-xs"
              />
              <Button type="submit" size="sm" className="h-7 px-2 text-xs">
                Apply
              </Button>
              {editor.isActive('link') && (
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Remove link"
                  onClick={() => {
                    editor.chain().focus().unsetLink().run();
                    setLinkOpen(false);
                  }}
                >
                  <Unlink className="h-3.5 w-3.5" />
                </Button>
              )}
            </form>
          </PopoverContent>
        </Popover>

        {/* Text Color */}
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              aria-label="Text color"
              className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-surface-hover hover:text-foreground"
            >
              <Palette className="h-3.5 w-3.5" />
            </button>
          </PopoverTrigger>
          <PopoverContent className="w-44 p-2">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Text color
            </div>
            <div className="grid grid-cols-6 gap-1">
              {TEXT_COLORS.map((color) => (
                <button
                  key={color.label}
                  type="button"
                  title={color.label}
                  onClick={() => {
                    if (!color.value) editor.chain().focus().unsetColor().run();
                    else editor.chain().focus().setColor(color.value).run();
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded border border-border text-xs font-semibold hover:scale-105"
                  style={{ color: color.value || 'inherit' }}
                >
                  A
                </button>
              ))}
            </div>
            <div className="mt-2 mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Highlight
            </div>
            <div className="grid grid-cols-6 gap-1">
              {HIGHLIGHT_COLORS.map((bg) => (
                <button
                  key={bg.label}
                  type="button"
                  title={bg.label}
                  onClick={() => {
                    if (!bg.value) editor.chain().focus().unsetHighlight().run();
                    else editor.chain().focus().setHighlight({ color: bg.value }).run();
                  }}
                  className="flex h-6 w-6 items-center justify-center rounded border border-border text-xs hover:scale-105"
                  style={{ backgroundColor: bg.value || 'transparent' }}
                >
                  <Highlighter className="h-3 w-3 text-slate-800" />
                </button>
              ))}
            </div>
          </PopoverContent>
        </Popover>

        <div className="mx-0.5 h-4 w-px bg-border-subtle" />

        {/* Alignment */}
        <ToolbarButton
          active={editor.isActive({ textAlign: 'left' })}
          label="Align left"
          onClick={() => {
            editor.chain().focus().setTextAlign('left').run();
          }}
        >
          <AlignLeft className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive({ textAlign: 'center' })}
          label="Align center"
          onClick={() => {
            editor.chain().focus().setTextAlign('center').run();
          }}
        >
          <AlignCenter className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive({ textAlign: 'right' })}
          label="Align right"
          onClick={() => {
            editor.chain().focus().setTextAlign('right').run();
          }}
        >
          <AlignRight className="h-3.5 w-3.5" />
        </ToolbarButton>
        <ToolbarButton
          active={editor.isActive({ textAlign: 'justify' })}
          label="Justify"
          onClick={() => {
            editor.chain().focus().setTextAlign('justify').run();
          }}
        >
          <AlignJustify className="h-3.5 w-3.5" />
        </ToolbarButton>
      </div>
    </BubbleMenu>
  );
}

function ToolbarButton({
  active,
  label,
  tooltip,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  tooltip?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={tooltip ?? label}
      onClick={onClick}
      className={cn(
        'flex h-7 w-7 items-center justify-center rounded transition-colors',
        active
          ? 'bg-accent/15 text-accent'
          : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
      )}
    >
      {children}
    </button>
  );
}
