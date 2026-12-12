import type { InvitationRole, WorkspaceRole } from '../schemas/workspace.schema.js';

/**
 * Authoritative RBAC capability helpers shared by frontend UX and backend verification.
 * Note: Frontend checks are purely advisory UX; PostgreSQL RLS & API middleware enforce
 * permissions independently from database records.
 */

export function canManageWorkspaceSettings(role: WorkspaceRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canDeleteWorkspace(role: WorkspaceRole): boolean {
  return role === 'owner';
}

export function canTransferOwnership(role: WorkspaceRole): boolean {
  return role === 'owner';
}

export function canInviteMembers(role: WorkspaceRole): boolean {
  return role === 'owner' || role === 'admin';
}

export function canInviteWithRole(
  actorRole: WorkspaceRole,
  targetRole: InvitationRole,
): boolean {
  if (actorRole === 'owner') return true;
  if (actorRole === 'admin') {
    return targetRole === 'member' || targetRole === 'guest';
  }
  return false;
}

export function canChangeMemberRole(
  actorRole: WorkspaceRole,
  targetCurrentRole: WorkspaceRole,
  targetNewRole: InvitationRole,
  isSelf: boolean,
): boolean {
  if (isSelf) return false;
  if (targetCurrentRole === 'owner') return false;
  if (actorRole === 'owner') return true;
  if (actorRole === 'admin') {
    const targetIsLower =
      targetCurrentRole === 'member' || targetCurrentRole === 'guest';
    const nextIsLower = targetNewRole === 'member' || targetNewRole === 'guest';
    return targetIsLower && nextIsLower;
  }
  return false;
}

export function canRemoveMember(
  actorRole: WorkspaceRole,
  targetRole: WorkspaceRole,
  isSelf: boolean,
): boolean {
  if (targetRole === 'owner') return false;
  if (isSelf) return true;
  if (actorRole === 'owner') return true;
  if (actorRole === 'admin') {
    return targetRole === 'member' || targetRole === 'guest';
  }
  return false;
}

export function canCreateWorkspacePages(role: WorkspaceRole): boolean {
  return role === 'owner' || role === 'admin' || role === 'member';
}
