import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type {
  ImportExecuteResult,
  ImportPreviewResult,
  WorkspaceSummary,
} from '@kreotion/shared';
import { ImportMarkdownDialog } from '@/features/workspace/components/ImportMarkdownDialog';
import { buildImportPayloadFromFiles } from '@/features/workspace/utils/import-files';
import { useShellStore } from '@/stores/shell.store';

const WORKSPACE: WorkspaceSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Engineering Vault',
  description: 'Local workspace',
  slug: 'engineering-vault-111111',
  icon: '📚',
  role: 'owner',
  memberCount: 1,
};

function makeFakeFile(
  name: string,
  content: string,
  webkitRelativePath?: string,
  type = 'text/markdown',
): File {
  const file = new File([content], name, { type });
  if (webkitRelativePath) {
    Object.defineProperty(file, 'webkitRelativePath', {
      value: webkitRelativePath,
      configurable: true,
    });
  }
  return file;
}

describe('Markdown File & Vault Import UI', () => {
  beforeEach(() => {
    useShellStore.setState({ importOpen: true });
  });

  it('parses Obsidian folder selection, strips common vault root, and flags .obsidian config', async () => {
    const files = [
      makeFakeFile('app.json', '{}', 'MyObsidianVault/.obsidian/app.json', 'application/json'),
      makeFakeFile('Overview.md', '# Overview\n\n[[Roadmap]]', 'MyObsidianVault/Engineering/Overview.md'),
      makeFakeFile('diagram.png', 'pngbytes', 'MyObsidianVault/assets/diagram.png', 'image/png'),
    ];

    const payload = await buildImportPayloadFromFiles(files, true);
    expect(payload.hasObsidianConfig).toBe(true);
    expect(payload.sourceLabel).toBe('MyObsidianVault');
    expect(payload.markdownFiles).toHaveLength(1);
    expect(payload.markdownFiles[0]?.relativePath).toBe('Engineering/Overview.md');
    expect(payload.attachments).toHaveLength(1);
    expect(payload.attachments[0]?.relativePath).toBe('assets/diagram.png');
  });

  it('previews conflicts, enforces explicit confirmation before replace, and shows summary on execute', async () => {
    const previewResult: ImportPreviewResult = {
      isObsidianVault: true,
      markdownCount: 2,
      attachmentCount: 1,
      folderTree: ['Engineering/', 'Engineering/Spec.md', 'Notes.md'],
      duplicates: [
        {
          relativePath: 'Notes.md',
          targetPageTitle: 'Notes',
          existingPageId: '22222222-2222-4222-8222-222222222222',
          existingTitle: 'Notes',
          existingFilePath: 'Pages/Notes.md',
        },
      ],
      missingAttachments: [{ notePath: 'Notes.md', reference: 'missing.png' }],
      detectedLinks: [{ sourcePath: 'Notes.md', targetRef: 'Spec', resolved: true }],
    };

    const executeResult: ImportExecuteResult = {
      workspaceId: WORKSPACE.id,
      workspaceName: WORKSPACE.name,
      createdCount: 2,
      replacedCount: 1,
      copiedCount: 0,
      skippedCount: 0,
      importedAttachments: 1,
      resolvedLinks: 1,
      missingAttachments: [{ notePath: 'Notes.md', reference: 'missing.png' }],
      failures: [],
      warnings: ['Missing attachment "missing.png" referenced by "Notes.md".'],
    };

    const onPreviewImport = vi.fn().mockResolvedValue(previewResult);
    const onExecuteImport = vi.fn().mockResolvedValue(executeResult);
    const onCreateWorkspace = vi.fn().mockResolvedValue(WORKSPACE);

    render(
      <ImportMarkdownDialog
        workspaces={[WORKSPACE]}
        activeWorkspace={WORKSPACE}
        onCreateWorkspace={onCreateWorkspace}
        onPreviewImport={onPreviewImport}
        onExecuteImport={onExecuteImport}
      />,
    );

    const fileInput = screen.getByTestId('import-files-input');
    const specFile = makeFakeFile('Spec.md', '# Spec\n\n[[Notes]]');
    const notesFile = makeFakeFile('Notes.md', '# Notes\n\n![[missing.png]]');

    fireEvent.change(fileInput, {
      target: { files: [specFile, notesFile] },
    });

    await waitFor(() => {
      expect(onPreviewImport).toHaveBeenCalledTimes(1);
    });

    expect(await screen.findByText('Obsidian Vault Detected')).toBeInTheDocument();
    expect(screen.getByText('1 duplicate page found')).toBeInTheDocument();
    expect(screen.getByText('Engineering/Spec.md')).toBeInTheDocument();

    // Selecting "Replace existing pages" requires explicit confirmation checkbox
    fireEvent.click(screen.getByText('Replace existing pages'));
    const executeBtn = screen.getByRole('button', { name: 'Import to Workspace' });
    expect(executeBtn).toBeDisabled();

    fireEvent.click(
      screen.getByRole('checkbox', {
        name: /I confirm overwriting 1 existing page/i,
      }),
    );
    expect(executeBtn).toBeEnabled();

    fireEvent.click(executeBtn);

    await waitFor(() => {
      expect(onExecuteImport).toHaveBeenCalledWith(
        WORKSPACE.id,
        expect.objectContaining({
          duplicateStrategy: 'replace',
        }),
      );
    });

    expect(
      await screen.findByText(`Imported into ${WORKSPACE.name}`),
    ).toBeInTheDocument();
    expect(screen.getByText('1 / 0')).toBeInTheDocument();
  });
});
