import { Extension, type Editor, type Range } from '@tiptap/core';
import { ReactRenderer } from '@tiptap/react';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';
import {
  SLASH_COMMAND_ITEMS,
  type SlashCommandItem,
} from '@/features/editor/extensions/slash-commands';
import {
  SlashCommandMenu,
  type SlashCommandMenuRef,
} from '@/features/editor/components/SlashCommandMenu';

function positionFloatingPopup(
  container: HTMLElement,
  clientRect: (() => DOMRect | null) | null | undefined,
): void {
  const rect = clientRect?.();
  if (!rect) return;
  container.style.position = 'fixed';
  container.style.zIndex = '60';
  container.style.left = `${String(Math.min(rect.left, window.innerWidth - 300))}px`;
  const spaceBelow = window.innerHeight - rect.bottom;
  if (spaceBelow < 320 && rect.top > 320) {
    container.style.top = `${String(Math.max(8, rect.top - 328))}px`;
  } else {
    container.style.top = `${String(rect.bottom + 6)}px`;
  }
}

export const SlashCommandExtension = Extension.create({
  name: 'slashCommand',

  addProseMirrorPlugins() {
    return [
      Suggestion<SlashCommandItem>({
        editor: this.editor,
        char: '/',
        allowSpaces: false,
        allow: ({ state, range }) => {
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.name === 'codeBlock') return false;
          if ($from.marks().some((m) => m.type.name === 'code')) return false;
          return true;
        },
        items: ({ query }) => {
          const q = query.trim().toLowerCase();
          if (!q) return SLASH_COMMAND_ITEMS;
          return SLASH_COMMAND_ITEMS.filter(
            (item) =>
              item.title.toLowerCase().includes(q) ||
              item.description.toLowerCase().includes(q) ||
              item.keywords.some((kw) => kw.includes(q)),
          );
        },
        command: ({
          editor,
          range,
          props,
        }: {
          editor: Editor;
          range: Range;
          props: SlashCommandItem;
        }) => {
          props.execute({ editor, range });
        },
        render: () => {
          let component: ReactRenderer<SlashCommandMenuRef> | null = null;
          let popupContainer: HTMLDivElement | null = null;

          return {
            onStart: (props: SuggestionProps<SlashCommandItem>) => {
              popupContainer = document.createElement('div');
              document.body.appendChild(popupContainer);

              component = new ReactRenderer(SlashCommandMenu, {
                props: {
                  items: props.items,
                  command: (item: SlashCommandItem) => {
                    props.command(item);
                  },
                },
                editor: props.editor,
              });

              popupContainer.appendChild(component.element);
              positionFloatingPopup(popupContainer, props.clientRect);
            },

            onUpdate: (props: SuggestionProps<SlashCommandItem>) => {
              component?.updateProps({
                items: props.items,
                command: (item: SlashCommandItem) => {
                  props.command(item);
                },
              });
              if (popupContainer) {
                positionFloatingPopup(popupContainer, props.clientRect);
              }
            },

            onKeyDown: ({ event }) => {
              if (event.key === 'Escape') {
                popupContainer?.remove();
                popupContainer = null;
                component?.destroy();
                component = null;
                return true;
              }
              return component?.ref?.onKeyDown(event) ?? false;
            },

            onExit: () => {
              popupContainer?.remove();
              popupContainer = null;
              component?.destroy();
              component = null;
            },
          };
        },
      }),
    ];
  },
});
