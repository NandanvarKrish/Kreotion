import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { KreotionVaultService } from './vault-service.js';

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

describe('Markdown File & Obsidian Vault Import Engine', () => {
  it('1-2. imports single and multiple Markdown files with filename fallback titles', async () => {
    const vaultRoot = await makeTempDir('kreotion-import-files-');
    const service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'Notes', description: '' });

    // Single file without YAML title -> uses filename
    const singleResult = await service.executeMarkdownImport(ws.id, {
      markdownFiles: [
        {
          relativePath: 'Meeting Notes.md',
          content: '# Agenda\n\n- Review architecture\n- [x] Ship local storage\n',
        },
      ],
      attachments: [],
      duplicateStrategy: 'skip',
      hasObsidianConfig: false,
    });

    expect(singleResult.createdCount).toBe(1);
    expect(singleResult.failures).toEqual([]);

    // Multiple files simultaneously
    const multiResult = await service.executeMarkdownImport(ws.id, {
      markdownFiles: [
        {
          relativePath: 'Spec One.md',
          content: '---\nstatus: draft\n---\n\nFirst spec body with **bold** and `code`.',
        },
        {
          relativePath: 'Spec Two.md',
          content: '---\ntitle: Custom YAML Title\nauthor: Ada\n---\n\nSecond spec body.',
        },
      ],
      attachments: [],
      duplicateStrategy: 'skip',
      hasObsidianConfig: false,
    });

    expect(multiResult.createdCount).toBe(2);
    const pages = service.listPages(ws.id);
    const titles = pages.map((p) => p.title);
    expect(titles).toContain('Meeting Notes');
    expect(titles).toContain('Spec One');
    expect(titles).toContain('Custom YAML Title');

    const specTwo = pages.find((p) => p.title === 'Custom YAML Title');
    expect(specTwo).toBeDefined();
    if (specTwo) {
      const doc = await service.getPageDocument(specTwo.id);
      expect(doc.blocks[0]?.plainText).toContain('Second spec body');
      const specOnDisk = await fs.readFile(
        path.join(vaultRoot, 'Workspaces', 'Notes', 'Pages', 'Custom YAML Title.md'),
        'utf-8',
      );
      expect(specOnDisk).toContain('author: Ada');
    }

    service.close();
  });

  it('3-6. imports nested Obsidian vault with attachments, internal links, missing asset detection, and survives restart', async () => {
    const vaultRoot = await makeTempDir('kreotion-import-obsidian-');
    let service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'Knowledge', description: '' });

    const pngBase64 = Buffer.from('fake-png-bytes').toString('base64');
    const pdfBase64 = Buffer.from('%PDF-1.4\n').toString('base64');

    const markdownFiles = [
      {
        relativePath: 'Architecture/Overview.md',
        content: [
          '---',
          'tags:',
          '  - core',
          '---',
          '# System Overview',
          '',
          'Read [[Roadmap|Q4 Plan]] and relative [Guide](../Guides/Onboarding.md).',
          '',
          '![[assets/diagram.png]]',
          '',
          'Missing asset ![[missing-shot.png]] here.',
          '',
          '| Component | Engine |',
          '| --- | --- |',
          '| Storage | ==SQLite== |',
          '',
          '- Nested top',
          '  - Nested child #local-first',
        ].join('\n'),
      },
      {
        relativePath: 'Guides/Onboarding.md',
        content: [
          '# Team Onboarding',
          '',
          'See [[Overview]] and [PDF Spec](../assets/spec.pdf).',
          '',
          '> [!NOTE]+',
          '> Keep local vault backed up.',
        ].join('\n'),
      },
      {
        relativePath: 'Planning/Roadmap.md',
        content: '# Roadmap\n\n- [x] Obsidian import support',
      },
    ];

    const preview = await service.previewMarkdownImport(ws.id, {
      markdownFiles,
      attachmentPaths: ['assets/diagram.png', 'assets/spec.pdf'],
      hasObsidianConfig: true,
    });

    expect(preview.isObsidianVault).toBe(true);
    expect(preview.markdownCount).toBe(3);
    expect(preview.attachmentCount).toBe(2);
    expect(preview.folderTree).toContain('Architecture/');
    expect(preview.folderTree).toContain('Architecture/Overview.md');
    expect(preview.missingAttachments).toEqual([
      { notePath: 'Architecture/Overview.md', reference: 'missing-shot.png' },
    ]);
    expect(preview.detectedLinks.every((l) => l.resolved)).toBe(true);

    const execResult = await service.executeMarkdownImport(ws.id, {
      markdownFiles,
      attachments: [
        {
          relativePath: 'assets/diagram.png',
          mimeType: 'image/png',
          base64Data: pngBase64,
        },
        {
          relativePath: 'assets/spec.pdf',
          mimeType: 'application/pdf',
          base64Data: pdfBase64,
        },
      ],
      duplicateStrategy: 'skip',
      hasObsidianConfig: true,
    });

    expect(execResult.failures).toEqual([]);
    expect(execResult.importedAttachments).toBe(2);
    expect(execResult.resolvedLinks).toBeGreaterThanOrEqual(3);
    expect(execResult.missingAttachments).toEqual([
      { notePath: 'Architecture/Overview.md', reference: 'missing-shot.png' },
    ]);

    const pages = service.listPages(ws.id);
    const archFolder = pages.find((p) => p.title === 'Architecture');
    const overviewPage = pages.find((p) => p.title === 'Overview');
    const roadmapPage = pages.find((p) => p.title === 'Roadmap');
    const onboardingPage = pages.find((p) => p.title === 'Onboarding');

    expect(archFolder).toBeDefined();
    expect(overviewPage?.parentId).toBe(archFolder?.id);
    expect(roadmapPage).toBeDefined();
    expect(onboardingPage).toBeDefined();

    // Verify internal link blocks resolve to kreotion://page/<uuid>
    if (overviewPage && roadmapPage && onboardingPage) {
      const overviewDoc = await service.getPageDocument(overviewPage.id);
      const docJson = JSON.stringify(overviewDoc.blocks);
      expect(docJson).toContain(`kreotion://page/${roadmapPage.id}`);
      expect(docJson).toContain(`kreotion://page/${onboardingPage.id}`);
      expect(docJson).toContain('Attachments/imported/assets/diagram.png');
      // Missing syntax preserved cleanly instead of deleted
      expect(docJson).toContain('missing-shot.png');

      // Verify FTS search works on imported content
      const searchHits = service.searchPages(ws.id, 'Onboarding');
      expect(searchHits.some((h) => h.pageId === onboardingPage.id)).toBe(true);

      // Verify attachment can be read back from vault storage
      const assetData = await service.readAttachmentByRelativePath(
        ws.id,
        'Attachments/imported/assets/diagram.png',
      );
      expect(assetData.buffer.toString('base64')).toBe(pngBase64);
    }

    // 8. Restart KreotionVaultService and verify everything persists cleanly
    service.close();
    service = await KreotionVaultService.open(vaultRoot);

    const restoredPages = service.listPages(ws.id);
    expect(restoredPages.some((p) => p.title === 'Overview')).toBe(true);
    expect(restoredPages.some((p) => p.title === 'Onboarding')).toBe(true);
    expect(service.searchPages(ws.id, 'SQLite').length).toBeGreaterThan(0);

    service.close();
  });

  it('7. detects duplicates and handles skip, replace, and copy strategies safely', async () => {
    const vaultRoot = await makeTempDir('kreotion-import-dupes-');
    const service = await KreotionVaultService.open(vaultRoot);
    const ws = await service.createWorkspace({ name: 'Dupes', description: '' });

    await service.executeMarkdownImport(ws.id, {
      markdownFiles: [
        { relativePath: 'Daily Note.md', content: 'Original v1 content' },
      ],
      attachments: [],
      duplicateStrategy: 'skip',
      hasObsidianConfig: false,
    });

    const previewDupe = await service.previewMarkdownImport(ws.id, {
      markdownFiles: [
        { relativePath: 'Daily Note.md', content: 'Updated v2 content' },
      ],
      attachmentPaths: [],
      hasObsidianConfig: false,
    });
    expect(previewDupe.duplicates.length).toBe(1);
    expect(previewDupe.duplicates[0]?.existingTitle).toBe('Daily Note');

    // Strategy A: Skip -> keeps Original v1 content
    const skipRes = await service.executeMarkdownImport(ws.id, {
      markdownFiles: [
        { relativePath: 'Daily Note.md', content: 'Updated v2 content' },
      ],
      attachments: [],
      duplicateStrategy: 'skip',
      hasObsidianConfig: false,
    });
    expect(skipRes.skippedCount).toBe(1);
    const origPage = service.listPages(ws.id).find((p) => p.title === 'Daily Note');
    expect(origPage).toBeDefined();
    if (origPage) {
      const doc = await service.getPageDocument(origPage.id);
      expect(doc.blocks[0]?.plainText).toBe('Original v1 content');
    }

    // Strategy B: Copy -> creates Daily Note (Copy) without modifying original
    const copyRes = await service.executeMarkdownImport(ws.id, {
      markdownFiles: [
        { relativePath: 'Daily Note.md', content: 'Copied v2 content' },
      ],
      attachments: [],
      duplicateStrategy: 'copy',
      hasObsidianConfig: false,
    });
    expect(copyRes.copiedCount).toBe(1);
    const pagesAfterCopy = service.listPages(ws.id);
    const copyPage = pagesAfterCopy.find((p) => p.title === 'Daily Note (Copy)');
    expect(copyPage).toBeDefined();
    if (copyPage && origPage) {
      expect((await service.getPageDocument(origPage.id)).blocks[0]?.plainText).toBe(
        'Original v1 content',
      );
      expect((await service.getPageDocument(copyPage.id)).blocks[0]?.plainText).toBe(
        'Copied v2 content',
      );
    }

    // Strategy C: Replace -> overwrites Daily Note when explicitly confirmed
    const replaceRes = await service.executeMarkdownImport(ws.id, {
      markdownFiles: [
        { relativePath: 'Daily Note.md', content: 'Replaced v3 content' },
      ],
      attachments: [],
      duplicateStrategy: 'replace',
      hasObsidianConfig: false,
    });
    expect(replaceRes.replacedCount).toBe(1);
    if (origPage) {
      const replacedDoc = await service.getPageDocument(origPage.id);
      expect(replacedDoc.blocks[0]?.plainText).toBe('Replaced v3 content');
    }

    service.close();
  });
});
