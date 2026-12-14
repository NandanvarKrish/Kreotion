import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateWorkspaceInput,
  ImportExecuteRequest,
  ImportPreviewRequest,
  ObsidianImportRequest,
  UpdateWorkspaceInput,
  WorkspaceSummary,
} from '@kreotion/shared';
import {
  createWorkspace,
  deleteWorkspace,
  executeWorkspaceImport,
  exportWorkspaceMarkdown,
  fetchOpenWorkspaces,
  fetchVaultInfo,
  importObsidianVault,
  openVaultDirectory,
  persistActiveWorkspace,
  previewWorkspaceImport,
  updateWorkspace,
} from '@/features/workspace/services/workspace.service';
import { useShellStore } from '@/stores/shell.store';

export const workspaceKeys = {
  vault: ['vault', 'info'] as const,
  all: ['workspaces', 'open'] as const,
};

export function useWorkspaces() {
  const queryClient = useQueryClient();
  const activeWorkspaceId = useShellStore((s) => s.activeWorkspaceId);
  const setActiveWorkspaceId = useShellStore((s) => s.setActiveWorkspaceId);

  const vaultQuery = useQuery({
    queryKey: workspaceKeys.vault,
    queryFn: fetchVaultInfo,
    retry: false,
  });

  const query = useQuery({
    queryKey: workspaceKeys.all,
    queryFn: fetchOpenWorkspaces,
    retry: false,
  });

  const workspaces = React.useMemo(() => query.data ?? [], [query.data]);
  const vaultActiveId = vaultQuery.data?.activeWorkspaceId ?? null;

  const activeWorkspace = React.useMemo(() => {
    if (workspaces.length === 0) return null;
    if (activeWorkspaceId) {
      const matched = workspaces.find((w) => w.id === activeWorkspaceId);
      if (matched) return matched;
    }
    if (vaultActiveId) {
      const matchedVault = workspaces.find((w) => w.id === vaultActiveId);
      if (matchedVault) return matchedVault;
    }
    return workspaces[0] ?? null;
  }, [workspaces, activeWorkspaceId, vaultActiveId]);

  React.useEffect(() => {
    if (activeWorkspace && activeWorkspace.id !== activeWorkspaceId) {
      setActiveWorkspaceId(activeWorkspace.id);
    } else if (workspaces.length === 0 && activeWorkspaceId !== null) {
      setActiveWorkspaceId(null);
    }
  }, [activeWorkspace, activeWorkspaceId, workspaces.length, setActiveWorkspaceId]);

  const invalidate = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: workspaceKeys.all });
    void queryClient.invalidateQueries({ queryKey: workspaceKeys.vault });
  }, [queryClient]);

  const switchActiveWorkspace = React.useCallback(
    (workspaceId: string) => {
      setActiveWorkspaceId(workspaceId);
      void persistActiveWorkspace(workspaceId).then(() => {
        void queryClient.invalidateQueries({ queryKey: workspaceKeys.vault });
      });
    },
    [queryClient, setActiveWorkspaceId],
  );

  const createMutation = useMutation({
    mutationFn: (input: CreateWorkspaceInput) => createWorkspace(input),
    onSuccess: (created) => {
      queryClient.setQueryData<WorkspaceSummary[]>(workspaceKeys.all, (prev) =>
        prev ? [...prev, created] : [created],
      );
      setActiveWorkspaceId(created.id);
      invalidate();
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

  const switchVaultMutation = useMutation({
    mutationFn: (vaultPath: string) => openVaultDirectory(vaultPath),
    onSuccess: async () => {
      setActiveWorkspaceId(null);
      await queryClient.invalidateQueries();
    },
  });

  const importObsidianMutation = useMutation({
    mutationFn: (input: ObsidianImportRequest) => importObsidianVault(input),
    onSuccess: (res) => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['pages', res.workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['tags', res.workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['recent', res.workspaceId] });
      setActiveWorkspaceId(res.workspaceId);
    },
  });

  const exportMarkdownMutation = useMutation({
    mutationFn: ({
      workspaceId,
      targetPath,
    }: {
      workspaceId: string;
      targetPath: string;
    }) => exportWorkspaceMarkdown(workspaceId, targetPath),
  });

  const previewImportMutation = useMutation({
    mutationFn: ({
      workspaceId,
      input,
    }: {
      workspaceId: string;
      input: ImportPreviewRequest;
    }) => previewWorkspaceImport(workspaceId, input),
  });

  const executeImportMutation = useMutation({
    mutationFn: ({
      workspaceId,
      input,
    }: {
      workspaceId: string;
      input: ImportExecuteRequest;
    }) => executeWorkspaceImport(workspaceId, input),
    onSuccess: (res) => {
      invalidate();
      void queryClient.invalidateQueries({ queryKey: ['pages', res.workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['search', res.workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['tags', res.workspaceId] });
      void queryClient.invalidateQueries({ queryKey: ['recent', res.workspaceId] });
      setActiveWorkspaceId(res.workspaceId);
    },
  });

  const previewMutateAsync = previewImportMutation.mutateAsync;
  const executeMutateAsync = executeImportMutation.mutateAsync;

  const previewImport = React.useCallback(
    (workspaceId: string, input: ImportPreviewRequest) =>
      previewMutateAsync({ workspaceId, input }),
    [previewMutateAsync],
  );

  const executeImport = React.useCallback(
    (workspaceId: string, input: ImportExecuteRequest) =>
      executeMutateAsync({ workspaceId, input }),
    [executeMutateAsync],
  );

  return {
    vaultInfo: vaultQuery.data ?? null,
    workspaces,
    activeWorkspace,
    isLoading: query.isLoading || vaultQuery.isLoading,
    error: query.error ?? vaultQuery.error ?? null,
    refetch: async () => {
      await vaultQuery.refetch();
      await query.refetch();
    },
    switchActiveWorkspace,
    createWorkspace: createMutation.mutateAsync,
    isCreatingWorkspace: createMutation.isPending,
    updateWorkspace: (workspaceId: string, input: UpdateWorkspaceInput) =>
      updateMutation.mutateAsync({ workspaceId, input }),
    isUpdatingWorkspace: updateMutation.isPending,
    deleteWorkspace: deleteMutation.mutateAsync,
    isDeletingWorkspace: deleteMutation.isPending,
    switchVault: switchVaultMutation.mutateAsync,
    isSwitchingVault: switchVaultMutation.isPending,
    importObsidian: importObsidianMutation.mutateAsync,
    isImportingObsidian: importObsidianMutation.isPending,
    exportMarkdown: (workspaceId: string, targetPath: string) =>
      exportMarkdownMutation.mutateAsync({ workspaceId, targetPath }),
    isExportingMarkdown: exportMarkdownMutation.isPending,
    previewImport,
    isPreviewingImport: previewImportMutation.isPending,
    executeImport,
    isExecutingImport: executeImportMutation.isPending,
  };
}
