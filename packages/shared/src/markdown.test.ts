import { describe, expect, it } from 'vitest';
import {
  blocksToMarkdownBody,
  extractMarkdownReferences,
  markdownToBlockRecords,
  parseYamlFrontmatter,
  stringifyYamlFrontmatter,
} from './index.js';

describe('YAML Frontmatter & Markdown Codec', () => {
  it('round-trips YAML frontmatter metadata cleanly and recovers from malformed delimiters', () => {
    const raw = stringifyYamlFrontmatter(
      {
        id: '11111111-1111-4111-8111-111111111111',
        title: 'Engineering: Architecture & Roadmap',
        isFavorite: true,
        tags: ['local-first', 'sqlite'],
        parentId: null,
      },
      '# Heading\n\nBody text.\n',
    );

    const parsed = parseYamlFrontmatter(raw);
    expect(parsed.hasFrontmatter).toBe(true);
    expect(parsed.error).toBeUndefined();
    expect(parsed.data['title']).toBe('Engineering: Architecture & Roadmap');
    expect(parsed.data['isFavorite']).toBe(true);
    expect(parsed.data['tags']).toEqual(['local-first', 'sqlite']);
    expect(parsed.data['parentId']).toBeNull();
    expect(parsed.body).toBe('# Heading\n\nBody text.\n');

    const corrupted = parseYamlFrontmatter('---\ntitle: Unterminated\nBody');
    expect(corrupted.hasFrontmatter).toBe(false);
    expect(corrupted.error).toBeDefined();
    expect(corrupted.body).toContain('Unterminated');
  });

  it('serializes and parses headings, lists, code, callouts, and Obsidian links', () => {
    const md = [
      '# Architecture Notes',
      '',
      'Read [[Design Spec]] with **bold** and `inline`.',
      '',
      '- [x] Initialize SQLite index',
      '- [ ] Export workspace',
      '',
      '> [!NOTE]',
      '> Local-first vault storage.',
      '',
      '```ts',
      'const x = 1;',
      '```',
    ].join('\n');

    let seq = 0;
    const records = markdownToBlockRecords(md, {
      workspaceId: '11111111-1111-4111-8111-111111111111',
      pageId: '22222222-2222-4222-8222-222222222222',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      createUuid: () => `00000000-0000-4000-8000-00000000000${String(++seq)}`,
    });

    expect(records.map((r) => r.type)).toEqual([
      'heading',
      'paragraph',
      'taskList',
      'calloutBlock',
      'codeBlock',
    ]);

    const roundTripped = blocksToMarkdownBody(records);
    expect(roundTripped).toContain('# Architecture Notes');
    expect(roundTripped).toContain('- [x] Initialize SQLite index');
    expect(roundTripped).toContain('> [!NOTE]');
    expect(roundTripped).toContain('```ts\nconst x = 1;\n```');
  });

  it('extracts Obsidian wikilinks, embeds, relative markdown/attachment links, and tags outside code blocks', () => {
    const md = [
      '# Vault Index',
      '',
      'Link to [[Architecture Spec|Arch]] and [[Roadmap#Q1]].',
      'Relative note [Guide](./guides/getting-started.md) and remote [Site](https://example.com).',
      'Embedded image ![[diagrams/system.png]] and [PDF Spec](../assets/spec.pdf).',
      'Tagged under #engineering and #project/kreotion.',
      '',
      '```md',
      '[[IgnoredInCode]] ![[ignored.png]] #ignored',
      '```',
    ].join('\n');

    const refs = extractMarkdownReferences(md);
    expect(refs.hasObsidianSyntax).toBe(true);
    expect(refs.pageLinkRefs).toEqual([
      'Architecture Spec',
      'Roadmap',
      './guides/getting-started.md',
    ]);
    expect(refs.attachmentRefs).toEqual(['diagrams/system.png', '../assets/spec.pdf']);
    expect(refs.tags).toEqual(['engineering', 'project/kreotion']);
  });

  it('parses GFM pipe tables, nested lists, highlights, wikilink aliases, and resolves internal page hrefs', () => {
    const md = [
      '| Feature | Status |',
      '| --- | --- |',
      '| Markdown Import | **Ready** |',
      '| Backlinks | ==Active== |',
      '',
      '- Parent item',
      '  - Nested bullet',
      '    - [x] Deep checked task',
      '',
      'See [[Roadmap|Q4 Plan]].',
      '',
      '![Diagram](./assets/arch.png)',
    ].join('\n');

    let seq = 0;
    const records = markdownToBlockRecords(md, {
      workspaceId: '11111111-1111-4111-8111-111111111111',
      pageId: '22222222-2222-4222-8222-222222222222',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      createUuid: () => `00000000-0000-4000-8000-0000000001${String(++seq).padStart(2, '0')}`,
    });

    expect(records.map((r) => r.type)).toEqual([
      'table',
      'bulletList',
      'paragraph',
      'mediaBlock',
    ]);

    const tableRows = records[0]?.content['content'] as unknown[] | undefined;
    expect(tableRows?.length).toBe(3);

    // Replace kreotion://note/Roadmap link href with a resolved UUID to verify resolveInternalPageHref
    const paraContent = records[2]?.content['content'] as Array<{
      type: string;
      text?: string;
      marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
    }>;
    const roadmapNode = paraContent.find((n) => n.text === 'Q4 Plan');
    expect(roadmapNode?.marks?.[0]?.attrs?.['href']).toBe('kreotion://note/Roadmap');
    if (roadmapNode?.marks?.[0]?.attrs) {
      roadmapNode.marks[0].attrs['href'] =
        'kreotion://page/33333333-3333-4333-8333-333333333333';
    }

    const roundTripped = blocksToMarkdownBody(records, {
      resolveInternalPageHref: (id) =>
        id === '33333333-3333-4333-8333-333333333333' ? './Roadmap.md' : null,
    });
    expect(roundTripped).toContain('| Feature | Status |');
    expect(roundTripped).toContain('==Active==');
    expect(roundTripped).toContain('  - Nested bullet');
    expect(roundTripped).toContain('    - [x] Deep checked task');
    expect(roundTripped).toContain('[Q4 Plan](./Roadmap.md)');
    expect(roundTripped).toContain('![Diagram](assets/arch.png)');
  });

  it('preserves multiline indented code blocks, custom/unsupported languages, tilde fences, and Obsidian callout types', () => {
    const md = [
      '```python',
      'def hello():',
      '    print("Hello from Kreotion!")',
      '```',
      '',
      '```zig',
      'const std = @import("std");',
      '```',
      '',
      '~~~~markdown',
      '```js',
      'console.log("nested");',
      '```',
      '~~~~',
      '',
      '> [!TIP]',
      '> Use Tab to indent inside code blocks.',
      '',
      '> [!IMPORTANT]',
      '> Preserve YAML frontmatter.',
    ].join('\n');

    let seq = 0;
    const records = markdownToBlockRecords(md, {
      workspaceId: '11111111-1111-4111-8111-111111111111',
      pageId: '22222222-2222-4222-8222-222222222222',
      createdAt: '2026-12-12T00:00:00.000Z',
      updatedAt: '2026-12-12T00:00:00.000Z',
      createUuid: () => `00000000-0000-4000-8000-0000000002${String(++seq).padStart(2, '0')}`,
    });

    expect(records.map((r) => r.type)).toEqual([
      'codeBlock',
      'codeBlock',
      'codeBlock',
      'calloutBlock',
      'calloutBlock',
    ]);
    expect(records[0]?.props['language']).toBe('python');
    expect(records[0]?.plainText).toBe('def hello():\n    print("Hello from Kreotion!")');
    expect(records[1]?.props['language']).toBe('zig');
    expect(records[2]?.props['language']).toBe('markdown');
    expect(records[2]?.plainText).toContain('```js');
    expect(records[3]?.props['tone']).toBe('tip');
    expect(records[4]?.props['tone']).toBe('important');

    const serialized = blocksToMarkdownBody(records);
    expect(serialized).toContain('```python\ndef hello():\n    print("Hello from Kreotion!")\n```');
    expect(serialized).toContain('```zig\nconst std = @import("std");\n```');
    expect(serialized).toContain('~~~~markdown\n```js');
    expect(serialized).toContain('> [!TIP]');
    expect(serialized).toContain('> [!IMPORTANT]');
  });
});
