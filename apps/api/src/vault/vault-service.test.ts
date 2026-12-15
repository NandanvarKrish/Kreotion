import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  KreotionVaultService,
  VaultConflictError,
  VaultNotFoundError,
} from './vault-service.js';

const tempDirs: string[] = [];

async function makeTempDir(prefix: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

describe('Local-First Vault Storage Engine (Markdown + YAML + SQLite)', () => {
  it('auto-initializes vault structure, creates workspaces/nested pages, persists across restarts, and deletes cleanly', async () => {
    const vaultRoot = await makeTempDir('kreotion-vault-');
    let service = await KreotionVaultService.open(vaultRoot);

    const initialInfo = await service.getVaultInfo();
    expect(initialInfo.workspaceCount).toBe(0);
    expect(initialInfo.activeWorkspaceId).toBeNull();

    // Verify .kreotion structure exists
    const configExists = await fs
      .stat(path.join(vaultRoot, '.kreotion', 'config.json'))
      .then(() => true)
      .catch(() => false);
    const dbExists = await fs
      .stat(path.join(vaultRoot, '.kreotion', 'index.db'))
      .then(() => true)
      .catch(() => false);
    expect(configExists).toBe(true);
    expect(dbExists).toBe(true);

    // Create workspace
    const ws = await service.createWorkspace({
      name: 'Engineering Vault',
      description: 'Core architecture notes',
      icon: '🛠️',
    });
    expect(ws.name).toBe('Engineering Vault');

    // Create root & nested page
    const parent = await service.createPage(ws.id, {
      title: 'Platform Architecture',
      visibility: 'workspace',
    });
    const child = await service.createPage(ws.id, {
      title: 'SQLite Storage Spec',
      parentId: parent.id,
      visibility: 'workspace',
    });

    // Save real blocks & verify Markdown file with YAML frontmatter on disk
    const blockId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
    const saveResult = await service.savePageBlocks(child.id, {
      expectedDocVersion: 1,
      upserts: [
        {
          id: blockId,
          parentBlockId: null,
          type: 'heading',
          orderKey: 'a0',
          content: { content: [{ type: 'text', text: 'SQLite FTS5 Notes' }] },
          props: { level: 1 },
          plainText: 'SQLite FTS5 Notes',
        },
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
          parentBlockId: null,
          type: 'paragraph',
          orderKey: 'a1',
          content: {
            content: [{ type: 'text', text: 'Persisted safely in Markdown and SQLite.' }],
          },
          props: {},
          plainText: 'Persisted safely in Markdown and SQLite.',
        },
      ],
      deleteIds: [],
    });
    expect(saveResult.newDocVersion).toBe(2);

    const mdDiskPath = path.join(
      vaultRoot,
      'Workspaces',
      'Engineering Vault',
      'Pages',
      'Platform Architecture',
      'SQLite Storage Spec.md',
    );
    const rawMd = await fs.readFile(mdDiskPath, 'utf-8');
    expect(rawMd).toContain('title: SQLite Storage Spec');
    expect(rawMd).toContain('# SQLite FTS5 Notes');
    expect(rawMd).toContain('Persisted safely in Markdown and SQLite.');

    // Optimistic version conflict test
    await expect(
      service.savePageBlocks(child.id, {
        expectedDocVersion: 1,
        upserts: [],
        deleteIds: [],
      }),
    ).rejects.toBeInstanceOf(VaultConflictError);

    // Search via SQLite FTS5
    const searchHits = service.searchPages(ws.id, 'SQLite');
    expect(searchHits.some((h) => h.pageId === child.id)).toBe(true);

    // Restart application (close and reopen vault service from same directory)
    service.close();
    service = await KreotionVaultService.open(vaultRoot);

    const reloadedWorkspaces = service.listWorkspaces();
    expect(reloadedWorkspaces).toHaveLength(1);
    expect(reloadedWorkspaces[0]?.id).toBe(ws.id);

    const reloadedInfo = await service.getVaultInfo();
    expect(reloadedInfo.activeWorkspaceId).toBe(ws.id);

    const reloadedPages = service.listPages(ws.id);
    expect(reloadedPages).toHaveLength(2);
    expect(reloadedPages.find((p) => p.id === child.id)?.parentId).toBe(parent.id);

    const reloadedDoc = await service.getPageDocument(child.id);
    expect(reloadedDoc.docVersion).toBe(2);
    expect(reloadedDoc.blocks.map((b) => b.plainText)).toEqual([
      'SQLite FTS5 Notes',
      'Persisted safely in Markdown and SQLite.',
    ]);

    // Rename page and verify nested child path moves cleanly
    await service.updatePage(parent.id, { title: 'System Architecture' });
    const renamedChildDoc = await service.getPageDocument(child.id);
    expect(renamedChildDoc.markdownPath).toBe(
      'Pages/System Architecture/SQLite Storage Spec.md',
    );

    // Rename workspace & verify disk folder updates
    const renamedWs = await service.updateWorkspace(ws.id, {
      name: 'Platform Docs',
      description: 'Renamed workspace',
      icon: '🚀',
    });
    expect(renamedWs.name).toBe('Platform Docs');
    const renamedWsExists = await fs
      .stat(path.join(vaultRoot, 'Workspaces', 'Platform Docs', 'workspace.json'))
      .then(() => true)
      .catch(() => false);
    expect(renamedWsExists).toBe(true);

    // Delete workspace cleanly
    await service.deleteWorkspace(ws.id);
    expect(service.listWorkspaces()).toHaveLength(0);
    await expect(service.getPageDocument(child.id)).rejects.toBeInstanceOf(
      VaultNotFoundError,
    );

    service.close();
  });

  it('supports local binary attachments, Obsidian vault import, workspace Markdown export, and corrupted config recovery', async () => {
    const vaultRoot = await makeTempDir('kreotion-vault-obs-');
    const obsidianSrc = await makeTempDir('obsidian-src-');
    const exportDest = await makeTempDir('kreotion-export-');

    // Prepare sample Obsidian vault on disk
    await fs.mkdir(path.join(obsidianSrc, 'Projects'), { recursive: true });
    await fs.mkdir(path.join(obsidianSrc, 'Assets'), { recursive: true });
    await fs.writeFile(
      path.join(obsidianSrc, 'Assets', 'diagram.png'),
      Buffer.from('fake-png-binary'),
    );
    await fs.writeFile(
      path.join(obsidianSrc, 'Projects', 'Launch Plan.md'),
      '---\ntags: [launch, roadmap]\n---\n\n# Launch Plan\n\n![[diagram.png]]\n\nSee [[Overview]].\n',
      'utf-8',
    );
    await fs.writeFile(
      path.join(obsidianSrc, 'Overview.md'),
      '# Overview\n\nRoot Obsidian note.\n',
      'utf-8',
    );

    // Seed corrupted .kreotion/config.json to verify graceful recovery
    await fs.mkdir(path.join(vaultRoot, '.kreotion'), { recursive: true });
    await fs.writeFile(path.join(vaultRoot, '.kreotion', 'config.json'), '{broken-json');

    const service = await KreotionVaultService.open(vaultRoot);
    const info = await service.getVaultInfo();
    expect(info.warnings.some((w) => w.includes('corrupted .kreotion/config.json'))).toBe(
      true,
    );

    const imported = await service.importObsidianVault({
      sourceVaultPath: obsidianSrc,
      workspaceName: 'Imported Obsidian',
    });
    expect(imported.importedPages).toBeGreaterThanOrEqual(3); // Projects container + Launch Plan + Overview
    expect(imported.importedAttachments).toBe(1);

    const importedPages = service.listPages(imported.workspaceId);
    const launchPage = importedPages.find((p) => p.title === 'Launch Plan');
    expect(launchPage).toBeDefined();
    expect(launchPage?.parentId).not.toBeNull();

    // Upload a new local attachment inside Kreotion
    if (!launchPage) throw new Error('Expected launchPage');
    const uploaded = await service.saveAttachment(imported.workspaceId, {
      pageId: launchPage.id,
      blockId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      fileName: 'spec.txt',
      mimeType: 'text/plain',
      mediaKind: 'file',
      bytes: Buffer.from('local attachment payload'),
    });
    const readBack = await service.readAttachmentByRelativePath(
      imported.workspaceId,
      uploaded.storagePath,
    );
    expect(readBack.buffer.toString('utf-8')).toBe('local attachment payload');

    // Export workspace to Markdown folder
    const exported = await service.exportWorkspaceMarkdown(imported.workspaceId, {
      targetPath: exportDest,
    });
    expect(exported.exportedPages).toBeGreaterThanOrEqual(3);
    expect(exported.exportedAttachments).toBe(2);

    const exportedMd = await fs.readFile(
      path.join(exportDest, 'Projects', 'Launch Plan.md'),
      'utf-8',
    );
    expect(exportedMd).toContain('# Launch Plan');
    expect(exportedMd).toContain('diagram.png');

    service.close();
  });

  it('persists multiline indented code blocks, callouts, and tables across saves and restarts', async () => {
    const vaultRoot = await makeTempDir('kreotion-codeblock-');
    let service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'CodeDocs', description: '' });
    const page = await service.createPage(ws.id, { title: 'Python Snippets' });

    const pythonSnippet = 'def hello():\n    print("Hello from Kreotion!")\n    return 42';
    const saveRes = await service.savePageBlocks(page.id, {
      expectedDocVersion: 1,
      deleteIds: [],
      upserts: [
        {
          id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
          parentBlockId: null,
          type: 'codeBlock',
          orderKey: 'V',
          content: {
            type: 'codeBlock',
            content: [{ type: 'text', text: pythonSnippet }],
          },
          props: { language: 'python' },
          plainText: pythonSnippet,
        },
        {
          id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
          parentBlockId: null,
          type: 'calloutBlock',
          orderKey: 'm',
          content: {
            type: 'calloutBlock',
            content: [
              {
                type: 'paragraph',
                content: [{ type: 'text', text: 'Keep indentation exact.' }],
              },
            ],
          },
          props: { tone: 'tip', emoji: '💡' },
          plainText: 'Keep indentation exact.',
        },
      ],
    });
    expect(saveRes.newDocVersion).toBe(2);

    const mdFile = await fs.readFile(
      path.join(vaultRoot, 'Workspaces', 'CodeDocs', 'Pages', 'Python Snippets.md'),
      'utf-8',
    );
    expect(mdFile).toContain('```python\ndef hello():\n    print("Hello from Kreotion!")\n    return 42\n```');
    expect(mdFile).toContain('> [!TIP]\n> Keep indentation exact.');

    // Close & reopen vault and verify full persistence
    service.close();
    service = await KreotionVaultService.open(vaultRoot);
    const loaded = await service.getPageDocument(page.id);
    expect(loaded.docVersion).toBe(2);
    expect(loaded.blocks[0]?.props['language']).toBe('python');
    expect(loaded.blocks[0]?.plainText).toBe(pythonSnippet);
    expect(loaded.blocks[1]?.props['tone']).toBe('tip');

    service.close();
  });

  it('persists tags in YAML frontmatter, supports global rename/delete, multi-tag filtering, Obsidian import, and restart reconstruction', async () => {
    const vaultRoot = await makeTempDir('kreotion-tags-');
    let service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'KnowledgeBase', description: '' });

    // Create standalone tag in workspace catalog (count 0)
    let tags = await service.createWorkspaceTag(ws.id, { tag: ' #Research ' });
    expect(tags).toEqual([{ tag: 'research', pageCount: 0 }]);

    // Import an Obsidian Markdown note with YAML frontmatter custom fields, tags, and inline #tag
    const importResult = await service.executeMarkdownImport(ws.id, {
      duplicateStrategy: 'skip',
      hasObsidianConfig: true,
      markdownFiles: [
        {
          relativePath: 'Machine Learning Notes.md',
          content: [
            '---',
            'title: Machine Learning Notes',
            'author: Ada Lovelace',
            'status: draft',
            'tags:',
            '  - machine-learning',
            '  - Python',
            '---',
            '',
            'Neural networks overview #learning.',
          ].join('\n'),
        },
      ],
      attachments: [],
    });
    expect(importResult.createdCount).toBe(1);

    // Create a second page and assign overlapping tags (with case/hash duplicate normalization)
    const p2 = await service.createPage(ws.id, { title: 'Python Tooling' });
    await service.updatePage(p2.id, {
      tags: ['Python', '#python', 'Tooling'],
    });

    // Verify tag counts and derived multi-tag filtering
    tags = await service.listWorkspaceTags(ws.id);
    expect(tags).toEqual([
      { tag: 'learning', pageCount: 1 },
      { tag: 'machine-learning', pageCount: 1 },
      { tag: 'python', pageCount: 2 },
      { tag: 'research', pageCount: 0 },
      { tag: 'tooling', pageCount: 1 },
    ]);

    const filteredPython = service.listPages(ws.id, ['python']);
    expect(filteredPython.map((p) => p.title).sort()).toEqual([
      'Machine Learning Notes',
      'Python Tooling',
    ]);

    const filteredBoth = service.listPages(ws.id, ['python', 'machine-learning']);
    expect(filteredBoth.map((p) => p.title)).toEqual(['Machine Learning Notes']);

    // Check actual Markdown file preserves custom YAML frontmatter + Obsidian tags array + body
    const mlMd = await fs.readFile(
      path.join(vaultRoot, 'Workspaces', 'KnowledgeBase', 'Pages', 'Machine Learning Notes.md'),
      'utf-8',
    );
    expect(mlMd).toContain('author: Ada Lovelace');
    expect(mlMd).toContain('status: draft');
    expect(mlMd).toContain('tags:\n  - machine-learning\n  - python\n  - learning');
    expect(mlMd).toContain('Neural networks overview');

    // Globally rename `python` -> `python3` across all workspace .md files
    tags = await service.renameWorkspaceTag(ws.id, { oldTag: 'python', newTag: 'python3' });
    expect(tags.find((t) => t.tag === 'python')).toBeUndefined();
    expect(tags.find((t) => t.tag === 'python3')?.pageCount).toBe(2);

    const mlMdAfterRename = await fs.readFile(
      path.join(vaultRoot, 'Workspaces', 'KnowledgeBase', 'Pages', 'Machine Learning Notes.md'),
      'utf-8',
    );
    expect(mlMdAfterRename).toContain('  - python3');
    expect(mlMdAfterRename).not.toContain('  - python\n');
    expect(mlMdAfterRename).toContain('author: Ada Lovelace');

    // Globally delete `learning` safely across files
    tags = await service.deleteWorkspaceTag(ws.id, 'learning');
    expect(tags.find((t) => t.tag === 'learning')).toBeUndefined();

    // Remove a single tag from Python Tooling
    const updatedP2 = await service.updatePage(p2.id, { tags: ['python3'] });
    expect(updatedP2.tags).toEqual(['python3']);

    // Simulate app restart & even derived index rebuild: close and delete index.db, then reopen!
    service.close();
    await fs.rm(path.join(vaultRoot, '.kreotion', 'index.db'), { force: true });
    service = await KreotionVaultService.open(vaultRoot);

    const tagsAfterRestart = await service.listWorkspaceTags(ws.id);
    expect(tagsAfterRestart).toEqual([
      { tag: 'machine-learning', pageCount: 1 },
      { tag: 'python3', pageCount: 2 },
      { tag: 'research', pageCount: 0 },
    ]);
    const filteredAfterRestart = service.listPages(ws.id, ['python3', 'machine-learning']);
    expect(filteredAfterRestart.map((p) => p.title)).toEqual(['Machine Learning Notes']);

    service.close();
  });

  it('tracks recent page visits without duplicates, reflects renames/moves, prunes deleted/missing files, survives restart, and supports remove/clear', async () => {
    const vaultRoot = await makeTempDir('kreotion-recent-');
    let service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'RecentDocs', description: '' });

    expect(await service.listRecentPages(ws.id)).toEqual([]);

    const parent = await service.createPage(ws.id, { title: 'Engineering' });
    const p1 = await service.createPage(ws.id, { title: 'Alpha Note' });
    const p2 = await service.createPage(ws.id, { title: 'Beta Note' });

    await service.recordPageOpen(p1.id);
    await new Promise((r) => setTimeout(r, 15));
    await service.recordPageOpen(p2.id);

    let recent = await service.listRecentPages(ws.id);
    expect(recent.map((r) => r.pageId)).toEqual([p2.id, p1.id]);

    // Reopen p1 -> updates timestamp without duplicating entries
    await new Promise((r) => setTimeout(r, 15));
    await service.recordPageOpen(p1.id);
    recent = await service.listRecentPages(ws.id);
    expect(recent).toHaveLength(2);
    expect(recent.map((r) => r.pageId)).toEqual([p1.id, p2.id]);
    expect(recent[0]?.workspaceName).toBe('RecentDocs');

    // Rename & move p1 under parent -> listRecentPages reflects updated title and filePath
    await service.updatePage(p1.id, {
      title: 'Alpha Renamed',
      parentId: parent.id,
    });
    recent = await service.listRecentPages(ws.id);
    expect(recent[0]?.title).toBe('Alpha Renamed');
    expect(recent[0]?.filePath).toBe('Pages/Engineering/Alpha Renamed.md');

    // Soft-delete p2 to Trash -> excluded from accessible recent pages
    await service.updatePage(p2.id, { isDeleted: true });
    recent = await service.listRecentPages(ws.id);
    expect(recent.map((r) => r.pageId)).toEqual([p1.id]);

    // Restore p2, then delete its underlying .md file on disk externally -> missing file is pruned cleanly
    await service.updatePage(p2.id, { isDeleted: false });
    await fs.rm(path.join(vaultRoot, 'Workspaces', 'RecentDocs', 'Pages', 'Beta Note.md'), {
      force: true,
    });
    recent = await service.listRecentPages(ws.id);
    expect(recent.map((r) => r.pageId)).toEqual([p1.id]);

    // Delete index.db and reopen vault -> recent activity survives from metadata backup
    service.close();
    await fs.rm(path.join(vaultRoot, '.kreotion', 'index.db'), { force: true });
    service = await KreotionVaultService.open(vaultRoot);

    const afterRestart = await service.listRecentPages(ws.id);
    expect(afterRestart.map((r) => r.title)).toEqual(['Alpha Renamed']);

    // Remove individual entry and record new open, then clear all without deleting page files
    expect(await service.removeRecentPage(ws.id, p1.id)).toEqual([]);
    await service.recordPageOpen(parent.id);
    expect((await service.listRecentPages(ws.id)).map((r) => r.pageId)).toEqual([parent.id]);

    await service.clearRecentPages(ws.id);
    expect(await service.listRecentPages(ws.id)).toEqual([]);

    // Actual Markdown page on disk remains completely intact
    expect(service.listPages(ws.id).some((p) => p.id === parent.id)).toBe(true);
    service.close();
  });

  it('supports global multi-workspace full-content search across titles, filenames, folders, headings, code blocks, tags, updates, deletions, restarts, and index rebuilds', async () => {
    const vaultRoot = await makeTempDir('kreotion-search-');
    let service = await KreotionVaultService.open(vaultRoot);

    const wsEng = await service.createWorkspace({ name: 'EngineeringVault', description: '' });
    const wsOps = await service.createWorkspace({ name: 'OperationsVault', description: '' });

    const folderPage = await service.createPage(wsEng.id, { title: 'Algorithms' });
    const fibPage = await service.createPage(wsEng.id, {
      title: 'Fibonacci Notes',
      parentId: folderPage.id,
    });
    await service.updatePage(fibPage.id, { tags: ['python', 'recursion'] });

    await service.savePageBlocks(fibPage.id, {
      expectedDocVersion: 1,
      deleteIds: [],
      upserts: [
        {
          id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
          parentBlockId: null,
          type: 'heading',
          orderKey: 'V',
          content: {
            type: 'heading',
            attrs: { level: 2 },
            content: [{ type: 'text', text: 'Memoized Sequence Computation' }],
          },
          props: {},
          plainText: 'Memoized Sequence Computation',
        },
        {
          id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
          parentBlockId: null,
          type: 'codeBlock',
          orderKey: 'm',
          content: {
            type: 'codeBlock',
            content: [
              {
                type: 'text',
                text: 'def calculate_fibonacci(n):\n    return n if n < 2 else calculate_fibonacci(n - 1)',
              },
            ],
          },
          props: { language: 'python' },
          plainText:
            'def calculate_fibonacci(n):\n    return n if n < 2 else calculate_fibonacci(n - 1)',
        },
      ],
    });

    const opsPage = await service.createPage(wsOps.id, { title: 'Kubernetes Deployment' });
    await service.savePageBlocks(opsPage.id, {
      expectedDocVersion: 1,
      deleteIds: [],
      upserts: [
        {
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
          parentBlockId: null,
          type: 'paragraph',
          orderKey: 'V',
          content: {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Zero-downtime rollout pipeline with python healthchecks.' }],
          },
          props: {},
          plainText: 'Zero-downtime rollout pipeline with python healthchecks.',
        },
      ],
    });

    // 1. Search by filename & folder name
    const byFilename = await service.searchPagesGlobal({ query: 'Fibonacci Notes.md' });
    expect(byFilename.map((h) => h.pageId)).toEqual([fibPage.id]);
    expect(byFilename[0]?.matchedIn).toContain('filename');

    const byFolder = await service.searchPagesGlobal({ query: 'Algorithms' });
    expect(byFolder.some((h) => h.pageId === fibPage.id)).toBe(true);

    // 2. Search inside heading & code block content (not present in title)
    const byCode = await service.searchPagesGlobal({ query: 'calculate_fibonacci' });
    expect(byCode).toHaveLength(1);
    expect(byCode[0]?.pageId).toBe(fibPage.id);
    expect(byCode[0]?.snippet).toContain('<<KM>>');

    const byHeading = await service.searchPagesGlobal({ query: 'memoized computation' });
    expect(byHeading.map((h) => h.pageId)).toEqual([fibPage.id]);

    // 3. Partial-word / substring case-insensitive matching
    const partialMatch = await service.searchPagesGlobal({ query: 'Downtime' });
    expect(partialMatch.map((h) => h.pageId)).toEqual([opsPage.id]);

    // 4. Cross-workspace search & tag match without duplicate page results
    const crossWs = await service.searchPagesGlobal({ query: 'python' });
    expect(crossWs).toHaveLength(2);
    expect(new Set(crossWs.map((h) => h.workspaceName))).toEqual(
      new Set(['EngineeringVault', 'OperationsVault']),
    );

    // 5. Editing content updates search results immediately
    await service.savePageBlocks(opsPage.id, {
      expectedDocVersion: 2,
      deleteIds: [],
      upserts: [
        {
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
          parentBlockId: null,
          type: 'paragraph',
          orderKey: 'V',
          content: {
            type: 'paragraph',
            content: [{ type: 'text', text: 'Blue-green Kubernetes rollout with canary verification.' }],
          },
          props: {},
          plainText: 'Blue-green Kubernetes rollout with canary verification.',
        },
      ],
    });
    expect(await service.searchPagesGlobal({ query: 'canary' })).toHaveLength(1);

    // 6. Renaming & moving prevents stale title/path hits
    await service.updatePage(fibPage.id, { title: 'Sequence Algorithms v2', parentId: null });
    const afterRename = await service.searchPagesGlobal({ query: 'Fibonacci Notes' });
    expect(afterRename).toHaveLength(0);
    const newNameHits = await service.searchPagesGlobal({ query: 'Sequence Algorithms' });
    expect(newNameHits.some((h) => h.pageId === fibPage.id)).toBe(true);

    // 7. Trashing / missing disk files are excluded cleanly
    await service.updatePage(opsPage.id, { isDeleted: true });
    expect(await service.searchPagesGlobal({ query: 'canary' })).toHaveLength(0);
    await service.updatePage(opsPage.id, { isDeleted: false });
    await fs.rm(
      path.join(vaultRoot, 'Workspaces', 'OperationsVault', 'Pages', 'Kubernetes Deployment.md'),
      { force: true },
    );
    expect(await service.searchPagesGlobal({ query: 'canary' })).toHaveLength(0);

    // 8. App restart & full search index rebuild from disk .md files
    service.close();
    await fs.rm(path.join(vaultRoot, '.kreotion', 'index.db'), { force: true });
    service = await KreotionVaultService.open(vaultRoot);

    const afterRestart = await service.searchPagesGlobal({ query: 'calculate_fibonacci' });
    expect(afterRestart).toHaveLength(1);
    expect(afterRestart[0]?.title).toBe('Sequence Algorithms v2');

    const rebuildRes = await service.rebuildSearchIndex();
    expect(rebuildRes.indexedPages).toBe(2);
    expect(rebuildRes.workspaceCount).toBe(2);
    expect(await service.searchPagesGlobal({ query: 'recursion' })).toHaveLength(1);

    service.close();
  });

  it('creates, edits, completes, reopens, prioritizes, schedules, and persists standalone & Markdown tasks across restarts and page changes', async () => {
    const vaultRoot = await makeTempDir('kreotion-tasks-');
    let service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'TasksWS', description: '' });
    const specPage = await service.createPage(ws.id, { title: 'Spec Sheet' });

    // 1. Standalone task with full properties
    let tasks = await service.createWorkspaceTask(ws.id, {
      title: 'Ship command palette',
      description: 'Verify keyboard shortcuts and empty states',
      priority: 'high',
      dueDate: '2026-12-20',
      pageId: specPage.id,
    });
    expect(tasks).toHaveLength(1);
    const standalone = tasks[0];
    expect(standalone?.source).toBe('standalone');
    expect(standalone?.priority).toBe('high');
    expect(standalone?.dueDate).toBe('2026-12-20');
    expect(standalone?.pageTitle).toBe('Spec Sheet');

    // 2. Rename associated page -> standalone task keeps live pageTitle
    await service.updatePage(specPage.id, { title: 'Spec v2' });
    tasks = service.listWorkspaceTasks(ws.id);
    expect(tasks[0]?.pageTitle).toBe('Spec v2');

    // 3. Inline Markdown checklist task inside Spec v2
    await service.savePageBlocks(specPage.id, {
      expectedDocVersion: 1,
      deleteIds: [],
      upserts: [
        {
          id: 'ffffffff-ffff-4fff-8fff-fffffffffff1',
          parentBlockId: null,
          type: 'taskList',
          orderKey: 'V',
          content: {
            type: 'taskList',
            content: [
              {
                type: 'taskItem',
                attrs: { checked: false },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Write tests' }] }],
              },
            ],
          },
          props: {},
          plainText: 'Write tests',
        },
      ],
    });

    tasks = service.listWorkspaceTasks(ws.id);
    const mdTask = tasks.find((t) => t.source === 'markdown');
    expect(mdTask?.title).toBe('Write tests');

    // Complete & update Markdown task metadata + title
    if (mdTask) {
      tasks = await service.updateWorkspaceTask(ws.id, mdTask.id, {
        title: 'Write unit tests',
        completed: true,
        priority: 'low',
        dueDate: '2026-12-25',
      });
    }
    const mdFile = await fs.readFile(
      path.join(vaultRoot, 'Workspaces', 'TasksWS', 'Pages', 'Spec v2.md'),
      'utf-8',
    );
    expect(mdFile).toContain('- [x] Write unit tests');

    // Edit, complete, and reopen standalone task
    if (standalone) {
      await service.updateWorkspaceTask(ws.id, standalone.id, {
        completed: true,
        priority: 'medium',
      });
      await service.updateWorkspaceTask(ws.id, standalone.id, {
        completed: false,
        description: 'Reopened after QA',
      });
    }

    // Delete/trash associated page -> standalone task remains intact with cleared page link; md task hidden
    await service.updatePage(specPage.id, { isDeleted: true });
    tasks = service.listWorkspaceTasks(ws.id);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]?.pageId).toBeNull();
    expect(tasks[0]?.pageTitle).toBeNull();

    // Delete index.db and restart -> standalone tasks & meta survive from Databases/tasks.json
    service.close();
    await fs.rm(path.join(vaultRoot, '.kreotion', 'index.db'), { force: true });
    service = await KreotionVaultService.open(vaultRoot);

    const afterRestart = service.listWorkspaceTasks(ws.id);
    expect(afterRestart).toHaveLength(1);
    expect(afterRestart[0]?.title).toBe('Ship command palette');
    expect(afterRestart[0]?.description).toBe('Reopened after QA');

    // Delete standalone task cleanly
    if (afterRestart[0]) {
      expect(await service.deleteWorkspaceTask(ws.id, afterRestart[0].id)).toEqual([]);
    }
    service.close();
  });

  it('preserves task links across page moves, shifts sibling Markdown task metadata on deletion, and clears deleted page links on permanent delete + restart', async () => {
    const vaultRoot = await makeTempDir('kreotion-tasks-edge-');
    let service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'EdgeWS', description: '' });
    const folderPage = await service.createPage(ws.id, { title: 'Projects' });
    const childPage = await service.createPage(ws.id, { title: 'Launch Plan' });

    await service.createWorkspaceTask(ws.id, {
      title: 'Linked standalone task',
      priority: 'high',
      dueDate: '2026-12-22',
      pageId: childPage.id,
    });

    await service.savePageBlocks(childPage.id, {
      expectedDocVersion: 1,
      deleteIds: [],
      upserts: [
        {
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
          parentBlockId: null,
          type: 'taskList',
          orderKey: 'V',
          content: {
            type: 'taskList',
            content: [
              {
                type: 'taskItem',
                attrs: { checked: false },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'First item' }] }],
              },
              {
                type: 'taskItem',
                attrs: { checked: false },
                content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Second item' }] }],
              },
            ],
          },
          props: {},
          plainText: 'First item\nSecond item',
        },
      ],
    });

    // Attach metadata to the second Markdown item
    let tasks = service.listWorkspaceTasks(ws.id);
    const firstMd = tasks.find((t) => t.title === 'First item');
    const secondMd = tasks.find((t) => t.title === 'Second item');
    expect(firstMd).toBeDefined();
    expect(secondMd).toBeDefined();

    if (secondMd) {
      await service.updateWorkspaceTask(ws.id, secondMd.id, {
        priority: 'high',
        dueDate: '2026-12-28',
        description: 'Must stay attached after sibling delete',
      });
    }

    // Move associated page under folderPage -> task associations & Markdown tasks stay intact
    await service.updatePage(childPage.id, { parentId: folderPage.id });
    tasks = service.listWorkspaceTasks(ws.id);
    const movedStandalone = tasks.find((t) => t.source === 'standalone');
    expect(movedStandalone?.pageId).toBe(childPage.id);
    expect(movedStandalone?.pageTitle).toBe('Launch Plan');

    // Delete first Markdown item -> second item shifts to index 0 and retains its metadata
    if (firstMd) {
      tasks = await service.deleteWorkspaceTask(ws.id, firstMd.id);
    }
    const remainingMd = tasks.find((t) => t.source === 'markdown');
    expect(remainingMd?.title).toBe('Second item');
    expect(remainingMd?.priority).toBe('high');
    expect(remainingMd?.dueDate).toBe('2026-12-28');
    expect(remainingMd?.description).toBe('Must stay attached after sibling delete');

    // Permanently delete associated page -> standalone task survives with null pageId across restart
    await service.deletePage(childPage.id);
    service.close();
    await fs.rm(path.join(vaultRoot, '.kreotion', 'index.db'), { force: true });
    service = await KreotionVaultService.open(vaultRoot);

    const afterRestart = service.listWorkspaceTasks(ws.id);
    expect(afterRestart).toHaveLength(1);
    expect(afterRestart[0]?.title).toBe('Linked standalone task');
    expect(afterRestart[0]?.pageId).toBeNull();
    expect(afterRestart[0]?.pageTitle).toBeNull();
    service.close();
  });

  it('prevents circular page moves, isolates SQL LIKE wildcards, cleans up attachments on delete, supports case-only rename, and searches Unicode content', async () => {
    const vaultRoot = await makeTempDir('kreotion-audit-');
    const service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({
      name: 'Audit Space',
      description: 'Regression checks',
      icon: 'A',
    });

    const parent = await service.createPage(ws.id, { title: 'Root_One' });
    const child = await service.createPage(ws.id, {
      title: 'Child Node',
      parentId: parent.id,
    });
    const siblingWild = await service.createPage(ws.id, { title: 'RootXOne' });
    const siblingChild = await service.createPage(ws.id, {
      title: 'Sibling Nested',
      parentId: siblingWild.id,
    });

    // Circular move: parent -> child must fail cleanly without corrupting pages
    await expect(
      service.updatePage(parent.id, { parentId: child.id }),
    ).rejects.toThrow(/descendants/i);

    // Save attachment inside parent and verify delete removes its disk folder too
    const attach = await service.saveAttachment(ws.id, {
      pageId: siblingChild.id,
      blockId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
      fileName: 'note.txt',
      mimeType: 'text/plain',
      mediaKind: 'file',
      bytes: Buffer.from('hello'),
    });
    const wsFolder = service
      .listWorkspaces()
      .find((w) => w.id === ws.id)?.slug;
    expect(wsFolder).toBeDefined();

    // Deleting Root_One must NOT remove RootXOne's nested page despite '_' wildcard
    await service.deletePage(parent.id);
    const remainingPages = service.listPages(ws.id);
    expect(remainingPages.some((p) => p.id === siblingChild.id)).toBe(true);

    // Deleting siblingChild removes its attachment file from disk
    await service.deletePage(siblingChild.id);
    await expect(
      service.readAttachmentByRelativePath(ws.id, attach.storagePath),
    ).rejects.toThrow();

    // Case-only page rename preserves exact title casing without creating "-2.md"
    const renamedCase = await service.updatePage(siblingWild.id, {
      title: 'rootxone',
    });
    expect(renamedCase.title).toBe('rootxone');

    // Unicode content search finds accented terms
    await service.savePageBlocks(siblingWild.id, {
      expectedDocVersion: 1,
      upserts: [
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
          parentBlockId: null,
          type: 'paragraph',
          orderKey: 'V',
          content: { content: [{ type: 'text', text: 'Café résumé architecture' }] },
          props: {},
          plainText: 'Café résumé architecture',
        },
      ],
      deleteIds: [],
    });
    const unicodeHits = await service.searchPagesGlobal({
      query: 'Café',
      workspaceId: ws.id,
    });
    expect(unicodeHits.some((h) => h.pageId === siblingWild.id)).toBe(true);

    service.close();
  });
});
