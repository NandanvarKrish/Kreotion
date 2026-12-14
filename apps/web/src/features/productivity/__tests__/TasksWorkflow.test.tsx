import type * as React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PageNode, WorkspaceSummary, WorkspaceTask } from '@kreotion/shared';
import { TooltipProvider } from '@/components/ui/tooltip';
import { getLocalTodayIso } from '@/features/productivity/hooks/useWorkspaceTasks';
import { TasksView } from '@/features/productivity/TasksView';
import { HomeDashboard } from '@/features/shell/components/HomeDashboard';
import { useShellStore } from '@/stores/shell.store';

function renderWithProviders(ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{ui}</TooltipProvider>
    </QueryClientProvider>,
  );
}

const WS: WorkspaceSummary = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'ProductivityWS',
  description: '',
  slug: 'prod-111111',
  icon: 'P',
  role: 'owner',
  memberCount: 1,
};

const PAGE_SPEC: PageNode = {
  id: '22222222-2222-4222-8222-222222222221',
  workspaceId: WS.id,
  parentId: null,
  title: 'Architecture Notes',
  icon: null,
  kind: 'document',
  visibility: 'workspace',
  isFavorite: false,
  isDeleted: false,
  orderKey: 'V',
  updatedAt: '2026-12-14T10:00:00.000Z',
  lastEditedBy: null,
  lastEditedByName: 'Local Vault',
};

function addDaysIso(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days);
  return getLocalTodayIso(dt);
}

describe('Simple Task Manager Views, CRUD & Dashboard Integration', () => {
  const todayIso = getLocalTodayIso();
  const overdueIso = addDaysIso(todayIso, -2);
  const upcomingSoonIso = addDaysIso(todayIso, 2);
  const upcomingLaterIso = addDaysIso(todayIso, 5);

  const TASKS: WorkspaceTask[] = [
    {
      id: '33333333-3333-4333-8333-333333333331',
      workspaceId: WS.id,
      source: 'standalone',
      title: 'Overdue security audit',
      description: 'Review file path guards',
      completed: false,
      priority: 'high',
      dueDate: overdueIso,
      pageId: PAGE_SPEC.id,
      pageTitle: PAGE_SPEC.title,
      blockId: null,
      itemPath: null,
      createdAt: '2026-12-12T10:00:00.000Z',
      updatedAt: '2026-12-12T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333332',
      workspaceId: WS.id,
      source: 'markdown',
      title: 'Today checklist task',
      description: '',
      completed: false,
      priority: 'medium',
      dueDate: todayIso,
      pageId: PAGE_SPEC.id,
      pageTitle: PAGE_SPEC.title,
      blockId: '44444444-4444-4444-8444-444444444441',
      itemPath: [0],
      createdAt: '2026-12-14T10:00:00.000Z',
      updatedAt: '2026-12-14T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      workspaceId: WS.id,
      source: 'standalone',
      title: 'Upcoming release',
      description: '',
      completed: false,
      priority: 'low',
      dueDate: upcomingSoonIso,
      pageId: null,
      pageTitle: null,
      blockId: null,
      itemPath: null,
      createdAt: '2026-12-14T10:00:00.000Z',
      updatedAt: '2026-12-14T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333334',
      workspaceId: WS.id,
      source: 'standalone',
      title: 'Later cleanup',
      description: '',
      completed: false,
      priority: 'low',
      dueDate: upcomingLaterIso,
      pageId: null,
      pageTitle: null,
      blockId: null,
      itemPath: null,
      createdAt: '2026-12-14T10:00:00.000Z',
      updatedAt: '2026-12-14T10:00:00.000Z',
    },
    {
      id: '33333333-3333-4333-8333-333333333335',
      workspaceId: WS.id,
      source: 'standalone',
      title: 'Completed setup',
      description: '',
      completed: true,
      priority: 'medium',
      dueDate: overdueIso,
      pageId: null,
      pageTitle: null,
      blockId: null,
      itemPath: null,
      createdAt: '2026-12-10T10:00:00.000Z',
      updatedAt: '2026-12-13T10:00:00.000Z',
    },
  ];

  const todayTasks = TASKS.filter((t) => !t.completed && t.dueDate && t.dueDate <= todayIso);
  const upcomingTasks = TASKS.filter((t) => !t.completed && t.dueDate && t.dueDate > todayIso);
  const completedTasks = TASKS.filter((t) => t.completed);

  beforeEach(() => {
    useShellStore.setState({
      activeWorkspaceId: WS.id,
      activeRoute: { kind: 'tasks' },
      tasksTab: 'all',
    });
  });

  it('supports Today, Upcoming, Completed views, task creation, editing, completion toggle, details, and confirmed deletion', async () => {
    const onCreateTask = vi.fn().mockResolvedValue(TASKS);
    const onUpdateTask = vi.fn().mockResolvedValue(TASKS);
    const onToggleTask = vi.fn().mockResolvedValue(TASKS);
    const onDeleteTask = vi.fn().mockResolvedValue(TASKS);

    renderWithProviders(
      <TasksView
        activeWorkspace={WS}
        activePages={[PAGE_SPEC]}
        tasks={TASKS}
        todayTasks={todayTasks}
        upcomingTasks={upcomingTasks}
        completedTasks={completedTasks}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCreateTask={onCreateTask}
        onUpdateTask={onUpdateTask}
        onToggleTask={onToggleTask}
        onDeleteTask={onDeleteTask}
      />,
    );

    // Switch to Today tab -> shows Overdue + Today only
    fireEvent.click(screen.getByRole('tab', { name: /Today/i }));
    expect(screen.getByText('Overdue security audit')).toBeInTheDocument();
    expect(screen.getByText('Today checklist task')).toBeInTheDocument();
    expect(screen.queryByText('Upcoming release')).not.toBeInTheDocument();

    // Switch to Upcoming tab
    fireEvent.click(screen.getByRole('tab', { name: /Upcoming/i }));
    expect(screen.getByText('Upcoming release')).toBeInTheDocument();
    expect(screen.getByText('Later cleanup')).toBeInTheDocument();
    expect(screen.queryByText('Overdue security audit')).not.toBeInTheDocument();

    // Switch to Completed tab & reopen
    fireEvent.click(screen.getByRole('tab', { name: /Completed/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Reopen "Completed setup"' }));
    expect(onToggleTask).toHaveBeenCalledWith(TASKS[4]);

    // Back to All Tasks, open details, edit task
    fireEvent.click(screen.getByRole('tab', { name: /All Tasks/i }));
    fireEvent.click(screen.getByText('Overdue security audit'));
    expect(within(screen.getByRole('dialog')).getByText('Review file path guards')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));

    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'Overdue audit updated' },
    });
    fireEvent.change(screen.getByLabelText('Priority'), {
      target: { value: 'low' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => {
      expect(onUpdateTask).toHaveBeenCalledWith(
        TASKS[0]?.id,
        expect.objectContaining({
          title: 'Overdue audit updated',
          priority: 'low',
        }),
      );
    });

    // Create new task
    fireEvent.click(screen.getByRole('button', { name: 'New task' }));
    fireEvent.change(screen.getByLabelText('Title'), {
      target: { value: 'New high priority task' },
    });
    fireEvent.change(screen.getByLabelText('Priority'), {
      target: { value: 'high' },
    });
    fireEvent.change(screen.getByLabelText('Due date'), {
      target: { value: todayIso },
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Create task' })[0] as HTMLElement);
    await waitFor(() => {
      expect(onCreateTask).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New high priority task',
          priority: 'high',
          dueDate: todayIso,
        }),
      );
    });

    // Delete with confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Delete task Upcoming release' }));
    expect(screen.getByText('Delete task?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
    await waitFor(() => {
      expect(onDeleteTask).toHaveBeenCalledWith(TASKS[2]?.id);
    });
  });

  it('displays live task metrics and today/overdue checkboxes on HomeDashboard', () => {
    const onToggleTask = vi.fn().mockResolvedValue(TASKS);

    renderWithProviders(
      <HomeDashboard
        activeWorkspace={WS}
        recentPages={[PAGE_SPEC]}
        recentVisitedPages={[]}
        favoritePages={[]}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCreatePage={vi.fn()}
        onToggleFavorite={vi.fn()}
        tasks={TASKS}
        dueTodayTasks={[TASKS[1] as WorkspaceTask]}
        overdueTasks={[TASKS[0] as WorkspaceTask]}
        upcomingTasks={upcomingTasks}
        completedTasks={completedTasks}
        onToggleTask={onToggleTask}
      />,
    );

    expect(screen.getByText('Tasks overview')).toBeInTheDocument();
    expect(screen.getByText('Overdue security audit')).toBeInTheDocument();
    expect(screen.getByText('Today checklist task')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Complete "Today checklist task"' }));
    expect(onToggleTask).toHaveBeenCalledWith(TASKS[1]);
  });

  it('honors sort selection on Upcoming/Today tabs and allows toggling completion from Task Details dialog', () => {
    const onToggleTask = vi.fn().mockResolvedValue(TASKS);

    renderWithProviders(
      <TasksView
        activeWorkspace={WS}
        activePages={[PAGE_SPEC]}
        tasks={TASKS}
        todayTasks={todayTasks}
        upcomingTasks={upcomingTasks}
        completedTasks={completedTasks}
        isLoading={false}
        error={null}
        onRetry={vi.fn()}
        onCreateTask={vi.fn()}
        onUpdateTask={vi.fn()}
        onToggleTask={onToggleTask}
        onDeleteTask={vi.fn()}
      />,
    );

    // Switch to Upcoming tab and sort by Title (A-Z): "Later cleanup" comes before "Upcoming release"
    fireEvent.click(screen.getByRole('tab', { name: /Upcoming/i }));
    fireEvent.change(screen.getByLabelText('Sort tasks'), {
      target: { value: 'title' },
    });
    const buttons = screen
      .getAllByRole('button')
      .map((btn) => btn.textContent.trim())
      .filter((t) => t === 'Later cleanup' || t === 'Upcoming release');
    expect(buttons).toEqual(['Later cleanup', 'Upcoming release']);

    // Open details and toggle completion directly from dialog
    fireEvent.click(screen.getByText('Later cleanup'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mark complete' }));
    expect(onToggleTask).toHaveBeenCalledWith(TASKS[3]);
  });
});
