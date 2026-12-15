import { describe, expect, it } from 'vitest';
import {
  blocksToProseMirrorDoc,
  blocksToSnapshots,
  computeBlockDiff,
  generateOrderKeyBetween,
  generateSequentialOrderKeys,
  isSafeLinkUrl,
  normalizeExternalLinkUrl,
  type BlockRecord,
} from './index.js';

describe('@kreotion/shared fractional indexing', () => {
  it('generates strictly monotonic sequential and midpoint keys', () => {
    const keys = generateSequentialOrderKeys(5);
    for (let i = 1; i < keys.length; i += 1) {
      const prev = keys[i - 1] ?? '';
      const curr = keys[i] ?? '';
      expect(prev < curr).toBe(true);
    }

    const mid = generateOrderKeyBetween(keys[1] ?? null, keys[2] ?? null);
    expect((keys[1] ?? '') < mid).toBe(true);
    expect(mid < (keys[2] ?? '')).toBe(true);

    const beforeFirst = generateOrderKeyBetween(null, keys[0] ?? null);
    expect(beforeFirst < (keys[0] ?? '')).toBe(true);

    // Repeated prepends and '0'-floor edge bounds preserve strict ordering
    let head = 'V';
    for (let i = 0; i < 25; i += 1) {
      const nextHead = generateOrderKeyBetween(null, head);
      expect(nextHead < head).toBe(true);
      head = nextHead;
    }

    const beforeZero = generateOrderKeyBetween(null, '0');
    expect(beforeZero < '0').toBe(true);
    const beforeStep = generateOrderKeyBetween(null, beforeZero);
    expect(beforeStep < beforeZero).toBe(true);

    const betweenAlphaZero = generateOrderKeyBetween('a', 'a0');
    expect('a' < betweenAlphaZero && betweenAlphaZero < 'a0').toBe(true);
  });
});

describe('@kreotion/shared block diff engine', () => {
  const baseBlock = (id: string, orderKey: string, text: string): BlockRecord => ({
    id,
    workspaceId: '11111111-1111-4111-8111-111111111111',
    pageId: '22222222-2222-4222-8222-222222222222',
    parentBlockId: null,
    type: 'paragraph',
    orderKey,
    content: { type: 'paragraph', content: [{ type: 'text', text }] },
    props: {},
    plainText: text,
    version: 1,
    isDeleted: false,
    createdBy: '33333333-3333-4333-8333-333333333333',
    updatedBy: '33333333-3333-4333-8333-333333333333',
    createdAt: '2026-12-08T00:00:00.000Z',
    updatedAt: '2026-12-08T00:00:00.000Z',
  });

  it('hydrates ProseMirror doc from blocks and detects minimal diffs on reorder & edit', () => {
    const b1 = baseBlock('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'V', 'First');
    const b2 = baseBlock('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'i', 'Second');
    const b3 = baseBlock('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3', 'o', 'Third');

    const doc = blocksToProseMirrorDoc([b3, b1, b2]);
    expect(doc.content?.length).toBe(3);
    expect(doc.content?.map((n) => n.attrs?.['blockId'])).toEqual([
      b1.id,
      b2.id,
      b3.id,
    ]);

    const prevSnaps = blocksToSnapshots([b1, b2, b3]);

    // Move b3 before b1 and edit b2 text, preserving all blockIds
    let counter = 0;
    const diff = computeBlockDiff(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: { blockId: b3.id },
            content: [{ type: 'text', text: 'Third' }],
          },
          {
            type: 'paragraph',
            attrs: { blockId: b1.id },
            content: [{ type: 'text', text: 'First' }],
          },
          {
            type: 'paragraph',
            attrs: { blockId: b2.id },
            content: [{ type: 'text', text: 'Second edited' }],
          },
        ],
      },
      prevSnaps,
      () => {
        counter += 1;
        return `99999999-9999-4999-8999-99999999999${String(counter)}`;
      },
    );

    expect(diff.hasChanges).toBe(true);
    expect(diff.deleteIds).toEqual([]);
    // b1 remained unchanged in content and orderKey relative to b2; b3 moved before b1; b2 edited
    const upsertedIds = diff.upserts.map((u) => u.id);
    expect(upsertedIds).toContain(b3.id);
    expect(upsertedIds).toContain(b2.id);
    expect(upsertedIds).not.toContain(b1.id);

    const [s0, s1, s2] = diff.nextSnapshots;
    expect(s0?.id).toBe(b3.id);
    expect(s1?.id).toBe(b1.id);
    expect(s2?.id).toBe(b2.id);
    expect((s0?.orderKey ?? '') < (s1?.orderKey ?? '')).toBe(true);
    expect((s1?.orderKey ?? '') < (s2?.orderKey ?? '')).toBe(true);
  });

  it('tracks deleted blocks and safe link URLs', () => {
    const b1 = baseBlock('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'V', 'Keep');
    const b2 = baseBlock('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2', 'i', 'Delete me');
    const prevSnaps = blocksToSnapshots([b1, b2]);

    const diff = computeBlockDiff(
      {
        type: 'doc',
        content: [
          {
            type: 'paragraph',
            attrs: { blockId: b1.id },
            content: [{ type: 'text', text: 'Keep' }],
          },
        ],
      },
      prevSnaps,
      () => '99999999-9999-4999-8999-999999999991',
    );

    expect(diff.deleteIds).toEqual([b2.id]);
    expect(diff.upserts).toEqual([]);

    expect(isSafeLinkUrl('https://kreotion.app')).toBe(true);
    expect(isSafeLinkUrl('mailto:team@kreotion.app')).toBe(true);
    expect(isSafeLinkUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeLinkUrl('data:text/html,<script>')).toBe(false);

    expect(normalizeExternalLinkUrl('https://openai.com')).toBe('https://openai.com');
    expect(normalizeExternalLinkUrl('openai.com/docs?a=1&b=2')).toBe(
      'https://openai.com/docs?a=1&b=2',
    );
    expect(normalizeExternalLinkUrl('mailto:dev@kreotion.app')).toBe(
      'mailto:dev@kreotion.app',
    );
    expect(normalizeExternalLinkUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeExternalLinkUrl('data:text/html,hi')).toBeNull();
    expect(normalizeExternalLinkUrl('not a url with spaces')).toBeNull();
  });
});
