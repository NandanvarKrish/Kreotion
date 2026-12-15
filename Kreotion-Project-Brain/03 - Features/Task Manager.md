---
title: Task Manager
type: feature
status: verified
tags:
  - kreotion
  - feature
  - tasks
  - markdown
related:
  - "[[Home Dashboard]]"
  - "[[Data Architecture]]"
  - "[[SQLite Schema]]"
  - "[[Search and Command Palette]]"
---

# Task Manager

> **Status:** VERIFIED (`apps/web/src/features/productivity/TasksView.tsx`, `apps/web/src/features/productivity/hooks/useWorkspaceTasks.ts`, `apps/api/src/vault/vault-service.ts`)

Local-first personal Task Manager combining structured standalone tasks with live bidirectional interoperability for inline Markdown checklists (`- [ ]` / `- [x]`) inside `.md` pages.

---

## Purpose & Functionality

- **Task Operations (`TasksView.tsx`):** Create, edit (`title`, `description`, `priority: low | medium | high`, `dueDate` in `YYYY-MM-DD`, optional `pageId`), complete/reopen, inspect details (`createdAt`, `updatedAt`, description, linked page navigation), and permanently delete with confirmation (`Delete task?`).
- **Views, Filtering & Sorting:**
  - `All Tasks`: All standalone and Markdown-sourced tasks in the active workspace.
  - `Today`: Open tasks with `dueDate <= todayIso` (due today and overdue).
  - `Upcoming`: Open future tasks (`dueDate > todayIso`) sorted chronologically.
  - `Completed`: Completed tasks sorted by most recently updated.
  - Search filter, priority filter (`all`, `low`, `medium`, `high`), and sort (`dueDate`, `priority`, `updatedAt`, `title`).
- **Dual-Source Single-Truth Storage Model:**
  - **Standalone tasks:** Persisted canonically in `Workspaces/<Folder>/Databases/tasks.json` and indexed in SQLite `workspace_tasks` (`page_id REFERENCES pages(id) ON DELETE SET NULL`, preserving tasks with `pageId = null` if a linked page is deleted).
  - **Markdown checklist tasks:** Extracted live from active `.md` pages' `taskList` / `taskItem` blocks. Completing, renaming, or deleting a Markdown-sourced task updates the underlying `.md` block atomically (preserving nested child lists and recomputing full `plain_text`) and bumps `docVersion`. Optional metadata overrides (`description`, `priority`, `dueDate`) persist in `Databases/markdown-task-meta.json` and SQLite `markdown_task_meta`.
- **Dashboard & Shell Integration:** Sidebar `Tasks` item shows open task badge; Command Palette (`Open task manager`) opens `{ kind: 'tasks' }`; `HomeDashboard` displays live `Due today`, `Overdue`, `Upcoming`, and `Completed` metrics plus interactive Today/Overdue checkboxes.

---

## Feature Traceability Map

- **UI Entry Points:** `Sidebar` (`Tasks` NavItem), `CommandPaletteDialog` (`Open task manager`), `HomeDashboard` (`Tasks overview` section), `TasksView`.
- **State / Hook:** `useShellStore` (`activeRoute: { kind: 'tasks' }`, `tasksTab`, `openTasksView`); `useWorkspaceTasks` (`taskKeys.workspace(workspaceId)`, removes inactive `['page-document']` caches on mutation so page editors reflect Markdown checklist toggles without page reload).
- **Services & API:** `pages.service.ts` -> `GET/POST /api/workspaces/:id/tasks`, `PATCH/DELETE /api/workspaces/:id/tasks/:taskId`.
- **Storage & Schemas:** `packages/shared/src/schemas/vault.schema.ts` (`WorkspaceTaskSchema`, `IsoDateSchema`); `vault-sqlite.ts` (`workspace_tasks`, `markdown_task_meta`); `Workspaces/<Folder>/Databases/{tasks,markdown-task-meta}.json`.

---

## Known Limitations

- Inline Markdown checklist task keys (`<blockId>:<itemPath>`) depend on block UUID stability; if an external editor modifies a `.md` file outside Kreotion causing full block re-parsing, `markdown_task_meta` overrides for that checklist item cannot be automatically matched.

---

## Source Code References

- `packages/shared/src/schemas/vault.schema.ts` — Task Zod schemas and `IsoDateSchema` calendar validation.
- `apps/api/src/vault/vault-service.ts` — `listWorkspaceTasks`, `createWorkspaceTask`, `updateWorkspaceTask`, `deleteWorkspaceTask`, `persistWorkspaceTasksFiles`, `hydrateAllWorkspaceTasksFromDisk`.
- `apps/web/src/features/productivity/TasksView.tsx` — Full-stage Task Manager view and dialogs.
- `apps/web/src/features/productivity/hooks/useWorkspaceTasks.ts` — Query/mutation hook and date formatting helpers.
- `apps/web/src/features/productivity/__tests__/TasksWorkflow.test.tsx` — UI/workflow tests (3 tests).

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Home Dashboard]] · [[Data Architecture]] · [[SQLite Schema]] · [[Search and Command Palette]]
