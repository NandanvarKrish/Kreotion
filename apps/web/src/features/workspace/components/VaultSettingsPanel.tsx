import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FolderInput,
  FolderOpen,
  HardDrive,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { rebuildSearchIndexRecord } from '@/features/navigation/services/pages.service';
import type {
  ObsidianImportRequest,
  ObsidianImportResult,
  VaultInfo,
  WorkspaceExportResult,
  WorkspaceSummary,
} from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';

interface VaultSettingsPanelProps {
  vaultInfo: VaultInfo | null;
  activeWorkspace: WorkspaceSummary;
  isSwitchingVault: boolean;
  isImportingObsidian: boolean;
  isExportingMarkdown: boolean;
  onSwitchVault: (vaultPath: string) => Promise<VaultInfo>;
  onImportObsidian: (input: ObsidianImportRequest) => Promise<ObsidianImportResult>;
  onExportMarkdown: (
    workspaceId: string,
    targetPath: string,
  ) => Promise<WorkspaceExportResult>;
}

export function VaultSettingsPanel({
  vaultInfo,
  activeWorkspace,
  isSwitchingVault,
  isImportingObsidian,
  isExportingMarkdown,
  onSwitchVault,
  onImportObsidian,
  onExportMarkdown,
}: VaultSettingsPanelProps) {
  const [vaultPathInput, setVaultPathInput] = React.useState(
    vaultInfo?.vaultRoot ?? '',
  );
  const [obsidianSourcePath, setObsidianSourcePath] = React.useState('');
  const [obsidianWorkspaceName, setObsidianWorkspaceName] = React.useState('');
  const [exportTargetPath, setExportTargetPath] = React.useState('');
  const [isRebuildingIndex, setIsRebuildingIndex] = React.useState(false);
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const queryClient = useQueryClient();

  React.useEffect(() => {
    if (vaultInfo?.vaultRoot) {
      setVaultPathInput(vaultInfo.vaultRoot);
    }
  }, [vaultInfo?.vaultRoot]);

  const handleSwitchVault = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!vaultPathInput.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await onSwitchVault(vaultPathInput.trim());
      setStatusMsg(`Vault active at ${updated.vaultRoot}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to switch vault');
    }
  };

  const handleImportObsidian = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!obsidianSourcePath.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await onImportObsidian({
        sourceVaultPath: obsidianSourcePath.trim(),
        ...(obsidianWorkspaceName.trim()
          ? { workspaceName: obsidianWorkspaceName.trim() }
          : {}),
      });
      setObsidianSourcePath('');
      setObsidianWorkspaceName('');
      setStatusMsg(
        `Imported "${res.workspaceName}" (${String(res.importedPages)} pages, ${String(res.importedAttachments)} attachments).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to import Obsidian vault',
      );
    }
  };

  const handleExportMarkdown = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!exportTargetPath.trim()) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await onExportMarkdown(
        activeWorkspace.id,
        exportTargetPath.trim(),
      );
      setStatusMsg(
        `Exported ${String(res.exportedPages)} Markdown pages and ${String(res.exportedAttachments)} attachments to ${res.exportPath}.`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to export workspace',
      );
    }
  };

  const handleRebuildIndex = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setIsRebuildingIndex(true);
    try {
      const res = await rebuildSearchIndexRecord();
      void queryClient.invalidateQueries({ queryKey: ['search'] });
      setStatusMsg(
        `Search index rebuilt: ${String(res.indexedPages)} pages across ${String(res.workspaceCount)} workspace(s) in ${String(res.durationMs)}ms.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to rebuild search index');
    } finally {
      setIsRebuildingIndex(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-foreground">
          Local Vault &amp; Obsidian Compatibility
        </h3>
        <p className="mt-1 text-[13px] text-muted-foreground">
          KREOTION stores workspaces, Markdown notes, YAML frontmatter, attachments,
          and SQLite FTS5 indexes locally on disk.
        </p>
      </div>
      <Separator />

      {vaultInfo && (
        <div className="space-y-1.5 rounded-lg border border-border-subtle bg-surface p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium text-foreground">
              <HardDrive className="h-3.5 w-3.5 text-accent" />
              Active Vault Root
            </span>
            <span className="text-muted-foreground">
              {vaultInfo.workspaceCount}{' '}
              {vaultInfo.workspaceCount === 1 ? 'workspace' : 'workspaces'}
            </span>
          </div>
          <code className="block truncate font-mono text-[11px] text-foreground">
            {vaultInfo.vaultRoot}
          </code>
          <p className="truncate font-mono text-[11px] text-muted-foreground">
            Index: {vaultInfo.indexDbPath}
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/10 p-2.5 text-xs text-destructive">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="flex items-start gap-2 rounded-md border border-success/25 bg-success/10 p-2.5 text-xs text-success">
          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <form onSubmit={(e) => void handleSwitchVault(e)} className="space-y-2.5">
        <label
          htmlFor="vault-path-input"
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
        >
          <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" />
          Open or Initialize Vault Directory
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="vault-path-input"
            value={vaultPathInput}
            onChange={(e) => {
              setVaultPathInput(e.target.value);
            }}
            placeholder="/path/to/KreotionVault"
            className="font-mono text-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={isSwitchingVault || !vaultPathInput.trim()}
          >
            {isSwitchingVault && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Switch vault
          </Button>
        </div>
      </form>

      <Separator />

      <form onSubmit={(e) => void handleImportObsidian(e)} className="space-y-2.5">
        <label
          htmlFor="obsidian-import-path"
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
        >
          <FolderInput className="h-3.5 w-3.5 text-muted-foreground" />
          Import Obsidian Vault Folder
        </label>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            id="obsidian-import-path"
            value={obsidianSourcePath}
            onChange={(e) => {
              setObsidianSourcePath(e.target.value);
            }}
            placeholder="/path/to/obsidian-vault"
            className="font-mono text-xs"
          />
          <Input
            value={obsidianWorkspaceName}
            onChange={(e) => {
              setObsidianWorkspaceName(e.target.value);
            }}
            placeholder="Workspace name (optional)"
            aria-label="Imported workspace name"
          />
        </div>
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            disabled={isImportingObsidian || !obsidianSourcePath.trim()}
          >
            {isImportingObsidian && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Import Obsidian vault
          </Button>
        </div>
      </form>

      <Separator />

      <form onSubmit={(e) => void handleExportMarkdown(e)} className="space-y-2.5">
        <label
          htmlFor="markdown-export-path"
          className="flex items-center gap-1.5 text-xs font-semibold text-foreground"
        >
          <Download className="h-3.5 w-3.5 text-muted-foreground" />
          Export &ldquo;{activeWorkspace.name}&rdquo; as Markdown Folder
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="markdown-export-path"
            value={exportTargetPath}
            onChange={(e) => {
              setExportTargetPath(e.target.value);
            }}
            placeholder="/path/to/export-folder"
            className="font-mono text-xs"
          />
          <Button
            type="submit"
            size="sm"
            variant="outline"
            disabled={isExportingMarkdown || !exportTargetPath.trim()}
          >
            {isExportingMarkdown && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Export Markdown
          </Button>
        </div>
      </form>

      <Separator />

      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <div className="text-xs font-semibold text-foreground">
            SQLite Full-Content Search Index
          </div>
          <p className="text-xs text-muted-foreground">
            Re-scan all workspace Markdown files, frontmatter tags, and code blocks into FTS5.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isRebuildingIndex}
          onClick={() => {
            void handleRebuildIndex();
          }}
        >
          <RefreshCw
            className={isRebuildingIndex ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'}
          />
          Rebuild search index
        </Button>
      </div>
    </div>
  );
}
