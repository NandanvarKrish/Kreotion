import type { Editor } from '@tiptap/react';
import { Columns, Rows, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface TableControlsBarProps {
  editor: Editor;
}

export function TableControlsBar({ editor }: TableControlsBarProps) {
  if (!editor.isEditable || !editor.isActive('table')) {
    return null;
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-xs">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          editor.chain().focus().addRowAfter().run();
        }}
      >
        <Rows className="h-3 w-3" />
        + Row
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          editor.chain().focus().deleteRow().run();
        }}
      >
        - Row
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => {
          editor.chain().focus().addColumnAfter().run();
        }}
      >
        <Columns className="h-3 w-3" />
        + Column
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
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
