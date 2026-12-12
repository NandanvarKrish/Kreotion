import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';

const BLOCK_NODE_TYPES = [
  'paragraph',
  'heading',
  'bulletList',
  'orderedList',
  'taskList',
  'toggleBlock',
  'blockquote',
  'calloutBlock',
  'horizontalRule',
  'codeBlock',
  'mediaBlock',
  'bookmarkBlock',
  'embedBlock',
  'table',
  'equationBlock',
  'tocBlock',
  'breadcrumbBlock',
];

const blockIdentityKey = new PluginKey('blockIdentity');

export const BlockIdentityExtension = Extension.create({
  name: 'blockIdentity',

  addGlobalAttributes() {
    return [
      {
        types: BLOCK_NODE_TYPES,
        attributes: {
          blockId: {
            default: null,
            parseHTML: (element) => element.getAttribute('data-block-id'),
            renderHTML: (attributes) =>
              attributes['blockId']
                ? { 'data-block-id': String(attributes['blockId']) }
                : {},
          },
          orderKey: {
            default: null,
            parseHTML: (element) => element.getAttribute('data-order-key'),
            renderHTML: (attributes) =>
              attributes['orderKey']
                ? { 'data-order-key': String(attributes['orderKey']) }
                : {},
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      'Mod-d': () => {
        const { state, dispatch } = this.editor.view;
        const { $from } = state.selection;
        if ($from.depth < 1) return false;
        const topPos = $from.before(1);
        const topNode = state.doc.nodeAt(topPos);
        if (!topNode) return false;

        const clonedAttrs = {
          ...topNode.attrs,
          blockId: crypto.randomUUID(),
          orderKey: null,
        };
        const duplicated = topNode.type.create(clonedAttrs, topNode.content, topNode.marks);
        const insertPos = topPos + topNode.nodeSize;
        const tr = state.tr.insert(insertPos, duplicated);
        tr.setSelection(TextSelection.near(tr.doc.resolve(insertPos + 1)));
        dispatch(tr.scrollIntoView());
        return true;
      },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: blockIdentityKey,
        appendTransaction(transactions, _oldState, newState) {
          const docChanged = transactions.some((tr) => tr.docChanged);
          if (!docChanged && transactions.length > 0) return null;

          const seen = new Set<string>();
          let tr = newState.tr;
          let modified = false;
          let offset = 0;

          for (let i = 0; i < newState.doc.childCount; i += 1) {
            const node = newState.doc.child(i);
            if (BLOCK_NODE_TYPES.includes(node.type.name)) {
              const currentId = node.attrs['blockId'] as string | null | undefined;
              if (!currentId || seen.has(currentId)) {
                const freshId = crypto.randomUUID();
                seen.add(freshId);
                tr = tr.setNodeMarkup(offset, undefined, {
                  ...node.attrs,
                  blockId: freshId,
                });
                modified = true;
              } else {
                seen.add(currentId);
              }
            }
            offset += node.nodeSize;
          }

          if (!modified) return null;
          tr.setMeta('addToHistory', false);
          return tr;
        },
      }),
    ];
  },
});
