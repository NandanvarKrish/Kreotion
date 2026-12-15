# KREOTION — Block Editor Architecture

> **Status:** Implemented & Verified (`apps/web/src/features/editor/` + `packages/shared/`)  
> **Core Stack:** Tiptap v3, ProseMirror, Lowlight, KaTeX, Zustand, TanStack Query, Zod  
> **Last Updated:** 2026-12-15

---

## 1. Design Philosophy

KREOTION uses a unified single-instance **Tiptap / ProseMirror** editor per opened page (`key={pageId}`) paired with a normalized block-diff persistence pipeline:
1. Deterministic rich-text editing, cross-block text selection, native Undo/Redo, keyboard navigation, and schema validation live inside ProseMirror.
2. Top-level document nodes maintain stable UUID `blockId` attributes (`BlockIdentityExtension`) and base-62 fractional `orderKey` strings (`@kreotion/shared`), syncing incrementally to SQLite `blocks` rows and lossless Markdown `.md` files.

---

## 2. Document Schema & Supported Block Types

### Top-Level Block Schemas (`BlockTypeSchema`, 17 Types)
- **Text & Headings:** `paragraph`, `heading_1`, `heading_2`, `heading_3`
- **Lists & Containers:** `bullet_list_item`, `numbered_list_item`, `todo_list_item` (`TaskList`/`TaskItem`), `toggle` (`ToggleBlockView`), `quote`, `callout` (`CalloutBlockView` with `info`, `note`, `tip`, `warning`, `important`, `success`, `danger`, `neutral`), `divider`
- **Code & Math:** `code` (`CodeBlockLowlight` + `CodeBlockView` supporting 15+ languages, Tab/Shift+Tab indentation, copy button, fallback preservation), `equation` (`EquationBlockView` with KaTeX `maxSize: 50` guard)
- **Media, Links & Structural:** `media` (`MediaBlockView`: `image`, `video`, `audio`, `file`), `bookmark` (`BookmarkBlockView`), `embed` (`EmbedBlockView`), `table` (`Table`/`Row`/`Header`/`Cell` + `TableControlsBar`), `table_of_contents` (`TocBlockView`), `breadcrumb` (`BreadcrumbBlockView`)

### Inline Formatting & Atom Nodes
- **Marks:** `bold`, `italic`, `underline`, `strike`, `code`, `link` (`http(s)`, `mailto`, `kreotion://`, relative `.md`), `textStyle`/`color`, `highlight`, `textAlign`
- **Inline Atoms:** `mention` (`@` page/member suggestion)

---

## 3. Authoring Interactions

- **Slash Command Menu (`SlashCommandExtension` / `SlashCommandMenu`):** Typing `/` opens a categorized, keyword-searchable popup containing **24** block & formatting commands across `Text`, `Lists & Structure`, `Code & Math`, `Media & Embeds`, and `Advanced`. Automatically suppressed inside code blocks and inline code.
- **Formatting Toolbars & External Hyperlinks:** `EditorBubbleMenu` provides text formatting, alignment, highlight, and link insertion; `HyperlinkDialog` (`⌘⇧K` / `Ctrl+Shift+K`) + `LinkActionPopover` manage external HTTP(S) URLs cleanly without allowing `javascript:`/`data:` schemes (`normalizeExternalLinkUrl`).
- **Block Gutter Controls (`BlockGutterOverlay`):** Tracks hovered blocks via `editor.view.nodeDOM` with `+` insert trigger, HTML5 drag-reordering (`moveTopLevelBlock`), Move up/down, Indent/Outdent (`listItem` and `taskItem`), Convert block type, Duplicate, Copy anchor, and Delete.
- **Command Palette Bridge (`useEditorActionsStore`):** Active editable editor instances register heading, code block, checklist, table, and hyperlink helpers so `Cmd/Ctrl+K` exposes editor actions only when an editor is mounted.
- **Performance Splitting:** `BlockEditor` is `React.lazy`-loaded from `PageViewShell.tsx` and split into separate Vite vendor chunks (`vendor-tiptap`, `vendor-prosemirror`, `vendor-highlight`, `vendor-katex`).

---

## 4. Persistence, Conflict Detection & Draft Recovery (`usePageBlocks`)

1. **Incremental Block Diff (`computeBlockDiff`):** Compares ProseMirror children against `snapshotsRef` to transmit minimal `upserts` and `deleteIds` over `POST /api/pages/:id/blocks/save`.
2. **Debounce & Retry Loop:** Debounces saves (`600ms`), buffers every intermediate edit into `localStorage['kreotion-editor-draft:<pageId>']`, retries transient errors (`1.5s`, `3s`), flushes on `visibilitychange` hidden or component unmount (safely checking `mountedRef`), and warns before unloading with unsaved changes.
3. **Optimistic Concurrency (`409 CONFLICT`):** Backend verifies `expectedDocVersion === page.doc_version` before updating SQLite `blocks`, `markdown_task_meta`, `pages_fts`, and atomically rewriting the `.md` file; conflicts surface `Reload server` or `Overwrite server` controls.
4. **Concurrent Edit Preservation:** If new keystrokes happen while an API save request is in flight (`latestDocRef.current !== doc`), the draft stays preserved and state avoids falsely flipping to `Saved`.

---

## 5. Known Boundaries vs. Planned Extensions

- `@dnd-kit` block handles and multi-column (`columnList` / side-by-side) block layouts are **not implemented** (`BlockGutterOverlay` handles single-column vertical ordering).
- Inline database embed blocks remain unimplemented until the Phase 06 relational database engine is built.
