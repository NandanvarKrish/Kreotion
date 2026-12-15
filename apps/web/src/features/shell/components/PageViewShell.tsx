import * as React from 'react';
import { Layers, Plus } from 'lucide-react';
import {
  compareOrderKeys,
  type PageNode,
  type PageVisibility,
  type WorkspaceTagSummary,
} from '@kreotion/shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState } from '@/components/common/EmptyState';
import { PageTagsEditor } from '@/features/navigation/components/PageTagsEditor';

const LazyBlockEditor = React.lazy(() =>
  import('@/features/editor/components/BlockEditor').then((m) => ({
    default: m.BlockEditor,
  })),
);
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { formatRelativeTime } from '@/lib/utils';

interface PageViewShellProps {
  workspaceId: string;
  pageId: string;
  activePages: PageNode[];
  getPageAncestors: (pageId: string) => PageNode[];
  onRenamePage: (pageId: string, title: string) => Promise<unknown>;
  onCreatePage: (input?: {
    parentId?: string | null;
    visibility?: PageVisibility;
  }) => Promise<unknown>;
  workspaceTags?: WorkspaceTagSummary[];
  onUpdatePageTags?: (pageId: string, tags: string[]) => Promise<unknown>;
  onRecordPageOpen?: (pageId: string) => Promise<unknown>;
}

export function PageViewShell({
  workspaceId,
  pageId,
  activePages,
  getPageAncestors,
  onRenamePage,
  onCreatePage,
  workspaceTags = [],
  onUpdatePageTags,
  onRecordPageOpen,
}: PageViewShellProps) {
  const navigate = useShellStore((s) => s.navigate);

  const page = React.useMemo(
    () => activePages.find((p) => p.id === pageId) ?? null,
    [activePages, pageId],
  );

  const childPages = React.useMemo(
    () =>
      activePages
        .filter((p) => p.parentId === pageId)
        .sort((a, b) => compareOrderKeys(a.orderKey, b.orderKey)),
    [activePages, pageId],
  );

  const ancestors = React.useMemo(
    () => (page ? getPageAncestors(page.id) : []),
    [page, getPageAncestors],
  );

  const [titleDraft, setTitleDraft] = React.useState(page?.title ?? '');

  React.useEffect(() => {
    setTitleDraft(page?.title ?? '');
  }, [page?.id, page?.title]);

  const onRecordPageOpenRef = React.useRef(onRecordPageOpen);
  onRecordPageOpenRef.current = onRecordPageOpen;

  const activePageId = page?.id ?? null;
  React.useEffect(() => {
    if (!activePageId || !onRecordPageOpenRef.current) return;
    void onRecordPageOpenRef.current(activePageId).catch(() => undefined);
  }, [activePageId, workspaceId]);

  if (!page) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-12">
        <EmptyState
          icon={<Layers className="h-4 w-4" />}
          title="Page not found"
          description="This page may have been moved to Trash or belongs to another workspace."
          action={
            <Button
              size="sm"
              onClick={() => {
                navigate({ kind: 'home' });
              }}
            >
              Return to Home
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 px-6 py-10 sm:px-14">
      {/* Page Header */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-border bg-surface text-foreground shadow-subtle">
            <PageIcon icon={page.icon} className="h-5 w-5" />
          </div>
          <Badge variant="outline" className="capitalize">
            {page.visibility}
          </Badge>
          <Badge variant="secondary" className="capitalize">
            {page.kind}
          </Badge>
          <span className="text-xs text-muted-foreground">
            Last edited by {page.lastEditedByName} · {formatRelativeTime(page.updatedAt)}
          </span>
        </div>

        <PageTagsEditor
          pageId={page.id}
          pageTags={page.tags ?? []}
          workspaceTags={workspaceTags}
          {...(onUpdatePageTags ? { onUpdatePageTags } : {})}
        />

        <Input
          value={titleDraft}
          maxLength={240}
          onChange={(e) => {
            setTitleDraft(e.target.value);
          }}
          onBlur={() => {
            const normalized = titleDraft.trim() || 'Untitled';
            if (normalized === page.title) {
              setTitleDraft(page.title);
              return;
            }
            void onRenamePage(page.id, titleDraft).catch(() => {
              setTitleDraft(page.title);
            });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.currentTarget.blur();
            }
          }}
          aria-label="Page title"
          className="h-auto border-none bg-transparent px-0 py-1 text-3xl font-bold tracking-tight text-foreground shadow-none focus-visible:ring-0 sm:text-4xl"
        />
      </div>

      {/* Sub-pages */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Sub-pages ({childPages.length})
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void onCreatePage({ parentId: page.id, visibility: page.visibility });
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            Add sub-page
          </Button>
        </div>

        {childPages.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {childPages.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => {
                  navigate({ kind: 'page', pageId: child.id });
                }}
                className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:bg-surface-hover"
              >
                <PageIcon
                  icon={child.icon}
                  className="h-4 w-4 text-muted-foreground"
                />
                <span className="truncate text-[13px] font-medium text-foreground">
                  {child.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tiptap Block-Based Editor */}
      <React.Suspense
        fallback={
          <div className="space-y-3 py-4" aria-label="Loading editor">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        }
      >
        <LazyBlockEditor
          key={page.id}
          workspaceId={workspaceId}
          pageId={page.id}
          editable={true}
          pages={activePages}
          ancestors={ancestors}
          onNavigatePage={(targetPageId) => {
            navigate({ kind: 'page', pageId: targetPageId });
          }}
        />
      </React.Suspense>
    </div>
  );
}
