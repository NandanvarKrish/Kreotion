---
title: User Profile Model
type: data
status: not-implemented
tags:
  - kreotion
  - data-model
  - profile
  - auth
related:
  - "[[Workspace Data Model]]"
  - "[[Security Architecture]]"
  - "[[Missing Features]]"
---

# User Profile Model

> **Status:** NOT IMPLEMENTED in backend persistence (Schema-only artifact preserved in `@kreotion/shared`).

---

## Actual Codebase Reality

- **Shared Schemas (`packages/shared/src/schemas/workspace.schema.ts`):**
  - `UserProfileSchema` (`id`, `email`, `fullName`, `username`, `avatarUrl`, `bio`, `createdAt`, `updatedAt`), `UpdateProfileInputSchema`, `UsernameSchema`, `WorkspaceMemberSchema`, `WorkspaceInvitationSchema`.
- **SQLite / Vault Persistence:** **None.** Zero `profiles`, `users`, `workspace_members`, or `workspace_invitations` tables exist in `.kreotion/index.db`, and `.kreotion/config.json` stores no user identity.
- **Runtime Placeholders:** `KreotionVaultService.listWorkspaces()` returns `role: 'owner', memberCount: 1`; `mapSqlPageToNode` sets `lastEditedBy: null, lastEditedByName: 'Local Vault'`.

---

## Source Code References

- `packages/shared/src/schemas/workspace.schema.ts` — Schema contracts `UserProfileSchema`, `WorkspaceMemberSchema`.
- `apps/api/src/vault/vault-service.ts` — Single-user `Local Vault` attribution in `mapSqlPageToNode` and `listWorkspaces`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Workspace Data Model]] · [[Security Architecture]] · [[Missing Features]]
