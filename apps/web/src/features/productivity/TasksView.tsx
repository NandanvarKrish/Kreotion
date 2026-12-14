import * as React from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
} from 'lucide-react';
import type {
  CreateWorkspaceTaskInput,
  PageNode,
  TaskPriority,
  UpdateWorkspaceTaskInput,
  WorkspaceSummary,
  WorkspaceTask,
} from '@kreotion/shared';
import { EmptyState } from '@/components/common/EmptyState';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  formatDueDateLabel,
  getLocalTodayIso,
} from '@/features/productivity/hooks/useWorkspaceTasks';
import { useShellStore, type TasksTab } from '@/stores/shell.store';
import { cn, formatRelativeTime } from '@/lib/utils';

interface TasksViewProps {
  activeWorkspace: WorkspaceSummary;
  activePages: PageNode[];
  tasks: WorkspaceTask[];
  todayTasks: WorkspaceTask[];
  upcomingTasks: WorkspaceTask[];
  completedTasks: WorkspaceTask[];
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  onCreateTask: (input: CreateWorkspaceTaskInput) => Promise<unknown>;
  onUpdateTask: (taskId: string, input: UpdateWorkspaceTaskInput) => Promise<unknown>;
  onToggleTask: (task: WorkspaceTask) => Promise<unknown>;
  onDeleteTask: (taskId: string) => Promise<unknown>;
}

type SortOption = 'dueDate' | 'priority' | 'updatedAt' | 'title';

const PRIORITY_RANK: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

const PRIORITY_BADGE_STYLE: Record<TaskPriority, string> = {
  high: 'border-destructive/40 bg-destructive/10 text-destructive',
  medium: 'border-warning/40 bg-warning/10 text-foreground',
  low: 'border-border bg-surface text-muted-foreground',
};

const TAB_OPTIONS: Array<{ id: TasksTab; label: string }> = [
  { id: 'all', label: 'All Tasks' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
];

export function TasksView({
  activeWorkspace,
  activePages,
  tasks,
  todayTasks,
  upcomingTasks,
  completedTasks,
  isLoading,
  error,
  onRetry,
  onCreateTask,
  onUpdateTask,
  onToggleTask,
  onDeleteTask,
}: TasksViewProps) {
  const tasksTab = useShellStore((s) => s.tasksTab);
  const setTasksTab = useShellStore((s) => s.setTasksTab);
  const navigate = useShellStore((s) => s.navigate);

  const todayIso = getLocalTodayIso();

  const [searchQuery, setSearchQuery] = React.useState('');
  const [priorityFilter, setPriorityFilter] = React.useState<'all' | TaskPriority>('all');
  const [sortBy, setSortBy] = React.useState<SortOption>('dueDate');

  // Create / Edit Task Modal state
  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editingTask, setEditingTask] = React.useState<WorkspaceTask | null>(null);
  const [formTitle, setFormTitle] = React.useState('');
  const [formDescription, setFormDescription] = React.useState('');
  const [formPriority, setFormPriority] = React.useState<TaskPriority>('medium');
  const [formDueDate, setFormDueDate] = React.useState('');
  const [formPageId, setFormPageId] = React.useState<string>('');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Detail & Delete Confirmation dialogs
  const [detailTaskId, setDetailTaskId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<WorkspaceTask | null>(null);

  const detailTask = React.useMemo(
    () => (detailTaskId ? (tasks.find((t) => t.id === detailTaskId) ?? null) : null),
    [detailTaskId, tasks],
  );

  const openCreateDialog = React.useCallback(() => {
    setEditingTask(null);
    setFormTitle('');
    setFormDescription('');
    setFormPriority('medium');
    setFormDueDate(tasksTab === 'today' ? todayIso : '');
    setFormPageId('');
    setFormError(null);
    setEditorOpen(true);
  }, [tasksTab, todayIso]);

  const openEditDialog = React.useCallback((task: WorkspaceTask) => {
    setEditingTask(task);
    setFormTitle(task.title);
    setFormDescription(task.description);
    setFormPriority(task.priority);
    setFormDueDate(task.dueDate ?? '');
    setFormPageId(task.pageId ?? '');
    setFormError(null);
    setEditorOpen(true);
  }, []);

  const handleSaveForm = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) {
      setFormError('Task title is required.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const normalizedDueDate = formDueDate.trim() || null;
      const normalizedPageId = formPageId.trim() || null;

      if (editingTask) {
        await onUpdateTask(editingTask.id, {
          title: cleanTitle,
          description: formDescription,
          priority: formPriority,
          dueDate: normalizedDueDate,
          ...(editingTask.source === 'standalone' ? { pageId: normalizedPageId } : {}),
        });
      } else {
        await onCreateTask({
          title: cleanTitle,
          description: formDescription,
          priority: formPriority,
          dueDate: normalizedDueDate,
          pageId: normalizedPageId,
        });
      }
      setEditorOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save task');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await onDeleteTask(deleteTarget.id);
      if (detailTaskId === deleteTarget.id) {
        setDetailTaskId(null);
      }
      setDeleteTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const tabCounts: Record<TasksTab, number> = {
    all: tasks.length,
    today: todayTasks.length,
    upcoming: upcomingTasks.length,
    completed: completedTasks.length,
  };

  const visibleTasks = React.useMemo(() => {
    const base =
      tasksTab === 'today'
        ? todayTasks
        : tasksTab === 'upcoming'
          ? upcomingTasks
          : tasksTab === 'completed'
            ? completedTasks
            : tasks;

    const q = searchQuery.trim().toLowerCase();
    const filtered = base.filter((t) => {
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        (t.pageTitle?.toLowerCase().includes(q) ?? false)
      );
    });

    const sorted = [...filtered].sort((a, b) => {
      if (tasksTab === 'all' && a.completed !== b.completed) {
        return a.completed ? 1 : -1;
      }
      if (sortBy === 'dueDate') {
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) {
          return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        }
      }
      if (sortBy === 'priority') {
        if (PRIORITY_RANK[a.priority] !== PRIORITY_RANK[b.priority]) {
          return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        }
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
          return a.dueDate.localeCompare(b.dueDate);
        }
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
      }
      if (sortBy === 'title') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });

    return sorted;
  }, [
    tasksTab,
    todayTasks,
    upcomingTasks,
    completedTasks,
    tasks,
    searchQuery,
    priorityFilter,
    sortBy,
  ]);

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-8 sm:py-10">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {activeWorkspace.name} · Workspace Tasks
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight text-foreground">
            <CheckSquare className="h-5 w-5 text-accent" />
            <span>Task Manager</span>
          </h1>
        </div>
        <Button size="sm" onClick={openCreateDialog}>
          <Plus className="h-3.5 w-3.5" />
          New task
        </Button>
      </div>

      {/* View Tabs */}
      <div
        className="flex flex-wrap items-center gap-1 border-b border-border pb-2"
        role="tablist"
        aria-label="Task views"
      >
        {TAB_OPTIONS.map((tab) => {
          const active = tasksTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTasksTab(tab.id);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                active
                  ? 'bg-surface-active text-foreground'
                  : 'text-muted-foreground hover:bg-surface-hover hover:text-foreground',
              )}
            >
              <span>{tab.label}</span>
              <Badge
                variant={active ? 'accent' : 'secondary'}
                className="h-4 min-w-[1.25rem] justify-center px-1 text-[10px]"
              >
                {tabCounts[tab.id]}
              </Badge>
            </button>
          );
        })}
      </div>

      {/* Search, Priority Filter & Sort Controls */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
            }}
            placeholder="Filter tasks..."
            aria-label="Filter tasks"
            className="h-8 pl-8 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-md border border-border bg-surface p-0.5 text-[11px]">
            {(['all', 'high', 'medium', 'low'] as const).map((prio) => (
              <button
                key={prio}
                type="button"
                onClick={() => {
                  setPriorityFilter(prio);
                }}
                className={cn(
                  'rounded px-2 py-1 capitalize transition-colors',
                  priorityFilter === prio
                    ? 'bg-background font-medium text-foreground shadow-subtle'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {prio}
              </button>
            ))}
          </div>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as SortOption);
            }}
            aria-label="Sort tasks"
            className="h-8 rounded-md border border-border bg-background px-2 text-xs text-foreground"
          >
            <option value="dueDate">Sort: Due date</option>
            <option value="priority">Sort: Priority</option>
            <option value="updatedAt">Sort: Recently updated</option>
            <option value="title">Sort: Title (A–Z)</option>
          </select>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <Card className="border-destructive/30 bg-destructive/5">
          <CardContent className="flex items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-2 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Failed to load workspace tasks: {error.message}</span>
            </div>
            <Button variant="outline" size="sm" onClick={onRetry}>
              <RotateCcw className="h-3.5 w-3.5" />
              Retry
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Loading / Empty / Task Rows */}
      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((slot) => (
            <Skeleton key={slot} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      ) : visibleTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="h-4 w-4" />}
          title={
            tasksTab === 'today'
              ? 'Nothing due today or overdue'
              : tasksTab === 'upcoming'
                ? 'No upcoming scheduled tasks'
                : tasksTab === 'completed'
                  ? 'No completed tasks yet'
                  : 'No matching tasks'
          }
          description={
            tasksTab === 'completed'
              ? 'Check off tasks to review completed work here.'
              : 'Create a task or add Markdown checklists (`- [ ]`) in any workspace page.'
          }
          action={
            tasksTab !== 'completed' ? (
              <Button size="sm" onClick={openCreateDialog}>
                <Plus className="h-3.5 w-3.5" />
                Create task
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border-subtle p-0">
            {visibleTasks.map((task) => {
              const due = formatDueDateLabel(task.dueDate, todayIso);
              return (
                <div
                  key={task.id}
                  className="group flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-hover/50"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        void onToggleTask(task);
                      }}
                      aria-label={
                        task.completed
                          ? `Reopen "${task.title}"`
                          : `Complete "${task.title}"`
                      }
                      className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-accent"
                    >
                      {task.completed ? (
                        <CheckSquare className="h-4 w-4 text-accent" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDetailTaskId(task.id);
                        }}
                        className={cn(
                          'block truncate text-left text-[13px] font-medium text-foreground hover:underline',
                          task.completed && 'text-muted-foreground line-through',
                        )}
                      >
                        {task.title}
                      </button>

                      {task.description && (
                        <p className="line-clamp-1 text-xs text-muted-foreground">
                          {task.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <Badge
                          variant="outline"
                          className={cn(
                            'h-4 px-1.5 text-[10px] capitalize',
                            PRIORITY_BADGE_STYLE[task.priority],
                          )}
                        >
                          {task.priority}
                        </Badge>

                        {task.dueDate && (
                          <Badge
                            variant="outline"
                            className={cn(
                              'h-4 gap-1 px-1.5 text-[10px]',
                              !task.completed && due.status === 'overdue'
                                ? 'border-destructive/40 bg-destructive/10 text-destructive'
                                : !task.completed && due.status === 'today'
                                  ? 'border-accent/40 bg-accent/10 text-foreground'
                                  : 'text-muted-foreground',
                            )}
                          >
                            <Calendar className="h-2.5 w-2.5" />
                            <span>{due.label}</span>
                          </Badge>
                        )}

                        {task.pageId && task.pageTitle && (
                          <button
                            type="button"
                            onClick={() => {
                              if (task.pageId) {
                                navigate({ kind: 'page', pageId: task.pageId });
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded border border-border-subtle bg-surface px-1.5 py-0.5 text-[10px] text-muted-foreground hover:text-foreground"
                          >
                            <FileText className="h-2.5 w-2.5" />
                            <span className="max-w-[140px] truncate">{task.pageTitle}</span>
                          </button>
                        )}

                        <span className="text-[10px] text-muted-foreground">
                          Updated {formatRelativeTime(task.updatedAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        openEditDialog(task);
                      }}
                      aria-label={`Edit task ${task.title}`}
                    >
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        setDeleteTarget(task);
                      }}
                      aria-label={`Delete task ${task.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Create / Edit Task Dialog */}
      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingTask ? 'Edit task' : 'Create task'}</DialogTitle>
            <DialogDescription>
              {editingTask?.source === 'markdown'
                ? 'Title edits sync directly back to the source Markdown checklist.'
                : 'Stored locally in your workspace database and persisted across restarts.'}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              void handleSaveForm(e);
            }}
            className="space-y-3"
          >
            <div className="space-y-1">
              <label htmlFor="task-title-input" className="text-xs font-medium text-foreground">
                Title
              </label>
              <Input
                id="task-title-input"
                value={formTitle}
                onChange={(e) => {
                  setFormTitle(e.target.value);
                }}
                placeholder="Complete project documentation..."
                autoFocus
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="task-desc-input"
                className="text-xs font-medium text-foreground"
              >
                Description / notes
              </label>
              <textarea
                id="task-desc-input"
                value={formDescription}
                onChange={(e) => {
                  setFormDescription(e.target.value);
                }}
                rows={3}
                placeholder="Optional details, acceptance criteria, or context..."
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="task-priority-select"
                  className="text-xs font-medium text-foreground"
                >
                  Priority
                </label>
                <select
                  id="task-priority-select"
                  value={formPriority}
                  onChange={(e) => {
                    setFormPriority(e.target.value as TaskPriority);
                  }}
                  className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="task-due-input"
                  className="text-xs font-medium text-foreground"
                >
                  Due date
                </label>
                <Input
                  id="task-due-input"
                  type="date"
                  value={formDueDate}
                  onChange={(e) => {
                    setFormDueDate(e.target.value);
                  }}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {editingTask?.source !== 'markdown' && (
              <div className="space-y-1">
                <label
                  htmlFor="task-page-select"
                  className="text-xs font-medium text-foreground"
                >
                  Associated page (optional)
                </label>
                <select
                  id="task-page-select"
                  value={formPageId}
                  onChange={(e) => {
                    setFormPageId(e.target.value);
                  }}
                  className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground"
                >
                  <option value="">None (workspace-level task)</option>
                  {activePages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {formError && (
              <p className="text-xs text-destructive" role="alert">
                {formError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditorOpen(false);
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {editingTask ? 'Save changes' : 'Create task'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Task Details Dialog */}
      <Dialog
        open={Boolean(detailTask)}
        onOpenChange={(open) => {
          if (!open) setDetailTaskId(null);
        }}
      >
        <DialogContent className="max-w-md">
          {detailTask && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <span>{detailTask.title}</span>
                </DialogTitle>
                <DialogDescription>
                  {activeWorkspace.name} ·{' '}
                  {detailTask.source === 'markdown' ? 'Markdown checklist task' : 'Workspace task'}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 text-xs">
                <div className="flex flex-wrap gap-2">
                  <Badge
                    variant="outline"
                    className={cn('capitalize', PRIORITY_BADGE_STYLE[detailTask.priority])}
                  >
                    Priority: {detailTask.priority}
                  </Badge>
                  <Badge variant="secondary">
                    Status: {detailTask.completed ? 'Completed' : 'Open'}
                  </Badge>
                  {detailTask.dueDate && (
                    <Badge variant="outline">Due: {detailTask.dueDate}</Badge>
                  )}
                </div>

                <div className="rounded-md border border-border bg-surface p-3">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Description
                  </div>
                  <p className="whitespace-pre-wrap text-foreground">
                    {detailTask.description || 'No description added.'}
                  </p>
                </div>

                {detailTask.pageId && detailTask.pageTitle && (
                  <button
                    type="button"
                    onClick={() => {
                      if (detailTask.pageId) {
                        navigate({ kind: 'page', pageId: detailTask.pageId });
                        setDetailTaskId(null);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open linked page: {detailTask.pageTitle}
                  </button>
                )}

                <div className="space-y-0.5 text-[11px] text-muted-foreground">
                  <div>Created: {new Date(detailTask.createdAt).toLocaleString()}</div>
                  <div>Updated: {new Date(detailTask.updatedAt).toLocaleString()}</div>
                </div>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    void onToggleTask(detailTask);
                  }}
                >
                  {detailTask.completed ? (
                    <>
                      <Square className="h-3.5 w-3.5" />
                      Reopen
                    </>
                  ) : (
                    <>
                      <CheckSquare className="h-3.5 w-3.5" />
                      Mark complete
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const target = detailTask;
                    setDetailTaskId(null);
                    openEditDialog(target);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => {
                    setDeleteTarget(detailTask);
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete task?</DialogTitle>
            <DialogDescription>
              This permanently removes &ldquo;{deleteTarget?.title}&rdquo;
              {deleteTarget?.source === 'markdown'
                ? ' from your Markdown page checklist and workspace index.'
                : ' from your workspace task database.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteTarget(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={submitting}
              onClick={() => {
                void handleConfirmDelete();
              }}
            >
              Delete task
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
