import * as React from 'react';
import { ChevronRight, Trash2, X } from 'lucide-react';
import type { RecentPageEntry } from '@kreotion/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { cn, formatPageLocation, formatRelativeTime } from '@/lib/utils';

interface SidebarRecentSectionProps {
  recentPages: RecentPageEntry[];
  onRemoveRecentPage?: (pageId: string) => Promise<unknown>;
  onClearRecentPages?: () => Promise<unknown>;
}

export function SidebarRecentSection({
  recentPages,
  onRemoveRecentPage,
  onClearRecentPages,
}: SidebarRecentSectionProps) {
  const activeRoute = useShellStore((s) => s.activeRoute);
  const navigate = useShellStore((s) => s.navigate);

  const [expanded, setExpanded] = React.useState(true);
  const [confirmClearOpen, setConfirmClearOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [clearError, setClearError] = React.useState<string | null>(null);

  const handleConfirmClear = React.useCallback(async () => {
    if (!onClearRecentPages) return;
    setBusy(true);
    setClearError(null);
    try {
      await onClearRecentPages();
      setConfirmClearOpen(false);
    } catch (err) {
      setClearError(err instanceof Error ? err.message : 'Unable to clear recent history');
    } finally {
      setBusy(false);
    }
  }, [onClearRecentPages]);

  return (
    <section aria-label="Recent pages">
      <div className="mb-1 flex items-center justify-between px-2">
        <button
          type="button"
          onClick={() => {
            setExpanded((prev) => !prev);
          }}
          className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted hover:text-foreground"
        >
          <ChevronRight
            className={cn(
              'h-3 w-3 transition-transform',
              expanded && 'rotate-90',
            )}
          />
          <span>Recent</span>
          {recentPages.length > 0 && (
            <span className="ml-0.5 text-[10px] font-normal text-sidebar-muted">
              ({recentPages.length})
            </span>
          )}
        </button>

        {recentPages.length > 0 && onClearRecentPages && (
          <button
            type="button"
            onClick={() => {
              setConfirmClearOpen(true);
            }}
            aria-label="Clear recent history"
            className="rounded px-1.5 py-0.5 text-[10px] font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-foreground"
          >
            Clear
          </button>
        )}
      </div>

      {expanded && (
        <div className="space-y-0.5 px-1">
          {recentPages.length === 0 ? (
            <p className="px-2 py-1 text-xs text-sidebar-muted">
              No recently opened pages yet.
            </p>
          ) : (
            recentPages.slice(0, 8).map((entry) => {
              const isActive =
                activeRoute.kind === 'page' && activeRoute.pageId === entry.pageId;
              return (
                <div
                  key={entry.pageId}
                  className={cn(
                    'group flex items-center justify-between gap-1 rounded-md px-2 py-1 text-xs transition-colors',
                    isActive
                      ? 'bg-sidebar-active font-medium text-foreground'
                      : 'text-sidebar-foreground hover:bg-sidebar-hover',
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      navigate({ kind: 'page', pageId: entry.pageId });
                    }}
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                    title={`${entry.title} — ${formatPageLocation(entry.filePath, entry.workspaceName)}`}
                  >
                    <PageIcon
                      icon={entry.icon}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sidebar-muted"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] leading-tight">
                        {entry.title}
                      </div>
                      <div className="truncate text-[10px] text-sidebar-muted">
                        {formatPageLocation(entry.filePath, entry.workspaceName)} ·{' '}
                        {formatRelativeTime(entry.lastOpenedAt)}
                      </div>
                    </div>
                  </button>

                  {onRemoveRecentPage && (
                    <button
                      type="button"
                      onClick={() => {
                        void onRemoveRecentPage(entry.pageId);
                      }}
                      aria-label={`Remove ${entry.title} from recent`}
                      className="shrink-0 rounded p-0.5 text-sidebar-muted opacity-0 transition-opacity hover:bg-surface-active hover:text-foreground group-focus-within:opacity-100 group-hover:opacity-100"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      <Dialog open={confirmClearOpen} onOpenChange={setConfirmClearOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Clear recent pages history?</DialogTitle>
            <DialogDescription>
              This removes all {recentPages.length} recent page{' '}
              {recentPages.length === 1 ? 'entry' : 'entries'} from your activity log. Your
              actual workspace pages and Markdown files will not be deleted.
            </DialogDescription>
          </DialogHeader>
          {clearError && <p className="text-xs text-destructive">{clearError}</p>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmClearOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() => {
                void handleConfirmClear();
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear history
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
