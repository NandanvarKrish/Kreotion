---
title: Codebase Map
type: engineering
status: verified
tags:
  - kreotion
  - codebase
  - map
related:
  - "[[Repository Map]]"
  - "[[Component Architecture]]"
  - "[[System Architecture]]"
---

# Codebase Map

Detailed module-to-symbol directory across all three workspaces.

---

## `packages/shared/src/` (`@kreotion/shared`)
- `index.ts` — Re-exports all contracts and utilities.
- `schemas/workspace.schema.ts` — `WorkspaceSummarySchema`, `CreateWorkspaceInputSchema`, `UpdateWorkspaceInputSchema`, `PageNodeSchema`, `ThemePreferenceSchema`, `UserProfileSchema`, `WorkspaceMemberSchema`, `WorkspaceInvitationSchema`, `NotificationItemSchema`, `ApiSuccessEnvelope`, `ApiErrorEnvelope`.
- `schemas/editor.schema.ts` — `BlockTypeSchema`, `MediaKindSchema`, `BlockRecordSchema`, `BlockUpsertPayloadSchema`, `PageMediaSchema`, `ALLOWED_MEDIA_MIME_TYPES`, `MAX_MEDIA_BYTES`, `isSafeLinkUrl`.
- `schemas/vault.schema.ts` — `VaultInfoSchema`, `OpenVaultInputSchema`, `CreatePageRequestSchema`, `UpdatePageRequestSchema`, `SavePageBlocksRequestSchema`, `ObsidianImport*`, `WorkspaceExport*`, `ImportPreview*`, `ImportExecute*`, `SearchQuerySchema`, `SearchResultPageSchema`, `UploadAttachmentMetadataSchema`, `WorkspaceTagSummarySchema`, `CreateTagRequestSchema`, `RenameTagRequestSchema`, `RecentPageEntrySchema`, `WorkspaceTaskSchema`, `CreateWorkspaceTaskRequestSchema`, `UpdateWorkspaceTaskRequestSchema`, `UpdateMarkdownTaskMetaRequestSchema`.
- `rbac/workspace-permissions.ts` — `canManageWorkspaceSettings`, `canDeleteWorkspace`, `canInviteMembers`, etc. *(currently unused at runtime)*.
- `utils/fractional-index.ts` — `generateOrderKeyBetween`, `generateSequentialOrderKeys`, `compareOrderKeys`.
- `editor/block-diff.ts` — `blocksToProseMirrorDoc`, `blocksToSnapshots`, `computeBlockDiff`, `extractPlainTextFromNode`.
- `markdown/yaml-frontmatter.ts` — `parseYamlFrontmatter`, `stringifyYamlFrontmatter`.
- `markdown/markdown-codec.ts` — `blocksToMarkdownBody`, `parseMarkdownToBlocks`, `markdownToBlockRecords`, `extractMarkdownReferences`, `extractMarkdownTasks`.

## `apps/api/src/` (`@kreotion/api`)
- `config/env.ts` — `loadEnv`, `ApiEnv`.
- `http/response.ts` — `ApiHttpError`, `applyCorsHeaders`, `sendSuccess`, `sendBinary`, `sendError`, `readBinaryBody`, `readJsonBody`.
- `server.ts` — `VaultManager`, `startApiServer` (HTTP dispatcher + `withLock`, including tags, search, recent, and tasks routes).
- `vault/vault-fs.ts` — `ensureDir`, `pathExists`, `safeResolveInside`, `atomicWriteFile`, `sanitizeFsName`, `allocateUniqueEntryName`, `sha256Hex`, `slugifyText`, `walkDirectoryFiles`.
- `vault/vault-sqlite.ts` — `VaultSqliteIndex` (`runTransaction`, `syncPageFts`, `removePageFts`, `rebuildFtsIndex`, 9 SQLite tables + 7-column `pages_fts`, `busy_timeout = 5000`).
- `vault/vault-import.ts` — `normalizeImportRelativePath`, `buildWorkspacePageHrefResolver`, `previewMarkdownImport`, `executeMarkdownImport`.
- `vault/vault-service.ts` — `KreotionVaultService` (workspaces, pages, blocks, tags, recent pages, tasks, search, import/export), `VaultNotFoundError`, `VaultValidationError`, `VaultConflictError`.

## `apps/web/src/` (`@kreotion/web`)
- `App.tsx` / `main.tsx` — Root app mount, TanStack Query setup, global keyboard shortcuts (`Cmd/Ctrl+K`, `Cmd/Ctrl+Shift+F`, timer controls).
- `lib/api-client.ts` / `lib/utils.ts` — Fetch wrapper & UI formatting utils.
- `stores/shell.store.ts` / `stores/theme.store.ts` / `stores/productivity.store.ts` / `stores/editor-actions.store.ts` — Persisted client UI, validated theme, Focus/Pomodoro timer engine, and active editor action registry.
- `features/workspace/` — `useWorkspaces`, `workspace.service.ts`, `ImportMarkdownDialog`, `import-files.ts`, `VaultSettingsPanel`, `WorkspaceSettingsPanel`, `WorkspaceEmptyOnboarding`.
- `features/navigation/` — `useWorkspacePages`, `pages.service.ts`, `tags.service.ts`, `useWorkspaceTags`.
- `features/commands/` — `command-registry.ts`, `CommandPaletteDialog`.
- `features/tasks/` — `useWorkspaceTasks`, `tasks.service.ts`, `TasksView`.
- `features/productivity/` — `ProductivityTimerDialog`, `TimerSettingsPanel`, `TimerCompletionBanner`, `timer-notifications.ts`.
- `features/shell/` — `AppShell`, `Sidebar`, `SidebarPageTree`, `SidebarRecentSection`, `SidebarTagsSection`, `WorkspaceSwitcher`, `TopBar`, `HomeDashboard`, `InboxView`, `PageViewShell`, `SearchCommandDialog`, `search.service.ts`, `recent.service.ts`, `SettingsDialog`, `TrashPopover`, `PageIcon`.
- `features/editor/` — `BlockEditor` (lazy-loaded), `BlockGutterOverlay`, `EditorBubbleMenu`, `HyperlinkDialog`, `LinkActionPopover`, `PageTagsEditor`, `MentionList`, `SlashCommandMenu`, `TableControlsBar`, `EditorContext`, `usePageBlocks`, `blocks.service.ts`, `media.service.ts`, `block-reorder.ts`, `hyperlink.ts`, `tags.ts`, 10 extensions, 9 NodeViews.
- `features/collaboration/` — `useNotifications` (stub).

## Source Code References

- `packages/shared/src/index.ts`, `apps/api/src/server.ts`, `apps/web/src/App.tsx` — Entry points for the 3 packages.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Repository Map]] · [[Component Architecture]] · [[System Architecture]] · [[Coding Conventions]]
