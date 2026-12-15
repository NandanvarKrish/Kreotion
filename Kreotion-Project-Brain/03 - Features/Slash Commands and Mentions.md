---
title: Slash Commands and Mentions
type: feature
status: verified
tags:
  - kreotion
  - feature
  - slash-commands
  - mentions
related:
  - "[[Block Based Editor]]"
  - "[[Page Hierarchy and Navigation]]"
---

# Slash Commands and Mentions

> **Status:** VERIFIED (`apps/web/src/features/editor/`)

Keyboard-driven `/` block insertion menu and `@` inline mention autocomplete powered by `@tiptap/suggestion`.

---

## Feature Traceability Map

- **Extensions:** `SlashCommandExtension.ts`, `MentionExtension.ts`, `slash-commands.ts`.
- **UI Popups:** `SlashCommandMenu.tsx` (categorized `Text`, `Lists & Structure`, `Code & Math`, `Media & Embeds`, `Advanced`), `MentionList.tsx`.
- **Data Source:** `pages` + `members` passed through `EditorRuntimeContext` -> `mentionCandidatesRef` inside `BlockEditorCanvas`.

---

## Slash Commands (`SLASH_COMMAND_ITEMS`)
`24` commands matching keywords via query filter:
- **Text:** `Text`, `Heading 1`, `Heading 2`, `Heading 3`, `Quote`, `Callout`, `Divider`, `Hyperlink`
- **Lists & Structure:** `Bulleted list`, `Numbered list`, `Checklist`, `Toggle list`
- **Code & Math:** `Code block`, `Inline code`, `Block equation`
- **Media & Embeds:** `Image`, `Video`, `Audio`, `File attachment`, `Web bookmark`, `Embed`
- **Advanced:** `Table`, `Table of contents`, `Breadcrumb`

## Inline Mentions (`@`)
- Combines workspace pages (`kind: 'page'`, click navigates via `onNavigatePage`) and `members` (`kind: 'user'`).
- In current single-user local vault mode, `members` defaults to `[]` (`PageViewShell` passes no `members` prop), so `@` mention candidates currently populate from **active workspace pages**.

## Source Code References

- `apps/web/src/features/editor/extensions/slash-commands.ts` — All `24` `SLASH_COMMAND_ITEMS`.
- `apps/web/src/features/editor/components/SlashCommandMenu.tsx` & `MentionList.tsx` — Keyboard arrow/Enter/Escape selection lists.
- `apps/web/src/features/editor/extensions/MentionExtension.ts` — TipTap `@tiptap/suggestion` popup lifecycle.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Block Based Editor]] · [[Page Hierarchy and Navigation]]
