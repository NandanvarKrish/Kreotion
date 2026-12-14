import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { CalloutBlockView } from '@/features/editor/views/CalloutBlockView';

export type CalloutTone =
  | 'info'
  | 'note'
  | 'tip'
  | 'warning'
  | 'important'
  | 'neutral'
  | 'success'
  | 'danger';

export const CalloutBlockExtension = Node.create({
  name: 'calloutBlock',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      emoji: {
        default: '💡',
      },
      tone: {
        default: 'info' as CalloutTone,
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="callout-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-type': 'callout-block' }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutBlockView);
  },
});
