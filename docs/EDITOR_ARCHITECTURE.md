# KREOTION — Block Editor Architecture

> **Status:** Phase 00 Baseline  
> **Core Stack:** Tiptap, ProseMirror, dnd-kit, Zustand, TanStack Query, Zod  
> **Last Updated:** 2026-12-05

---

## 1. Design Philosophy

KREOTION's editor must feel like a native, block-first canvas — fast on keystrokes, predictable with keyboard shortcuts, effortless for drag-and-drop reorganization, and structurally compatible with relational databases, mentions, and AI streaming edits.

We achieve this by combining:
1. **ProseMirror / Tiptap** for deterministic document state, rich inline marks, undo/redo history, selection handling, and schema validation.
2. **A Block-Oriented Document Model** where top-level nodes inside the editor map 1:1 to persistent `blocks` rows in PostgreSQL.
3. **dnd-kit** for accessible drag-and-drop handles, cross-column drops, and multi-block reordering.

---

## 2. Document & Block Data Model

### ProseMirror Document Schema

Every KREOTION page uses a custom ProseMirror `Schema` built with Tiptap extensions:

```text
doc
 └── block_group (1..N blocks)
      ├── paragraph
      ├── heading (level: 1 | 2 | 3)
      ├── bulletListItem / orderedListItem / todoItem (nestable via child block_group)
      ├── toggleBlock (collapsible summary + nested block_group)
      ├── blockquote
      ├── calloutBlock (icon, colorToken, nested block_group)
      ├── codeBlock (language, showLineNumbers)
      ├── divider (horizontalRule)
      ├── mediaBlock (kind: image | file | video, storagePath, width, caption)
      ├── bookmarkBlock (url, title, description, faviconUrl)
      ├── tableBlock (Tiptap Table/Row/Cell/Header)
      ├── columnList (2..5 columns)
      │    └── column (widthRatio, nested blocks)
      ├── childPageBlock (pageId reference card)
      └── databaseEmbedBlock (databaseId, activeViewId)
```

### Block Identity & Metadata Attributes
Every top-level block node carries persistent ProseMirror attributes:
- `blockId: string` (UUID v4 assigned client-side on block creation so links/comments work immediately before server round-trip)
- `orderKey: string` (fractional index string)
- `parentBlockId: string | null`
- `version: number`

### Inline Marks & Inline Nodes
- **Marks:** `bold`, `italic`, `underline`, `strike`, `code`, `link`, `textColor`, `highlightColor`, `commentMark` (`threadIds[]`).
- **Inline Atom Nodes:** `userMention` (`userId`), `pageMention` (`pageId`), `dateMention` (`isoDate`, `includeTime`).

---

## 3. Synchronization: Tiptap AST <-> PostgreSQL `blocks`

A classic pitfall in block editors is choosing between storing a single opaque JSON blob (which breaks granular permissions, block links, comments, and vector search) or managing dozens of disconnected `<textarea>` instances (which breaks cross-block selection, undo/redo, and copy/paste).

**KREOTION's Hybrid Solution:**
- **In-Memory Editing:** One unified Tiptap `Editor` instance owns the entire page so cross-block text selection, `Cmd+A`, `Cmd+Z` undo/redo, Markdown paste, and arrow-key navigation work natively in ProseMirror.
- **Diff-Based Block Persistence:**
  1. On page load, TanStack Query fetches ordered `blocks` rows for `page_id` and hydrates a single ProseMirror JSON `doc`.
  2. On `editor.on('update')`, a lightweight **Block Diff Engine** compares the current ProseMirror block nodes (keyed by `blockId`) against the last persisted snapshot.
  3. Only **inserted, modified, moved, or deleted `blocks`** are batched into a debounced (`400ms` idle / `2000ms` max wait) upsert/delete mutation to the backend persistence service.
  4. `flushPendingSaves()` executes immediately on `visibilitychange`, page navigation, or `beforeunload`.
- **Optimistic Concurrency & Sync Status:** Each page editor tracks `syncState: 'saved' | 'saving' | 'offline' | 'conflict'` in Zustand so users never close a tab unknowingly with unsaved changes.

---

## 4. Editor Interactions & Extensions

### 4.1 Slash Command Menu (`/`)
- Powered by `@tiptap/suggestion` + custom React floating popover (`@floating-ui` / shadcn Popover positioning).
- Typing `/` at the start of a line or after whitespace opens a fuzzy-searchable palette grouped by:
  - **Kreotion AI** (Ask AI, Summarize, Draft with AI, Action Items)
  - **Basic Blocks** (Text, H1–H3, To-do, Bulleted/Numbered List, Toggle, Quote, Callout, Divider)
  - **Media & Embeds** (Image, File, Code Block, Table, Bookmark, Columns)
  - **Database & Pages** (Sub-page, Inline Database, Linked Database View)
- Keyboard-navigable (`ArrowUp`/`ArrowDown`/`Enter`/`Esc`), zero layout shift.

### 4.2 Bubble Formatting Toolbar
- Appears above non-empty text selections (suppressed inside code blocks or when readonly).
- Actions: **Ask AI**, Turn Into (block type switcher), Bold, Italic, Underline, Strikethrough, Inline Code, Link editor, Text/Background color picker, Inline Comment.

### 4.3 Drag Handles & `dnd-kit` Multi-Column Drops
- Hovering a block reveals a floating gutter (`+` insert block button + `⋮⋮` drag handle) positioned via ProseMirror `coordsAtPos` without mutating the editor DOM.
- Dragging via `⋮⋮` activates `dnd-kit`:
  - **Top/Bottom Drop Zones:** Reorders the block by computing a new fractional `order_key` between target siblings and applying a single ProseMirror transaction + single-row DB update.
  - **Left/Right Edge Drop Zones:** Automatically wraps target + dragged block into a `columnList` with two `column` nodes (or inserts into an existing `columnList`), enabling Notion-style multi-column layouts.
- Clicking `⋮⋮` opens the **Block Action Menu**: Delete, Duplicate (`Cmd+D`), Turn Into, Copy Link to Block (`#block-<uuid>`), Comment, Ask AI.

### 4.4 Markdown Shortcuts & Clipboard
- Input rules for `# `, `## `, `### `, `- `, `* `, `1. `, `[] `, `> `, `---`, ```` ```lang ````.
- Custom HTML/Markdown clipboard serializer/deserializer so pasting from external docs, GitHub, or Notion converts cleanly into valid KREOTION blocks.

---

## 5. Media, Files & Embeds

- Images and files dropped or pasted into the editor immediately render an optimistic preview/upload progress bar while uploading to the configured **Object Storage** service (`workspaces/{workspace_id}/pages/{page_id}/{asset_id}`).
- Once uploaded, the block's `props.storagePath` is updated and persisted; rendering uses short-lived signed download URLs cached cleanly via TanStack Query.
- Client-side validation enforces allowed MIME types and file size limits before upload; server/Storage policies enforce them authoritatively.

---

## 6. Real-Time Collaboration Sync (Within Approved Stack)

- Each active page is designed to subscribe to a realtime channel `page:{page_id}` when a realtime backend is connected:
  - **Presence:** Tracks active users (name, avatar, color, currently focused `blockId`).
  - **Broadcast:** Emits lightweight block-level patch events (`block_upserted`, `block_deleted`, `block_reordered`) with `actorId` and `version`.
  - **Conflict Handling:** Because `blocks` have independent `id`s and `version`s, edits to *different* blocks merge seamlessly without overwriting each other. If two users edit the *same* `blockId` concurrently, incoming remote changes update non-focused blocks immediately and show a non-destructive merge/reload prompt for the actively focused block if `remote.version > local.baseVersion`.

---

## 7. Performance Targets & Guardrails

- **Code Splitting:** Heavy extensions (CodeBlock Shiki/Lowlight language grammars, Table controls) are lazy-loaded or chunked cleanly.
- **React NodeViews:** Custom `NodeView` components (`CodeBlockView`, `DatabaseEmbedView`, `MediaBlockView`, `CalloutView`) are `React.memo`-ized and subscribe narrowly to avoid re-rendering the full document on single-block edits.
- **Large Documents:** Documents exceeding 500+ blocks remain responsive by keeping ProseMirror decorations lightweight and memoizing gutter calculations with `requestAnimationFrame`.
