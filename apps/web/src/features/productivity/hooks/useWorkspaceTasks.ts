import * as React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateWorkspaceTaskInput,
  UpdateWorkspaceTaskInput,
  WorkspaceTask,
} from '@kreotion/shared';
import {
  createWorkspaceTaskRecord,
  deleteWorkspaceTaskRecord,
  fetchWorkspaceTasks,
  updateWorkspaceTaskRecord,
} from '@/features/navigation/services/pages.service';
import { pageKeys } from '@/features/navigation/hooks/useWorkspacePages';

export const taskKeys = {
  workspace: (workspaceId: string) => ['tasks', workspaceId] as const,
};

export function getLocalTodayIso(reference: Date = new Date()): string {
  const year = reference.getFullYear();
  const month = String(reference.getMonth() + 1).padStart(2, '0');
  const day = String(reference.getDate()).padStart(2, '0');
  return `${String(year)}-${month}-${day}`;
}

export function formatDueDateLabel(dueDate: string | null, todayIso: string): {
  label: string;
  status: 'overdue' | 'today' | 'upcoming' | 'none';
} {
  if (!dueDate) return { label: 'No due date', status: 'none' };
  if (dueDate < todayIso) {
    return { label: `Overdue · ${dueDate}`, status: 'overdue' };
  }
  if (dueDate === todayIso) {
    return { label: 'Today', status: 'today' };
  }
  const [y, m, d] = dueDate.split('-').map(Number);
  const formatted =
    y && m && d
      ? new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
        }).format(new Date(y, m - 1, d))
      : dueDate;
  return { label: formatted, status: 'upcoming' };
}

export function useWorkspaceTasks(workspaceId: string | null) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: taskKeys.workspace(workspaceId ?? 'none'),
    queryFn: () => {
      if (!workspaceId) throw new Error('Workspace ID is required');
      return fetchWorkspaceTasks(workspaceId);
    },
    enabled: Boolean(workspaceId),
    retry: false,
  });

  const tasks = React.useMemo(() => query.data ?? [], [query.data]);
  const todayIso = getLocalTodayIso();

  const openTasks = React.useMemo(
    () => tasks.filter((t) => !t.completed),
    [tasks],
  );
  const completedTasks = React.useMemo(
    () =>
      tasks
        .filter((t) => t.completed)
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        ),
    [tasks],
  );
  const overdueTasks = React.useMemo(
    () =>
      openTasks
        .filter((t) => Boolean(t.dueDate && t.dueDate < todayIso))
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')),
    [openTasks, todayIso],
  );
  const dueTodayTasks = React.useMemo(
    () => openTasks.filter((t) => t.dueDate === todayIso),
    [openTasks, todayIso],
  );
  const todayTasks = React.useMemo(
    () =>
      openTasks
        .filter((t) => Boolean(t.dueDate && t.dueDate <= todayIso))
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')),
    [openTasks, todayIso],
  );
  const upcomingTasks = React.useMemo(
    () =>
      openTasks
        .filter((t) => Boolean(t.dueDate && t.dueDate > todayIso))
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? '')),
    [openTasks, todayIso],
  );

  const syncQueries = React.useCallback(
    (updated: WorkspaceTask[]) => {
      if (!workspaceId) return;
      queryClient.setQueryData(taskKeys.workspace(workspaceId), updated);
      void queryClient.invalidateQueries({ queryKey: pageKeys.workspace(workspaceId) });
      queryClient.removeQueries({
        queryKey: ['page-document'],
        type: 'inactive',
      });
      void queryClient.invalidateQueries({
        queryKey: ['page-document'],
        type: 'active',
      });
    },
    [queryClient, workspaceId],
  );

  const createMutation = useMutation({
    mutationFn: (input: CreateWorkspaceTaskInput) => {
      if (!workspaceId) throw new Error('Workspace ID is required');
      return createWorkspaceTaskRecord(workspaceId, input);
    },
    onSuccess: syncQueries,
  });

  const updateMutation = useMutation({
    mutationFn: ({
      taskId,
      input,
    }: {
      taskId: string;
      input: UpdateWorkspaceTaskInput;
    }) => {
      if (!workspaceId) throw new Error('Workspace ID is required');
      return updateWorkspaceTaskRecord(workspaceId, taskId, input);
    },
    onSuccess: syncQueries,
  });

  const deleteMutation = useMutation({
    mutationFn: (taskId: string) => {
      if (!workspaceId) throw new Error('Workspace ID is required');
      return deleteWorkspaceTaskRecord(workspaceId, taskId);
    },
    onSuccess: syncQueries,
  });

  return {
    tasks,
    openTasks,
    completedTasks,
    overdueTasks,
    dueTodayTasks,
    todayTasks,
    upcomingTasks,
    todayIso,
    isLoading: query.isLoading,
    isFetching: query.isFetching,
    error: query.error,
    refetch: query.refetch,
    createTask: createMutation.mutateAsync,
    updateTask: (taskId: string, input: UpdateWorkspaceTaskInput) =>
      updateMutation.mutateAsync({ taskId, input }),
    toggleTask: (task: WorkspaceTask) =>
      updateMutation.mutateAsync({
        taskId: task.id,
        input: { completed: !task.completed },
      }),
    deleteTask: deleteMutation.mutateAsync,
    isMutating:
      createMutation.isPending ||
      updateMutation.isPending ||
      deleteMutation.isPending,
  };
}
