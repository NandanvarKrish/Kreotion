---
title: Block Based Editor
type: feature
status: verified
tags:
  - kreotion
  - feature
  - editor
  - tiptap
related:
  - "[[Component Architecture]]"
  - "[[Slash Commands and Mentions]]"
  - "[[Autosave Conflict and Draft Recovery]]"
  - "[[Markdown Storage]]"
---

# Block Based Editor

> **Status:** VERIFIED (`apps/web/src/features/editor/` + `packages/shared/src/editor/`)

Notion-inspired Tiptap 3 / ProseMirror rich-text block editor supporting 17 block schemas, inline marks, custom NodeViews, hover block gutter controls, and table manipulation.

---

## Feature Traceability Map

- **UI Entry Point:** `PageViewShell` -> `React.lazy(() => import(...))` `BlockEditor` (`BlockEditorCanvas`) (`features/editor/components/BlockEditor.tsx`), split cleanly into Vite manual chunks (`vendor-tiptap`, `vendor-prosemirror`, `vendor-highlight`, `vendor-katex`).
- **Context & State:** `EditorRuntimeContext` (`context/EditorContext.tsx`), `useEditorActionsStore` (registers `ActiveEditorActions` for [[Search and Command Palette|CommandPaletteDialog]]), `usePageBlocks` (`hooks/usePageBlocks.ts`).
- **Extensions (`features/editor/extensions/`):**
  `BlockIdentityExtension`, `CalloutBlockExtension`, `ToggleBlockExtension`, `MediaBlockExtension`, `BookmarkBlockExtension`, `EmbedBlockExtension`, `EquationBlockExtension`, `TocBlockExtension`, `BreadcrumbBlockExtension`, `SlashCommandExtension`, `MentionExtension`, plus Tiptap `StarterKit`, `Underline`, `Link`, `TextStyle`, `Color`, `Highlight`, `TextAlign`, `TaskList`, `TaskItem`, `Table`/`Row`/`Header`/`Cell`, `CodeBlockLowlight`, `Placeholder`.
- **NodeViews (`features/editor/views/`):**
  `CodeBlockView` (Lowlight + language dropdown + Copy), `CalloutBlockView`, `ToggleBlockView`, `MediaBlockView`, `BookmarkBlockView` & `EmbedBlockView` (non-same-origin `http(s)` URL validation), `EquationBlockView` (KaTeX with `maxSize: 50` macro/size guard), `TocBlockView`, `BreadcrumbBlockView`.
- **Toolbars, Hyperlinks & Gutter:** `EditorBubbleMenu`, `HyperlinkDialog` (`⌘⇧K` / `Ctrl+Shift+K`) & `LinkActionPopover` (`utils/hyperlink.ts`), `TableControlsBar`, `BlockGutterOverlay` (`+`, `⋮⋮` HTML5 drag-reorder / Move up & down / Duplicate / Indent & Outdent for both `listItem` and `taskItem` / Convert / Copy anchor / Delete).
- **Shared Contracts:** `BlockTypeSchema`, `BlockRecordSchema` (`editor.schema.ts`), `blocksToProseMirrorDoc`, `computeBlockDiff` (`block-diff.ts`).

---

## How It Works

1. `BlockIdentityExtension` assigns stable UUID `blockId` and lexicographical `orderKey` attributes to top-level blocks on ProseMirror transactions (`appendTransaction`) while deduplicating accidental duplicate IDs (e.g., paste/split).
2. `BlockGutterOverlay` tracks hovered top-level DOM nodes (`editor.view.nodeDOM`), preserves `hoveredBlock` while its dropdown menu is open, and provides drag reordering via `moveTopLevelBlock()` (`utils/block-reorder.ts`), list/task indent & outdent, and block menu actions.
3. On editor changes, `onUpdate` serializes `editor.getJSON()` to `scheduleSave()` in `usePageBlocks`; read-only vs editable transitions call `editor.setEditable(editable)` instead of recreating the Tiptap instance.
4. `Link.configure` allows `kreotion://` and relative `.md` targets alongside `http(s)/mailto`. `EditorContent.onClick` intercepts internal links while skipping `[contenteditable="false"]`, `[download]`, and `/api/...` attachment links.

## Limitations

- Column/side-by-side multi-block layout (planned in Phase 05) and `@dnd-kit` block drag handles are not implemented (`BlockGutterOverlay` uses native mouse/HTML5 drag & explicit move actions).

## Source Code References

- `apps/web/src/features/editor/components/BlockEditor.tsx` — Tiptap editor setup, internal link handler, status/conflict headers.
- `apps/web/src/features/editor/extensions/BlockIdentityExtension.ts` — Persistent UUID `blockId` & `orderKey` plugin.
- `apps/web/src/features/editor/components/BlockGutterOverlay.tsx` & `EditorBubbleMenu.tsx` — Block hover actions & floating formatting toolbar.
- `packages/shared/src/schemas/editor.schema.ts` — Canonical `BlockTypeSchema` (17 types).

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Component Architecture]] · [[Slash Commands and Mentions]] · [[Autosave Conflict and Draft Recovery]] · [[Markdown Storage]]
