---
title: Search and Command Palette
type: feature
status: verified
tags:
  - kreotion
  - feature
  - search
  - command-palette
  - fts5
related:
  - "[[Search and Indexing]]"
  - "[[Tags System]]"
  - "[[Task Manager]]"
  - "[[Focus and Pomodoro Timer]]"
---

# Search and Command Palette

> **Status:** VERIFIED (`apps/web/src/features/commands/`, `apps/web/src/features/shell/components/SearchCommandDialog.tsx`, `apps/api/src/vault/vault-service.ts`)

Two distinct keyboard-driven productivity modals: a **Command Palette** (`Cmd/Ctrl + K`) powered by a centralized action registry, and a **Global Full-Content Search** (`Cmd/Ctrl + Shift + F`) backed by cross-workspace SQLite **FTS5**.

---

## 1. Command Palette (`Cmd/Ctrl + K`)

- **UI & Activation (`CommandPaletteDialog.tsx`):** Opened via `Cmd/Ctrl + K` (preserving `Cmd/Ctrl + Shift + K` for editor hyperlinks), Sidebar `Command palette`, or TopBar `Commands ⌘K` button. Supports case-insensitive partial matching, arrow-key navigation, `Enter` execution, `Escape` close, and category icons.
- **Centralized Registry (`command-registry.ts`):** Builds `PaletteCommand` actions dynamically across four categories:
  - **Navigation:** `Home`, `Task Manager`, `Inbox`, recent pages, favorite pages, workspace switcher entries, and up to 150 active workspace pages (`Open page: ...`).
  - **Page Actions:** `Create new page`, `Duplicate current page`, `Toggle favorite on current page`, `Return to dashboard`.
  - **Editor Actions (Context-Gated):** `Insert heading`, `Insert code block`, `Insert checklist`, `Insert table`, `Insert hyperlink` — exposed only when an editable `BlockEditor` registers `ActiveEditorActions` in `useEditorActionsStore`.
  - **Productivity:** `Open Global Search`, `Open task manager`, `Open Focus Timer`, `Open Pomodoro Timer`, `Open Settings`.

---

## 2. Global Full-Content Search (`Cmd/Ctrl + Shift + F`)

- **UI & Workflow (`SearchCommandDialog.tsx`):** Opened via `Cmd/Ctrl + Shift + F`, Sidebar `Quick search`, or TopBar search button. Debounces queries (`150ms`), supports toggling between `All workspaces` and `Current workspace`, groups matching results by workspace, highlights matching query terms (`<<KM>>...<</KM>>` -> `<mark>`), displays `matchedIn` badges (`Title`, `File`, `Folder`, `Workspace`, `Tag`, `Content`), exposes a one-click `Rebuild index` button (`POST /api/search/rebuild`), and opens cross-workspace hits via `openPageInWorkspace()`.
- **Backend FTS5 Query (`querySearchIndex` & `searchPagesGlobal`):**
  - Searches 7-column `pages_fts` (`page_id`, `workspace_id`, `title`, `file_path`, `workspace_name`, `tags_text`, `body_text`) using `tokenize="unicode61 tokenchars '_-'"` and 7-column `bm25(pages_fts, 0.0, 0.0, 10.0, 6.0, 3.0, 5.0, 1.0)`.
  - Preserves Unicode letters/digits (`[^\p{L}\p{N}_-]+`), supplements prefix FTS matches with parameterized `LIKE ? ESCAPE '\'` substring matching up to `limit`, verifies candidate `.md` files exist on disk, and prunes stale FTS/`page_tags` records cleanly.

---

## Source Code References

- `apps/web/src/features/commands/command-registry.ts` — `buildCommandRegistry`, `filterPaletteCommands`, `groupCommandsByCategory`.
- `apps/web/src/features/commands/CommandPaletteDialog.tsx` — Command Palette UI.
- `apps/web/src/stores/editor-actions.store.ts` — Context-gated active editor actions store.
- `apps/web/src/features/shell/components/SearchCommandDialog.tsx` — Global Search modal & highlight renderer.
- `apps/api/src/vault/vault-service.ts` — `querySearchIndex`, `searchPagesGlobal`, `rebuildSearchIndex`.
- `apps/web/src/features/commands/__tests__/CommandPaletteWorkflow.test.tsx` & `apps/web/src/features/navigation/__tests__/GlobalSearchWorkflow.test.tsx` — Automated command & global search workflow tests (5 tests total).

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Search and Indexing]] · [[Tags System]] · [[Task Manager]] · [[Focus and Pomodoro Timer]]
