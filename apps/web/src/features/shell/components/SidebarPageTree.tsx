import * as React from 'react';
import {
  ChevronRight,
  Copy,
  MoreHorizontal,
  Pencil,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { compareOrderKeys, type PageNode, type PageVisibility } from '@kreotion/shared';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@/components/ui/context-menu';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { PageIcon } from '@/features/shell/components/PageIcon';
import { useShellStore } from '@/stores/shell.store';
import { cn } from '@/lib/utils';

export interface PageTreeActions {
  onCreatePage: (input?: {
    title?: string;
    parentId?: string | null;
    visibility?: PageVisibility;
  }) => Promise<unknown>;
  onRenamePage: (pageId: string, title: string) => Promise<unknown>;
  onToggleFavorite: (page: PageNode) => Promise<unknown>;
  onDuplicatePage: (page: PageNode) => Promise<unknown>;
  onMovePageToTrash: (pageId: string) => Promise<unknown>;
}

interface SidebarPageTreeProps {
  pages: PageNode[];
  actions: PageTreeActions;
  parentId?: string | null;
  depth?: number;
  emptyLabel?: string;
  childrenByParent?: Map<string | null, PageNode[]>;
}

function buildChildrenByParentMap(
  pages: PageNode[],
): Map<string | null, PageNode[]> {
  const map = new Map<string | null, PageNode[]>();
  for (const page of pages) {
    const key = page.parentId ?? null;
    const list = map.get(key);
    if (list) {
      list.push(page);
    } else {
      map.set(key, [page]);
    }
  }
  for (const list of map.values()) {
    list.sort((a, b) => compareOrderKeys(a.orderKey, b.orderKey));
  }
  return map;
}

export function SidebarPageTree({
  pages,
  actions,
  parentId = null,
  depth = 0,
  emptyLabel,
  childrenByParent,
}: SidebarPageTreeProps) {
  const computedChildrenMap = React.useMemo(
    () => childrenByParent ?? buildChildrenByParentMap(pages),
    [childrenByParent, pages],
  );
  const siblings = React.useMemo(
    () => computedChildrenMap.get(parentId) ?? [],
    [computedChildrenMap, parentId],
  );

  if (siblings.length === 0 && depth === 0 && emptyLabel) {
    return (
      <p className="px-2 py-1.5 text-xs text-sidebar-muted">{emptyLabel}</p>
    );
  }

  return (
    <div className="space-y-0.5" role={depth === 0 ? 'tree' : 'group'}>
      {siblings.map((page) => (
        <SidebarPageTreeNode
          key={page.id}
          page={page}
          childrenByParent={computedChildrenMap}
          actions={actions}
          depth={depth}
        />
      ))}
    </div>
  );
}

interface SidebarPageTreeNodeProps {
  page: PageNode;
  childrenByParent: Map<string | null, PageNode[]>;
  actions: PageTreeActions;
  depth: number;
}

const SidebarPageTreeNode = React.memo(function SidebarPageTreeNode({
  page,
  childrenByParent,
  actions,
  depth,
}: SidebarPageTreeNodeProps) {
  const activeRoute = useShellStore((s) => s.activeRoute);
  const navigate = useShellStore((s) => s.navigate);
  const expandedPageIds = useShellStore((s) => s.expandedPageIds);
  const togglePageExpanded = useShellStore((s) => s.togglePageExpanded);

  const [isRenaming, setIsRenaming] = React.useState(false);
  const [draftTitle, setDraftTitle] = React.useState(page.title);
  const isRenamingRef = React.useRef(false);
  isRenamingRef.current = isRenaming;

  const children = childrenByParent.get(page.id) ?? [];
  const hasChildren = children.length > 0;
  const isExpanded = Boolean(expandedPageIds[page.id]);
  const isActive = activeRoute.kind === 'page' && activeRoute.pageId === page.id;

  const startRenaming = React.useCallback(() => {
    isRenamingRef.current = true;
    window.requestAnimationFrame(() => {
      setIsRenaming(true);
    });
  }, []);

  const commitRename = () => {
    setIsRenaming(false);
    isRenamingRef.current = false;
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== page.title) {
      void actions.onRenamePage(page.id, trimmed).catch(() => {
        setDraftTitle(page.title);
      });
    } else {
      setDraftTitle(page.title);
    }
  };

  React.useEffect(() => {
    setDraftTitle(page.title);
  }, [page.title]);

  return (
    <div>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div
            role="treeitem"
            aria-expanded={hasChildren ? isExpanded : undefined}
            aria-selected={isActive}
            style={{ paddingLeft: `${String(depth * 12 + 6)}px` }}
            className={cn(
              'group flex h-7 items-center gap-1 rounded-md pr-1.5 text-[13px] transition-colors',
              isActive
                ? 'bg-sidebar-active font-medium text-foreground'
                : 'text-sidebar-foreground hover:bg-sidebar-hover hover:text-foreground',
            )}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (hasChildren) {
                  togglePageExpanded(page.id);
                }
              }}
              className={cn(
                'flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-surface-active',
                !hasChildren && 'opacity-30 hover:bg-transparent',
              )}
              aria-label={isExpanded ? 'Collapse subpages' : 'Expand subpages'}
              tabIndex={hasChildren ? 0 : -1}
            >
              <ChevronRight
                className={cn(
                  'h-3 w-3 text-sidebar-muted transition-transform duration-150',
                  hasChildren && isExpanded && 'rotate-90',
                )}
              />
            </button>

            {isRenaming ? (
              <Input
                value={draftTitle}
                onChange={(e) => {
                  setDraftTitle(e.target.value);
                }}
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitRename();
                  if (e.key === 'Escape') {
                    setDraftTitle(page.title);
                    setIsRenaming(false);
                  }
                }}
                className="h-6 px-1.5 text-[13px]"
                autoFocus
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  navigate({ kind: 'page', pageId: page.id });
                }}
                className="flex min-w-0 flex-1 items-center gap-1.5 py-0.5 text-left focus-visible:outline-none"
              >
                <PageIcon
                  icon={page.icon}
                  className={cn(
                    'h-3.5 w-3.5',
                    isActive ? 'text-foreground' : 'text-sidebar-muted',
                  )}
                />
                <span className="truncate">{page.title}</span>
              </button>
            )}

            <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                    }}
                    className="flex h-5 w-5 items-center justify-center rounded text-sidebar-muted hover:bg-surface-active hover:text-foreground"
                    aria-label={`More actions for ${page.title}`}
                  >
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="w-48"
                  onCloseAutoFocus={(e) => {
                    if (isRenamingRef.current) {
                      e.preventDefault();
                    }
                  }}
                >
                  <DropdownMenuItem
                    onSelect={() => {
                      void actions.onToggleFavorite(page).catch(() => undefined);
                    }}
                  >
                    <Star className="h-3.5 w-3.5 text-muted-foreground" />
                    {page.isFavorite ? 'Remove favorite' : 'Add to favorites'}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={startRenaming}
                  >
                    <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      void actions.onDuplicatePage(page);
                    }}
                  >
                    <Copy className="h-3.5 w-3.5 text-muted-foreground" />
                    Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    destructive
                    onSelect={() => {
                      void actions.onMovePageToTrash(page.id);
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Move to trash
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  void actions.onCreatePage({
                    parentId: page.id,
                    visibility: page.visibility,
                  });
                }}
                className="flex h-5 w-5 items-center justify-center rounded text-sidebar-muted hover:bg-surface-active hover:text-foreground"
                aria-label={`Add subpage to ${page.title}`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </ContextMenuTrigger>

        <ContextMenuContent
          onCloseAutoFocus={(e) => {
            if (isRenamingRef.current) {
              e.preventDefault();
            }
          }}
        >
          <ContextMenuItem
            onSelect={() => {
              void actions
                .onCreatePage({
                  parentId: page.id,
                  visibility: page.visibility,
                })
                .catch(() => undefined);
            }}
          >
            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
            New sub-page
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              void actions.onToggleFavorite(page).catch(() => undefined);
            }}
          >
            <Star className="h-3.5 w-3.5 text-muted-foreground" />
            {page.isFavorite ? 'Remove favorite' : 'Add to favorites'}
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={startRenaming}
          >
            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
            Rename
          </ContextMenuItem>
          <ContextMenuItem
            onSelect={() => {
              void actions.onDuplicatePage(page);
            }}
          >
            <Copy className="h-3.5 w-3.5 text-muted-foreground" />
            Duplicate
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            destructive
            onSelect={() => {
              void actions.onMovePageToTrash(page.id);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Move to trash
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {hasChildren && isExpanded && (
        <SidebarPageTree
          pages={children}
          childrenByParent={childrenByParent}
          actions={actions}
          parentId={page.id}
          depth={depth + 1}
        />
      )}
    </div>
  );
});
