---
title: Notifications Inbox
type: feature
status: ui-only
tags:
  - kreotion
  - feature
  - inbox
  - stub
related:
  - "[[Feature Inventory]]"
  - "[[Missing Features]]"
  - "[[Known Issues]]"
---

# Notifications Inbox

> **Status:** UI ONLY (Frontend view exists cleanly; hook & backend are unimplemented stubs returning empty arrays).

---

## Traceability & Actual State

- **UI Components:** `InboxView` (`apps/web/src/features/shell/components/InboxView.tsx`) accessible via `Sidebar` (`Inbox` nav item -> `{ kind: 'inbox' }`), `SearchCommandDialog` quick action, and `CommandPaletteDialog` (`Open inbox`).
- **Hook (`useNotifications`):** `apps/web/src/features/collaboration/hooks/useNotifications.ts` ignores `_workspaceId`, returns hardcoded `items: []`, `unreadCount: 0`, `isLoading: false`, `error: null`, and no-op `refetch`, `markRead`, `markAllRead` promises.
- **Backend Storage:** **None.** Zero `notifications` table exists in `vault-sqlite.ts`, and zero `/notifications` routes exist in `apps/api/src/server.ts`.
- **Schema Artifact:** `NotificationTypeSchema` and `NotificationItemSchema` exist in `packages/shared/src/schemas/workspace.schema.ts`.

## Behavior Observed Today
Opening `Inbox` renders an honest empty state (`"You're all caught up"` / `"No notifications yet."`) with working client-side `All` / `Unread (0)` filter toggle.

## Source Code References

- `apps/web/src/features/shell/components/InboxView.tsx` — Inbox UI component.
- `apps/web/src/features/collaboration/hooks/useNotifications.ts` — Empty no-op stub hook.
- `packages/shared/src/schemas/workspace.schema.ts` — `NotificationItem` contract.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Feature Inventory]] · [[Missing Features]] · [[Known Issues]]
