import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateWorkspaceInput, UpdateWorkspaceInput } from '@kreotion/shared';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase';
import {
  createWorkspace,
  deleteWorkspace,
  fetchOpenWorkspaces,
  updateWorkspace,
} from '@/features/workspace/services/workspace.service';
import { useShellStore } from '@/stores/shell.store';

export const workspaceKeys = {
  all: ['workspaces', 'open'] as const,
};

export function useWorkspaces() {
  const queryClient = useQueryClient();
  const activeWorkspaceId = useShellStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useShellStore((s) => s.setActiveWorkspaceId);

  const query = useQuery({
    queryKey: workspaceKeys.all,
    queryFn: fetchOpenWorkspaces,
    enabled: isSupabaseConfigured,
  });

  // Subscribe to Realtime changes on open workspaces
  React.useEffect(() => {
    if (!isSupabaseConfigured) return;
    const supabase = getSupabaseClient();
    const channel = supabase
      .channel('open-workspaces')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'workspaces',
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const workspaces = React.useMemo(() => query.data ?? [], [query.data]);

  const activeWorkspace = React.useMemo(() => {
    if (workspaces.length === 0) return null;
    if (activeWorkspaceId) {
      const matched = workspaces.find((w) => w.id === activeWorkspaceId);
      if (matched) return matched;
    }
    return workspaces[0] ?? null;
  }, [workspaces, activeWorkspaceId]);

  React.useEffect(() => {
    if (activeWorkspace && activeWorkspace.id !== activeWorkspaceId) {
      setActiveWorkspaceId(activeWorkspace.id);
    }
  }, [activeWorkspace, activeWorkspaceId, setActiveWorkspaceId]);

  const invalidate = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
  }, [queryClient]);

  const createMutation = useMutation({
    mutationFn: (input: CreateWorkspaceInput) => createWorkspace(input),
    onSuccess: (created) => {
      invalidate();
      setActiveWorkspaceId(created.id);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      workspaceId,
      input,
    }: {
      workspaceId: string;
      input: UpdateWorkspaceInput;
    }) => updateWorkspace(workspaceId, input),
    onSuccess: invalidate,
  });

  const deleteMutation = useMutation({
    mutationFn: (workspaceId: string) => deleteWorkspace(workspaceId),
    onSuccess: (_data, deletedId) => {
      invalidate();
      if (activeWorkspaceId === deletedId) {
        setActiveWorkspaceId(null);
      }
    },
  });

  return {
    workspaces,
    activeWorkspace,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
    createWorkspace: createMutation.mutateAsync,
    isCreatingWorkspace: createMutation.isPending,
    updateWorkspace: (workspaceId: string, input: UpdateWorkspaceInput) =>
      updateMutation.mutateAsync({ workspaceId, input }),
    isUpdatingWorkspace: updateMutation.isPending,
    deleteWorkspace: deleteMutation.mutateAsync,
    isDeletingWorkspace: deleteMutation.isPending,
  };
}
