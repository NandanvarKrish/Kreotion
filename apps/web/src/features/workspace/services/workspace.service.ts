import {
  CreateWorkspaceInputSchema,
  UpdateWorkspaceInputSchema,
  type CreateWorkspaceInput,
  type UpdateWorkspaceInput,
  type WorkspaceSummary,
} from '@kreotion/shared';
import { getSupabaseClient } from '@/lib/supabase';
import { formatSupabaseError } from '@/lib/supabase-error';

export async function fetchOpenWorkspaces(): Promise<WorkspaceSummary[]> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('workspaces')
    .select('id, name, description, slug, icon, created_at, updated_at')
    .eq('is_workspace_open', true)
    .order('created_at', { ascending: true });

  if (error) throw new Error(formatSupabaseError(error));

  return data.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    slug: row.slug,
    icon: row.icon,
    role: 'owner',
    memberCount: 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

export async function createWorkspace(
  input: CreateWorkspaceInput,
): Promise<WorkspaceSummary> {
  const parsed = CreateWorkspaceInputSchema.parse(input);
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('create_open_workspace', {
    p_name: parsed.name,
    p_description: parsed.description,
    p_icon: parsed.icon ?? null,
  });

  if (error) throw new Error(formatSupabaseError(error));

  return {
    id: data.id,
    name: data.name,
    description: data.description,
    slug: data.slug,
    icon: data.icon,
    role: 'owner',
    memberCount: 1,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
  };
}

export async function updateWorkspace(
  workspaceId: string,
  input: UpdateWorkspaceInput,
): Promise<void> {
  const parsed = UpdateWorkspaceInputSchema.parse(input);
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('workspaces')
    .update({
      name: parsed.name,
      description: parsed.description,
      ...(parsed.icon !== undefined ? { icon: parsed.icon } : {}),
    })
    .eq('id', workspaceId)
    .eq('is_workspace_open', true);

  if (error) throw new Error(formatSupabaseError(error));
}

export async function deleteWorkspace(workspaceId: string): Promise<void> {
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('workspaces')
    .delete()
    .eq('id', workspaceId)
    .eq('is_workspace_open', true);

  if (error) throw new Error(formatSupabaseError(error));
}
