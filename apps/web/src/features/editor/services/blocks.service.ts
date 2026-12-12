import type { BlockRecord, BlockUpsertPayload } from '@kreotion/shared';
import type { Json } from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

export class SaveConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SaveConflictError';
  }
}

export interface PageDocumentPayload {
  pageId: string;
  docVersion: number;
  blocks: BlockRecord[];
}

export async function fetchPageDocument(
  pageId: string,
): Promise<PageDocumentPayload> {
  const supabase = getSupabaseClient();

  const [pageResult, blocksResult] = await Promise.all([
    supabase
      .from('pages')
      .select('id, doc_version')
      .eq('id', pageId)
      .single(),
    supabase
      .from('blocks')
      .select(
        'id, workspace_id, page_id, parent_block_id, type, order_key, content, props, plain_text, version, is_deleted, created_by, updated_by, created_at, updated_at',
      )
      .eq('page_id', pageId)
      .eq('is_deleted', false)
      .order('order_key', { ascending: true }),
  ]);

  if (pageResult.error) throw pageResult.error;
  if (blocksResult.error) throw blocksResult.error;

  const blocks: BlockRecord[] = blocksResult.data.map((row) => ({
    id: row.id,
    workspaceId: row.workspace_id,
    pageId: row.page_id,
    parentBlockId: row.parent_block_id,
    type: row.type,
    orderKey: row.order_key,
    content: (row.content ?? {}) as Record<string, unknown>,
    props: (row.props ?? {}) as Record<string, unknown>,
    plainText: row.plain_text,
    version: row.version,
    isDeleted: row.is_deleted,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return {
    pageId,
    docVersion: pageResult.data.doc_version,
    blocks,
  };
}

export interface SavePageBlocksInput {
  pageId: string;
  expectedDocVersion: number;
  upserts: BlockUpsertPayload[];
  deleteIds: string[];
  forceOverwrite?: boolean;
}

export async function savePageBlocks(
  input: SavePageBlocksInput,
): Promise<{ newDocVersion: number; savedAt: string }> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.rpc('save_page_blocks', {
    p_page_id: input.pageId,
    p_expected_doc_version: input.expectedDocVersion,
    p_upserts: input.upserts as unknown as Json,
    p_delete_ids: input.deleteIds,
    p_force_overwrite: input.forceOverwrite ?? false,
  });

  if (error) {
    if (error.message.includes('CONFLICT:')) {
      throw new SaveConflictError(error.message);
    }
    throw error;
  }

  const row = data[0];
  if (!row) {
    throw new Error('Server did not return updated document version');
  }

  return {
    newDocVersion: row.new_doc_version,
    savedAt: row.saved_at,
  };
}
