import * as React from 'react';
import {
  ArrowRight,
  Command as CommandIcon,
  CornerDownLeft,
  FileText,
  Layers,
  Terminal,
  Zap,
} from 'lucide-react';
import type {
  PageNode,
  PageVisibility,
  RecentPageEntry,
  WorkspaceSummary,
} from '@kreotion/shared';
import {
  buildCommandRegistry,
  filterPaletteCommands,
  groupCommandsByCategory,
  type CommandCategory,
  type CommandContext,
  type PaletteCommand,
} from '@/features/commands/command-registry';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { useEditorActionsStore } from '@/stores/editor-actions.store';
import { useProductivityStore } from '@/stores/productivity.store';
import { useShellStore } from '@/stores/shell.store';
import { cn } from '@/lib/utils';

interface CommandPaletteDialogProps {
  activeWorkspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  activePages: PageNode[];
  favoritePages: PageNode[];
  recentVisitedPages: RecentPageEntry[];
  onSwitchWorkspace: (workspaceId: string) => void;
  onCreatePage: (input?: {
    title?: string;
    parentId?: string | null;
    visibility?: PageVisibility;
  }) => Promise<unknown>;
  onDuplicatePage: (page: PageNode) => Promise<unknown>;
  onToggleFavorite: (page: PageNode) => Promise<unknown>;
}

const CATEGORY_ICON: Record<CommandCategory, React.ReactNode> = {
  Navigation: <Layers className="h-3.5 w-3.5 text-muted-foreground" />,
  Page: <FileText className="h-3.5 w-3.5 text-muted-foreground" />,
  Editor: <Terminal className="h-3.5 w-3.5 text-accent" />,
  Productivity: <Zap className="h-3.5 w-3.5 text-muted-foreground" />,
};

export function CommandPaletteDialog({
  activeWorkspace,
  workspaces,
  activePages,
  favoritePages,
  recentVisitedPages,
  onSwitchWorkspace,
  onCreatePage,
  onDuplicatePage,
  onToggleFavorite,
}: CommandPaletteDialogProps) {
  const open = useShellStore((s) => s.commandPaletteOpen);
  const setOpen = useShellStore((s) => s.setCommandPaletteOpen);
  const activeRoute = useShellStore((s) => s.activeRoute);
  const lastActivePageId = useShellStore((s) => s.lastActivePageId);
  const navigate = useShellStore((s) => s.navigate);
  const setSearchOpen = useShellStore((s) => s.setSearchOpen);
  const openTasksView = useShellStore((s) => s.openTasksView);
  const openSettings = useShellStore((s) => s.openSettings);
  const openTimer = useProductivityStore((s) => s.openTimer);
  const editorActions = useEditorActionsStore((s) => s.activeEditor);

  const [query, setQuery] = React.useState('');
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  React.useEffect(() => {
    if (open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  const commandCtx = React.useMemo<CommandContext>(
    () => ({
      activeWorkspace,
      workspaces,
      activePages,
      favoritePages,
      recentVisitedPages,
      activeRoute,
      lastActivePageId,
      editorActions,
      navigate,
      switchWorkspace: onSwitchWorkspace,
      createPage: onCreatePage,
      duplicatePage: onDuplicatePage,
      toggleFavorite: onToggleFavorite,
      openGlobalSearch: () => {
        setSearchOpen(true);
      },
      openTaskManager: () => {
        openTasksView('all');
      },
      openTimer,
      openSettings: () => {
        openSettings('appearance');
      },
    }),
    [
      activeWorkspace,
      workspaces,
      activePages,
      favoritePages,
      recentVisitedPages,
      activeRoute,
      lastActivePageId,
      editorActions,
      navigate,
      onSwitchWorkspace,
      onCreatePage,
      onDuplicatePage,
      onToggleFavorite,
      setSearchOpen,
      openTasksView,
      openTimer,
      openSettings,
    ],
  );

  const availableCommands = React.useMemo(
    () => buildCommandRegistry(commandCtx),
    [commandCtx],
  );

  const filteredCommands = React.useMemo(
    () => filterPaletteCommands(availableCommands, query),
    [availableCommands, query],
  );

  const grouped = React.useMemo(
    () => groupCommandsByCategory(filteredCommands),
    [filteredCommands],
  );

  const flatCommands = React.useMemo<PaletteCommand[]>(
    () => grouped.flatMap((g) => g.commands),
    [grouped],
  );

  React.useEffect(() => {
    setSelectedIndex(0);
  }, [flatCommands.length]);

  const executeSelected = React.useCallback(
    (cmd: PaletteCommand | undefined) => {
      if (!cmd) return;
      setOpen(false);
      void Promise.resolve(cmd.execute(commandCtx));
    },
    [commandCtx, setOpen],
  );

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (flatCommands.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % flatCommands.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + flatCommands.length) % flatCommands.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeSelected(flatCommands[selectedIndex]);
    }
  };

  let runningIndex = 0;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        hideCloseButton
        className="max-w-xl gap-0 overflow-hidden p-0"
        aria-label="Command Palette"
      >
        <DialogTitle className="sr-only">Command Palette</DialogTitle>
        <DialogDescription className="sr-only">
          Run navigation, page, editor, and productivity commands
        </DialogDescription>

        {/* Search Input */}
        <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
          <CommandIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command (e.g. Create page, Insert code block, Pomodoro)..."
            aria-label="Command palette search"
            className="h-8 border-none bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
            autoFocus
          />
          <Kbd>Esc</Kbd>
        </div>

        {/* Grouped Command List */}
        <div
          className="max-h-[380px] overflow-y-auto p-2"
          role="listbox"
          aria-label="Available commands"
        >
          {flatCommands.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-foreground">No matching commands</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Try another command name or clear your filter.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {grouped.map((group) => (
                <div key={group.category} className="space-y-1">
                  <div className="px-2 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.category}
                  </div>
                  {group.commands.map((cmd) => {
                    const idx = runningIndex;
                    runningIndex += 1;
                    const isSelected = idx === selectedIndex;
                    return (
                      <button
                        key={cmd.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => {
                          setSelectedIndex(idx);
                        }}
                        onClick={() => {
                          executeSelected(cmd);
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors',
                          isSelected
                            ? 'bg-surface-hover ring-1 ring-border'
                            : 'hover:bg-surface-hover/60',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border-subtle bg-background">
                            {CATEGORY_ICON[cmd.category]}
                          </div>
                          <div className="min-w-0">
                            <div className="truncate text-[13px] font-medium text-foreground">
                              {cmd.label}
                            </div>
                            {cmd.subtitle && (
                              <div className="truncate text-[11px] text-muted-foreground">
                                {cmd.subtitle}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {cmd.shortcut?.map((key) => (
                            <Kbd key={key}>{key}</Kbd>
                          ))}
                          {isSelected && (
                            <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border-subtle bg-surface px-3.5 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> Navigate
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" /> Execute
            </span>
          </div>
          <span>
            {flatCommands.length}{' '}
            {flatCommands.length === 1 ? 'command' : 'commands'}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
