import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PageNode, PageVisibility } from '@kreotion/shared';
import { getSupabaseClient } from '@/lib/supabase';
import {
  createPageRecord,
  duplicatePageRecord,
  fetchWorkspacePages,
  movePageToTrashRecord,
  permanentlyDeletePageRecord,
  renamePageRecord,
  restorePageFromTrashRecord,
  togglePageFavoriteRecord,
} from '@/features/navigation/services/pages.service';
import { useShellStore } from '@/stores/shell.store';

export const pageKeys = {
  workspace: (workspaceId: string) => ['pages', workspaceId] as const,
};

export function useWorkspacePages(workspaceId: string | null) {
  const queryClient = useQueryClient();
  const navigate = useShellStore((s) => s.navigate);
  const activeRoute = useShellStore((s) => s.activeRoute);
  const setPageExpanded = useShellStore((s) => s.setPageExpanded);

  const query = useQuery({
    queryKey: pageKeys.workspace(workspaceId ?? 'none'),
    queryFn: () => {
      if (!workspaceId) {
        throw new Error('Workspace ID is required');
      }
      return fetchWorkspacePages(workspaceId);
    },
    enabled: Boolean(workspaceId),
  });

  // Supabase Realtime sync for workspace pages
  React.useEffect(() => {
    if (!workspaceId) return;
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel(`workspace-pages:${workspaceId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'pages',
          filter: `workspace_id=eq.${workspaceId}`,
        },
        () => {
          void queryClient.invalidateQueries({
            queryKey: pageKeys.workspace(workspaceId),
          });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient, workspaceId]);

  const pages = React.useMemo(() => query.data ?? [], [query.data]);
  const activePages = React.useMemo(() => pages.filter((p) => !p.isDeleted), [pages]);
  const trashedPages = React.useMemo(() => pages.filter((p) => p.isDeleted), [pages]);
  const favoritePages = React.useMemo(
    () => activePages.filter((p) => p.isFavorite),
    [activePages],
  );
  const recentPages = React.useMemo(
    () =>
      [...activePages].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    [activePages],
  );

  const invalidate = React.useCallback(() => {
    if (workspaceId) {
      void queryClient.invalidateQueries({ queryKey: pageKeys.workspace(workspaceId) });
    }
  }, [queryClient, workspaceId]);

  const createMutation = useMutation({
    mutationFn: (input?: {
      title?: string;
      parentId?: string | null;
      visibility?: PageVisibility;
    }) => {
      if (!workspaceId) throw new Error('Active workspace is required');
      return createPageRecord({
        workspaceId,
        ...(input?.title !== undefined ? { title: input.title } : {}),
        ...(input?.parentId !== undefined ? { parentId: input.parentId } : {}),
        ...(input?.visibility !== undefined ? { visibility: input.visibility } : {}),
      });
    },
    onSuccess: (created, variables) => {
      invalidate();
      if (variables?.parentId) {
        setPageExpanded(variables.parentId, true);
      }
      navigate({ kind: 'page', pageId: created.id });
    },
  });

  const renameMutation = useMutation({
    mutationFn: ({ pageId, title }: { pageId: string; title: string }) =>
      renamePageRecord(pageId, title),
    onSuccess: invalidate,
  });

  const favoriteMutation = useMutation({
    mutationFn: (page: PageNode) =>
      togglePageFavoriteRecord(page.id, page.isFavorite),
    onSuccess: invalidate,
  });

  const duplicateMutation = useMutation({
    mutationFn: (page: PageNode) => duplicatePageRecord(page),
    onSuccess: (copy) => {
      invalidate();
      navigate({ kind: 'page', pageId: copy.id });
    },
  });

  const trashMutation = useMutation({
    mutationFn: (pageId: string) => {
      const idsToTrash = new Set<string>([pageId]);
      let added = true;
      while (added) {
        added = false;
        for (const p of pages) {
          if (p.parentId && idsToTrash.has(p.parentId) && !idsToTrash.has(p.id)) {
            idsToTrash.add(p.id);
            added = true;
          }
        }
      }
      return movePageToTrashRecord([...idsToTrash]);
    },
    onSuccess: (_data, pageId) => {
      invalidate();
      if (activeRoute.kind === 'page' && activeRoute.pageId === pageId) {
        navigate({ kind: 'home' });
      }
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (pageId: string) => {
      const target = pages.find((p) => p.id === pageId);
      const parentStillTrashed = Boolean(
        target?.parentId &&
          pages.some((p) => p.id === target.parentId && p.isDeleted),
      );
      return restorePageFromTrashRecord(pageId, parentStillTrashed);
    },
    onSuccess: invalidate,
  });

  const permanentDeleteMutation = useMutation({
    mutationFn: (pageId: string) => permanentlyDeletePageRecord(pageId),
    onSuccess: invalidate,
  });

  const getPageAncestors = React.useCallback(
    (pageId: string): PageNode[] => {
      const result: PageNode[] = [];
      let current = activePages.find((p) => p.id === pageId);
      const visited = new Set<string>();
      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        result.unshift(current);
        current = current.parentId
          ? activePages.find((p) => p.id === current?.parentId)
          : undefined;
      }
      return result;
    },
    [activePages],
  );

  return {
    pages,
    activePages,
    trashedPages,
    favoritePages,
    recentPages,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    createPage: createMutation.mutateAsync,
    renamePage: (pageId: string, title: string) =>
      renameMutation.mutateAsync({ pageId, title }),
    toggleFavorite: (page: PageNode) => favoriteMutation.mutateAsync(page),
    duplicatePage: (page: PageNode) => duplicateMutation.mutateAsync(page),
    movePageToTrash: (pageId: string) => trashMutation.mutateAsync(pageId),
    restorePageFromTrash: (pageId: string) => restoreMutation.mutateAsync(pageId),
    permanentlyDeletePage: (pageId: string) =>
      permanentDeleteMutation.mutateAsync(pageId),
    getPageAncestors,
  };
}
