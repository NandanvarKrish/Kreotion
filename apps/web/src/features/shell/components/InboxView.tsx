import * as React from 'react';
import { AlertTriangle, CheckCheck, Inbox, RotateCcw } from 'lucide-react';
import type { NotificationItem } from '@kreotion/shared';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { useShellStore } from '@/stores/shell.store';
import { cn, formatRelativeTime } from '@/lib/utils';

interface InboxViewProps {
  items: NotificationItem[];
  unreadCount: number;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  onMarkRead: (id: string) => Promise<unknown>;
  onMarkAllRead: () => Promise<unknown>;
}

export function InboxView({
  items,
  unreadCount,
  isLoading,
  error,
  onRetry,
  onMarkRead,
  onMarkAllRead,
}: InboxViewProps) {
  const navigate = useShellStore((s) => s.navigate);
  const [filter, setFilter] = React.useState<'all' | 'unread'>('all');

  const visibleItems = React.useMemo(
    () => (filter === 'unread' ? items.filter((i) => !i.isRead) : items),
    [items, filter],
  );

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-4 py-8 sm:px-8">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Inbox</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Mentions, comment replies, and updates across your workspace.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
            <button
              type="button"
              onClick={() => {
                setFilter('all');
              }}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                filter === 'all'
                  ? 'bg-background text-foreground shadow-subtle'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter('unread');
              }}
              className={cn(
                'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                filter === 'unread'
                  ? 'bg-background text-foreground shadow-subtle'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              Unread ({unreadCount})
            </button>
          </div>
          {unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                void onMarkAllRead();
              }}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <EmptyState
          icon={<AlertTriangle className="h-4 w-4 text-destructive" />}
          title="Unable to load notifications"
          description={error.message}
          action={
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </Button>
          }
        />
      ) : isLoading ? (
        <Card>
          <CardContent className="space-y-4 p-4">
            {[1, 2, 3].map((slot) => (
              <div key={slot} className="flex items-start gap-3">
                <Skeleton className="h-8 w-8 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : visibleItems.length === 0 ? (
        <EmptyState
          icon={<Inbox className="h-4 w-4" />}
          title={filter === 'unread' ? 'All caught up' : 'Your inbox is empty'}
          description={
            filter === 'unread'
              ? 'You have no unread mentions or updates.'
              : 'Notifications for @mentions, comments, and shared pages will appear here.'
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border-subtle p-0">
            {visibleItems.map((item) => {
              const initials = item.actorName
                .split(' ')
                .filter(Boolean)
                .map((p) => p.charAt(0))
                .join('')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={item.id}
                  className={cn(
                    'flex items-start gap-3.5 p-4 transition-colors hover:bg-surface-hover/50',
                    !item.isRead && 'bg-accent/[0.03]',
                  )}
                >
                  <Avatar className="mt-0.5 h-8 w-8">
                    <AvatarFallback>{initials || 'W'}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[13px] font-medium text-foreground">
                        {item.title}
                      </span>
                      {!item.isRead && <Badge variant="accent">Unread</Badge>}
                    </div>
                    {item.description && (
                      <p className="mt-1 text-[13px] text-muted-foreground">
                        {item.description}
                      </p>
                    )}
                    <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                      <span>{formatRelativeTime(item.createdAt)}</span>
                      {item.resourceType === 'page' && (
                        <button
                          type="button"
                          onClick={() => {
                            void onMarkRead(item.id);
                            navigate({ kind: 'page', pageId: item.resourceId });
                          }}
                          className="font-medium text-accent hover:underline"
                        >
                          Open page
                        </button>
                      )}
                      {!item.isRead && (
                        <button
                          type="button"
                          onClick={() => {
                            void onMarkRead(item.id);
                          }}
                          className="hover:text-foreground"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
