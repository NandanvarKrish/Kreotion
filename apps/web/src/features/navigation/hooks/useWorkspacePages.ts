import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  normalizeTagName,
  type PageNode,
  type PageVisibility,
  type RecentPageEntry,
} from '@kreotion/shared';
import {
  clearRecentPagesRecord,
  createPageRecord,
  createWorkspaceTagRecord,
  deleteWorkspaceTagRecord,
  duplicatePageRecord,
  fetchRecentPages,
  fetchWorkspacePages,
  fetchWorkspaceTags,
  movePageToTrashRecord,
  permanentlyDeletePageRecord,
  recordPageOpenRecord,
  removeRecentPageRecord,
  renamePageRecord,
  renameWorkspaceTagRecord,
  restorePageFromTrashRecord,
  togglePageFavoriteRecord,
  updatePageTagsRecord,
} from '@/features/navigation/services/pages.service';
import { useShellStore } from '@/stores/shell.store';

export const pageKeys = {
  workspace: (workspaceId: string) => ['pages', workspaceId] as const,
};

export const tagKeys = {
  workspace: (workspaceId: string) => ['tags', workspaceId] as const,
};

export const recentKeys = {
  workspace: (workspaceId: string) => ['recent', workspaceId] as const,
};

export function useWorkspacePages(workspaceId: string | null) {
  const queryClient = useQueryClient();
  const navigate = useShellStore((s) => s.navigate);
  const activeRoute = useShellStore((s) => s.activeRoute);
  const setPageExpanded = useShellStore((s) => s.setPageExpanded);
  const selectedTags = useShellStore((s) => s.selectedTags);
  const setSelectedTags = useShellStore((s) => s.setSelectedTags);

  const query = useQuery({
    queryKey: pageKeys.workspace(workspaceId ?? 'none'),
    queryFn: () => {
      if (!workspaceId) {
        throw new Error('Workspace ID is required');
      }
      return fetchWorkspacePages(workspaceId);
    },
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const tagsQuery = useQuery({
    queryKey: tagKeys.workspace(workspaceId ?? 'none'),
    queryFn: () => {
      if (!workspaceId) {
        throw new Error('Workspace ID is required');
      }
      return fetchWorkspaceTags(workspaceId);
    },
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const recentQuery = useQuery({
    queryKey: recentKeys.workspace(workspaceId ?? 'none'),
    queryFn: () => {
      if (!workspaceId) {
        throw new Error('Workspace ID is required');
      }
      return fetchRecentPages(workspaceId);
    },
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const pages = React.useMemo(() => query.data ?? [], [query.data]);
  const workspaceTags = React.useMemo(() => tagsQuery.data ?? [], [tagsQuery.data]);
  const recentVisitedPages = React.useMemo(() => recentQuery.data ?? [], [recentQuery.data]);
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
      void queryClient.invalidateQueries({ queryKey: tagKeys.workspace(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: recentKeys.workspace(workspaceId) });
      void queryClient.invalidateQueries({ queryKey: ['tasks', workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['search'] });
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
    mutationFn: async (pageId: string) => {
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
      const list = [...idsToTrash];
      await movePageToTrashRecord(list);
      return list;
    },
    onSuccess: (trashedIds) => {
      invalidate();
      if (activeRoute.kind === 'page' && trashedIds.includes(activeRoute.pageId)) {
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

  const updatePageTagsMutation = useMutation({
    mutationFn: ({ pageId, tags }: { pageId: string; tags: string[] }) =>
      updatePageTagsRecord(pageId, tags),
    onSuccess: invalidate,
  });

  const createTagMutation = useMutation({
    mutationFn: (tag: string) => {
      if (!workspaceId) throw new Error('Active workspace is required');
      return createWorkspaceTagRecord(workspaceId, tag);
    },
    onSuccess: (updated) => {
      if (workspaceId) {
        queryClient.setQueryData(tagKeys.workspace(workspaceId), updated);
      }
    },
  });

  const renameTagMutation = useMutation({
    mutationFn: ({ oldTag, newTag }: { oldTag: string; newTag: string }) => {
      if (!workspaceId) throw new Error('Active workspace is required');
      return renameWorkspaceTagRecord(workspaceId, oldTag, newTag);
    },
    onSuccess: (updated, { oldTag, newTag }) => {
      const normalizedOld = normalizeTagName(oldTag) ?? oldTag;
      const normalizedNew = normalizeTagName(newTag) ?? newTag;
      if (selectedTags.includes(normalizedOld)) {
        const nextSelected = selectedTags.map((t) =>
          t === normalizedOld ? normalizedNew : t,
        );
        setSelectedTags([...new Set(nextSelected)]);
      }
      if (workspaceId) {
        queryClient.setQueryData(tagKeys.workspace(workspaceId), updated);
      }
      invalidate();
    },
  });

  const deleteTagMutation = useMutation({
    mutationFn: (tag: string) => {
      if (!workspaceId) throw new Error('Active workspace is required');
      return deleteWorkspaceTagRecord(workspaceId, tag);
    },
    onSuccess: (updated, deletedTag) => {
      const normalizedDeleted = normalizeTagName(deletedTag) ?? deletedTag;
      if (selectedTags.includes(normalizedDeleted)) {
        setSelectedTags(selectedTags.filter((t) => t !== normalizedDeleted));
      }
      if (workspaceId) {
        queryClient.setQueryData(tagKeys.workspace(workspaceId), updated);
      }
      invalidate();
    },
  });

  const recordOpenMutation = useMutation({
    mutationFn: (pageId: string) => recordPageOpenRecord(pageId),
    onSuccess: (recorded) => {
      queryClient.setQueryData<RecentPageEntry[]>(
        recentKeys.workspace(recorded.workspaceId),
        (prev) => {
          const rest = (prev ?? []).filter((item) => item.pageId !== recorded.pageId);
          return [recorded, ...rest].slice(0, 25);
        },
      );
    },
  });

  const removeRecentMutation = useMutation({
    mutationFn: (pageId: string) => {
      if (!workspaceId) throw new Error('Active workspace is required');
      return removeRecentPageRecord(workspaceId, pageId);
    },
    onSuccess: (updated) => {
      if (workspaceId) {
        queryClient.setQueryData(recentKeys.workspace(workspaceId), updated);
      }
    },
  });

  const clearRecentMutation = useMutation({
    mutationFn: () => {
      if (!workspaceId) throw new Error('Active workspace is required');
      return clearRecentPagesRecord(workspaceId);
    },
    onSuccess: () => {
      if (workspaceId) {
        queryClient.setQueryData(recentKeys.workspace(workspaceId), []);
      }
    },
  });

  const recordOpenMutate = recordOpenMutation.mutateAsync;
  const recordPageOpen = React.useCallback(
    (pageId: string) => recordOpenMutate(pageId),
    [recordOpenMutate],
  );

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
    recentVisitedPages,
    workspaceTags,
    isLoading: query.isLoading,
    tagsLoading: tagsQuery.isLoading,
    recentLoading: recentQuery.isLoading,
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
    updatePageTags: (pageId: string, tags: string[]) =>
      updatePageTagsMutation.mutateAsync({ pageId, tags }),
    createTag: (tag: string) => createTagMutation.mutateAsync(tag),
    renameTag: (oldTag: string, newTag: string) =>
      renameTagMutation.mutateAsync({ oldTag, newTag }),
    deleteTag: (tag: string) => deleteTagMutation.mutateAsync(tag),
    recordPageOpen,
    removeRecentPage: (pageId: string) => removeRecentMutation.mutateAsync(pageId),
    clearRecentPages: () => clearRecentMutation.mutateAsync(),
    getPageAncestors,
  };
}
