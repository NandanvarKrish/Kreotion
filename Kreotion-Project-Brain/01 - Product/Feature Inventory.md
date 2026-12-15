---
title: Feature Inventory
type: product
status: verified
tags:
  - kreotion
  - features
  - inventory
related:
  - "[[Kreotion Home]]"
  - "[[Master Index]]"
  - "[[Current Project Status]]"
  - "[[Implementation Status]]"
---

# Feature Inventory

Complete catalog of every discovered feature or stub in the KREOTION codebase.

---

## Implemented Features (VERIFIED)

1. [[Workspace Management]] — Create, list, rename (with directory rename), switch, delete (name-confirmed), persist active workspace in `.kreotion/config.json`.
2. [[Local Vault Management]] — Auto-initialize vault directory tree, switch vault root path (`~/.kreotion/app-settings.json`), recover corrupted config JSON, trigger FTS5 rebuild (`Rebuild search index`), reconcile disk Markdown vs SQLite index.
3. [[Page Hierarchy and Navigation]] — Arbitrary parent-child subpages with full ancestor cycle guards, inline create/rename/duplicate, sidebar collapsible tree (`SidebarPageTree`), ancestor breadcrumbs, clickable internal links (`kreotion://page/...`, `kreotion://note/...`, relative `.md`), Workspace vs. Shared visibility sections.
4. [[Block Based Editor]] — Lazy-loaded Tiptap 3 + ProseMirror editor with 17 block schemas, `HyperlinkDialog`/`LinkActionPopover` (`⌘⇧K`), lowlight syntax-highlighted code blocks, KaTeX math blocks, tables with `TableControlsBar`, callouts, toggles, bookmarks, embeds, formatting BubbleMenu, and hover block gutter (`+`, move up/down/drag-drop, indent/outdent for lists & checklists, convert, duplicate, delete).
5. [[Slash Commands and Mentions]] — Categorized fuzzy `/` command menu (`24` items across `5` categories) and `@` mention autocomplete backed by `@tiptap/suggestion`.
6. [[Autosave Conflict and Draft Recovery]] — Fractional-index block diffing (`computeBlockDiff`), `600ms` debounced autosave, `localStorage` draft backup/restore banner, retry backoff (`1.5s`, `3s`), optimistic `doc_version` conflict resolution (`Reload server` / `Overwrite server`), flush on unmount/visibility change.
7. [[Media and Attachments]] — Client MIME/size validation (`ALLOWED_MEDIA_MIME_TYPES`, `MAX_MEDIA_BYTES`), XHR upload progress to `POST /api/workspaces/:id/attachments`, `Workspaces/<Name>/Attachments/<pageId>/` storage, streaming GET endpoint with `nosniff` + sandbox headers on active content, delete endpoint + page cleanup.
8. [[Markdown and Obsidian Import]] — Browser file picker (single/multiple `.md`) + folder picker (`webkitdirectory`, 2,000-file / 40 MB client guard) + server-path Obsidian importer; YAML & `#tag` preservation; attachment copy & missing attachment reporting; `skip`/`copy`/`replace` duplicate handling; wikilink (`[[Page|Alias]]`) & `.md` link resolution + `page_links` indexing.
9. [[Workspace Markdown Export]] — Server-side workspace export writing active `Pages/` `.md` files + `Attachments/` directory to user-chosen destination path via `VaultSettingsPanel`.
10. [[Tags System]] — YAML frontmatter + SQLite `page_tags` + `tagCatalog` synchronization, `PageTagsEditor`, `SidebarTagsSection`, global rename/delete, and multi-tag page filtering.
11. [[Task Manager]] — Personal + Markdown-synced task workspace (`All`, `Today`, `Upcoming`, `Completed`), due dates, priorities, descriptions, and bidirectional `- [ ]` / `- [x]` checkbox updates (`Databases/tasks.json` + `Databases/markdown-task-meta.json`).
12. [[Focus and Pomodoro Timer]] — Timestamp-driven countdown, stopwatch, and customizable Pomodoro cycles (`useProductivityStore`), persistent active timer recovery across page reloads, and notifications.
13. [[Search and Command Palette]] — Split global interfaces: `Cmd/Ctrl+K` `CommandPaletteDialog` (`command-registry.ts` covering navigation, page, context-gated editor, and productivity actions) and `Cmd/Ctrl+Shift+F` `SearchCommandDialog` querying cross-workspace SQLite 7-column `FTS5` search (`GET /api/search`).
14. [[Trash and Recovery]] — Soft delete (`is_deleted = 1` + cascade subtree trashing in frontend hook), Trash popover filtering, restore (re-parenting to root if parent stays deleted), permanent deletion (disk file + subtree dir + attachments + SQLite cascade).
15. [[Favorites and Recent Pages]] — Star/unstar toggle synced across Home, TopBar, and Sidebar; persistent recent activity (`POST /api/pages/:id/open` -> `recent_pages` + `.kreotion/metadata/recent-activity.json`), individual remove, and clear history with confirmation.
16. [[Home Dashboard]] — Dynamic time-of-day greeting, workspace quick action buttons, live `Tasks overview` strip, `Favorites`, persistent `Recently visited` cards, `Recently edited` rows, and tag filter chips.
17. [[Theme and Appearance]] — `light`, `dark`, and `system` modes validated with `ThemePreferenceSchema` in `kreotion-theme` (`localStorage`) + pre-paint script in `index.html` + `SettingsDialog`.

---

## Stubbed / Unbacked Features

18. [[Notifications Inbox]] (**UI ONLY**) — Complete `InboxView` UI (`All`/`Unread` tabs, empty/loading/error states) paired with a hardcoded empty stub in `useNotifications.ts` (`items: []`) and zero backend routes.

---

## Source Code References

- `apps/api/src/server.ts` — Registered REST endpoints backing features 1–15.
- `apps/web/src/features/` — Vertical UI feature modules for features 1–18.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#01 - Product|01 - Product]]
- **Related Documents:** [[Current Project Status]] · [[Implementation Status]]
