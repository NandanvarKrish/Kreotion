import type { BlockRecord, BlockUpsertPayload } from '../schemas/editor.schema.js';
import {
  compareOrderKeys,
  generateOrderKeyBetween,
} from '../utils/fractional-index.js';

export interface ProseMirrorJSONNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: ProseMirrorJSONNode[];
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
  text?: string;
}

export interface ProseMirrorJSONDoc {
  type: 'doc';
  content?: ProseMirrorJSONNode[];
}

export interface PersistedBlockSnapshot {
  id: string;
  orderKey: string;
  type: string;
  content: Record<string, unknown>;
  props: Record<string, unknown>;
  plainText: string;
}

export interface BlockDiffResult {
  upserts: BlockUpsertPayload[];
  deleteIds: string[];
  nextSnapshots: PersistedBlockSnapshot[];
  hasChanges: boolean;
}

export function extractPlainTextFromNode(node: ProseMirrorJSONNode): string {
  const parts: string[] = [];

  if (typeof node.text === 'string') {
    parts.push(node.text);
  }

  if (node.type === 'mention' && node.attrs) {
    const label = node.attrs['label'];
    if (typeof label === 'string') {
      parts.push(`@${label}`);
    }
  }

  if (node.type === 'equationBlock' && node.attrs) {
    const latex = node.attrs['latex'];
    if (typeof latex === 'string') {
      parts.push(latex);
    }
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      const childText = extractPlainTextFromNode(child);
      if (childText) parts.push(childText);
    }
  }

  return parts.join(node.type === 'paragraph' || node.type === 'heading' ? '' : ' ').trim();
}

export function normalizeNodeAttrsWithoutIdentity(
  attrs: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!attrs) return {};
  const clone: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(attrs)) {
    if (key === 'blockId' || key === 'orderKey') continue;
    if (val !== undefined) {
      clone[key] = val;
    }
  }
  return clone;
}

export function blocksToProseMirrorDoc(blocks: BlockRecord[]): ProseMirrorJSONDoc {
  const activeBlocks = blocks
    .filter((b) => !b.isDeleted)
    .sort((a, b) => compareOrderKeys(a.orderKey, b.orderKey));

  if (activeBlocks.length === 0) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
  }

  const nodes: ProseMirrorJSONNode[] = activeBlocks.map((block) => {
    const rawContent =
      typeof block.content === 'object' && !Array.isArray(block.content)
        ? (block.content as unknown as ProseMirrorJSONNode)
        : ({} as ProseMirrorJSONNode);
    const safeProps =
      typeof block.props === 'object' && !Array.isArray(block.props)
        ? block.props
        : {};
    return {
      ...rawContent,
      type: block.type,
      attrs: {
        ...safeProps,
        blockId: block.id,
        orderKey: block.orderKey,
      },
    };
  });

  return {
    type: 'doc',
    content: nodes,
  };
}

export function blocksToSnapshots(blocks: BlockRecord[]): PersistedBlockSnapshot[] {
  return blocks
    .filter((b) => !b.isDeleted)
    .sort((a, b) => compareOrderKeys(a.orderKey, b.orderKey))
    .map((b) => ({
      id: b.id,
      orderKey: b.orderKey,
      type: b.type,
      content: b.content,
      props: b.props,
      plainText: b.plainText,
    }));
}

function stableJsonEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Computes incremental block inserts, updates, fractional reorders, and deletes
 * from the current ProseMirror document relative to the last persisted snapshot.
 * Preserves stable `blockId`s and avoids rewriting sibling order keys unnecessarily.
 */
export function computeBlockDiff(
  doc: ProseMirrorJSONDoc,
  previousSnapshots: PersistedBlockSnapshot[],
  createUuid: () => string,
): BlockDiffResult {
  const nodes = doc.content ?? [];
  const prevMap = new Map(previousSnapshots.map((snap) => [snap.id, snap]));
  const prevOrderById = new Map(
    previousSnapshots.map((snap, index) => [snap.id, index]),
  );

  const seenIds = new Set<string>();
  const resolvedNodes: Array<{
    id: string;
    node: ProseMirrorJSONNode;
    prev: PersistedBlockSnapshot | undefined;
    orderKey: string;
  }> = [];

  for (const node of nodes) {
    const rawId = node.attrs?.['blockId'];
    const candidateId =
      typeof rawId === 'string' && rawId.length > 0 && !seenIds.has(rawId)
        ? rawId
        : createUuid();
    seenIds.add(candidateId);
    const prev = prevMap.get(candidateId);
    resolvedNodes.push({
      id: candidateId,
      node,
      prev,
      orderKey: prev?.orderKey ?? '',
    });
  }

  // Find largest in-order anchor chain (LIS) so moved/inserted blocks adapt around stationary siblings
  const anchoredNodes = resolvedNodes
    .map((item, nodeIdx) => ({
      item,
      nodeIdx,
      prevIdx: prevOrderById.get(item.id),
    }))
    .filter(
      (entry): entry is { item: (typeof resolvedNodes)[number]; nodeIdx: number; prevIdx: number } =>
        entry.prevIdx !== undefined && entry.item.orderKey.length > 0,
    );

  const dpLen = new Array<number>(anchoredNodes.length).fill(1);
  const dpPrev = new Array<number>(anchoredNodes.length).fill(-1);
  let bestEnd = -1;
  let bestLen = 0;

  for (let i = 0; i < anchoredNodes.length; i += 1) {
    const cur = anchoredNodes[i];
    if (!cur) continue;
    for (let j = 0; j < i; j += 1) {
      const earlier = anchoredNodes[j];
      if (!earlier) continue;
      if (
        earlier.prevIdx < cur.prevIdx &&
        earlier.item.orderKey < cur.item.orderKey &&
        (dpLen[j] ?? 0) + 1 > (dpLen[i] ?? 1)
      ) {
        dpLen[i] = (dpLen[j] ?? 0) + 1;
        dpPrev[i] = j;
      }
    }
    if ((dpLen[i] ?? 1) > bestLen) {
      bestLen = dpLen[i] ?? 1;
      bestEnd = i;
    }
  }

  const keepIds = new Set<string>();
  let cursor = bestEnd;
  while (cursor !== -1) {
    const node = anchoredNodes[cursor];
    if (node) keepIds.add(node.item.id);
    cursor = dpPrev[cursor] ?? -1;
  }

  // Assign/repair fractional order keys only for new blocks or blocks outside the stationary chain
  for (let i = 0; i < resolvedNodes.length; i += 1) {
    const current = resolvedNodes[i];
    if (!current || keepIds.has(current.id)) continue;

    const prevAssignedKey = i > 0 ? (resolvedNodes[i - 1]?.orderKey ?? null) : null;
    let nextAnchorKey: string | null = null;
    for (let j = i + 1; j < resolvedNodes.length; j += 1) {
      const ahead = resolvedNodes[j];
      if (ahead && keepIds.has(ahead.id)) {
        nextAnchorKey = ahead.orderKey;
        break;
      }
    }

    current.orderKey = generateOrderKeyBetween(prevAssignedKey, nextAnchorKey);
  }

  const upserts: BlockUpsertPayload[] = [];
  const nextSnapshots: PersistedBlockSnapshot[] = [];

  for (const item of resolvedNodes) {
    const props = normalizeNodeAttrsWithoutIdentity(item.node.attrs);
    const contentObj: Record<string, unknown> = {
      type: item.node.type,
      ...(item.node.content ? { content: item.node.content } : {}),
    };
    const plainText = extractPlainTextFromNode(item.node);

    const nextSnap: PersistedBlockSnapshot = {
      id: item.id,
      orderKey: item.orderKey,
      type: item.node.type,
      content: contentObj,
      props,
      plainText,
    };
    nextSnapshots.push(nextSnap);

    const prev = item.prev;
    const isChanged =
      !prev ||
      prev.orderKey !== nextSnap.orderKey ||
      prev.type !== nextSnap.type ||
      prev.plainText !== nextSnap.plainText ||
      !stableJsonEqual(prev.content, nextSnap.content) ||
      !stableJsonEqual(prev.props, nextSnap.props);

    if (isChanged) {
      upserts.push({
        id: nextSnap.id,
        parentBlockId: null,
        type: nextSnap.type,
        orderKey: nextSnap.orderKey,
        content: nextSnap.content,
        props: nextSnap.props,
        plainText: nextSnap.plainText,
      });
    }
  }

  const deleteIds: string[] = [];
  for (const prev of previousSnapshots) {
    if (!seenIds.has(prev.id)) {
      deleteIds.push(prev.id);
    }
  }

  return {
    upserts,
    deleteIds,
    nextSnapshots,
    hasChanges: upserts.length > 0 || deleteIds.length > 0,
  };
}
