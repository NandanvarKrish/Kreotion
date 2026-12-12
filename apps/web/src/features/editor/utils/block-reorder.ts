import type { Editor } from '@tiptap/react';
import { TextSelection } from '@tiptap/pm/state';

export function moveTopLevelBlock(
  editor: Editor,
  fromIndex: number,
  toIndex: number,
): boolean {
  const { doc, tr } = editor.state;
  const blocks: Array<{ pos: number; size: number }> = [];
  doc.forEach((node, offset) => {
    blocks.push({ pos: offset, size: node.nodeSize });
  });

  if (
    fromIndex < 0 ||
    fromIndex >= blocks.length ||
    toIndex < 0 ||
    toIndex >= blocks.length ||
    fromIndex === toIndex
  ) {
    return false;
  }

  const sourceMeta = blocks[fromIndex];
  const targetMeta = blocks[toIndex];
  const sourceNode = doc.child(fromIndex);
  if (!sourceMeta || !targetMeta) return false;

  const deleteStart = sourceMeta.pos;
  const deleteEnd = sourceMeta.pos + sourceMeta.size;
  tr.delete(deleteStart, deleteEnd);

  let insertPos =
    fromIndex < toIndex
      ? targetMeta.pos + targetMeta.size - sourceMeta.size
      : targetMeta.pos;
  insertPos = Math.max(0, Math.min(insertPos, tr.doc.content.size));

  tr.insert(insertPos, sourceNode);
  tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + 1)));
  editor.view.dispatch(tr.scrollIntoView());
  return true;
}
