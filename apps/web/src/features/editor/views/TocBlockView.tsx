import * as React from 'react';
import { ListTree } from 'lucide-react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { cn } from '@/lib/utils';

interface HeadingItem {
  pos: number;
  level: number;
  text: string;
}

export function TocBlockView({ editor }: NodeViewProps) {
  const [headings, setHeadings] = React.useState<HeadingItem[]>([]);

  React.useEffect(() => {
    const collect = () => {
      const next: HeadingItem[] = [];
      editor.state.doc.descendants((node, pos) => {
        if (node.type.name === 'heading') {
          const level = Number(node.attrs['level'] ?? 1);
          const text = node.textContent.trim();
          if (text) {
            next.push({ pos, level, text });
          }
        }
      });
      setHeadings(next);
    };

    collect();
    editor.on('update', collect);
    return () => {
      editor.off('update', collect);
    };
  }, [editor]);

  const jumpToHeading = (pos: number) => {
    editor.chain().focus().setTextSelection(pos + 1).scrollIntoView().run();
  };

  return (
    <NodeViewWrapper
      data-type="toc-block"
      contentEditable={false}
      className="my-3 rounded-lg border border-border-subtle bg-surface/50 px-4 py-3"
    >
      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <ListTree className="h-3.5 w-3.5" />
        <span>Table of contents</span>
      </div>

      {headings.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Add Heading 1, 2, or 3 blocks to populate the table of contents.
        </p>
      ) : (
        <ul className="space-y-1">
          {headings.map((item) => (
            <li
              key={`${String(item.pos)}-${item.text}`}
              style={{ paddingLeft: `${String((item.level - 1) * 14)}px` }}
            >
              <button
                type="button"
                onClick={() => {
                  jumpToHeading(item.pos);
                }}
                className={cn(
                  'text-left text-xs text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline',
                  item.level === 1 && 'font-medium text-foreground',
                )}
              >
                {item.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </NodeViewWrapper>
  );
}
