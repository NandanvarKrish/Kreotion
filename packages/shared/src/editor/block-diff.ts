import type { BlockRecord, BlockUpsertPayload } from '../schemas/editor.schema.js';
import { generateOrderKeyBetween } from '../utils/fractional-index.js';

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
    .sort((a, b) => a.orderKey.localeCompare(b.orderKey));

  if (activeBlocks.length === 0) {
    return {
      type: 'doc',
      content: [{ type: 'paragraph' }],
    };
  }

  const nodes: ProseMirrorJSONNode[] = activeBlocks.map((block) => {
    const rawContent = block.content as unknown as ProseMirrorJSONNode;
    return {
      ...rawContent,
      type: block.type,
      attrs: {
        ...block.props,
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
    .sort((a, b) => a.orderKey.localeCompare(b.orderKey))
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

  // Assign/repair fractional order keys only when new or moved out of relative order
  for (let i = 0; i < resolvedNodes.length; i += 1) {
    const current = resolvedNodes[i];
    if (!current) continue;

    const prevAssignedKey = i > 0 ? (resolvedNodes[i - 1]?.orderKey ?? null) : null;

    // Look ahead to the next node that already has a valid monotonically increasing key
    let nextExistingKey: string | null = null;
    for (let j = i + 1; j < resolvedNodes.length; j += 1) {
      const ahead = resolvedNodes[j];
      if (!ahead || !ahead.orderKey) continue;
      if (prevAssignedKey === null || ahead.orderKey > prevAssignedKey) {
        // Also ensure ahead wasn't moved earlier than its original neighbor if current is old
        const aheadPrevIdx = prevOrderById.get(ahead.id);
        const curPrevIdx = prevOrderById.get(current.id);
        if (
          curPrevIdx !== undefined &&
          aheadPrevIdx !== undefined &&
          curPrevIdx > aheadPrevIdx
        ) {
          continue;
        }
        nextExistingKey = ahead.orderKey;
        break;
      }
    }

    const existingValid =
      current.orderKey.length > 0 &&
      (prevAssignedKey === null || current.orderKey > prevAssignedKey) &&
      (nextExistingKey === null || current.orderKey < nextExistingKey);

    if (!existingValid) {
      current.orderKey = generateOrderKeyBetween(prevAssignedKey, nextExistingKey);
    }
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
