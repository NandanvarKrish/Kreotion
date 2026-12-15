import type { BlockRecord, BlockUpsertPayload } from '../schemas/editor.schema.js';
import type { ProseMirrorJSONNode } from '../editor/block-diff.js';
import { extractPlainTextFromNode } from '../editor/block-diff.js';
import {
  compareOrderKeys,
  generateSequentialOrderKeys,
} from '../utils/fractional-index.js';

export interface MarkdownSerializationOptions {
  resolveInternalPageHref?: (pageId: string) => string | null;
}

function serializeInlineNodes(
  nodes: ProseMirrorJSONNode[] | undefined,
  options?: MarkdownSerializationOptions,
): string {
  if (!nodes || nodes.length === 0) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '\n';
      if (node.type === 'mention') {
        const label = typeof node.attrs?.['label'] === 'string' ? node.attrs['label'] : '';
        return `@${label}`;
      }
      if (node.type === 'text') {
        let text = node.text ?? '';
        const marks = node.marks ?? [];
        for (const mark of marks) {
          if (mark.type === 'code') {
            text = `\`${text}\``;
          } else if (mark.type === 'bold') {
            text = `**${text}**`;
          } else if (mark.type === 'italic') {
            text = `*${text}*`;
          } else if (mark.type === 'strike') {
            text = `~~${text}~~`;
          } else if (mark.type === 'underline') {
            text = `<u>${text}</u>`;
          } else if (mark.type === 'highlight') {
            text = `==${text}==`;
          } else if (mark.type === 'link') {
            let href =
              typeof mark.attrs?.['href'] === 'string' ? mark.attrs['href'] : '';
            if (href.startsWith('kreotion://page/') && options?.resolveInternalPageHref) {
              const targetId = href.slice('kreotion://page/'.length);
              href = options.resolveInternalPageHref(targetId) ?? href;
            }
            const safeSerializedHref = href.replace(/ /g, '%20');
            text = `[${text}](${safeSerializedHref})`;
          }
        }
        return text;
      }
      return serializeInlineNodes(node.content, options);
    })
    .join('');
}

function serializeListItems(
  items: ProseMirrorJSONNode[] | undefined,
  kind: 'bullet' | 'ordered' | 'task',
  indent = '',
  options?: MarkdownSerializationOptions,
): string {
  if (!items || items.length === 0) return '';
  return items
    .map((item, idx) => {
      const prefix =
        kind === 'bullet'
          ? '- '
          : kind === 'ordered'
            ? `${String(idx + 1)}. `
            : `- [${item.attrs?.['checked'] === true ? 'x' : ' '}] `;

      const children = item.content ?? [];
      const lines: string[] = [];
      children.forEach((child, childIdx) => {
        if (child.type === 'paragraph') {
          const lineText = serializeInlineNodes(child.content, options);
          lines.push(
            childIdx === 0 ? `${indent}${prefix}${lineText}` : `${indent}  ${lineText}`,
          );
        } else if (child.type === 'bulletList') {
          lines.push(serializeListItems(child.content, 'bullet', `${indent}  `, options));
        } else if (child.type === 'orderedList') {
          lines.push(serializeListItems(child.content, 'ordered', `${indent}  `, options));
        } else if (child.type === 'taskList') {
          lines.push(serializeListItems(child.content, 'task', `${indent}  `, options));
        } else {
          lines.push(`${indent}  ${extractPlainTextFromNode(child)}`);
        }
      });
      return lines.join('\n');
    })
    .join('\n');
}

function serializeTable(
  node: ProseMirrorJSONNode,
  options?: MarkdownSerializationOptions,
): string {
  const rows = node.content ?? [];
  if (rows.length === 0) return '';
  const matrix = rows.map((row) =>
    (row.content ?? []).map((cell) => {
      const cellText = (cell.content ?? [])
        .map((c) => serializeInlineNodes(c.content, options))
        .join(' ')
        .replace(/\|/g, '\\|')
        .trim();
      return cellText || ' ';
    }),
  );

  const colCount = Math.max(...matrix.map((r) => r.length), 1);
  const padRow = (r: string[]) => {
    const padded = [...r];
    while (padded.length < colCount) padded.push(' ');
    return `| ${padded.join(' | ')} |`;
  };

  const lines: string[] = [];
  const header = matrix[0] ?? [];
  lines.push(padRow(header));
  lines.push(`| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`);
  for (const row of matrix.slice(1)) {
    lines.push(padRow(row));
  }
  return lines.join('\n');
}

export function blockNodeToMarkdown(
  type: string,
  content: Record<string, unknown>,
  props: Record<string, unknown>,
  options?: MarkdownSerializationOptions,
): string {
  const node = {
    ...(content as unknown as ProseMirrorJSONNode),
    type,
    attrs: props,
  };

  switch (type) {
    case 'paragraph':
      return serializeInlineNodes(node.content, options);
    case 'heading': {
      const rawLevel = Number(props['level'] ?? 1);
      const level = Math.min(Math.max(Number.isFinite(rawLevel) ? rawLevel : 1, 1), 6);
      return `${'#'.repeat(level)} ${serializeInlineNodes(node.content, options)}`;
    }
    case 'bulletList':
      return serializeListItems(node.content, 'bullet', '', options);
    case 'orderedList':
      return serializeListItems(node.content, 'ordered', '', options);
    case 'taskList':
      return serializeListItems(node.content, 'task', '', options);
    case 'blockquote': {
      const inner = (node.content ?? [])
        .map((c) => serializeInlineNodes(c.content, options))
        .join('\n');
      return inner
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
    }
    case 'calloutBlock': {
      const tone = typeof props['tone'] === 'string' ? props['tone'].toUpperCase() : 'NOTE';
      const inner = (node.content ?? [])
        .map((c) => serializeInlineNodes(c.content, options))
        .join('\n');
      const bodyLines = inner
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
      return `> [!${tone}]\n${bodyLines}`;
    }
    case 'toggleBlock': {
      const title =
        typeof props['title'] === 'string' && props['title'].trim()
          ? props['title'].trim()
          : 'Toggle';
      const inner = (node.content ?? [])
        .map((c) =>
          blockNodeToMarkdown(
            c.type,
            c as unknown as Record<string, unknown>,
            c.attrs ?? {},
            options,
          ),
        )
        .join('\n\n');
      return `<details>\n<summary>${title}</summary>\n\n${inner}\n\n</details>`;
    }
    case 'horizontalRule':
      return '---';
    case 'codeBlock': {
      const rawLang =
        typeof props['language'] === 'string' ? props['language'].trim() : '';
      const lang = rawLang === 'plaintext' ? '' : rawLang;
      const code = (node.content ?? []).map((c) => c.text ?? '').join('');
      const backtickMatches = code.match(/`+/g) ?? [];
      const maxBackticks = backtickMatches.reduce((m, run) => Math.max(m, run.length), 0);
      const fence = !code.includes('```')
        ? '```'
        : !code.includes('~~~~')
          ? '~~~~'
          : '`'.repeat(maxBackticks + 1);
      return `${fence}${lang}\n${code}\n${fence}`;
    }
    case 'equationBlock': {
      const latex = typeof props['latex'] === 'string' ? props['latex'] : '';
      return `$$\n${latex}\n$$`;
    }
    case 'table':
      return serializeTable(node, options);
    case 'mediaBlock': {
      const mediaKind = typeof props['mediaKind'] === 'string' ? props['mediaKind'] : 'file';
      const fileName = typeof props['fileName'] === 'string' ? props['fileName'] : 'attachment';
      const storagePath =
        typeof props['storagePath'] === 'string' ? props['storagePath'] : fileName;
      const caption = typeof props['caption'] === 'string' ? props['caption'] : fileName;
      const encodedPath = storagePath.startsWith('Attachments/')
        ? `../${storagePath}`
        : storagePath;
      return mediaKind === 'image'
        ? `![${caption}](${encodedPath})`
        : `[${fileName}](${encodedPath})`;
    }
    case 'bookmarkBlock': {
      const title =
        typeof props['title'] === 'string' && props['title'] ? props['title'] : 'Bookmark';
      const url = typeof props['url'] === 'string' ? props['url'] : '';
      return url ? `[${title}](${url})` : title;
    }
    case 'embedBlock': {
      const url = typeof props['url'] === 'string' ? props['url'] : '';
      return url ? `[Embed](${url})` : '<!-- kreotion:embed -->';
    }
    case 'tocBlock':
      return '[[_TOC_]]';
    case 'breadcrumbBlock':
      return '<!-- kreotion:breadcrumb -->';
    default:
      return serializeInlineNodes(node.content, options) || extractPlainTextFromNode(node);
  }
}

export function blocksToMarkdownBody(
  blocks: Array<Pick<BlockRecord | BlockUpsertPayload, 'type' | 'orderKey' | 'content' | 'props'>>,
  options?: MarkdownSerializationOptions,
): string {
  const sorted = [...blocks].sort((a, b) =>
    compareOrderKeys(a.orderKey, b.orderKey),
  );
  if (sorted.length === 0) return '';
  return `${sorted
    .map((block) => blockNodeToMarkdown(block.type, block.content, block.props, options))
    .join('\n\n')}\n`;
}

function applyMarkToInlineNodes(
  nodes: ProseMirrorJSONNode[],
  mark: { type: string; attrs?: Record<string, unknown> },
): ProseMirrorJSONNode[] {
  return nodes.map((node) => ({
    ...node,
    marks: [...(node.marks ?? []), mark],
  }));
}

function parseMarkdownLinkAt(
  text: string,
  startIdx: number,
): { label: string; href: string; endIdx: number } | null {
  if (text[startIdx] !== '[') return null;

  // Scan [...] label allowing nested balanced brackets or escaped \]
  let i = startIdx + 1;
  let bracketDepth = 1;
  while (i < text.length && bracketDepth > 0) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (ch === '[') bracketDepth += 1;
    else if (ch === ']') bracketDepth -= 1;
    i += 1;
  }
  if (bracketDepth !== 0 || text[i] !== '(') return null;

  const label = text.slice(startIdx + 1, i - 1);
  if (!label) return null;

  // Scan (...) destination supporting <...> or balanced nested parentheses
  i += 1;
  if (text[i] === '<') {
    const closeAngle = text.indexOf('>', i + 1);
    if (closeAngle === -1 || text[closeAngle + 1] !== ')') return null;
    const href = text.slice(i + 1, closeAngle).trim();
    return href ? { label, href, endIdx: closeAngle + 2 } : null;
  }

  let parenDepth = 1;
  const hrefStart = i;
  while (i < text.length && parenDepth > 0) {
    const ch = text[i];
    if (ch === '\\' && i + 1 < text.length) {
      i += 2;
      continue;
    }
    if (ch === '(') parenDepth += 1;
    else if (ch === ')') parenDepth -= 1;
    i += 1;
  }
  if (parenDepth !== 0) return null;

  const href = text.slice(hrefStart, i - 1).trim();
  return href ? { label, href, endIdx: i } : null;
}

function isSafeMarkdownHref(rawHref: string): boolean {
  const cleaned = Array.from(rawHref)
    .filter((ch) => ch.charCodeAt(0) > 31 && ch.charCodeAt(0) !== 127)
    .join('')
    .trim();
  if (!cleaned) return false;
  const schemeMatch = cleaned.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (!schemeMatch) {
    // Relative path or fragment link (e.g. ./img.png, ../Attachments/doc.pdf, #sec)
    return !cleaned.startsWith('//');
  }
  const scheme = (schemeMatch[1] ?? '').toLowerCase();
  return (
    scheme === 'http' ||
    scheme === 'https' ||
    scheme === 'mailto' ||
    scheme === 'kreotion'
  );
}

function parseInlineMarkdown(text: string, depth = 0): ProseMirrorJSONNode[] {
  if (!text) return [];
  if (depth > 4) return [{ type: 'text', text }];

  const nodes: ProseMirrorJSONNode[] = [];
  let cursor = 0;

  const pushPlainChunk = (chunk: string): void => {
    if (!chunk) return;
    const prev = nodes[nodes.length - 1];
    if (prev && prev.type === 'text' && (!prev.marks || prev.marks.length === 0)) {
      prev.text = `${prev.text ?? ''}${chunk}`;
    } else {
      nodes.push({ type: 'text', text: chunk });
    }
  };

  while (cursor < text.length) {
    // Check Markdown link [label](url) first when starting at `[` (and not `[[...]]`)
    if (text[cursor] === '[' && text[cursor + 1] !== '[') {
      const parsedLink = parseMarkdownLinkAt(text, cursor);
      if (parsedLink) {
        if (!isSafeMarkdownHref(parsedLink.href)) {
          pushPlainChunk(parsedLink.label);
        } else {
          const labelNodes = parseInlineMarkdown(parsedLink.label, depth + 1);
          nodes.push(
            ...applyMarkToInlineNodes(labelNodes, {
              type: 'link',
              attrs: { href: parsedLink.href },
            }),
          );
        }
        cursor = parsedLink.endIdx;
        continue;
      }
    }

    const slice = text.slice(cursor);
    const tokenMatch = slice.match(
      /^(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|==[^=]+==|~~[^~]+~~|\*[^*]+\*|_[^_\s][^_]*_|<u>[^<]+<\/u>|<mark>[^<]+<\/mark>|\[\[[^\]]+\]\])/,
    );

    if (!tokenMatch) {
      pushPlainChunk(text[cursor] ?? '');
      cursor += 1;
      continue;
    }

    const token = tokenMatch[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push({
        type: 'text',
        text: token.slice(1, -1),
        marks: [{ type: 'code' }],
      });
    } else if (
      (token.startsWith('**') && token.endsWith('**')) ||
      (token.startsWith('__') && token.endsWith('__'))
    ) {
      nodes.push(
        ...applyMarkToInlineNodes(parseInlineMarkdown(token.slice(2, -2), depth + 1), {
          type: 'bold',
        }),
      );
    } else if (token.startsWith('==') && token.endsWith('==')) {
      nodes.push(
        ...applyMarkToInlineNodes(parseInlineMarkdown(token.slice(2, -2), depth + 1), {
          type: 'highlight',
        }),
      );
    } else if (token.startsWith('<mark>') && token.endsWith('</mark>')) {
      nodes.push(
        ...applyMarkToInlineNodes(parseInlineMarkdown(token.slice(6, -7), depth + 1), {
          type: 'highlight',
        }),
      );
    } else if (token.startsWith('<u>') && token.endsWith('</u>')) {
      nodes.push(
        ...applyMarkToInlineNodes(parseInlineMarkdown(token.slice(3, -4), depth + 1), {
          type: 'underline',
        }),
      );
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(
        ...applyMarkToInlineNodes(parseInlineMarkdown(token.slice(2, -2), depth + 1), {
          type: 'strike',
        }),
      );
    } else if (
      (token.startsWith('*') && token.endsWith('*')) ||
      (token.startsWith('_') && token.endsWith('_'))
    ) {
      nodes.push(
        ...applyMarkToInlineNodes(parseInlineMarkdown(token.slice(1, -1), depth + 1), {
          type: 'italic',
        }),
      );
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2);
      const [targetPart, aliasPart] = inner.split('|');
      const rawTarget = (targetPart ?? '').trim();
      const targetWithoutHeading = rawTarget.split('#')[0]?.trim() || rawTarget;
      const label = (aliasPart ?? targetWithoutHeading).trim() || rawTarget;
      nodes.push({
        type: 'text',
        text: label,
        marks: [
          {
            type: 'link',
            attrs: {
              href: `kreotion://note/${encodeURIComponent(targetWithoutHeading)}`,
            },
          },
        ],
      });
    } else {
      pushPlainChunk(token);
    }

    cursor += token.length;
  }

  return nodes;
}

function makeParagraphNode(line: string): ProseMirrorJSONNode {
  const inline = parseInlineMarkdown(line);
  return inline.length > 0 ? { type: 'paragraph', content: inline } : { type: 'paragraph' };
}

interface FlatListEntry {
  indent: number;
  kind: 'bulletList' | 'orderedList' | 'taskList';
  text: string;
  checked?: boolean;
}

function classifyListLine(rawLine: string): FlatListEntry | null {
  const expanded = rawLine.replace(/\t/g, '  ');
  const indentMatch = expanded.match(/^(\s*)/);
  const indent = indentMatch ? indentMatch[1]?.length ?? 0 : 0;
  const trimmed = expanded.trim();

  const taskMatch = trimmed.match(/^[-*+]\s+\[([ xX])\]\s+(.*)$/);
  if (taskMatch) {
    return {
      indent,
      kind: 'taskList',
      text: taskMatch[2] ?? '',
      checked: (taskMatch[1] ?? ' ').toLowerCase() === 'x',
    };
  }

  const bulletMatch = trimmed.match(/^[-*+]\s+(.*)$/);
  if (bulletMatch) {
    return {
      indent,
      kind: 'bulletList',
      text: bulletMatch[1] ?? '',
    };
  }

  const orderedMatch = trimmed.match(/^\d+\.\s+(.*)$/);
  if (orderedMatch) {
    return {
      indent,
      kind: 'orderedList',
      text: orderedMatch[1] ?? '',
    };
  }

  return null;
}

function buildNestedListNode(entries: FlatListEntry[]): {
  rootKind: 'bulletList' | 'orderedList' | 'taskList';
  node: ProseMirrorJSONNode;
  plainText: string;
} {
  const rootKind = entries[0]?.kind ?? 'bulletList';

  const buildAtIndent = (
    startIdx: number,
    minIndent: number,
    kind: 'bulletList' | 'orderedList' | 'taskList',
  ): { node: ProseMirrorJSONNode; nextIdx: number } => {
    const items: ProseMirrorJSONNode[] = [];
    let idx = startIdx;

    while (idx < entries.length) {
      const entry = entries[idx];
      if (!entry) break;
      if (entry.indent < minIndent) break;
      if (entry.indent === minIndent && entry.kind !== kind && items.length > 0) {
        break;
      }

      const itemNode: ProseMirrorJSONNode =
        kind === 'taskList'
          ? {
              type: 'taskItem',
              attrs: { checked: entry.checked ?? false },
              content: [makeParagraphNode(entry.text)],
            }
          : {
              type: 'listItem',
              content: [makeParagraphNode(entry.text)],
            };

      idx += 1;

      while (idx < entries.length) {
        const nextEntry = entries[idx];
        if (!nextEntry || nextEntry.indent <= minIndent) break;
        const nested = buildAtIndent(idx, nextEntry.indent, nextEntry.kind);
        itemNode.content = [...(itemNode.content ?? []), nested.node];
        idx = nested.nextIdx;
      }

      items.push(itemNode);
    }

    return {
      node: { type: kind, content: items },
      nextIdx: idx,
    };
  };

  const baseIndent = entries[0]?.indent ?? 0;
  const built = buildAtIndent(0, baseIndent, rootKind);
  return {
    rootKind,
    node: built.node,
    plainText: entries.map((e) => e.text).join(' '),
  };
}

function splitMarkdownTableRow(rowLine: string): string[] {
  const trimmed = rowLine.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') && !trimmed.includes('-')) return false;
  const cells = splitMarkdownTableRow(trimmed);
  return (
    cells.length > 0 &&
    cells.every((cell) => /^:?-{3,}:?$/.test(cell.replace(/\s+/g, '')))
  );
}

const ATTACHMENT_EXT_REGEX =
  /\.(png|jpe?g|webp|gif|svg|pdf|mp4|webm|mov|mp3|wav|ogg|txt|csv|json|zip)$/i;

function inferAttachmentKindFromName(
  fileName: string,
): 'image' | 'video' | 'audio' | 'file' {
  const lower = fileName.toLowerCase();
  if (/\.(png|jpe?g|webp|gif|svg)$/.test(lower)) return 'image';
  if (/\.(mp4|webm|mov)$/.test(lower)) return 'video';
  if (/\.(mp3|wav|ogg)$/.test(lower)) return 'audio';
  return 'file';
}

export interface MarkdownReferences {
  attachmentRefs: string[];
  pageLinkRefs: string[];
  tags: string[];
  hasObsidianSyntax: boolean;
}

export function extractMarkdownReferences(markdownBody: string): MarkdownReferences {
  const attachmentRefs = new Set<string>();
  const pageLinkRefs = new Set<string>();
  const tags = new Set<string>();
  let hasObsidianSyntax = false;

  const cleaned = markdownBody.replace(/\r\n/g, '\n');

  // Strip fenced code blocks before scanning links/tags
  const withoutCode = cleaned.replace(/```[\s\S]*?```/g, '');

  for (const match of withoutCode.matchAll(/!\[\[([^\]]+)\]\]/g)) {
    hasObsidianSyntax = true;
    const raw = (match[1] ?? '').split('|')[0]?.trim();
    if (raw) attachmentRefs.add(raw);
  }

  for (const match of withoutCode.matchAll(/(?<!!)\[\[([^\]]+)\]\]/g)) {
    hasObsidianSyntax = true;
    const raw = (match[1] ?? '').split('|')[0]?.split('#')[0]?.trim();
    if (raw) pageLinkRefs.add(raw);
  }

  for (const match of withoutCode.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
    const raw = (match[1] ?? '').trim();
    if (raw && !/^https?:\/\//i.test(raw) && !raw.startsWith('data:')) {
      attachmentRefs.add(raw);
    }
  }

  for (const match of withoutCode.matchAll(/(?<!!)\[[^\]]+\]\(([^)]+)\)/g)) {
    const raw = (match[1] ?? '').trim();
    if (!raw || /^https?:\/\//i.test(raw) || raw.startsWith('mailto:')) continue;
    if (/\.md(#.*)?$/i.test(raw)) {
      pageLinkRefs.add(raw.split('#')[0] ?? raw);
    } else if (ATTACHMENT_EXT_REGEX.test(raw)) {
      attachmentRefs.add(raw);
    }
  }

  for (const match of withoutCode.matchAll(/(?:^|[\s(])#([a-zA-Z][a-zA-Z0-9/_-]{0,48})/g)) {
    const tag = match[1]?.trim();
    if (tag) tags.add(tag);
  }

  if (/==[^=]+==|%%[\s\S]*?%%|>\s*\[![a-zA-Z]+\]/m.test(withoutCode)) {
    hasObsidianSyntax = true;
  }

  return {
    attachmentRefs: [...attachmentRefs],
    pageLinkRefs: [...pageLinkRefs],
    tags: [...tags],
    hasObsidianSyntax,
  };
}

export interface ParsedMarkdownBlock {
  type: string;
  content: Record<string, unknown>;
  props: Record<string, unknown>;
  plainText: string;
}

/**
 * Parses standard & Obsidian-compatible Markdown into structured Kreotion blocks.
 */
export function parseMarkdownToBlocks(markdownBody: string): ParsedMarkdownBlock[] {
  const lines = markdownBody.replace(/\r\n/g, '\n').split('\n');
  const blocks: ParsedMarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block (supports ``` and ~~~ with arbitrary length & language identifiers)
    const fenceStartMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceStartMatch) {
      const fence = fenceStartMatch[1] ?? '```';
      const fenceChar = fence[0] ?? '`';
      const fenceLen = fence.length;
      const infoToken = (fenceStartMatch[2] ?? '').trim().split(/\s+/)[0] ?? '';
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const candidate = (lines[i] ?? '').trim();
        const closeMatch = candidate.match(/^(`{3,}|~{3,})\s*$/);
        if (
          closeMatch &&
          closeMatch[1]?.[0] === fenceChar &&
          closeMatch[1].length >= fenceLen
        ) {
          i += 1;
          break;
        }
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      const codeText = codeLines.join('\n');
      blocks.push({
        type: 'codeBlock',
        content: codeText ? { content: [{ type: 'text', text: codeText }] } : {},
        props: { language: infoToken || 'plaintext' },
        plainText: codeText,
      });
      continue;
    }

    // Math equation block
    if (trimmed === '$$') {
      const eqLines: string[] = [];
      i += 1;
      while (i < lines.length && lines[i]?.trim() !== '$$') {
        eqLines.push(lines[i] ?? '');
        i += 1;
      }
      i += 1;
      const latex = eqLines.join('\n').trim();
      blocks.push({
        type: 'equationBlock',
        content: {},
        props: { latex },
        plainText: latex,
      });
      continue;
    }

    // GFM Pipe Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      isTableSeparatorLine(lines[i + 1] ?? '')
    ) {
      const headerCells = splitMarkdownTableRow(trimmed);
      i += 2;
      const bodyMatrix: string[][] = [];
      while (i < lines.length) {
        const rowRaw = (lines[i] ?? '').trim();
        if (!rowRaw || !rowRaw.includes('|')) break;
        bodyMatrix.push(splitMarkdownTableRow(rowRaw));
        i += 1;
      }
      const colCount = Math.max(headerCells.length, ...bodyMatrix.map((r) => r.length), 1);
      const padCells = (cells: string[]) => {
        const res = [...cells];
        while (res.length < colCount) res.push('');
        return res.slice(0, colCount);
      };

      const headerRowNode: ProseMirrorJSONNode = {
        type: 'tableRow',
        content: padCells(headerCells).map((text) => ({
          type: 'tableHeader',
          content: [makeParagraphNode(text)],
        })),
      };
      const bodyRowNodes: ProseMirrorJSONNode[] = bodyMatrix.map((row) => ({
        type: 'tableRow',
        content: padCells(row).map((text) => ({
          type: 'tableCell',
          content: [makeParagraphNode(text)],
        })),
      }));

      const tablePlain = [headerCells.join(' '), ...bodyMatrix.map((r) => r.join(' '))]
        .join(' ')
        .trim();

      blocks.push({
        type: 'table',
        content: { content: [headerRowNode, ...bodyRowNodes] },
        props: {},
        plainText: tablePlain,
      });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({
        type: 'horizontalRule',
        content: {},
        props: {},
        plainText: '',
      });
      i += 1;
      continue;
    }

    // Toggle block (<details><summary>...</summary>...</details>)
    if (trimmed === '<details>') {
      const summaryIdx = i + 1;
      const summaryLine = lines[summaryIdx]?.trim() ?? '';
      const summaryMatch = summaryLine.match(/^<summary>(.*)<\/summary>$/i);
      if (summaryMatch) {
        let closeIdx = summaryIdx + 1;
        while (closeIdx < lines.length && lines[closeIdx]?.trim() !== '</details>') {
          closeIdx += 1;
        }
        if (closeIdx < lines.length) {
          const title = (summaryMatch[1] ?? 'Toggle').trim() || 'Toggle';
          const innerMd = lines.slice(summaryIdx + 1, closeIdx).join('\n').trim();
          const innerBlocks = innerMd
            ? parseMarkdownToBlocks(innerMd).map((b) => ({
                ...b.content,
                type: b.type,
                ...(Object.keys(b.props).length > 0 ? { attrs: b.props } : {}),
              }))
            : [{ type: 'paragraph' }];
          blocks.push({
            type: 'toggleBlock',
            content: {
              content:
                innerBlocks.length > 0 ? innerBlocks : [{ type: 'paragraph' }],
            },
            props: { title },
            plainText: [title, ...innerBlocks.map((c) => extractPlainTextFromNode(c))]
              .filter(Boolean)
              .join(' '),
          });
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // TOC / Breadcrumb markers
    if (trimmed === '[[_TOC_]]' || trimmed === '<!-- kreotion:toc -->') {
      blocks.push({ type: 'tocBlock', content: {}, props: {}, plainText: '' });
      i += 1;
      continue;
    }
    if (trimmed === '<!-- kreotion:breadcrumb -->') {
      blocks.push({ type: 'breadcrumbBlock', content: {}, props: {}, plainText: '' });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      const level = Math.min((headingMatch[1] ?? '#').length, 3);
      const titleText = headingMatch[2] ?? '';
      const inline = parseInlineMarkdown(titleText);
      blocks.push({
        type: 'heading',
        content: inline.length > 0 ? { content: inline } : {},
        props: { level },
        plainText: titleText,
      });
      i += 1;
      continue;
    }

    // Obsidian image/file embed ![[filename]] or Markdown image ![alt](src)
    const obsidianEmbedMatch = trimmed.match(/^!\[\[([^\]]+)\]\]$/);
    if (obsidianEmbedMatch) {
      const target = (obsidianEmbedMatch[1] ?? '').split('|')[0]?.trim() ?? 'attachment';
      const fileName = target.split('/').pop() ?? target;
      blocks.push({
        type: 'mediaBlock',
        content: {},
        props: {
          mediaKind: inferAttachmentKindFromName(fileName),
          fileName,
          storagePath: target.startsWith('Attachments/') ? target : `Attachments/${target}`,
          caption: fileName,
        },
        plainText: target,
      });
      i += 1;
      continue;
    }

    const mdImageMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (mdImageMatch && isSafeMarkdownHref(mdImageMatch[2] ?? '')) {
      const alt = mdImageMatch[1] ?? '';
      const rawSrc = mdImageMatch[2] ?? '';
      const normalizedPath = rawSrc.replace(/^(?:\.\.\/)+/, '').replace(/^\.\//, '');
      const fileName = normalizedPath.split('/').pop() || alt || 'image';
      blocks.push({
        type: 'mediaBlock',
        content: {},
        props: {
          mediaKind: inferAttachmentKindFromName(fileName),
          fileName,
          storagePath: normalizedPath,
          caption: alt,
        },
        plainText: alt,
      });
      i += 1;
      continue;
    }

    const mdAttachmentLinkMatch = trimmed.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (
      mdAttachmentLinkMatch &&
      ATTACHMENT_EXT_REGEX.test(mdAttachmentLinkMatch[2] ?? '') &&
      !/^https?:\/\//i.test(mdAttachmentLinkMatch[2] ?? '') &&
      isSafeMarkdownHref(mdAttachmentLinkMatch[2] ?? '')
    ) {
      const label = mdAttachmentLinkMatch[1] ?? '';
      const rawSrc = mdAttachmentLinkMatch[2] ?? '';
      const normalizedPath = rawSrc.replace(/^(?:\.\.\/)+/, '').replace(/^\.\//, '');
      const fileName = normalizedPath.split('/').pop() || label || 'attachment';
      blocks.push({
        type: 'mediaBlock',
        content: {},
        props: {
          mediaKind: inferAttachmentKindFromName(fileName),
          fileName,
          storagePath: normalizedPath,
          caption: label,
        },
        plainText: label,
      });
      i += 1;
      continue;
    }

    // Callout or Blockquote (supports Obsidian > [!NOTE]+ foldable syntax)
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i]?.trim().startsWith('>') ?? false)) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const calloutHeader = quoteLines[0]?.match(/^\[!([a-zA-Z]+)\][+-]?\s*(.*)$/);
      if (calloutHeader) {
        const rawTone = (calloutHeader[1] ?? 'note').toLowerCase();
        const toneAliasMap: Record<string, string> = {
          info: 'info',
          abstract: 'info',
          summary: 'info',
          note: 'note',
          tip: 'tip',
          hint: 'tip',
          warning: 'warning',
          important: 'important',
          success: 'success',
          check: 'success',
          done: 'success',
          danger: 'danger',
          caution: 'danger',
          error: 'danger',
          neutral: 'neutral',
        };
        const tone = toneAliasMap[rawTone] ?? 'note';
        const toneEmojiMap: Record<string, string> = {
          info: 'ℹ️',
          note: '📝',
          tip: '💡',
          warning: '⚠️',
          important: '❗',
          success: '✅',
          danger: '🔥',
          neutral: '📌',
        };
        const remaining = [calloutHeader[2] ?? '', ...quoteLines.slice(1)].filter(
          (l) => l.length > 0,
        );
        const bodyContent = remaining.map((l) => makeParagraphNode(l));
        blocks.push({
          type: 'calloutBlock',
          content: {
            content: bodyContent.length > 0 ? bodyContent : [{ type: 'paragraph' }],
          },
          props: { tone, emoji: toneEmojiMap[tone] ?? '💡' },
          plainText: remaining.join(' '),
        });
      } else {
        const bodyContent = quoteLines.map((l) => makeParagraphNode(l));
        blocks.push({
          type: 'blockquote',
          content: {
            content: bodyContent.length > 0 ? bodyContent : [{ type: 'paragraph' }],
          },
          props: {},
          plainText: quoteLines.join(' '),
        });
      }
      continue;
    }

    // Nested or Flat Lists (TaskList / BulletList / OrderedList)
    const firstListEntry = classifyListLine(line);
    if (firstListEntry) {
      const entries: FlatListEntry[] = [firstListEntry];
      i += 1;
      while (i < lines.length) {
        const nextEntry = classifyListLine(lines[i] ?? '');
        if (!nextEntry) break;
        entries.push(nextEntry);
        i += 1;
      }
      const built = buildNestedListNode(entries);
      blocks.push({
        type: built.rootKind,
        content: { content: built.node.content ?? [] },
        props: {},
        plainText: built.plainText,
      });
      continue;
    }

    // Paragraph (coalesce consecutive non-special lines)
    const paraLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const next = lines[i] ?? '';
      const nextTrim = next.trim();
      if (
        !nextTrim ||
        nextTrim.startsWith('#') ||
        nextTrim.startsWith('```') ||
        nextTrim.startsWith('~~~') ||
        nextTrim === '$$' ||
        nextTrim === '<details>' ||
        nextTrim === '[[_TOC_]]' ||
        nextTrim === '<!-- kreotion:toc -->' ||
        nextTrim === '<!-- kreotion:breadcrumb -->' ||
        nextTrim.startsWith('>') ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(nextTrim) ||
        classifyListLine(next) !== null ||
        /^!\[/.test(nextTrim) ||
        /^!\[\[[^\]]+\]\]$/.test(nextTrim) ||
        (nextTrim.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1] ?? ''))
      ) {
        break;
      }
      paraLines.push(next);
      i += 1;
    }
    const text = paraLines.join('\n');
    const inline = parseInlineMarkdown(text);
    blocks.push({
      type: 'paragraph',
      content: inline.length > 0 ? { content: inline } : {},
      props: {},
      plainText: text,
    });
  }

  return blocks;
}

export function markdownToBlockRecords(
  markdownBody: string,
  meta: {
    workspaceId: string;
    pageId: string;
    createdAt: string;
    updatedAt: string;
    createUuid: () => string;
  },
): BlockRecord[] {
  const parsed = parseMarkdownToBlocks(markdownBody);
  const orderKeys = generateSequentialOrderKeys(parsed.length);
  return parsed.map((item, idx) => ({
    id: meta.createUuid(),
    workspaceId: meta.workspaceId,
    pageId: meta.pageId,
    parentBlockId: null,
    type: item.type,
    orderKey: orderKeys[idx] ?? `a${String(idx)}`,
    content: item.content,
    props: item.props,
    plainText: item.plainText,
    version: 1,
    isDeleted: false,
    createdBy: null,
    updatedBy: null,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
  }));
}
