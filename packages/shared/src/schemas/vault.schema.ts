import { z } from 'zod';
import { PageKindSchema, PageVisibilitySchema } from './workspace.schema.js';
import { BlockUpsertPayloadSchema, MediaKindSchema } from './editor.schema.js';

export const VaultInfoSchema = z.object({
  vaultRoot: z.string().min(1),
  configPath: z.string().min(1),
  indexDbPath: z.string().min(1),
  activeWorkspaceId: z.string().uuid().nullable(),
  workspaceCount: z.number().int().nonnegative(),
  warnings: z.array(z.string()).default([]),
});
export type VaultInfo = z.infer<typeof VaultInfoSchema>;

export const OpenVaultInputSchema = z.object({
  vaultPath: z.string().trim().min(1, 'Vault directory path is required'),
});
export type OpenVaultInput = z.infer<typeof OpenVaultInputSchema>;

export const CreatePageRequestSchema = z.object({
  title: z.string().trim().max(240).optional(),
  parentId: z.string().uuid().nullable().optional(),
  visibility: PageVisibilitySchema.optional(),
  kind: PageKindSchema.optional(),
  icon: z.string().max(32).nullable().optional(),
});
export type CreatePageRequest = z.infer<typeof CreatePageRequestSchema>;

export const UpdatePageRequestSchema = z.object({
  title: z.string().trim().max(240).optional(),
  parentId: z.string().uuid().nullable().optional(),
  visibility: PageVisibilitySchema.optional(),
  isFavorite: z.boolean().optional(),
  isDeleted: z.boolean().optional(),
  icon: z.string().max(32).nullable().optional(),
  orderKey: z.string().min(1).optional(),
  tags: z.array(z.string()).optional(),
});
export type UpdatePageRequest = z.infer<typeof UpdatePageRequestSchema>;

export const WorkspaceTagSummarySchema = z.object({
  tag: z.string().min(1),
  pageCount: z.number().int().nonnegative(),
});
export type WorkspaceTagSummary = z.infer<typeof WorkspaceTagSummarySchema>;

export const CreateWorkspaceTagRequestSchema = z.object({
  tag: z.string().trim().min(1).max(64),
});
export type CreateWorkspaceTagRequest = z.infer<typeof CreateWorkspaceTagRequestSchema>;

export const RenameWorkspaceTagRequestSchema = z.object({
  oldTag: z.string().trim().min(1).max(64),
  newTag: z.string().trim().min(1).max(64),
});
export type RenameWorkspaceTagRequest = z.infer<typeof RenameWorkspaceTagRequestSchema>;

export const DeleteWorkspaceTagRequestSchema = z.object({
  tag: z.string().trim().min(1).max(64),
});
export type DeleteWorkspaceTagRequest = z.infer<typeof DeleteWorkspaceTagRequestSchema>;

export const SavePageBlocksRequestSchema = z.object({
  expectedDocVersion: z.number().int().positive(),
  upserts: z.array(BlockUpsertPayloadSchema),
  deleteIds: z.array(z.string().uuid()),
  forceOverwrite: z.boolean().optional(),
});
export type SavePageBlocksRequest = z.infer<typeof SavePageBlocksRequestSchema>;

export const ObsidianImportRequestSchema = z.object({
  sourceVaultPath: z.string().trim().min(1, 'Obsidian vault folder path is required'),
  workspaceName: z.string().trim().min(1).max(80).optional(),
});
export type ObsidianImportRequest = z.infer<typeof ObsidianImportRequestSchema>;

export const WorkspaceExportRequestSchema = z.object({
  targetPath: z.string().trim().min(1, 'Export destination path is required'),
});
export type WorkspaceExportRequest = z.infer<typeof WorkspaceExportRequestSchema>;

export const ObsidianImportResultSchema = z.object({
  workspaceId: z.string().uuid(),
  workspaceName: z.string(),
  importedPages: z.number().int().nonnegative(),
  importedAttachments: z.number().int().nonnegative(),
  warnings: z.array(z.string()),
});
export type ObsidianImportResult = z.infer<typeof ObsidianImportResultSchema>;

export const WorkspaceExportResultSchema = z.object({
  workspaceId: z.string().uuid(),
  exportPath: z.string(),
  exportedPages: z.number().int().nonnegative(),
  exportedAttachments: z.number().int().nonnegative(),
});
export type WorkspaceExportResult = z.infer<typeof WorkspaceExportResultSchema>;

export const DuplicateStrategySchema = z.enum(['skip', 'replace', 'copy']);
export type DuplicateStrategy = z.infer<typeof DuplicateStrategySchema>;

export const ImportMarkdownFileInputSchema = z.object({
  relativePath: z.string().min(1),
  content: z.string(),
});
export type ImportMarkdownFileInput = z.infer<typeof ImportMarkdownFileInputSchema>;

export const ImportAttachmentFileInputSchema = z.object({
  relativePath: z.string().min(1),
  mimeType: z.string().min(1),
  base64Data: z.string(),
  sizeBytes: z.number().int().nonnegative().optional(),
});
export type ImportAttachmentFileInput = z.infer<typeof ImportAttachmentFileInputSchema>;

export const ImportPreviewRequestSchema = z.object({
  markdownFiles: z.array(ImportMarkdownFileInputSchema),
  attachmentPaths: z.array(z.string()).default([]),
  hasObsidianConfig: z.boolean().default(false),
});
export type ImportPreviewRequest = z.infer<typeof ImportPreviewRequestSchema>;

export const ImportConflictItemSchema = z.object({
  relativePath: z.string(),
  targetPageTitle: z.string(),
  existingPageId: z.string().uuid(),
  existingTitle: z.string(),
  existingFilePath: z.string(),
});
export type ImportConflictItem = z.infer<typeof ImportConflictItemSchema>;

export const ImportPreviewResultSchema = z.object({
  isObsidianVault: z.boolean(),
  markdownCount: z.number().int().nonnegative(),
  attachmentCount: z.number().int().nonnegative(),
  folderTree: z.array(z.string()),
  duplicates: z.array(ImportConflictItemSchema),
  missingAttachments: z.array(
    z.object({
      notePath: z.string(),
      reference: z.string(),
    }),
  ),
  detectedLinks: z.array(
    z.object({
      sourcePath: z.string(),
      targetRef: z.string(),
      resolved: z.boolean(),
    }),
  ),
});
export type ImportPreviewResult = z.infer<typeof ImportPreviewResultSchema>;

export const ImportExecuteRequestSchema = z.object({
  markdownFiles: z.array(ImportMarkdownFileInputSchema),
  attachments: z.array(ImportAttachmentFileInputSchema).default([]),
  duplicateStrategy: DuplicateStrategySchema.default('skip'),
  hasObsidianConfig: z.boolean().default(false),
});
export type ImportExecuteRequest = z.infer<typeof ImportExecuteRequestSchema>;

export const ImportExecuteResultSchema = z.object({
  workspaceId: z.string().uuid(),
  workspaceName: z.string(),
  createdCount: z.number().int().nonnegative(),
  replacedCount: z.number().int().nonnegative(),
  copiedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  importedAttachments: z.number().int().nonnegative(),
  resolvedLinks: z.number().int().nonnegative(),
  missingAttachments: z.array(
    z.object({
      notePath: z.string(),
      reference: z.string(),
    }),
  ),
  failures: z.array(
    z.object({
      relativePath: z.string(),
      reason: z.string(),
    }),
  ),
  warnings: z.array(z.string()),
});
export type ImportExecuteResult = z.infer<typeof ImportExecuteResultSchema>;

export const SearchMatchSourceSchema = z.enum([
  'title',
  'filename',
  'folder',
  'workspace',
  'tags',
  'content',
]);
export type SearchMatchSource = z.infer<typeof SearchMatchSourceSchema>;

export const SearchResultPageSchema = z.object({
  pageId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  workspaceName: z.string().optional(),
  title: z.string(),
  filePath: z.string().optional(),
  icon: z.string().nullable().optional(),
  snippet: z.string(),
  visibility: PageVisibilitySchema,
  updatedAt: z.string().datetime(),
  tags: z.array(z.string()).optional(),
  matchedIn: z.array(SearchMatchSourceSchema).optional(),
});
export type SearchResultPage = z.infer<typeof SearchResultPageSchema>;

export const SearchIndexRebuildResultSchema = z.object({
  indexedPages: z.number().int().nonnegative(),
  workspaceCount: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
});
export type SearchIndexRebuildResult = z.infer<typeof SearchIndexRebuildResultSchema>;

export const TaskPrioritySchema = z.enum(['low', 'medium', 'high']);
export type TaskPriority = z.infer<typeof TaskPrioritySchema>;

export const TaskSourceSchema = z.enum(['standalone', 'markdown']);
export type TaskSource = z.infer<typeof TaskSourceSchema>;

export const WorkspaceTaskSchema = z.object({
  id: z.string().min(1),
  workspaceId: z.string().uuid(),
  source: TaskSourceSchema,
  title: z.string().min(1),
  description: z.string(),
  completed: z.boolean(),
  priority: TaskPrioritySchema,
  dueDate: z.string().nullable(),
  pageId: z.string().uuid().nullable(),
  pageTitle: z.string().nullable(),
  blockId: z.string().uuid().nullable(),
  itemPath: z.array(z.number().int().nonnegative()).nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type WorkspaceTask = z.infer<typeof WorkspaceTaskSchema>;

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be in YYYY-MM-DD format')
  .refine((val) => {
    const [y, m, d] = val.split('-').map(Number);
    if (!y || !m || !d) return false;
    const candidate = new Date(Date.UTC(y, m - 1, d));
    return (
      candidate.getUTCFullYear() === y &&
      candidate.getUTCMonth() === m - 1 &&
      candidate.getUTCDate() === d
    );
  }, 'Invalid calendar date');

export const CreateWorkspaceTaskInputSchema = z.object({
  title: z.string().trim().min(1).max(300),
  description: z.string().max(4000).optional(),
  completed: z.boolean().optional(),
  priority: TaskPrioritySchema.optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  pageId: z.string().uuid().nullable().optional(),
});
export type CreateWorkspaceTaskInput = z.infer<typeof CreateWorkspaceTaskInputSchema>;

export const UpdateWorkspaceTaskInputSchema = z.object({
  title: z.string().trim().min(1).max(300).optional(),
  description: z.string().max(4000).optional(),
  completed: z.boolean().optional(),
  priority: TaskPrioritySchema.optional(),
  dueDate: IsoDateSchema.nullable().optional(),
  pageId: z.string().uuid().nullable().optional(),
});
export type UpdateWorkspaceTaskInput = z.infer<typeof UpdateWorkspaceTaskInputSchema>;

export const UploadAttachmentMetadataSchema = z.object({
  pageId: z.string().uuid(),
  blockId: z.string().uuid(),
  fileName: z.string().min(1),
  mimeType: z.string().min(1),
  mediaKind: MediaKindSchema,
  base64Data: z.string().min(1),
});
export type UploadAttachmentMetadata = z.infer<typeof UploadAttachmentMetadataSchema>;

export const RecentPageEntrySchema = z.object({
  pageId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  workspaceName: z.string(),
  title: z.string(),
  icon: z.string().nullable(),
  kind: PageKindSchema,
  visibility: PageVisibilitySchema,
  isFavorite: z.boolean(),
  filePath: z.string(),
  lastOpenedAt: z.string().datetime(),
  lastEditedAt: z.string().datetime(),
  tags: z.array(z.string()).optional(),
});
export type RecentPageEntry = z.infer<typeof RecentPageEntrySchema>;
