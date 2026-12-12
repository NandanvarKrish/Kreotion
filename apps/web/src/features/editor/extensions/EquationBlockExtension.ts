import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { EquationBlockView } from '@/features/editor/views/EquationBlockView';

export const EquationBlockExtension = Node.create({
  name: 'equationBlock',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      latex: {
        default: 'E = mc^2',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="equation-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'equation-block' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(EquationBlockView);
  },
});
