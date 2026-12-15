import * as React from 'react';
import { Check, ChevronsUpDown, Plus, Settings2, Upload } from 'lucide-react';
import type { CreateWorkspaceInput, WorkspaceSummary } from '@kreotion/shared';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useShellStore } from '@/stores/shell.store';
import { cn } from '@/lib/utils';

const WORKSPACE_ICONS = ['K', '⚡', '🚀', '🧭', '📚', '🛠️'];

interface WorkspaceSwitcherProps {
  workspaces: WorkspaceSummary[];
  activeWorkspace: WorkspaceSummary;
  onSwitchWorkspace: (workspaceId: string) => void;
  onCreateWorkspace: (input: CreateWorkspaceInput) => Promise<unknown>;
}

export function WorkspaceSwitcher({
  workspaces,
  activeWorkspace,
  onSwitchWorkspace,
  onCreateWorkspace,
}: WorkspaceSwitcherProps) {
  const openSettings = useShellStore((s) => s.openSettings);
  const setImportOpen = useShellStore((s) => s.setImportOpen);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [workspaceName, setWorkspaceName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [icon, setIcon] = React.useState<string>('K');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleOpenChange = React.useCallback((nextOpen: boolean) => {
    setCreateOpen(nextOpen);
    if (!nextOpen) {
      setWorkspaceName('');
      setDescription('');
      setIcon('K');
      setErrorMsg(null);
    }
  }, []);

  const handleCreate = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!workspaceName.trim()) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await onCreateWorkspace({
        name: workspaceName.trim(),
        description: description.trim(),
        icon,
      });
      setWorkspaceName('');
      setDescription('');
      setCreateOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create workspace');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex h-9 w-full items-center gap-2 rounded-md px-2 text-left transition-colors hover:bg-sidebar-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Switch workspace"
          >
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground shadow-subtle">
              {activeWorkspace.icon ?? activeWorkspace.name.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold leading-tight text-foreground">
                {activeWorkspace.name}
              </span>
              <span className="block truncate text-[11px] leading-tight text-sidebar-muted">
                {activeWorkspace.memberCount}{' '}
                {activeWorkspace.memberCount === 1 ? 'member' : 'members'}
              </span>
            </span>
            <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-sidebar-muted" />
          </button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
          {workspaces.map((workspace) => {
            const isActive = workspace.id === activeWorkspace.id;
            return (
              <DropdownMenuItem
                key={workspace.id}
                onSelect={() => {
                  onSwitchWorkspace(workspace.id);
                }}
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-secondary text-[11px] font-semibold text-secondary-foreground">
                  {workspace.icon ?? workspace.name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{workspace.name}</div>
                  <div className="text-[11px] capitalize text-muted-foreground">
                    {workspace.role}
                  </div>
                </div>
                <Check
                  className={cn(
                    'h-3.5 w-3.5 text-accent',
                    isActive ? 'opacity-100' : 'opacity-0',
                  )}
                />
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              setImportOpen(true);
            }}
          >
            <Upload className="h-3.5 w-3.5 text-muted-foreground" />
            Import Markdown
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              openSettings('workspace');
            }}
          >
            <Settings2 className="h-3.5 w-3.5 text-muted-foreground" />
            Workspace settings
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setCreateOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
            Create workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={createOpen} onOpenChange={handleOpenChange}>
        <DialogContent>
          <form onSubmit={(e) => void handleCreate(e)}>
            <DialogHeader>
              <DialogTitle>Create a workspace</DialogTitle>
              <DialogDescription>
                Workspaces isolate pages, databases, and team permissions in PostgreSQL.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3.5 py-4">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-foreground">
                  Icon
                </span>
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
                  htmlFor="workspace-name-input"
                  className="mb-1.5 block text-xs font-medium text-foreground"
                >
                  Workspace name
                </label>
                <Input
                  id="workspace-name-input"
                  placeholder="e.g. Acme Engineering"
                  maxLength={80}
                  value={workspaceName}
                  onChange={(e) => {
                    setWorkspaceName(e.target.value);
                  }}
                  autoFocus
                />
              </div>

              <div>
                <label
                  htmlFor="workspace-desc-input"
                  className="mb-1.5 block text-xs font-medium text-foreground"
                >
                  Description <span className="text-muted-foreground">(optional)</span>
                </label>
                <Input
                  id="workspace-desc-input"
                  placeholder="What is this workspace for?"
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                  }}
                  maxLength={500}
                />
              </div>

              {errorMsg && <p className="text-xs text-destructive">{errorMsg}</p>}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setCreateOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!workspaceName.trim() || isSubmitting}>
                Create workspace
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
