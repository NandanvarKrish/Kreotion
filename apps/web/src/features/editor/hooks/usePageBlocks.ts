import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  blocksToProseMirrorDoc,
  blocksToSnapshots,
  computeBlockDiff,
  type PersistedBlockSnapshot,
  type ProseMirrorJSONDoc,
} from '@kreotion/shared';
import {
  fetchPageDocument,
  savePageBlocks,
  SaveConflictError,
} from '@/features/editor/services/blocks.service';

export type EditorSaveStatus =
  | 'idle'
  | 'dirty'
  | 'saving'
  | 'saved'
  | 'error'
  | 'conflict';

export interface LocalDraftBackup {
  baseDocVersion: number;
  doc: ProseMirrorJSONDoc;
  updatedAt: string;
}

export const editorKeys = {
  document: (pageId: string) => ['page-document', pageId] as const,
};

function draftStorageKey(pageId: string): string {
  return `kreotion-editor-draft:${pageId}`;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function readLocalDraft(pageId: string): LocalDraftBackup | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(draftStorageKey(pageId));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !isPlainRecord(parsed) ||
      typeof parsed['baseDocVersion'] !== 'number' ||
      !isPlainRecord(parsed['doc']) ||
      parsed['doc']['type'] !== 'doc' ||
      typeof parsed['updatedAt'] !== 'string'
    ) {
      return null;
    }
    return parsed as unknown as LocalDraftBackup;
  } catch {
    return null;
  }
}

function writeLocalDraft(pageId: string, backup: LocalDraftBackup): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(draftStorageKey(pageId), JSON.stringify(backup));
  } catch {
    // Ignore quota errors
  }
}

function clearLocalDraft(pageId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(draftStorageKey(pageId));
  } catch {
    // Ignore storage access errors
  }
}

export function usePageBlocks(pageId: string) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: editorKeys.document(pageId),
    queryFn: () => fetchPageDocument(pageId),
    enabled: Boolean(pageId),
    staleTime: 0,
  });

  const [saveStatus, setSaveStatus] = React.useState<EditorSaveStatus>('idle');
  const [lastSavedAt, setLastSavedAt] = React.useState<string | null>(null);
  const [saveError, setSaveError] = React.useState<string | null>(null);
  const [pendingRecoveryDraft, setPendingRecoveryDraft] =
    React.useState<LocalDraftBackup | null>(() => readLocalDraft(pageId));

  const mountedRef = React.useRef(true);
  const docVersionRef = React.useRef<number>(1);
  const snapshotsRef = React.useRef<PersistedBlockSnapshot[]>([]);
  const latestDocRef = React.useRef<ProseMirrorJSONDoc | null>(null);
  const saveStatusRef = React.useRef<EditorSaveStatus>('idle');
  const debounceTimerRef = React.useRef<number | null>(null);
  const retryTimerRef = React.useRef<number | null>(null);
  const isSavingRef = React.useRef(false);
  const pendingFlushAfterSaveRef = React.useRef(false);
  const retryCountRef = React.useRef(0);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    saveStatusRef.current = saveStatus;
  }, [saveStatus]);

  // Sync baseline snapshots only when remote document actually advances cleanly while editor is idle
  React.useEffect(() => {
    if (!query.data) return;
    if (isSavingRef.current) return;
    if (saveStatusRef.current === 'dirty') return;
    if (
      snapshotsRef.current.length > 0 &&
      docVersionRef.current === query.data.docVersion
    ) {
      return;
    }
    docVersionRef.current = query.data.docVersion;
    snapshotsRef.current = blocksToSnapshots(query.data.blocks);
    setPendingRecoveryDraft(readLocalDraft(pageId));
  }, [pageId, query.data]);

  const clearTimers = React.useCallback(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (retryTimerRef.current !== null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const persistNow = React.useCallback(
    async (options?: { forceOverwrite?: boolean }): Promise<boolean> => {
      const doc = latestDocRef.current;
      if (!doc) return true;

      if (isSavingRef.current) {
        pendingFlushAfterSaveRef.current = true;
        return false;
      }

      const diff = computeBlockDiff(doc, snapshotsRef.current, () =>
        crypto.randomUUID(),
      );

      if (!diff.hasChanges) {
        clearLocalDraft(pageId);
        return true;
      }

      isSavingRef.current = true;
      setSaveStatus('saving');
      setSaveError(null);

      try {
        const result = await savePageBlocks({
          pageId,
          expectedDocVersion: docVersionRef.current,
          upserts: diff.upserts,
          deleteIds: diff.deleteIds,
          forceOverwrite: options?.forceOverwrite ?? false,
        });

        docVersionRef.current = result.newDocVersion;
        snapshotsRef.current = diff.nextSnapshots;
        retryCountRef.current = 0;

        // Preserve newer concurrent edits if user typed while savePageBlocks was in-flight
        const hasNewerConcurrentEdits =
          latestDocRef.current !== null && latestDocRef.current !== doc;

        if (!hasNewerConcurrentEdits) {
          clearLocalDraft(pageId);
        } else {
          pendingFlushAfterSaveRef.current = true;
        }

        if (mountedRef.current) {
          setLastSavedAt(result.savedAt);
          setSaveStatus(hasNewerConcurrentEdits ? 'dirty' : 'saved');
        }
        void queryClient.invalidateQueries({ queryKey: ['search'] });
        void queryClient.invalidateQueries({ queryKey: ['tasks'] });
        return true;
      } catch (err) {
        if (err instanceof SaveConflictError) {
          if (mountedRef.current) {
            setSaveStatus('conflict');
            setSaveError(err.message);
          }
          return false;
        }

        const message =
          err instanceof Error ? err.message : 'Failed to persist page blocks';
        if (mountedRef.current) {
          setSaveStatus('error');
          setSaveError(message);

          if (retryCountRef.current < 2) {
            retryCountRef.current += 1;
            const delayMs = 1500 * retryCountRef.current;
            retryTimerRef.current = window.setTimeout(() => {
              if (mountedRef.current) {
                void persistNow();
              }
            }, delayMs);
          }
        }
        return false;
      } finally {
        isSavingRef.current = false;
        if (pendingFlushAfterSaveRef.current) {
          pendingFlushAfterSaveRef.current = false;
          void persistNow();
        }
      }
    },
    [pageId, queryClient],
  );

  const scheduleSave = React.useCallback(
    (doc: ProseMirrorJSONDoc) => {
      latestDocRef.current = doc;
      setSaveStatus((prev) => (prev === 'conflict' ? 'conflict' : 'dirty'));
      writeLocalDraft(pageId, {
        baseDocVersion: docVersionRef.current,
        doc,
        updatedAt: new Date().toISOString(),
      });

      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void persistNow();
      }, 600);
    },
    [pageId, persistNow],
  );

  // Flush pending edits when tab hides or page unmounts (using refs so status changes don't cancel active timers)
  React.useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && latestDocRef.current) {
        clearTimers();
        void persistNow();
      }
    };
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const status = saveStatusRef.current;
      if (status === 'dirty' || status === 'saving' || status === 'error') {
        e.preventDefault();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [clearTimers, persistNow]);

  React.useEffect(() => {
    return () => {
      clearTimers();
      if (latestDocRef.current) {
        void persistNow();
      }
    };
  }, [clearTimers, persistNow]);

  const reloadFromServer = React.useCallback(async () => {
    clearTimers();
    clearLocalDraft(pageId);
    latestDocRef.current = null;
    setPendingRecoveryDraft(null);
    setSaveStatus('idle');
    setSaveError(null);
    await queryClient.invalidateQueries({ queryKey: editorKeys.document(pageId) });
    await query.refetch();
  }, [clearTimers, pageId, query, queryClient]);

  const discardRecoveryDraft = React.useCallback(() => {
    clearLocalDraft(pageId);
    setPendingRecoveryDraft(null);
  }, [pageId]);

  const initialDoc = React.useMemo(
    () => (query.data ? blocksToProseMirrorDoc(query.data.blocks) : null),
    [query.data],
  );

  return {
    initialDoc,
    isLoading: query.isLoading,
    loadError: query.error,
    saveStatus,
    lastSavedAt,
    saveError,
    pendingRecoveryDraft,
    scheduleSave,
    flushSaveNow: () => persistNow(),
    forceOverwriteSave: () => persistNow({ forceOverwrite: true }),
    reloadFromServer,
    discardRecoveryDraft,
  };
}
