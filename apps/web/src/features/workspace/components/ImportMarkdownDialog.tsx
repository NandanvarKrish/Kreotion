import * as React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FolderInput,
  FolderTree,
  Link2,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type {
  CreateWorkspaceInput,
  DuplicateStrategy,
  ImportExecuteRequest,
  ImportExecuteResult,
  ImportPreviewRequest,
  ImportPreviewResult,
  WorkspaceSummary,
} from '@kreotion/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  buildImportPayloadFromFiles,
  type StagedImportPayload,
} from '@/features/workspace/utils/import-files';
import { useShellStore } from '@/stores/shell.store';
import { cn } from '@/lib/utils';

interface ImportMarkdownDialogProps {
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  onCreateWorkspace: (input: CreateWorkspaceInput) => Promise<WorkspaceSummary>;
  onPreviewImport: (
    workspaceId: string,
    input: ImportPreviewRequest,
  ) => Promise<ImportPreviewResult>;
  onExecuteImport: (
    workspaceId: string,
    input: ImportExecuteRequest,
  ) => Promise<ImportExecuteResult>;
}

const DUPLICATE_STRATEGIES: Array<{
  value: DuplicateStrategy;
  label: string;
  description: string;
}> = [
  {
    value: 'skip',
    label: 'Skip duplicates',
    description: 'Keep matching existing pages untouched.',
  },
  {
    value: 'copy',
    label: 'Import as copies',
    description: 'Create new copies alongside existing pages.',
  },
  {
    value: 'replace',
    label: 'Replace existing pages',
    description: 'Overwrite matching existing notes with imported content.',
  },
];

export function ImportMarkdownDialog({
  workspaces,
  activeWorkspace,
  onCreateWorkspace,
  onPreviewImport,
  onExecuteImport,
}: ImportMarkdownDialogProps) {
  const importOpen = useShellStore((s) => s.importOpen);
  const setImportOpen = useShellStore((s) => s.setImportOpen);

  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const folderInputRef = React.useRef<HTMLInputElement>(null);

  const [targetWorkspaceId, setTargetWorkspaceId] = React.useState(activeWorkspace.id);
  const [creatingNewWs, setCreatingNewWs] = React.useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = React.useState('');

  const [staged, setStaged] = React.useState<StagedImportPayload | null>(null);
  const [preview, setPreview] = React.useState<ImportPreviewResult | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] =
    React.useState<DuplicateStrategy>('skip');
  const [confirmOverwrite, setConfirmOverwrite] = React.useState(false);

  const [isReadingFiles, setIsReadingFiles] = React.useState(false);
  const [isCreatingWs, setIsCreatingWs] = React.useState(false);
  const [isPreviewing, setIsPreviewing] = React.useState(false);
  const [isImporting, setIsImporting] = React.useState(false);
  const previewSeqRef = React.useRef(0);
  const [progressPercent, setProgressPercent] = React.useState(0);
  const [progressText, setProgressText] = React.useState('');
  const [result, setResult] = React.useState<ImportExecuteResult | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (folderInputRef.current) {
      folderInputRef.current.webkitdirectory = true;
    }
  }, [importOpen]);

  React.useEffect(() => {
    if (importOpen) {
      setTargetWorkspaceId(activeWorkspace.id);
    }
  }, [importOpen, activeWorkspace.id]);

  const resetDialogState = React.useCallback(() => {
    setStaged(null);
    setPreview(null);
    setDuplicateStrategy('skip');
    setConfirmOverwrite(false);
    setCreatingNewWs(false);
    setNewWorkspaceName('');
    setIsReadingFiles(false);
    setIsPreviewing(false);
    setIsImporting(false);
    setProgressPercent(0);
    setProgressText('');
    setResult(null);
    setErrorMsg(null);
  }, []);

  const onPreviewImportRef = React.useRef(onPreviewImport);
  onPreviewImportRef.current = onPreviewImport;

  const runPreview = React.useCallback(
    (wsId: string, payload: StagedImportPayload) => {
      const seq = ++previewSeqRef.current;
      if (payload.markdownFiles.length === 0) {
        setPreview(null);
        setErrorMsg('No Markdown (.md) files were found in your selection.');
        return;
      }
      setIsPreviewing(true);
      setErrorMsg(null);
      void (async () => {
        try {
          const res = await onPreviewImportRef.current(wsId, {
            markdownFiles: payload.markdownFiles,
            attachmentPaths: payload.attachments.map((a) => a.relativePath),
            hasObsidianConfig: payload.hasObsidianConfig,
          });
          if (previewSeqRef.current === seq) {
            setPreview(res);
          }
        } catch (err) {
          if (previewSeqRef.current === seq) {
            setErrorMsg(
              err instanceof Error ? err.message : 'Failed to preview Markdown import',
            );
          }
        } finally {
          if (previewSeqRef.current === seq) {
            setIsPreviewing(false);
          }
        }
      })();
    },
    [],
  );

  React.useEffect(() => {
    if (staged && !creatingNewWs && targetWorkspaceId && importOpen && !result) {
      runPreview(targetWorkspaceId, staged);
    }
  }, [staged, targetWorkspaceId, creatingNewWs, importOpen, result, runPreview]);

  const handleFilesSelected = async (
    files: FileList | null,
    isFolderMode: boolean,
  ) => {
    if (!files || files.length === 0) return;
    setErrorMsg(null);
    setResult(null);
    setConfirmOverwrite(false);
    setIsReadingFiles(true);
    try {
      const payload = await buildImportPayloadFromFiles(
        Array.from(files),
        isFolderMode,
      );
      setStaged(payload);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to read selected files');
    } finally {
      setIsReadingFiles(false);
    }
  };

  const handleCreateDestinationWorkspace = async () => {
    const trimmed = newWorkspaceName.trim();
    if (!trimmed || isCreatingWs) return;
    setErrorMsg(null);
    setIsCreatingWs(true);
    try {
      const created = await onCreateWorkspace({
        name: trimmed,
        description: 'Workspace created for Markdown import',
        icon: '📚',
      });
      setTargetWorkspaceId(created.id);
      setCreatingNewWs(false);
      setNewWorkspaceName('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to create destination workspace',
      );
    } finally {
      setIsCreatingWs(false);
    }
  };

  const handleExecute = async () => {
    if (!staged || !targetWorkspaceId) return;
    if (
      preview &&
      preview.duplicates.length > 0 &&
      duplicateStrategy === 'replace' &&
      !confirmOverwrite
    ) {
      setErrorMsg('Please confirm replacing existing pages before continuing.');
      return;
    }

    setErrorMsg(null);
    setIsImporting(true);
    setProgressPercent(25);
    setProgressText(
      `Importing ${String(staged.markdownFiles.length)} notes and ${String(staged.attachments.length)} attachments...`,
    );

    try {
      setProgressPercent(65);
      const execRes = await onExecuteImport(targetWorkspaceId, {
        markdownFiles: staged.markdownFiles,
        attachments: staged.attachments,
        duplicateStrategy,
        hasObsidianConfig: staged.hasObsidianConfig,
      });
      setProgressPercent(100);
      setProgressText('Import complete.');
      setResult(execRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Import failed');
      setProgressPercent(0);
    } finally {
      setIsImporting(false);
    }
  };

  const hasDuplicates = (preview?.duplicates.length ?? 0) > 0;
  const replaceBlocked =
    hasDuplicates && duplicateStrategy === 'replace' && !confirmOverwrite;
  const canExecute =
    Boolean(staged) &&
    (staged?.markdownFiles.length ?? 0) > 0 &&
    !creatingNewWs &&
    !isReadingFiles &&
    !isPreviewing &&
    !isImporting &&
    !replaceBlocked &&
    !result;

  return (
    <Dialog
      open={importOpen}
      onOpenChange={(open) => {
        if (!open) resetDialogState();
        setImportOpen(open);
      }}
    >
      <DialogContent className="flex max-h-[88vh] flex-col sm:max-w-[660px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-accent" />
            Import Markdown &amp; Obsidian Vault
          </DialogTitle>
          <DialogDescription>
            Import individual <code>.md</code> notes or an entire folder / Obsidian vault into local-first storage.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-4 overflow-y-auto pr-1 text-sm">
          {/* Step 1: Choose Source */}
          {!result && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isReadingFiles || isImporting}
                  className="flex items-start gap-3 rounded-lg border border-border bg-surface p-3 text-left transition-colors hover:border-accent/50 hover:bg-secondary/40 disabled:opacity-60"
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <div>
                    <div className="text-[13px] font-medium text-foreground">
                      Import Markdown Files
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      Select one or multiple <code>.md</code> files and companion attachments.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  disabled={isReadingFiles || isImporting}
                  className="flex items-start gap-3 rounded-lg border border-border bg-surface p-3 text-left transition-colors hover:border-accent/50 hover:bg-secondary/40 disabled:opacity-60"
                >
                  <FolderInput className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                  <div>
                    <div className="text-[13px] font-medium text-foreground">
                      Import Folder / Obsidian Vault
                    </div>
                    <div className="mt-0.5 text-[11px] text-muted-foreground">
                      Recursively import nested folders, links, YAML, and assets.
                    </div>
                  </div>
                </button>
              </div>

              <input
                ref={fileInputRef}
                data-testid="import-files-input"
                type="file"
                multiple
                accept=".md,.markdown,text/markdown,image/*,.pdf,.mp4,.webm,.mp3,.wav,.txt,.csv,.json"
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files, false);
                  e.target.value = '';
                }}
              />
              <input
                ref={folderInputRef}
                data-testid="import-folder-input"
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  void handleFilesSelected(e.target.files, true);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          {/* Step 2: Destination Workspace */}
          {!result && (
            <div className="space-y-2 rounded-lg border border-border bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Destination workspace
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNewWs((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  {creatingNewWs ? 'Use existing' : 'New workspace'}
                </button>
              </div>

              {creatingNewWs ? (
                <div className="flex items-center gap-2">
                  <Input
                    value={newWorkspaceName}
                    maxLength={80}
                    onChange={(e) => {
                      setNewWorkspaceName(e.target.value);
                    }}
                    placeholder="New workspace name..."
                    className="h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => void handleCreateDestinationWorkspace()}
                    disabled={!newWorkspaceName.trim() || isCreatingWs}
                  >
                    Create
                  </Button>
                </div>
              ) : (
                <select
                  aria-label="Destination workspace"
                  value={targetWorkspaceId}
                  onChange={(e) => {
                    setTargetWorkspaceId(e.target.value);
                  }}
                  className="flex h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.icon ? `${ws.icon} ` : ''}
                      {ws.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Loading Reading / Preview */}
          {(isReadingFiles || isPreviewing) && (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2.5 text-xs text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
              {isReadingFiles
                ? 'Reading selected Markdown files and local attachments...'
                : 'Scanning folder hierarchy, links, and duplicates...'}
            </div>
          )}

          {/* Step 3: Live Preview */}
          {staged && preview && !result && (
            <div className="space-y-3 rounded-lg border border-border bg-surface p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-foreground">
                    Preview: {staged.sourceLabel}
                  </span>
                  {preview.isObsidianVault && (
                    <Badge variant="accent">Obsidian Vault Detected</Badge>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span>{preview.markdownCount} notes</span>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1">
                    <Paperclip className="h-3 w-3" />
                    {preview.attachmentCount} attachments
                  </span>
                  {preview.detectedLinks.length > 0 && (
                    <>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <Link2 className="h-3 w-3" />
                        {preview.detectedLinks.filter((l) => l.resolved).length}/
                        {preview.detectedLinks.length} links resolved
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Folder Structure Tree */}
              {preview.folderTree.length > 0 && (
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <FolderTree className="h-3 w-3" />
                    Detected structure
                  </div>
                  <div className="max-h-32 overflow-y-auto rounded-md border border-border bg-background p-2 font-mono text-[11px] text-foreground">
                    {preview.folderTree.map((entry) => (
                      <div key={entry} className="truncate leading-5">
                        {entry}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Missing Attachments Warning */}
              {preview.missingAttachments.length > 0 && (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-2.5 text-xs text-foreground">
                  <div className="flex items-center gap-1.5 font-medium text-warning">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {preview.missingAttachments.length} missing attachment reference
                    {preview.missingAttachments.length === 1 ? '' : 's'}
                  </div>
                  <ul className="mt-1 max-h-20 space-y-0.5 overflow-y-auto pl-5 text-[11px] text-muted-foreground list-disc">
                    {preview.missingAttachments.map((item) => (
                      <li key={`${item.notePath}-${item.reference}`}>
                        <code>{item.reference}</code> in {item.notePath}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Duplicate Detection & Resolution */}
              {preview.duplicates.length > 0 && (
                <div className="space-y-2.5 rounded-md border border-border bg-background p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      {preview.duplicates.length} duplicate page
                      {preview.duplicates.length === 1 ? '' : 's'} found
                    </span>
                    <Badge variant="outline">Choose action</Badge>
                  </div>

                  <div className="max-h-20 space-y-1 overflow-y-auto text-[11px] text-muted-foreground">
                    {preview.duplicates.map((dup) => (
                      <div key={dup.existingPageId} className="truncate">
                        • <strong>{dup.targetPageTitle}</strong> matches{' '}
                        <code>{dup.existingFilePath}</code>
                      </div>
                    ))}
                  </div>

                  <Separator />

                  <div className="grid grid-cols-1 gap-1.5">
                    {DUPLICATE_STRATEGIES.map((opt) => {
                      const active = duplicateStrategy === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={cn(
                            'flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 text-xs transition-colors',
                            active
                              ? 'border-accent bg-accent/10'
                              : 'border-border hover:bg-secondary/50',
                          )}
                        >
                          <input
                            type="radio"
                            name="duplicate-strategy"
                            value={opt.value}
                            checked={active}
                            onChange={() => {
                              setDuplicateStrategy(opt.value);
                              setConfirmOverwrite(false);
                            }}
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-medium text-foreground">{opt.label}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {opt.description}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {duplicateStrategy === 'replace' && (
                    <label className="flex cursor-pointer items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-2.5 py-2 text-xs text-danger">
                      <input
                        type="checkbox"
                        checked={confirmOverwrite}
                        onChange={(e) => {
                          setConfirmOverwrite(e.target.checked);
                        }}
                      />
                      I confirm overwriting {preview.duplicates.length} existing page
                      {preview.duplicates.length === 1 ? '' : 's'}.
                    </label>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Import Progress */}
          {isImporting && (
            <div className="space-y-1.5 rounded-lg border border-border bg-surface p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-foreground">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-accent" />
                  {progressText}
                </span>
                <span className="text-muted-foreground">{progressPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-accent transition-all duration-300"
                  style={{ width: `${String(progressPercent)}%` }}
                />
              </div>
            </div>
          )}

          {/* Final Result Summary */}
          {result && (
            <div className="space-y-3 rounded-lg border border-success/40 bg-success/5 p-3.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-success" />
                Imported into {result.workspaceName}
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                <div className="rounded-md border border-border bg-surface p-2">
                  <div className="text-[11px] text-muted-foreground">Created</div>
                  <div className="text-base font-semibold text-foreground">
                    {result.createdCount}
                  </div>
                </div>
                <div className="rounded-md border border-border bg-surface p-2">
                  <div className="text-[11px] text-muted-foreground">
                    Replaced / Copied
                  </div>
                  <div className="text-base font-semibold text-foreground">
                    {result.replacedCount} / {result.copiedCount}
                  </div>
                </div>
                <div className="rounded-md border border-border bg-surface p-2">
                  <div className="text-[11px] text-muted-foreground">Skipped</div>
                  <div className="text-base font-semibold text-foreground">
                    {result.skippedCount}
                  </div>
                </div>
                <div className="rounded-md border border-border bg-surface p-2">
                  <div className="text-[11px] text-muted-foreground">Attachments</div>
                  <div className="text-base font-semibold text-foreground">
                    {result.importedAttachments}
                  </div>
                </div>
                <div className="rounded-md border border-border bg-surface p-2">
                  <div className="text-[11px] text-muted-foreground">
                    Resolved links
                  </div>
                  <div className="text-base font-semibold text-foreground">
                    {result.resolvedLinks}
                  </div>
                </div>
                <div className="rounded-md border border-border bg-surface p-2">
                  <div className="text-[11px] text-muted-foreground">Failures</div>
                  <div className="text-base font-semibold text-foreground">
                    {result.failures.length}
                  </div>
                </div>
              </div>

              {result.warnings.length > 0 && (
                <div className="rounded-md border border-warning/40 bg-warning/10 p-2.5 text-xs">
                  <div className="font-medium text-warning">
                    Warnings ({result.warnings.length})
                  </div>
                  <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto pl-4 text-[11px] text-muted-foreground list-disc">
                    {result.warnings.map((w, idx) => (
                      <li key={`${w}-${String(idx)}`}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {result.failures.length > 0 && (
                <div className="rounded-md border border-danger/40 bg-danger/10 p-2.5 text-xs text-danger">
                  <div className="font-medium">
                    Failed items ({result.failures.length})
                  </div>
                  <ul className="mt-1 max-h-24 space-y-0.5 overflow-y-auto pl-4 text-[11px] list-disc">
                    {result.failures.map((f) => (
                      <li key={f.relativePath}>
                        {f.relativePath}: {f.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger"
            >
              {errorMsg}
            </div>
          )}
        </div>

        <DialogFooter>
          {result ? (
            <Button
              type="button"
              onClick={() => {
                resetDialogState();
                setImportOpen(false);
              }}
            >
              Done
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  resetDialogState();
                  setImportOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={!canExecute}
                onClick={() => void handleExecute()}
              >
                {isImporting ? 'Importing...' : 'Import to Workspace'}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
