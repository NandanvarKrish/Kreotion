import * as React from 'react';
import { AlertCircle, CheckCircle2, Loader2, Trash2 } from 'lucide-react';
import type { UpdateWorkspaceInput, WorkspaceSummary } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

const WORKSPACE_ICONS = ['K', '⚡', '🚀', '🧭', '📚', '🛠️'];

interface WorkspaceSettingsPanelProps {
  workspace: WorkspaceSummary;
  isUpdating: boolean;
  isDeleting: boolean;
  onUpdateWorkspace: (
    workspaceId: string,
    input: UpdateWorkspaceInput,
  ) => Promise<unknown>;
  onDeleteWorkspace: (workspaceId: string) => Promise<unknown>;
  onWorkspaceDeleted: () => void;
}

export function WorkspaceSettingsPanel({
  workspace,
  isUpdating,
  isDeleting,
  onUpdateWorkspace,
  onDeleteWorkspace,
  onWorkspaceDeleted,
}: WorkspaceSettingsPanelProps) {
  const [name, setName] = React.useState(workspace.name);
  const [description, setDescription] = React.useState(workspace.description);
  const [icon, setIcon] = React.useState<string>(
    workspace.icon ?? workspace.name.charAt(0).toUpperCase(),
  );
  const [deleteConfirm, setDeleteConfirm] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [savedMsg, setSavedMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setName(workspace.name);
    setDescription(workspace.description);
    setIcon(workspace.icon ?? workspace.name.charAt(0).toUpperCase());
    setDeleteConfirm('');
    setErrorMsg(null);
    setSavedMsg(null);
  }, [workspace.id, workspace.name, workspace.description, workspace.icon]);

  const handleSave = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      await onUpdateWorkspace(workspace.id, {
        name: name.trim(),
        description: description.trim(),
        icon,
      });
      setSavedMsg('Workspace settings saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update workspace');
    }
  };

  const handleDelete = async () => {
    if (deleteConfirm !== workspace.name) return;
    setErrorMsg(null);
    try {
      await onDeleteWorkspace(workspace.id);
      onWorkspaceDeleted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete workspace');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-base font-semibold text-foreground">
          Workspace settings
        </h3>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Update workspace identity, icon, and description.
        </p>
      </div>
      <Separator />

      <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
        <div>
          <span className="mb-1.5 block text-xs font-medium text-foreground">Icon</span>
          <div className="flex flex-wrap gap-1.5">
            {WORKSPACE_ICONS.map((choice) => (
              <button
                key={choice}
                type="button"
                onClick={() => {
                  setIcon(choice);
                }}
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-md border text-sm font-semibold transition-colors',
                  icon === choice
                    ? 'border-accent bg-accent/10 text-foreground ring-1 ring-accent'
                    : 'border-border bg-surface text-muted-foreground hover:text-foreground',
                )}
              >
                {choice}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="ws-settings-name"
            className="mb-1 block text-xs font-medium text-foreground"
          >
            Workspace name
          </label>
          <Input
            id="ws-settings-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            required
            maxLength={80}
          />
        </div>

        <div>
          <label
            htmlFor="ws-settings-desc"
            className="mb-1 block text-xs font-medium text-foreground"
          >
            Description
          </label>
          <Input
            id="ws-settings-desc"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
            }}
            placeholder="Describe this workspace..."
            maxLength={500}
          />
        </div>

        <div className="flex items-center justify-between rounded-md border border-border-subtle bg-surface px-3 py-2 text-xs">
          <span className="text-muted-foreground">Workspace slug</span>
          <code className="font-mono text-foreground">{workspace.slug}</code>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2 rounded-md border border-destructive/25 bg-destructive/10 p-2.5 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {savedMsg && (
          <div className="flex items-start gap-2 rounded-md border border-success/25 bg-success/10 p-2.5 text-xs text-success">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isUpdating || !name.trim()}>
            {isUpdating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Save changes
          </Button>
        </div>
      </form>

      <Separator />
      <div className="space-y-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-destructive">
          Danger zone
        </h4>
        <p className="text-xs text-muted-foreground">
          Permanently delete <strong>{workspace.name}</strong> and all its pages. Type
          the workspace name to confirm.
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={deleteConfirm}
            onChange={(e) => {
              setDeleteConfirm(e.target.value);
            }}
            placeholder={workspace.name}
            aria-label="Confirm workspace name to delete"
          />
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isDeleting || deleteConfirm !== workspace.name}
            onClick={() => {
              void handleDelete();
            }}
          >
            {isDeleting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
            Delete workspace
          </Button>
        </div>
      </div>
    </div>
  );
}
