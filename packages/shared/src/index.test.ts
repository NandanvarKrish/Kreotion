import { describe, expect, it } from 'vitest';
import {
  CreateInvitationInputSchema,
  CreateWorkspaceInputSchema,
  PageNodeSchema,
  ThemePreferenceSchema,
  UpdateProfileInputSchema,
  UserProfileSchema,
  UsernameSchema,
  WorkspaceSummarySchema,
  canChangeMemberRole,
  canCreateWorkspacePages,
  canDeleteWorkspace,
  canInviteMembers,
  canInviteWithRole,
  canManageWorkspaceSettings,
  canRemoveMember,
  canTransferOwnership,
} from './index.js';

describe('@kreotion/shared schemas', () => {
  it('validates ThemePreferenceSchema values', () => {
    expect(ThemePreferenceSchema.parse('light')).toBe('light');
    expect(ThemePreferenceSchema.parse('dark')).toBe('dark');
    expect(ThemePreferenceSchema.parse('system')).toBe('system');
    expect(() => ThemePreferenceSchema.parse('neon')).toThrow();
  });

  it('validates UsernameSchema and UpdateProfileInputSchema', () => {
    expect(UsernameSchema.parse('Alex_Mercer')).toBe('alex_mercer');
    expect(() => UsernameSchema.parse('ab')).toThrow();
    expect(() => UsernameSchema.parse('-badname')).toThrow();
    expect(() => UsernameSchema.parse('has space')).toThrow();

    const profileUpdate = UpdateProfileInputSchema.parse({
      fullName: '  Alex Mercer  ',
      username: 'alex_m',
      bio: 'Principal Systems Architect',
      avatarUrl: 'https://example.com/avatar.png',
    });
    expect(profileUpdate.fullName).toBe('Alex Mercer');
    expect(profileUpdate.username).toBe('alex_m');
  });

  it('validates WorkspaceSummarySchema, UserProfileSchema, and PageNodeSchema', () => {
    const workspaceId = '11111111-1111-4111-8111-111111111111';
    const pageId = '22222222-2222-4222-8222-222222222222';
    const userId = '33333333-3333-4333-8333-333333333333';

    const profile = UserProfileSchema.parse({
      id: userId,
      email: 'alex@example.com',
      fullName: 'Alex Mercer',
      username: 'alex',
      avatarUrl: null,
      bio: 'Architect',
    });
    expect(profile.username).toBe('alex');

    const workspace = WorkspaceSummarySchema.parse({
      id: workspaceId,
      name: 'Kreotion Core',
      description: 'Core engineering docs',
      slug: 'kreotion-core',
      icon: 'K',
      role: 'owner',
      memberCount: 5,
    });
    expect(workspace.slug).toBe('kreotion-core');

    const createWs = CreateWorkspaceInputSchema.parse({
      name: '  Product Hub ',
      description: 'Specs and roadmaps',
    });
    expect(createWs.name).toBe('Product Hub');

    const invite = CreateInvitationInputSchema.parse({
      email: 'teammate@example.com',
      role: 'member',
    });
    expect(invite.expiresInDays).toBe(7);

    const page = PageNodeSchema.parse({
      id: pageId,
      workspaceId,
      parentId: null,
      title: 'Product Architecture',
      icon: 'file-text',
      kind: 'document',
      visibility: 'workspace',
      isFavorite: true,
      isDeleted: false,
      orderKey: 'a0',
      updatedAt: '2026-12-05T12:00:00.000Z',
      lastEditedBy: userId,
      lastEditedByName: 'Alex Mercer',
    });
    expect(page.isFavorite).toBe(true);
  });
});

describe('@kreotion/shared workspace RBAC', () => {
  it('enforces owner-exclusive actions', () => {
    expect(canDeleteWorkspace('owner')).toBe(true);
    expect(canDeleteWorkspace('admin')).toBe(false);
    expect(canDeleteWorkspace('member')).toBe(false);
    expect(canDeleteWorkspace('guest')).toBe(false);

    expect(canTransferOwnership('owner')).toBe(true);
    expect(canTransferOwnership('admin')).toBe(false);
  });

  it('enforces settings & invitation permissions', () => {
    expect(canManageWorkspaceSettings('owner')).toBe(true);
    expect(canManageWorkspaceSettings('admin')).toBe(true);
    expect(canManageWorkspaceSettings('member')).toBe(false);
    expect(canManageWorkspaceSettings('guest')).toBe(false);

    expect(canInviteMembers('owner')).toBe(true);
    expect(canInviteMembers('admin')).toBe(true);
    expect(canInviteMembers('member')).toBe(false);

    expect(canInviteWithRole('owner', 'admin')).toBe(true);
    expect(canInviteWithRole('admin', 'admin')).toBe(false);
    expect(canInviteWithRole('admin', 'member')).toBe(true);
    expect(canInviteWithRole('admin', 'guest')).toBe(true);
    expect(canInviteWithRole('member', 'guest')).toBe(false);
  });

  it('prevents privilege escalation on member role changes & removals', () => {
    expect(canChangeMemberRole('owner', 'member', 'admin', false)).toBe(true);
    expect(canChangeMemberRole('owner', 'owner', 'member', true)).toBe(false);
    expect(canChangeMemberRole('admin', 'admin', 'member', false)).toBe(false);
    expect(canChangeMemberRole('admin', 'member', 'admin', false)).toBe(false);
    expect(canChangeMemberRole('admin', 'member', 'guest', false)).toBe(true);

    expect(canRemoveMember('owner', 'owner', true)).toBe(false);
    expect(canRemoveMember('owner', 'admin', false)).toBe(true);
    expect(canRemoveMember('admin', 'admin', false)).toBe(false);
    expect(canRemoveMember('admin', 'member', false)).toBe(true);
    expect(canRemoveMember('member', 'member', true)).toBe(true);
    expect(canRemoveMember('member', 'guest', false)).toBe(false);

    expect(canCreateWorkspacePages('member')).toBe(true);
    expect(canCreateWorkspacePages('guest')).toBe(false);
  });
});
