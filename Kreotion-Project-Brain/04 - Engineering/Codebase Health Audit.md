---
title: Codebase Health Audit
type: audit-report
status: verified
tags:
  - kreotion
  - engineering
  - audit
  - security
  - performance
related:
  - "[[Master Index]]"
  - "[[Kreotion Home]]"
  - "[[System Architecture]]"
  - "[[Security Architecture]]"
  - "[[Performance Considerations]]"
  - "[[Data Integrity]]"
  - "[[Codebase Map]]"
---

# Codebase Health Audit

**Navigation:** [[Master Index]] · [[Kreotion Home]] · [[System Architecture]] · [[Security Architecture]] · [[Performance Considerations]]

**Audit Date:** 2026-12-15  
**Scope:** Full static + test + build audit of `packages/shared`, `apps/api`, `apps/web`, and `scripts/`.

---

## 1. Overall Codebase Health Summary

Kreotion's local-first Markdown + YAML + SQLite storage architecture and React/Tiptap frontend are structurally sound, cleanly typed under strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), and free of any leftover Supabase or remote database runtime dependencies.

The full codebase audit uncovered **32 verified issues** across storage concurrency, path/XSS security, Markdown/fractional-index edge cases, React hook/Tiptap lifecycles, UI accessibility, and bundle sizing. **27 verified issues were fixed directly** with targeted regression tests, and **5 remaining non-blocking items / architectural tradeoffs** are documented below with exact file references so nothing was hidden or destructively altered.

---

## 2. Bugs Discovered & Fixed (With Root Causes)

### Critical & High Data/Storage Bugs
1. **Unlocked Mutating `GET` Endpoints Racing With `VaultManager.switchVault` (`apps/api/src/server.ts`)**
   - **Root Cause:** `createApiHandler` only wrapped non-`GET` requests and `/api/vault` inside `vaultManager.withLock()`, leaving `GET /api/pages/:id/blocks` (`reconcileWorkspacePages`), `GET /api/search` (stale FTS cleanup), and `GET /api/workspaces/:id/recent` (`listRecentPages` pruning) unlocked and vulnerable to `SQLITE_BUSY` or closed-DB errors during vault switches.
   - **Fix:** Routed all request dispatches through `vaultManager.withLock(dispatch)` and added `PRAGMA busy_timeout = 5000;` in `apps/api/src/vault/vault-sqlite.ts`.

2. **Fractional Indexing Prepend / `'0'`-Floor Ordering Inversion (`packages/shared/src/utils/fractional-index.ts`)**
   - **Root Cause:** `generateOrderKeyBetween(null, '0')` and `('a', 'a0')` appended `'0'` followed by `'V'`, emitting `'0V' > '0'` / `'a0V' > 'a0'` and triggering `Invalid order key bounds` on subsequent saves.
   - **Fix:** Added a step-below escape (`'-'`, ASCII 45 < `'0'` ASCII 48) in `generateOrderKeyBetween` when upper-bound index positions sit at `hi <= 0` while preserving exact base-62 midpoints elsewhere.

3. **Circular Page Hierarchy Move Partial Failure (`apps/api/src/vault/vault-service.ts`)**
   - **Root Cause:** `updatePage` only checked `nextParentId === pageId`, permitting a parent page to be moved under one of its descendants (`movePageAndSubtreeOnDisk` renamed the `.md` file into its own subdirectory before failing on `fs.rename(oldSubDirAbs, newSubDirAbs)`).
   - **Fix:** Walked `nextParentId`'s ancestor chain before disk operations to reject descendant moves cleanly with `VaultValidationError`.

4. **`reconcileWorkspacePages` Non-Topological `parentId`, Swapped Paths & Duplicate IDs (`apps/api/src/vault/vault-service.ts`)**
   - **Root Cause:** Pages were sorted solely by folder depth rather than `parentId` topology (causing FK errors on cross-depth parents), path swaps hit `UNIQUE(workspace_id, file_path)`, and duplicate frontmatter IDs hit `PRIMARY KEY` errors.
   - **Fix:** Added topological ordering with cycle breaking, staged relocated paths (`__pending__/...`) inside the SQLite transaction, deduplicated workspace page IDs, cleared trashed pages' FTS/tag entries, and removed orphaned `Attachments/<pageId>` directories on deletion.

5. **SQL `LIKE` Wildcard Collision & Case-Only Rename Failures (`apps/api/src/vault/vault-service.ts`)**
   - **Root Cause:** Descendant queries used unescaped `LIKE '${subDirRel}/%'` (letting `_` or `%` match unrelated sibling folders on move/delete), and case-only renames (`Notes` -> `notes`) collided on case-insensitive macOS APFS via `allocateUniqueEntryName`, allocating `-2` suffixes.
   - **Fix:** Escaped `\`, `%`, `_` with `LIKE ? ESCAPE '\'` across page and search queries and added two-step temp-path renames for case-only self-renames.

6. **YAML Frontmatter, Markdown Codec & Wikilink Decoding (`packages/shared/src/markdown/*`, `apps/api/src/vault/vault-import.ts`)**
   - **Root Cause:** `rewriteLinkMarksInContent` looked up `encodeURIComponent`-encoded `kreotion://note/...` targets without `decodeURIComponent`; `parseYamlFrontmatter` promoted indented nested keys to top-level and split quoted comma-containing inline arrays; `markdown-codec.ts` lacked `<details><summary>` `toggleBlock` parsing, emitted invalid fence when code held both ```` ``` ```` and `~~~~`, and missed block breaks before `![[...]]`/`[[_TOC_]]`.
   - **Fix:** Added safe `decodeURIComponent`, nested YAML object preservation, quote-aware inline list splitting, dynamic backtick length fencing fallback, `<details>` toggle round-tripping, and clean paragraph break markers.

7. **FTS5 `bm25` Misaligned Column Weights & Non-ASCII Stripping (`apps/api/src/vault/vault-service.ts`)**
   - **Root Cause:** `bm25(pages_fts, ...)` supplied 5 weights for a 7-column virtual table (`page_id`, `workspace_id`, `title`, `file_path`, `workspace_name`, `tags_text`, `body_text`), assigning weight `10.0` to `UNINDEXED` `page_id`, and regex `/[^a-zA-Z0-9_-]/g` stripped Unicode characters.
   - **Fix:** Supplied all 7 column weights `(0.0, 0.0, 10.0, 6.0, 3.0, 5.0, 1.0)` and preserved Unicode letters/digits (`[^\p{L}\p{N}_-]+`).

8. **Atomic Write Temp Cleanup & Null Metadata Guard (`apps/api/src/vault/vault-fs.ts`, `vault-service.ts`)**
   - **Fix:** Wrapped `atomicWriteFile` writes/renames in `try/catch` to unlink failed `.tmp-*` siblings, guarded `workspace.json` JSON `null`/array values, deduplicated bounded `reconcileVault` warnings via `addWarning()`, added `parsePlainObjectJson()` guards and full `extractPlainTextFromNode` recalculation in Markdown task updates/deletions, and enforced calendar date validity in `VaultSchema` (`IsoDateSchema`).

### Frontend Lifecycle, State & UX Bugs
9. **Autosave Concurrent Draft Wipe, Refetch Clobber & Unmount Timer Leak (`apps/web/src/features/editor/hooks/usePageBlocks.ts`)**
   - **Root Cause:** `persistNow` unconditionally cleared `localStorage` drafts and set `'saved'` even if user typed while in-flight, self-invalidated `page-document` on every save (re-triggering recovery checks mid-editing), and could schedule retry timers after unmount.
   - **Fix:** Added `mountedRef`, tracked concurrent edits (`latestDocRef.current !== doc`) so newer typing triggers a follow-up flush without erasing local draft backups, stopped self-refetching on every debounced keystroke, and validated `readLocalDraft` JSON structure.

10. **Broken File Downloads, NodeView External Links & Stale Toolbar State (`apps/web/src/features/editor/components/BlockEditor.tsx`, `TableControlsBar.tsx`, `MediaBlockView.tsx`)**
    - **Root Cause:** `EditorContent.onClick` intercepted `<a>` clicks inside non-editable NodeViews (`MediaBlockView` `/api/...` downloads, `BookmarkBlockView`, `EmbedBlockView`), `useEditor` tore down the editor on `[editable]`, and `Undo`/`Redo`/`TableControlsBar` didn't re-evaluate on Tiptap v3 selection updates.
    - **Fix:** Skipped link interception on `[contenteditable="false"]`, `[download]`, and `/api/...` hrefs; synced `editable` via `editor.setEditable`; subscribed leaf `EditorUndoRedoButtons` and `TableControlsBar` cleanly to `selectionUpdate`/`update`; stabilized `MediaBlockView` fallback `blockId`; removed dead `remoteUpdateAvailable` JSX; surfaced `saveError` tooltip; fixed `applyHyperlinkToEditor` mark preservation.

11. **Block Gutter Dropdown Unmount & Drag-Handle Conflict (`apps/web/src/features/editor/components/BlockGutterOverlay.tsx`)**
    - **Fix:** Locked `hoveredBlock` while the gutter dropdown `menuOpen` is active, closed menu on drag start, added unmount cleanup for window/container drag listeners, handled both `listItem` and `taskItem` for Indent/Outdent, and guarded `convertBlock` on non-text atom nodes.

12. **Radix Focus Restoration Breaking Sidebar Inline Rename (`apps/web/src/features/shell/components/SidebarPageTree.tsx`)**
    - **Root Cause:** Closing the Radix dropdown/context menu returned focus to the trigger, immediately firing `onBlur={commitRename}` on `<Input autoFocus />`.
    - **Fix:** Prevented close auto-focus (`onCloseAutoFocus`) when entering rename state and deferred `setIsRenaming(true)` one frame via `requestAnimationFrame` after menu teardown.

13. **Workspace Hydration Race, Deleted Workspace Flash & Descendant Trash Routing (`useWorkspaces.ts`, `useWorkspacePages.ts`)**
    - **Fix:** Waited for `!vaultQuery.isLoading` before resolving fallback workspace, cleared deleted workspace queries from TanStack cache immediately on delete, navigated back to Home when any ancestor in `idsToTrash` includes the open page, and invalidated `['search']` / `['tasks']` across page and import mutations.

14. **Shell Shortcuts, Accessibility, Mobile Overlap, Stale Dialog Forms & Date/Theme Guards**
    - **Fix:** Updated `AppShell.tsx` global shortcuts (`Cmd+K`/`Cmd+Shift+F` close conflicting palette/search modal; `Cmd+\` toggles mobile drawer on narrow screens) and added `inert={sidebarCollapsed}` on collapsed desktop sidebar; added `pr-10` mobile header spacing in `Sidebar.tsx` so close button never overlaps `New page`; fixed `PageViewShell.tsx` blank `"Untitled"` blur state + `maxLength={240}`; fixed `SearchCommandDialog.tsx` `selectedIndex` reset across query/scope changes; expanded `command-registry.ts` page cap (40 -> 150); reset `WorkspaceSwitcher.tsx` form on close with `maxLength={80}`; added request-sequence guard + workspace double-click lock in `ImportMarkdownDialog.tsx`; guarded invalid ISO dates in `formatRelativeTime` (`lib/utils.ts`) and corrupted theme storage in `theme.store.ts`; skipped bodyless `Content-Type` and added 15s `AbortSignal.timeout` in `api-client.ts`; encoded `pageId` in `removeRecentPageRecord`; fixed Recent Card focus-within action buttons and keyboard open trigger in `HomeDashboard.tsx`.

---

## 3. Security Issues Discovered & Resolved

1. **Workspace Arbitrary File Read via Attachment Endpoint (`apps/api/src/vault/vault-service.ts`, `server.ts`, `response.ts`):**
   - **Resolved:** Scoped `readAttachmentByRelativePath` strictly inside `Workspaces/<Name>/Attachments/`, blocking access to `workspace.json`, `Pages/*.md`, and `Databases/*`. Validated upload MIME types against `ALLOWED_MEDIA_MIME_TYPES[mediaKind]` and size caps against `MAX_MEDIA_BYTES[mediaKind]`. Sandboxed SVG/HTML/XML downloads with `Content-Disposition: attachment` and `Content-Security-Policy: sandbox; default-src 'none'`.
2. **All-Interface Binding (`0.0.0.0`) & Path Traversal Prefix Check (`apps/api/src/server.ts`, `scripts/start.mjs`, `apps/web/vite.config.ts`):**
   - **Resolved:** Changed default bind host to loopback `127.0.0.1` across API, static server, and Vite dev server (`HOST` override preserved), removed `allowedHosts: true` from `vite.config.ts`, fixed sibling-prefix path traversal in `scripts/start.mjs` (`startsWith(webDistDir + path.sep)`), wrapped `new URL` and `decodeURIComponent` with `400 VALIDATION_ERROR` handling, and stopped leaking internal `err.message` strings on `500 INTERNAL_ERROR` responses.
3. **Markdown / Embed / KaTeX Hardening (`markdown-codec.ts`, `EmbedBlockView.tsx`, `BookmarkBlockView.tsx`, `EquationBlockView.tsx`, `import-files.ts`):**
   - **Resolved:** Replaced scheme blocklists with strict allowlists (`isSafeMarkdownHref`) resilient to control characters, rejected `same-origin` and non-HTTP(S) URLs in `EmbedBlockView`/`BookmarkBlockView`, URL-encoded embed video IDs, added KaTeX `maxSize: 50` against layout DoS, and enforced 25 MB per-file / 120 MB batch caps in client import readers.

---

## 4. Performance Optimizations Applied

- **Bundle & Code-Splitting (`apps/web/vite.config.ts`, `PageViewShell.tsx`, `AppShell.tsx`):** Lazy-loaded `BlockEditor`, `TasksView`, `SettingsDialog`, and `ImportMarkdownDialog`, and added Rollup `manualChunks` (`vendor-core`, `vendor-radix`, `vendor-tiptap`, `vendor-prosemirror`, `vendor-highlight`, `vendor-katex`). Production Vite main entry chunk dropped from **1,751.85 kB** (`524.34 kB` gzip) down to **265.34 kB** (`68.94 kB` gzip) with **0 oversized chunk warnings**.
- **Isolated Timer Tick Rerenders (`Sidebar.tsx`, `TopBar.tsx`):** Extracted `SidebarTimerBadge` and `TopBarTimerChip` leaf components so 1-second timer updates no longer re-render the full navigation tree or breadcrumb bar.
- **`O(N)` Page Tree Indexing & Memoization (`SidebarPageTree.tsx`):** Replaced per-node `O(N²)` child filtering with a single pre-sorted `childrenByParent` map + `React.memo` tree nodes.
- **Reduced Editor Hover Reflow & Context Churn (`BlockGutterOverlay.tsx`, `BlockEditor.tsx`):** Skipped redundant state updates when hovering inside the same block, eliminated unnecessary `setEditable`/editor teardown, and memoized `EditorRuntimeContext`.

---

## 5. Files Modified & Dependencies

- **Dependencies Changed:** **None** (`package.json` / `package-lock.json` dependencies untouched to respect approved stack boundaries).
- **Files Modified Across Workspaces:**
  - `packages/shared/src/utils/fractional-index.ts`, `markdown/yaml-frontmatter.ts`, `markdown/markdown-codec.ts`, `schemas/vault.schema.ts`, `editor/block-diff.ts`, `editor.test.ts`, `markdown.test.ts`
  - `apps/api/src/config/env.ts`, `http/response.ts`, `server.ts`, `server.test.ts`, `vault/vault-fs.ts`, `vault/vault-sqlite.ts`, `vault/vault-import.ts`, `vault/vault-service.ts`, `vault/vault-service.test.ts`
  - `apps/web/vite.config.ts`, `src/lib/api-client.ts`, `src/lib/utils.ts`, `src/stores/theme.store.ts`, `src/features/commands/command-registry.ts`, `src/features/editor/components/{BlockEditor,BlockGutterOverlay,TableControlsBar}.tsx`, `src/features/editor/hooks/usePageBlocks.ts`, `src/features/editor/utils/hyperlink.ts`, `src/features/editor/views/{BookmarkBlockView,EmbedBlockView,EquationBlockView,MediaBlockView}.tsx`, `src/features/navigation/{hooks/useWorkspacePages.ts,services/pages.service.ts}`, `src/features/shell/components/{AppShell,HomeDashboard,PageViewShell,SearchCommandDialog,Sidebar,SidebarPageTree,SidebarRecentSection,TopBar,WorkspaceSwitcher}.tsx`, `src/features/workspace/{components/ImportMarkdownDialog.tsx,hooks/useWorkspaces.ts,utils/import-files.ts,__tests__/WorkspaceAndPages.test.tsx}`
  - `scripts/start.mjs`, `docs/CHANGELOG.md`, `Kreotion-Project-Brain/00 - Home/Master Index.md`

---

## 6. Verification Executed & Actual Results

All checks ran **after the final code edits**:
- `npm run build`: **Exited 0** (`@kreotion/shared`, `@kreotion/api`, `@kreotion/web` TypeScript + Vite production build, max chunk 284.08 kB, zero chunk warnings).
- `npm run typecheck`: **Exited 0** (`tsc --noEmit` across all 3 packages).
- `npm run lint`: **Exited 0** (`eslint .`, 0 errors, 0 warnings).
- `npm test`:
  - `@kreotion/shared`: **3 files, 17 tests passed** (includes new fractional-index & YAML/codec regression tests).
  - `@kreotion/api`: **3 files, 15 tests passed** (includes new attachment path-scope, MIME, malformed URL, circular move, SQL LIKE wildcard, attachment cleanup, case-only rename, and Unicode search tests).
  - `@kreotion/web`: **10 files, 38 tests passed** (includes new date guard & sidebar inline rename regression tests).

---

## 7. Remaining Issues & Recommendations

1. **Stubbed Inbox Notifications (`apps/web/src/features/collaboration/hooks/useNotifications.ts`):** `useNotifications` still returns hardcoded `items: []` and no-op `markRead`/`markAllRead` because local-first single-user Kreotion has no `/api/notifications` backend yet. Left intact so the Inbox UI shell does not break; recommended either implementing local reminder/activity notifications or hiding Inbox navigation if single-user collaboration stays deferred.
2. **Unused Packages in `apps/web/package.json`:** `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`, and `zod` currently have zero imports inside `apps/web/src` (editor drag-and-drop uses native HTML5 events; shared package validates schemas). Preserved untouched per fixed-stack instructions; safe to uninstall when ready to trim install footprint.
3. **Host-Path Open/Import/Export Endpoints (`POST /api/vault/open`, `/api/vault/obsidian/import`, `/api/workspaces/:id/export`):** Inherent to a local desktop-style vault API without login; mitigated by loopback `127.0.0.1` default binding and single-origin CORS. If ever hosted remotely or on shared LANs, gate behind a local session token or Electron/Tauri IPC bridge.
4. **Workspace Reconciliation Full-Scan Optimization:** `GET /api/vault` intentionally calls `reconcileVault()` to catch external disk edits, and single-page `getPageDocument` hash mismatches reconcile the containing workspace cleanly. For 10,000+ file vaults, caching directory `mtime`s or reconciling single changed paths would speed up reload checks.
5. **Engineering Documentation Drift (`Kreotion-Project-Brain/04 - Engineering/`):** Existing `Codebase Map.md` and `Dependencies.md` still reflect pre-Task/Command-Palette module listings and should be refreshed in a follow-up docs pass alongside resolving remaining silent `.catch()` UI error toasts.
