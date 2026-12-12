import type { PageNode, PageVisibility } from '@kreotion/shared';
import { getSupabaseClient } from '@/lib/supabase';
import { formatSupabaseError } from '@/lib/supabase-error';

function normalizeOpenVisibility(visibility?: PageVisibility): 'workspace' | 'shared' {
  return visibility === 'shared' ? 'shared' : 'workspace';
}

export async function fetchWorkspacePages(workspaceId: string): Promise<PageNode[]> {
  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from('pages')
    .select(
      'id, workspace_id, parent_id, title, icon, kind, visibility, is_favorite, is_deleted, order_key, updated_at, last_edited_by',
    )
    .eq('workspace_id', workspaceId)
    .in('visibility', ['workspace', 'shared'])
    .order('order_key', { ascending: true });

  if (error) throw new Error(formatSupabaseError(error));

  return data.map((row) => ({
    id: row.id,
    workspaceId: row.workspace_id,
    parentId: row.parent_id,
    title: row.title,
    icon: row.icon,
    kind: row.kind,
    visibility: row.visibility,
    isFavorite: row.is_favorite,
    isDeleted: row.is_deleted,
    orderKey: row.order_key,
    updatedAt: row.updated_at,
    lastEditedBy: row.last_edited_by,
    lastEditedByName: 'Workspace',
  }));
}

export interface CreatePageInput {
  workspaceId: string;
  title?: string;
  parentId?: string | null;
  visibility?: PageVisibility;
}

export async function createPageRecord(input: CreatePageInput): Promise<{ id: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('pages')
    .insert({
      workspace_id: input.workspaceId,
      parent_id: input.parentId ?? null,
      title: input.title?.trim() || 'Untitled',
      visibility: normalizeOpenVisibility(input.visibility),
      order_key: `z${String(Date.now())}`,
      is_favorite: false,
      created_by: null,
      last_edited_by: null,
    })
    .select('id')
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data;
}

export async function renamePageRecord(pageId: string, title: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('pages')
    .update({
      title: title.trim() || 'Untitled',
      last_edited_by: null,
    })
    .eq('id', pageId);

  if (error) throw new Error(formatSupabaseError(error));
}

export async function togglePageFavoriteRecord(
  pageId: string,
  currentlyFavorite: boolean,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('pages')
    .update({ is_favorite: !currentlyFavorite })
    .eq('id', pageId);

  if (error) throw new Error(formatSupabaseError(error));
}

export async function duplicatePageRecord(source: PageNode): Promise<{ id: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('pages')
    .insert({
      workspace_id: source.workspaceId,
      parent_id: source.parentId,
      title: `${source.title} (Copy)`,
      icon: source.icon,
      kind: source.kind,
      visibility: normalizeOpenVisibility(source.visibility),
      order_key: `${source.orderKey}1`,
      is_favorite: false,
      created_by: null,
      last_edited_by: null,
    })
    .select('id')
    .single();

  if (error) throw new Error(formatSupabaseError(error));
  return data;
}

export async function movePageToTrashRecord(pageIds: string[]): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('pages')
    .update({
      is_deleted: true,
      deleted_at: new Date().toISOString(),
      deleted_by: null,
      last_edited_by: null,
    })
    .in('id', pageIds);

  if (error) throw new Error(formatSupabaseError(error));
}

export async function restorePageFromTrashRecord(
  pageId: string,
  resetParentToRoot: boolean,
): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('pages')
    .update({
      is_deleted: false,
      deleted_at: null,
      deleted_by: null,
      last_edited_by: null,
      ...(resetParentToRoot ? { parent_id: null } : {}),
    })
    .eq('id', pageId);

  if (error) throw new Error(formatSupabaseError(error));
}

export async function permanentlyDeletePageRecord(pageId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from('pages').delete().eq('id', pageId);
  if (error) throw new Error(formatSupabaseError(error));
}
