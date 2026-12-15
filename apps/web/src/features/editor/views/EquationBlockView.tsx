import * as React from 'react';
import katex from 'katex';
import { Sigma, Trash2 } from 'lucide-react';
import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { Button } from '@/components/ui/button';

export function EquationBlockView({
  node,
  updateAttributes,
  deleteNode,
  editor,
}: NodeViewProps) {
  const latex = String(node.attrs['latex'] ?? '');
  const editable = editor.isEditable;
  const [editing, setEditing] = React.useState(false);

  const renderedHtml = React.useMemo(() => {
    try {
      return katex.renderToString(latex || '\\text{Empty equation}', {
        displayMode: true,
        throwOnError: false,
        strict: false,
        maxSize: 50,
      });
    } catch {
      return '';
    }
  }, [latex]);

  return (
    <NodeViewWrapper
      data-type="equation-block"
      contentEditable={false}
      className="my-2 rounded-lg border border-border bg-surface/50 p-3"
    >
      <div
        onClick={() => {
          if (editable) setEditing(true);
        }}
        className="cursor-pointer overflow-x-auto py-2 text-center text-foreground"
        dangerouslySetInnerHTML={{ __html: renderedHtml }}
      />

      {editing && editable && (
        <div className="mt-2 space-y-2 border-t border-border-subtle pt-2.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1 font-medium">
              <Sigma className="h-3.5 w-3.5" /> LaTeX Expression
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={deleteNode}
                aria-label="Delete equation"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditing(false);
                }}
              >
                Done
              </Button>
            </div>
          </div>
          <textarea
            value={latex}
            onChange={(e) => {
              updateAttributes({ latex: e.target.value });
            }}
            rows={2}
            placeholder="e.g. \sum_{i=1}^{n} x_i = \frac{n(n+1)}{2}"
            className="w-full rounded-md border border-input bg-background px-2.5 py-1.5 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            autoFocus
          />
        </div>
      )}
    </NodeViewWrapper>
  );
}
