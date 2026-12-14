import type { Editor, Range } from '@tiptap/core';
import {
  AppWindow,
  CheckSquare,
  ChevronRightSquare,
  Code2,
  FileUp,
  Film,
  Globe,
  Heading1,
  Heading2,
  Heading3,
  Image,
  Lightbulb,
  Link2,
  List,
  ListOrdered,
  ListTree,
  Minus,
  Music,
  Navigation,
  Pilcrow,
  Quote,
  Sigma,
  Table2,
  type LucideIcon,
} from 'lucide-react';

export interface SlashCommandItem {
  id: string;
  title: string;
  description: string;
  category:
    | 'Text'
    | 'Lists & Structure'
    | 'Code & Math'
    | 'Media & Embeds'
    | 'Advanced';
  keywords: string[];
  icon: LucideIcon;
  execute: (props: { editor: Editor; range: Range }) => void;
}

export const SLASH_COMMAND_ITEMS: SlashCommandItem[] = [
  {
    id: 'paragraph',
    title: 'Text',
    description: 'Plain paragraph block',
    category: 'Text',
    keywords: ['p', 'paragraph', 'text'],
    icon: Pilcrow,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setParagraph().run();
    },
  },
  {
    id: 'heading-1',
    title: 'Heading 1',
    description: 'Large section heading',
    category: 'Text',
    keywords: ['h1', 'heading', 'title'],
    icon: Heading1,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run();
    },
  },
  {
    id: 'heading-2',
    title: 'Heading 2',
    description: 'Medium section heading',
    category: 'Text',
    keywords: ['h2', 'subtitle', 'heading'],
    icon: Heading2,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run();
    },
  },
  {
    id: 'heading-3',
    title: 'Heading 3',
    description: 'Compact subsection heading',
    category: 'Text',
    keywords: ['h3', 'heading'],
    icon: Heading3,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run();
    },
  },
  {
    id: 'blockquote',
    title: 'Quote',
    description: 'Capture a quote or excerpt',
    category: 'Text',
    keywords: ['quote', 'blockquote'],
    icon: Quote,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleBlockquote().run();
    },
  },
  {
    id: 'callout',
    title: 'Callout',
    description: 'Highlighted info, note, tip, warning, or important box',
    category: 'Text',
    keywords: ['callout', 'alert', 'note', 'tip', 'warning', 'important', 'info', 'box'],
    icon: Lightbulb,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'calloutBlock',
          attrs: { emoji: 'ℹ️', tone: 'info' },
          content: [{ type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'divider',
    title: 'Divider',
    description: 'Horizontal visual separator',
    category: 'Text',
    keywords: ['hr', 'divider', 'line'],
    icon: Minus,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHorizontalRule().run();
    },
  },
  {
    id: 'hyperlink',
    title: 'Hyperlink',
    description: 'Insert an external web link',
    category: 'Text',
    keywords: ['link', 'hyperlink', 'url', 'external', 'website'],
    icon: Link2,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).run();
      editor.view.dom.dispatchEvent(
        new CustomEvent('kreotion:open-hyperlink', { bubbles: true }),
      );
    },
  },
  {
    id: 'bullet-list',
    title: 'Bulleted list',
    description: 'Unordered list with nesting',
    category: 'Lists & Structure',
    keywords: ['ul', 'bullet', 'list'],
    icon: List,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleBulletList().run();
    },
  },
  {
    id: 'ordered-list',
    title: 'Numbered list',
    description: 'Ordered list with auto-numbering',
    category: 'Lists & Structure',
    keywords: ['ol', 'number', 'ordered'],
    icon: ListOrdered,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleOrderedList().run();
    },
  },
  {
    id: 'task-list',
    title: 'Checklist',
    description: 'Interactive to-do checkboxes',
    category: 'Lists & Structure',
    keywords: ['todo', 'checklist', 'task', 'checkbox'],
    icon: CheckSquare,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleTaskList().run();
    },
  },
  {
    id: 'toggle-list',
    title: 'Toggle list',
    description: 'Collapsible section for nested blocks',
    category: 'Lists & Structure',
    keywords: ['toggle', 'collapse', 'accordion'],
    icon: ChevronRightSquare,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'toggleBlock',
          attrs: { summary: 'Toggle section', isOpen: true },
          content: [{ type: 'paragraph' }],
        })
        .run();
    },
  },
  {
    id: 'code-block',
    title: 'Code block',
    description: 'Fenced code with syntax highlighting & language selector',
    category: 'Code & Math',
    keywords: ['code', 'snippet', 'pre', 'fenced', 'python', 'javascript', 'typescript'],
    icon: Code2,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .toggleCodeBlock({ language: 'plaintext' })
        .run();
    },
  },
  {
    id: 'inline-code',
    title: 'Inline code',
    description: 'Insert inline monospace code span',
    category: 'Code & Math',
    keywords: ['inline', 'code', 'monospace', 'backtick'],
    icon: Code2,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .setCode()
        .insertContent('code')
        .setTextSelection({
          from: range.from,
          to: range.from + 4,
        })
        .run();
    },
  },
  {
    id: 'equation',
    title: 'Block equation',
    description: 'KaTeX math expression',
    category: 'Code & Math',
    keywords: ['math', 'latex', 'equation', 'katex'],
    icon: Sigma,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'equationBlock',
          attrs: { latex: 'E = mc^2' },
        })
        .run();
    },
  },
  {
    id: 'image',
    title: 'Image',
    description: 'Upload and embed an image file',
    category: 'Media & Embeds',
    keywords: ['image', 'photo', 'picture'],
    icon: Image,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'mediaBlock',
          attrs: { mediaKind: 'image' },
        })
        .run();
    },
  },
  {
    id: 'video',
    title: 'Video',
    description: 'Upload MP4 or WebM video',
    category: 'Media & Embeds',
    keywords: ['video', 'movie', 'mp4'],
    icon: Film,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'mediaBlock',
          attrs: { mediaKind: 'video' },
        })
        .run();
    },
  },
  {
    id: 'audio',
    title: 'Audio',
    description: 'Upload MP3, WAV, or OGG audio',
    category: 'Media & Embeds',
    keywords: ['audio', 'sound', 'podcast'],
    icon: Music,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'mediaBlock',
          attrs: { mediaKind: 'audio' },
        })
        .run();
    },
  },
  {
    id: 'file',
    title: 'File attachment',
    description: 'Attach PDF, CSV, JSON, or archive',
    category: 'Media & Embeds',
    keywords: ['file', 'attachment', 'pdf', 'upload'],
    icon: FileUp,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({
          type: 'mediaBlock',
          attrs: { mediaKind: 'file' },
        })
        .run();
    },
  },
  {
    id: 'bookmark',
    title: 'Web bookmark',
    description: 'Link card for an external page',
    category: 'Media & Embeds',
    keywords: ['bookmark', 'link', 'url'],
    icon: Globe,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({ type: 'bookmarkBlock' })
        .run();
    },
  },
  {
    id: 'embed',
    title: 'Embed',
    description: 'Embed YouTube, Vimeo, or web app',
    category: 'Media & Embeds',
    keywords: ['embed', 'iframe', 'youtube', 'figma'],
    icon: AppWindow,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({ type: 'embedBlock' })
        .run();
    },
  },
  {
    id: 'table',
    title: 'Table',
    description: 'Insert a structured 3×3 table',
    category: 'Advanced',
    keywords: ['table', 'grid', 'cells'],
    icon: Table2,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: 'toc',
    title: 'Table of contents',
    description: 'Auto-updating outline from headings',
    category: 'Advanced',
    keywords: ['toc', 'outline', 'contents'],
    icon: ListTree,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({ type: 'tocBlock' })
        .run();
    },
  },
  {
    id: 'breadcrumb',
    title: 'Breadcrumb',
    description: 'Live page ancestor navigation trail',
    category: 'Advanced',
    keywords: ['breadcrumb', 'path', 'ancestors'],
    icon: Navigation,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertContent({ type: 'breadcrumbBlock' })
        .run();
    },
  },
];
