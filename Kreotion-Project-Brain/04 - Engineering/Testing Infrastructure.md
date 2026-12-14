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

> **Status:** VERIFIED — 10 Vitest test suites (`36` unit/integration/component tests total). No dedicated Playwright/Cypress E2E suite exists in the repository.

---

## Test Suites Inventory

### 1. `@kreotion/shared` (`packages/shared/src/`) — 3 Files, 13 Tests
- `index.test.ts` — Workspace/RBAC helpers and URL validation (`isSafeLinkUrl`) contracts.
- `editor.test.ts` — Fractional ordering (`generateOrderKeyBetween`), `computeBlockDiff`, `blocksToProseMirrorDoc`.
- `markdown.test.ts` — YAML frontmatter round-trip & malformed delimiter recovery, GFM tables, nested lists, Obsidian embeds/wikilinks/highlights, `extractMarkdownReferences`.

### 2. `@kreotion/api` (`apps/api/src/`) — 3 Files, 7 Tests
- `server.test.ts` — Live HTTP server & `/health`, workspace CRUD, page/block save endpoints against temp vault dir (`VaultManager(tempRoot, null)`).
- `vault/vault-service.test.ts` — Auto-initialization, workspace/nested page persistence across service restarts (`KreotionVaultService.open`), corrupted config recovery, external disk edit reconciliation, workspace rename/delete.
- `vault/vault-import.test.ts` — Single & multiple `.md` import, nested folder hierarchy, Obsidian vault (`diagram.png`, `spec.pdf`, `[[...]]`, relative `.md` links, missing asset warnings), duplicate `skip`/`copy`/`replace`, and service restart persistence.

### 3. `@kreotion/web` (`apps/web/src/`) — 4 Files, 16 Tests (`jsdom` + `@testing-library/react`)
- `test/setup.ts` — `@testing-library/jest-dom` setup + `window.matchMedia` mock.
- `features/shell/__tests__/AppShell.test.tsx` — Theme initialization, workspace onboarding/switching, sidebar nav, `HomeDashboard`, `SettingsDialog`.
- `features/workspace/__tests__/WorkspaceAndPages.test.tsx` — Local API client dispatch, media file MIME/size validation, `VaultSettingsPanel`, `WorkspaceSettingsPanel`.
- `features/workspace/__tests__/ImportMarkdownDialog.test.tsx` — `buildImportPayloadFromFiles` `.obsidian` stripping & detection, conflict UI, explicit overwrite checkbox requirement, execute summary.
- `features/editor/__tests__/BlockEditor.test.tsx` — Block schemas, rich text formatting, reorder helper, `SlashCommandMenu` keyboard nav, media validation, read-only badge, autosave conflict banner, internal link navigation.

## Source Code References

- `apps/web/vite.config.ts` & `apps/web/src/test/setup.ts` — Frontend jsdom Vitest setup.
- All 10 `*.test.ts` / `*.test.tsx` files listed above.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Build System]] · [[Current Project Status]] · [[Known Issues]] · [[Documentation Connectivity Audit]]
