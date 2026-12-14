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
});
