import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';
import type { MediaKind } from '@kreotion/shared';
import { MediaBlockView } from '@/features/editor/views/MediaBlockView';

export const MediaBlockExtension = Node.create({
  name: 'mediaBlock',
  group: 'block',
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      mediaKind: {
        default: 'image' as MediaKind,
      },
      mediaId: {
        default: null as string | null,
      },
      storagePath: {
        default: null as string | null,
      },
      fileName: {
        default: null as string | null,
      },
      mimeType: {
        default: null as string | null,
      },
      sizeBytes: {
        default: null as number | null,
      },
      caption: {
        default: '',
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="media-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'media-block' })];
  },

  addNodeView() {
    return ReactNodeViewRenderer(MediaBlockView);
  },
});
