import { getMarkRange, type Editor } from '@tiptap/core';
import { isSafeLinkUrl, normalizeExternalLinkUrl } from '@kreotion/shared';

export interface HyperlinkTarget {
  from: number;
  to: number;
  initialText: string;
  initialUrl: string;
  isExistingLink: boolean;
}

export function extractHyperlinkContext(
  editor: Editor,
  explicitPos?: number,
): HyperlinkTarget {
  const { state } = editor;
  const linkMarkType = state.schema.marks['link'];
  const from = explicitPos ?? state.selection.from;
  const to = explicitPos ?? state.selection.to;

  if (linkMarkType) {
    const clampedFrom = Math.max(0, Math.min(from, state.doc.content.size));
    const resolvedPos = state.doc.resolve(clampedFrom);
    let markRange = getMarkRange(resolvedPos, linkMarkType);
    if (!markRange && clampedFrom + 1 <= state.doc.content.size) {
      markRange = getMarkRange(state.doc.resolve(clampedFrom + 1), linkMarkType);
    }
    const markAtPos = resolvedPos.marks().find((m) => m.type === linkMarkType);
    const attrHref =
      (markAtPos?.attrs['href'] as string | undefined) ??
      (editor.getAttributes('link')['href'] as string | undefined);

    if (markRange) {
      return {
        from: markRange.from,
        to: markRange.to,
        initialText: state.doc.textBetween(markRange.from, markRange.to, ' '),
        initialUrl: attrHref ?? '',
        isExistingLink: true,
      };
    }

    if (editor.isActive('link') && attrHref) {
      return {
        from,
        to,
        initialText: from < to ? state.doc.textBetween(from, to, ' ') : '',
        initialUrl: attrHref,
        isExistingLink: true,
      };
    }
  }

  return {
    from,
    to,
    initialText: from < to ? state.doc.textBetween(from, to, ' ') : '',
    initialUrl: '',
    isExistingLink: false,
  };
}

export function validateLinkDestination(
  rawUrl: string,
  initialUrl = '',
): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (initialUrl.startsWith('kreotion://') && trimmed === initialUrl) {
    return trimmed;
  }
  return normalizeExternalLinkUrl(trimmed);
}

export function applyHyperlinkToEditor(
  editor: Editor,
  target: HyperlinkTarget,
  nextText: string,
  validatedUrl: string,
): void {
  const trimmedText = nextText.trim() || validatedUrl;

  if (target.isExistingLink && trimmedText === target.initialText) {
    editor
      .chain()
      .focus()
      .setTextSelection({ from: target.from, to: target.to })
      .extendMarkRange('link')
      .setLink({ href: validatedUrl })
      .run();
    return;
  }

  editor
    .chain()
    .focus()
    .command(({ tr, state }) => {
      const linkType = state.schema.marks['link'];
      if (!linkType) return false;
      const safeFrom = Math.max(0, Math.min(target.from, tr.doc.content.size));
      const safeTo = Math.max(safeFrom, Math.min(target.to, tr.doc.content.size));
      const samplePos = safeTo > safeFrom ? safeFrom + 1 : safeFrom;
      const preservedMarks = state.doc
        .resolve(Math.min(samplePos, tr.doc.content.size))
        .marks()
        .filter((m) => m.type !== linkType);
      const linkMark = linkType.create({ href: validatedUrl });
      const textNode = state.schema.text(trimmedText, [
        ...preservedMarks,
        linkMark,
      ]);
      tr.replaceWith(safeFrom, safeTo, textNode);
      return true;
    })
    .run();
}

export function removeHyperlinkFromEditor(
  editor: Editor,
  target: Pick<HyperlinkTarget, 'from' | 'to'>,
): void {
  editor
    .chain()
    .focus()
    .setTextSelection({ from: target.from, to: target.to })
    .extendMarkRange('link')
    .unsetLink()
    .run();
}

export function openExternalLinkSafely(href: string): boolean {
  if (!isSafeLinkUrl(href)) return false;
  window.open(href, '_blank', 'noopener,noreferrer');
  return true;
}
