import { ChevronRight } from 'lucide-react';
import {
  NodeViewContent,
  NodeViewWrapper,
  type NodeViewProps,
} from '@tiptap/react';
import { cn } from '@/lib/utils';

export function ToggleBlockView({
  node,
  updateAttributes,
  editor,
}: NodeViewProps) {
  const isOpen = Boolean(node.attrs['isOpen']);
  const summary = String(node.attrs['summary'] ?? 'Toggle section');
  const editable = editor.isEditable;

  return (
    <NodeViewWrapper
      data-type="toggle-block"
      className="my-1.5 rounded-lg border border-border-subtle bg-surface/40 px-3 py-2"
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          contentEditable={false}
          onClick={() => {
            updateAttributes({ isOpen: !isOpen });
          }}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Collapse toggle' : 'Expand toggle'}
          className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground"
        >
          <ChevronRight
            className={cn(
              'h-3.5 w-3.5 transition-transform duration-150',
              isOpen && 'rotate-90',
            )}
          />
        </button>

        <input
          type="text"
          contentEditable={false}
          disabled={!editable}
          value={summary}
          onChange={(e) => {
            updateAttributes({ summary: e.target.value });
          }}
          placeholder="Toggle heading..."
          aria-label="Toggle summary"
          className="min-w-0 flex-1 bg-transparent text-sm font-medium text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>

      {isOpen && (
        <div className="mt-2 border-l border-border pl-6">
          <NodeViewContent className="outline-none" />
        </div>
      )}
    </NodeViewWrapper>
  );
}
