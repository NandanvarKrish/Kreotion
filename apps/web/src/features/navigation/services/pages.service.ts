import type { PageNode, PageVisibility, SearchResultPage } from '@kreotion/shared';
import { apiRequest } from '@/lib/api-client';

export async function fetchWorkspacePages(workspaceId: string): Promise<PageNode[]> {
  return apiRequest<PageNode[]>(`/api/workspaces/${workspaceId}/pages`);
}

export interface CreatePageInput {
  workspaceId: string;
  title?: string;
  parentId?: string | null;
  visibility?: PageVisibility;
}

export async function createPageRecord(input: CreatePageInput): Promise<{ id: string }> {
  return apiRequest<PageNode>(`/api/workspaces/${input.workspaceId}/pages`, {
    method: 'POST',
    body: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
    },
  });
}

export async function renamePageRecord(pageId: string, title: string): Promise<void> {
  await apiRequest<PageNode>(`/api/pages/${pageId}`, {
    method: 'PATCH',
    body: { title: title.trim() || 'Untitled' },
  });
}

export async function togglePageFavoriteRecord(
  pageId: string,
  currentlyFavorite: boolean,
): Promise<void> {
  await apiRequest<PageNode>(`/api/pages/${pageId}`, {
    method: 'PATCH',
    body: { isFavorite: !currentlyFavorite },
  });
}

export async function duplicatePageRecord(source: PageNode): Promise<{ id: string }> {
  return apiRequest<PageNode>(`/api/pages/${source.id}/duplicate`, {
    method: 'POST',
  });
}

export async function movePageToTrashRecord(pageIds: string[]): Promise<void> {
  await Promise.all(
    pageIds.map((pageId) =>
      apiRequest<PageNode>(`/api/pages/${pageId}`, {
        method: 'PATCH',
        body: { isDeleted: true },
      }),
    ),
  );
}

export async function restorePageFromTrashRecord(
  pageId: string,
  resetParentToRoot: boolean,
): Promise<void> {
  await apiRequest<PageNode>(`/api/pages/${pageId}`, {
    method: 'PATCH',
    body: {
      isDeleted: false,
      ...(resetParentToRoot ? { parentId: null } : {}),
    },
  });
}

export async function permanentlyDeletePageRecord(pageId: string): Promise<void> {
  await apiRequest<{ deleted: boolean }>(`/api/pages/${pageId}`, {
    method: 'DELETE',
  });
}

export async function searchWorkspacePages(
  workspaceId: string,
  query: string,
): Promise<SearchResultPage[]> {
  return apiRequest<SearchResultPage[]>(
    `/api/workspaces/${workspaceId}/search?q=${encodeURIComponent(query)}`,
  );
}
