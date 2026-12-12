import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import { TocBlockView } from '@/features/editor/views/TocBlockView';
import { BreadcrumbBlockView } from '@/features/editor/views/BreadcrumbBlockView';

export const TocBlockExtension = Node.create({
  name: 'tocBlock',
  group: 'block',
  atom: true,
  draggable: true,

  parseHTML() {
    return [{ tag: 'div[data-type="toc-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'toc-block' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TocBlockView);
  },
});

export const BreadcrumbBlockExtension = Node.create({
  name: 'breadcrumbBlock',
  group: 'block',
  atom: true,
  draggable: true,

  parseHTML() {
    return [{ tag: 'div[data-type="breadcrumb-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-type': 'breadcrumb-block' }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BreadcrumbBlockView);
  },
});
