import { z } from 'zod';

export const WorkspaceRoleSchema = z.enum(['owner', 'admin', 'member', 'guest']);
export type WorkspaceRole = z.infer<typeof WorkspaceRoleSchema>;

export const InvitationRoleSchema = z.enum(['admin', 'member', 'guest']);
export type InvitationRole = z.infer<typeof InvitationRoleSchema>;

export const InvitationStatusSchema = z.enum([
  'pending',
  'accepted',
  'revoked',
  'expired',
]);
export type InvitationStatus = z.infer<typeof InvitationStatusSchema>;

export const PageVisibilitySchema = z.enum(['private', 'workspace', 'shared']);
export type PageVisibility = z.infer<typeof PageVisibilitySchema>;

export const PageKindSchema = z.enum(['document', 'database', 'database_row']);
export type PageKind = z.infer<typeof PageKindSchema>;

export const ThemePreferenceSchema = z.enum(['light', 'dark', 'system']);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

export const UsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9_-]{2,29}$/, {
    message:
      'Username must be 3–30 chars (lowercase letters, numbers, _ or -), starting with a letter or number.',
  });

export const WorkspaceSummarySchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(80),
  description: z.string().max(500).default(''),
  slug: z.string().min(1).max(80),
  icon: z.string().nullable(),
  role: WorkspaceRoleSchema,
  memberCount: z.number().int().nonnegative(),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type WorkspaceSummary = z.infer<typeof WorkspaceSummarySchema>;

export const CreateWorkspaceInputSchema = z.object({
  name: z.string().trim().min(1, 'Workspace name is required').max(80),
  description: z.string().trim().max(500).default(''),
  icon: z.string().trim().max(16).nullable().optional(),
});
export type CreateWorkspaceInput = z.infer<typeof CreateWorkspaceInputSchema>;

export const UpdateWorkspaceInputSchema = z.object({
  name: z.string().trim().min(1, 'Workspace name is required').max(80),
  description: z.string().trim().max(500).default(''),
  icon: z.string().trim().max(16).nullable().optional(),
});
export type UpdateWorkspaceInput = z.infer<typeof UpdateWorkspaceInputSchema>;

export const UserProfileSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string().min(1).max(120),
  username: z.string().nullable(),
  avatarUrl: z.string().url().nullable(),
  bio: z.string().max(300).default(''),
  createdAt: z.string().datetime().optional(),
  updatedAt: z.string().datetime().optional(),
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const UpdateProfileInputSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(120),
  username: z.union([UsernameSchema, z.literal(''), z.null()]).optional(),
  bio: z.string().trim().max(300).default(''),
  avatarUrl: z.union([z.string().url(), z.literal(''), z.null()]).optional(),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;

export const WorkspaceMemberSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
  role: WorkspaceRoleSchema,
  joinedAt: z.string().datetime(),
  fullName: z.string(),
  username: z.string().nullable(),
  email: z.string().email(),
  avatarUrl: z.string().url().nullable(),
});
export type WorkspaceMember = z.infer<typeof WorkspaceMemberSchema>;

export const WorkspaceInvitationSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  email: z.string().email(),
  role: InvitationRoleSchema,
  status: InvitationStatusSchema,
  invitedBy: z.string().uuid(),
  invitedByName: z.string(),
  expiresAt: z.string().datetime(),
  createdAt: z.string().datetime(),
});
export type WorkspaceInvitation = z.infer<typeof WorkspaceInvitationSchema>;

export const CreateInvitationInputSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  role: InvitationRoleSchema,
  expiresInDays: z.number().int().min(1).max(30).default(7),
});
export type CreateInvitationInput = z.infer<typeof CreateInvitationInputSchema>;

export const AcceptInvitationInputSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invitation token'),
});
export type AcceptInvitationInput = z.infer<typeof AcceptInvitationInputSchema>;

export const PageNodeSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  parentId: z.string().uuid().nullable(),
  title: z.string().min(1),
  icon: z.string().nullable(),
  kind: PageKindSchema,
  visibility: PageVisibilitySchema,
  isFavorite: z.boolean(),
  isDeleted: z.boolean(),
  orderKey: z.string().min(1),
  updatedAt: z.string().datetime(),
  lastEditedBy: z.string().uuid().nullable(),
  lastEditedByName: z.string(),
  tags: z.array(z.string()).optional(),
});
export type PageNode = z.infer<typeof PageNodeSchema>;

export const NotificationTypeSchema = z.enum([
  'mention',
  'comment_reply',
  'task_assigned',
  'page_shared',
  'reminder',
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationItemSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  recipientId: z.string().uuid(),
  actorId: z.string().uuid().nullable(),
  actorName: z.string(),
  type: NotificationTypeSchema,
  resourceType: z.enum(['page', 'comment', 'database_row']),
  resourceId: z.string().uuid(),
  title: z.string(),
  description: z.string(),
  isRead: z.boolean(),
  createdAt: z.string().datetime(),
});
export type NotificationItem = z.infer<typeof NotificationItemSchema>;

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta?: {
    cursor?: string;
    total?: number;
  };
}

export interface ApiErrorEnvelope {
  error: {
    code:
      | 'UNAUTHORIZED'
      | 'FORBIDDEN'
      | 'NOT_FOUND'
      | 'VALIDATION_ERROR'
      | 'CONFLICT'
      | 'RATE_LIMITED'
      | 'QUOTA_EXCEEDED'
      | 'INTERNAL_ERROR';
    message: string;
    details?: unknown;
    requestId: string;
  };
}
