import * as React from 'react';
import type { Editor } from '@tiptap/react';
import { Columns, Rows, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface TableControlsBarProps {
  editor: Editor;
}

export function TableControlsBar({ editor }: TableControlsBarProps) {
  const [, bump] = React.useReducer((c: number) => c + 1, 0);

  React.useEffect(() => {
    const onSelectionOrDoc = () => {
      bump();
    };
    editor.on('selectionUpdate', onSelectionOrDoc);
    editor.on('update', onSelectionOrDoc);
    return () => {
      editor.off('selectionUpdate', onSelectionOrDoc);
      editor.off('update', onSelectionOrDoc);
    };
  }, [editor]);

  if (!editor.isEditable || !editor.isActive('table')) {
    return null;
  }

  return (
    <div
      role="toolbar"
      aria-label="Table controls"
      className="mb-2 flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-xs"
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Insert row above current cell"
        onClick={() => {
          editor.chain().focus().addRowBefore().run();
        }}
      >
        <Rows className="h-3 w-3" />
        + Row above
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Insert row below current cell"
        onClick={() => {
          editor.chain().focus().addRowAfter().run();
        }}
      >
        + Row
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Delete current row"
        onClick={() => {
          editor.chain().focus().deleteRow().run();
        }}
      >
        - Row
      </Button>

      <div className="mx-0.5 h-4 w-px bg-border-subtle" />

      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Insert column before current cell"
        onClick={() => {
          editor.chain().focus().addColumnBefore().run();
        }}
      >
        <Columns className="h-3 w-3" />
        + Col left
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Insert column after current cell"
        onClick={() => {
          editor.chain().focus().addColumnAfter().run();
        }}
      >
        + Column
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Delete current column"
        onClick={() => {
          editor.chain().focus().deleteColumn().run();
        }}
      >
        - Column
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        title="Delete entire table"
        className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => {
          editor.chain().focus().deleteTable().run();
        }}
      >
        <Trash2 className="h-3 w-3" />
        Delete table
      </Button>
    </div>
  );
}
