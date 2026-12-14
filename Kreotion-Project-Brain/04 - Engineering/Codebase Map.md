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
- `schemas/workspace.schema.ts` — `WorkspaceSummarySchema`, `CreateWorkspaceInputSchema`, `UpdateWorkspaceInputSchema`, `PageNodeSchema`, `UserProfileSchema`, `WorkspaceMemberSchema`, `WorkspaceInvitationSchema`, `NotificationItemSchema`, `ApiSuccessEnvelope`, `ApiErrorEnvelope`.
- `schemas/editor.schema.ts` — `BlockTypeSchema`, `MediaKindSchema`, `BlockRecordSchema`, `BlockUpsertPayloadSchema`, `PageMediaSchema`, `ALLOWED_MEDIA_MIME_TYPES`, `MAX_MEDIA_BYTES`, `isSafeLinkUrl`.
- `schemas/vault.schema.ts` — `VaultInfoSchema`, `OpenVaultInputSchema`, `CreatePageRequestSchema`, `UpdatePageRequestSchema`, `SavePageBlocksRequestSchema`, `ObsidianImport*`, `WorkspaceExport*`, `ImportPreview*`, `ImportExecute*`, `SearchResultPageSchema`, `UploadAttachmentMetadataSchema`.
- `rbac/workspace-permissions.ts` — `canManageWorkspaceSettings`, `canDeleteWorkspace`, `canInviteMembers`, etc. *(currently unused at runtime)*.
- `utils/fractional-index.ts` — `generateOrderKeyBetween`, `generateSequentialOrderKeys`.
- `editor/block-diff.ts` — `blocksToProseMirrorDoc`, `blocksToSnapshots`, `computeBlockDiff`, `extractPlainTextFromNode`.
- `markdown/yaml-frontmatter.ts` — `parseYamlFrontmatter`, `stringifyYamlFrontmatter`.
- `markdown/markdown-codec.ts` — `blocksToMarkdownBody`, `parseMarkdownToBlocks`, `markdownToBlockRecords`, `extractMarkdownReferences`.

## `apps/api/src/` (`@kreotion/api`)
- `config/env.ts` — `loadEnv`, `ApiEnv`.
- `http/response.ts` — `ApiHttpError`, `applyCorsHeaders`, `sendSuccess`, `sendBinary`, `sendError`, `readBinaryBody`, `readJsonBody`.
- `server.ts` — `VaultManager`, `startApiServer` (HTTP dispatcher + `withLock`).
- `vault/vault-fs.ts` — `ensureDir`, `pathExists`, `safeResolveInside`, `atomicWriteFile`, `sanitizeFsName`, `allocateUniqueEntryName`, `sha256Hex`, `slugifyText`, `walkDirectoryFiles`.
- `vault/vault-sqlite.ts` — `VaultSqliteIndex` (`runTransaction`, `syncPageFts`, `removePageFts`, SQL table definitions).
- `vault/vault-import.ts` — `normalizeImportRelativePath`, `buildWorkspacePageHrefResolver`, `previewMarkdownImport`, `executeMarkdownImport`.
- `vault/vault-service.ts` — `KreotionVaultService`, `VaultNotFoundError`, `VaultValidationError`, `VaultConflictError`.

## `apps/web/src/` (`@kreotion/web`)
- `App.tsx` / `main.tsx` — Root app mount and TanStack Query setup.
- `lib/api-client.ts` / `lib/utils.ts` — Fetch wrapper & UI formatting utils.
- `stores/shell.store.ts` / `stores/theme.store.ts` — Persisted client UI & theme stores.
- `features/workspace/` — `useWorkspaces`, `workspace.service.ts`, `ImportMarkdownDialog`, `import-files.ts`, `VaultSettingsPanel`, `WorkspaceSettingsPanel`, `WorkspaceEmptyOnboarding`.
- `features/navigation/` — `useWorkspacePages`, `pages.service.ts`.
- `features/shell/` — `AppShell`, `Sidebar`, `SidebarPageTree`, `WorkspaceSwitcher`, `TopBar`, `HomeDashboard`, `InboxView`, `PageViewShell`, `SearchCommandDialog`, `SettingsDialog`, `TrashPopover`, `PageIcon`.
- `features/editor/` — `BlockEditor`, `BlockGutterOverlay`, `EditorBubbleMenu`, `MentionList`, `SlashCommandMenu`, `TableControlsBar`, `EditorContext`, `usePageBlocks`, `blocks.service.ts`, `media.service.ts`, `block-reorder.ts`, 10 extensions, 9 NodeViews.
- `features/collaboration/` — `useNotifications` (stub).

## Source Code References

- `packages/shared/src/index.ts`, `apps/api/src/server.ts`, `apps/web/src/App.tsx` — Entry points for the 3 packages.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#04 - Engineering|04 - Engineering]]
- **Related Documents:** [[Repository Map]] · [[Component Architecture]] · [[System Architecture]] · [[Coding Conventions]]
