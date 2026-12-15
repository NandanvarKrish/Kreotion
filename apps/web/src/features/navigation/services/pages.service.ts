import type {
  CreateWorkspaceTaskInput,
  PageNode,
  PageVisibility,
  RecentPageEntry,
  SearchIndexRebuildResult,
  SearchResultPage,
  UpdateWorkspaceTaskInput,
  WorkspaceTagSummary,
  WorkspaceTask,
} from '@kreotion/shared';
import { apiRequest } from '@/lib/api-client';

export async function fetchWorkspacePages(
  workspaceId: string,
  filterTags?: readonly string[],
): Promise<PageNode[]> {
  const query =
    filterTags && filterTags.length > 0
      ? `?tags=${encodeURIComponent(filterTags.join(','))}`
      : '';
  return apiRequest<PageNode[]>(`/api/workspaces/${workspaceId}/pages${query}`);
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

export async function searchGlobalPages(
  query: string,
  workspaceId?: string,
  limit = 30,
): Promise<SearchResultPage[]> {
  const params = new URLSearchParams({
    q: query,
    limit: String(limit),
  });
  if (workspaceId) {
    params.set('workspaceId', workspaceId);
  }
  return apiRequest<SearchResultPage[]>(`/api/search?${params.toString()}`);
}

export async function rebuildSearchIndexRecord(): Promise<SearchIndexRebuildResult> {
  return apiRequest<SearchIndexRebuildResult>('/api/search/rebuild', {
    method: 'POST',
  });
}

export async function fetchWorkspaceTags(
  workspaceId: string,
): Promise<WorkspaceTagSummary[]> {
  return apiRequest<WorkspaceTagSummary[]>(`/api/workspaces/${workspaceId}/tags`);
}

export async function createWorkspaceTagRecord(
  workspaceId: string,
  tag: string,
): Promise<WorkspaceTagSummary[]> {
  return apiRequest<WorkspaceTagSummary[]>(`/api/workspaces/${workspaceId}/tags`, {
    method: 'POST',
    body: { tag },
  });
}

export async function renameWorkspaceTagRecord(
  workspaceId: string,
  oldTag: string,
  newTag: string,
): Promise<WorkspaceTagSummary[]> {
  return apiRequest<WorkspaceTagSummary[]>(`/api/workspaces/${workspaceId}/tags`, {
    method: 'PATCH',
    body: { oldTag, newTag },
  });
}

export async function deleteWorkspaceTagRecord(
  workspaceId: string,
  tag: string,
): Promise<WorkspaceTagSummary[]> {
  return apiRequest<WorkspaceTagSummary[]>(
    `/api/workspaces/${workspaceId}/tags?tag=${encodeURIComponent(tag)}`,
    { method: 'DELETE' },
  );
}

export async function updatePageTagsRecord(
  pageId: string,
  tags: string[],
): Promise<PageNode> {
  return apiRequest<PageNode>(`/api/pages/${pageId}`, {
    method: 'PATCH',
    body: { tags },
  });
}

export async function fetchRecentPages(
  workspaceId: string,
  limit = 25,
): Promise<RecentPageEntry[]> {
  return apiRequest<RecentPageEntry[]>(
    `/api/workspaces/${workspaceId}/recent?limit=${String(limit)}`,
  );
}

export async function recordPageOpenRecord(pageId: string): Promise<RecentPageEntry> {
  return apiRequest<RecentPageEntry>(`/api/pages/${pageId}/open`, {
    method: 'POST',
  });
}

export async function removeRecentPageRecord(
  workspaceId: string,
  pageId: string,
): Promise<RecentPageEntry[]> {
  return apiRequest<RecentPageEntry[]>(
    `/api/workspaces/${workspaceId}/recent/${encodeURIComponent(pageId)}`,
    { method: 'DELETE' },
  );
}

export async function clearRecentPagesRecord(workspaceId: string): Promise<void> {
  await apiRequest<{ cleared: boolean }>(`/api/workspaces/${workspaceId}/recent`, {
    method: 'DELETE',
  });
}

export async function fetchWorkspaceTasks(
  workspaceId: string,
): Promise<WorkspaceTask[]> {
  return apiRequest<WorkspaceTask[]>(`/api/workspaces/${workspaceId}/tasks`);
}

export async function createWorkspaceTaskRecord(
  workspaceId: string,
  input: CreateWorkspaceTaskInput,
): Promise<WorkspaceTask[]> {
  return apiRequest<WorkspaceTask[]>(`/api/workspaces/${workspaceId}/tasks`, {
    method: 'POST',
    body: input,
  });
}

export async function updateWorkspaceTaskRecord(
  workspaceId: string,
  taskId: string,
  input: UpdateWorkspaceTaskInput,
): Promise<WorkspaceTask[]> {
  return apiRequest<WorkspaceTask[]>(
    `/api/workspaces/${workspaceId}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );
}

export async function deleteWorkspaceTaskRecord(
  workspaceId: string,
  taskId: string,
): Promise<WorkspaceTask[]> {
  return apiRequest<WorkspaceTask[]>(
    `/api/workspaces/${workspaceId}/tasks/${encodeURIComponent(taskId)}`,
    { method: 'DELETE' },
  );
}
