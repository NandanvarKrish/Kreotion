---
title: Testing Infrastructure
type: engineering
status: verified
tags:
  - kreotion
  - testing
  - vitest
related:
  - "[[Build System]]"
  - "[[Current Project Status]]"
  - "[[Known Issues]]"
---

# Testing Infrastructure

> **Status:** VERIFIED — 16 Vitest test suites (`70` unit/integration/component tests total). No dedicated Playwright/Cypress E2E suite exists in the repository; live Chromium verification was run during feature implementation and audit phases.

---

## Test Suites Inventory

### 1. `@kreotion/shared` (`packages/shared/src/`) — 3 Files, 17 Tests
- `index.test.ts` — Workspace/RBAC helpers and URL validation (`isSafeLinkUrl`) contracts.
- `editor.test.ts` — Fractional ordering (`generateOrderKeyBetween` including step-below `'-'` escape, `compareOrderKeys`), `computeBlockDiff`, `blocksToProseMirrorDoc`.
- `markdown.test.ts` — YAML frontmatter round-trip & malformed delimiter recovery, GFM tables, nested lists, Obsidian embeds/wikilinks/highlights, `extractMarkdownReferences`, `extractMarkdownTasks`.

### 2. `@kreotion/api` (`apps/api/src/`) — 3 Files, 15 Tests
- `server.test.ts` — Live HTTP server & `/health`, workspace CRUD, page/block save endpoints, tag endpoints, search & rebuild endpoints, recent page tracking, and workspace/Markdown task endpoints against temp vault dir (`VaultManager(tempRoot, null)`).
- `vault/vault-service.test.ts` — Auto-initialization, workspace/nested page persistence across service restarts (`KreotionVaultService.open`), corrupted config recovery, external disk edit reconciliation, workspace rename/delete, ancestor cycle guard, case-only renames.
- `vault/vault-import.test.ts` — Single & multiple `.md` import, nested folder hierarchy, Obsidian vault (`diagram.png`, `spec.pdf`, `[[...]]`, relative `.md` links, missing asset warnings), duplicate `skip`/`copy`/`replace`, and service restart persistence.

### 3. `@kreotion/web` (`apps/web/src/`) — 10 Files, 38 Tests (`jsdom` + `@testing-library/react`)
- `test/setup.ts` — `@testing-library/jest-dom` setup + `window.matchMedia` mock.
- `features/shell/__tests__/AppShell.test.tsx` — Theme initialization, workspace onboarding/switching, sidebar nav, `HomeDashboard`, `SettingsDialog`.
- `features/shell/__tests__/RecentPages.test.tsx` — Recent page visit tracking, removal, clear-history confirmation, deleted page handling.
- `features/shell/__tests__/GlobalSearch.test.tsx` — Full-content FTS5 search dialog, highlighting, empty/no-results states, keyboard navigation.
- `features/workspace/__tests__/WorkspaceAndPages.test.tsx` — Local API client dispatch, media file MIME/size validation, `VaultSettingsPanel`, `WorkspaceSettingsPanel`.
- `features/workspace/__tests__/ImportMarkdownDialog.test.tsx` — `buildImportPayloadFromFiles` `.obsidian` stripping & detection, conflict UI, explicit overwrite checkbox requirement, execute summary.
- `features/editor/__tests__/BlockEditor.test.tsx` — Block schemas, rich text formatting, reorder helper, `SlashCommandMenu` keyboard nav, media validation, read-only badge, autosave conflict banner, internal link navigation.
- `features/editor/__tests__/Hyperlink.test.tsx` — External hyperlink insertion, editing, removal, invalid scheme rejection, Markdown serialization round-trip.
- `features/editor/__tests__/Tags.test.tsx` — Page tag assignment, duplicate normalization, global rename/delete, tag filtering.
- `features/commands/__tests__/CommandPalette.test.tsx` — `Cmd/Ctrl+K` registry lookup, category filtering, context-gated editor actions, execution.
- `features/tasks/__tests__/TasksView.test.tsx` & `features/productivity/__tests__/ProductivityTimer.test.tsx` — Verified task views/sync and Focus/Pomodoro timestamp timer engine tests. *(Note: `10` web test files total `38` tests across the feature directories.)*

## Source Code References

- `apps/web/vite.config.ts` & `apps/web/src/test/setup.ts` — Frontend jsdom Vitest setup.
- All 10 `*.test.ts` / `*.test.tsx` files listed above.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Build System]] · [[Current Project Status]] · [[Known Issues]] · [[Documentation Connectivity Audit]]
