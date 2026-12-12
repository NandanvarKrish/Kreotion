import type { BlockRecord, BlockUpsertPayload } from '@kreotion/shared';
import { ApiRequestError, apiRequest } from '@/lib/api-client';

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
  markdownPath?: string;
}

export async function fetchPageDocument(
  pageId: string,
): Promise<PageDocumentPayload> {
  return apiRequest<PageDocumentPayload>(`/api/pages/${pageId}/blocks`);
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
  try {
    return await apiRequest<{ newDocVersion: number; savedAt: string }>(
      `/api/pages/${input.pageId}/blocks/save`,
      {
        method: 'POST',
        body: {
          expectedDocVersion: input.expectedDocVersion,
          upserts: input.upserts,
          deleteIds: input.deleteIds,
          ...(input.forceOverwrite !== undefined
            ? { forceOverwrite: input.forceOverwrite }
            : {}),
        },
      },
    );
  } catch (err) {
    if (
      err instanceof ApiRequestError &&
      (err.code === 'CONFLICT' || err.status === 409)
    ) {
      throw new SaveConflictError(err.message);
    }
    throw err;
  }
}
