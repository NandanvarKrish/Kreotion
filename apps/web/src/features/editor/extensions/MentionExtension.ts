import type { RefObject } from 'react';
import Mention from '@tiptap/extension-mention';
import { ReactRenderer } from '@tiptap/react';
import type { SuggestionProps } from '@tiptap/suggestion';
import {
  MentionList,
  type MentionCandidate,
  type MentionListRef,
} from '@/features/editor/components/MentionList';

export function createMentionExtension(
  candidatesRef: RefObject<MentionCandidate[]>,
) {
  return Mention.configure({
    HTMLAttributes: {
      class:
        'inline-flex items-center rounded bg-accent/10 px-1 py-0.5 text-[0.92em] font-medium text-accent',
    },
    suggestion: {
      char: '@',
      items: ({ query }) => {
        const q = query.trim().toLowerCase();
        const all = candidatesRef.current;
        if (!q) return all.slice(0, 8);
        return all
          .filter(
            (item) =>
              item.label.toLowerCase().includes(q) ||
              item.subtitle.toLowerCase().includes(q),
          )
          .slice(0, 8);
      },
      render: () => {
        let component: ReactRenderer<MentionListRef> | null = null;
        let container: HTMLDivElement | null = null;

        const updatePos = (
          clientRect: (() => DOMRect | null) | null | undefined,
        ) => {
          const rect = clientRect?.();
          if (!rect || !container) return;
          container.style.position = 'fixed';
          container.style.zIndex = '60';
          container.style.left = `${String(Math.min(rect.left, window.innerWidth - 280))}px`;
          container.style.top = `${String(rect.bottom + 6)}px`;
        };

        return {
          onStart: (props: SuggestionProps<MentionCandidate>) => {
            container = document.createElement('div');
            document.body.appendChild(container);
            component = new ReactRenderer(MentionList, {
              props: {
                items: props.items,
                command: (item: { id: string; label: string }) => {
                  props.command(item);
                },
              },
              editor: props.editor,
            });
            container.appendChild(component.element);
            updatePos(props.clientRect);
          },
          onUpdate: (props: SuggestionProps<MentionCandidate>) => {
            component?.updateProps({
              items: props.items,
              command: (item: { id: string; label: string }) => {
                props.command(item);
              },
            });
            updatePos(props.clientRect);
          },
          onKeyDown: ({ event }) => {
            if (event.key === 'Escape') {
              container?.remove();
              container = null;
              component?.destroy();
              component = null;
              return true;
            }
            return component?.ref?.onKeyDown(event) ?? false;
          },
          onExit: () => {
            container?.remove();
            container = null;
            component?.destroy();
            component = null;
          },
        };
      },
    },
  });
}
