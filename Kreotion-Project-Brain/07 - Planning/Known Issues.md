---
title: Known Issues
type: planning
status: verified
tags:
  - kreotion
  - issues
  - bugs
related:
  - "[[Technical Debt]]"
  - "[[Missing Features]]"
  - "[[Routing Architecture]]"
  - "[[Notifications Inbox]]"
---

# Known Issues

Verified defects, UX edge cases, and functional gaps observed directly in code inspection.

---

1. **URL & Browser History Not Reflected (`apps/web/src/stores/shell.store.ts`):**
   - `activeRoute` lives solely in unpersisted Zustand memory (`partialize` keeps only `sidebarCollapsed`). Browser reload always returns to `HomeDashboard`, and browser Back/Forward navigation does not change pages (`[[Routing Architecture]]`).
2. **Import Cannot Be Launched Before Creating First Workspace (`apps/web/src/features/shell/components/AppShell.tsx`):**
   - When `activeWorkspace === null`, `AppShell` renders `WorkspaceEmptyOnboarding` instead of mounting `ImportMarkdownDialog`, preventing direct Obsidian vault import on a brand-new empty vault until a dummy workspace is created first (workaround: use `/api/vault/obsidian/import` or create initial workspace first).
3. **`InboxView` Backed by Empty Stub (`apps/web/src/features/collaboration/hooks/useNotifications.ts`):**
   - Clicking `Inbox` displays an operational view/filter UI that is permanently empty because `useNotifications` returns `[]` with no-op actions (`[[Notifications Inbox]]`).
4. **Orphan Attachment Files When Deleting an Individual Media Block Inline (`apps/web/src/features/editor/views/MediaBlockView.tsx` & `vault-service.ts`):**
   - Permanent page deletion (`deletePage`) and reconciliation clean up `Attachments/<pageId>` automatically, whereas deleting a single `mediaBlock` inside ProseMirror removes the block from SQLite `blocks` & Markdown without invoking `DELETE /api/attachments/:id`.
5. **Host Settings Override Precedence (`apps/api/src/server.ts`):**
   - `KREOTION_VAULT_PATH` env var is overridden automatically if `~/.kreotion/app-settings.json` already exists on disk (`VaultManager.getService`), which can surprise developers expecting `KREOTION_VAULT_PATH` to take precedence during local dev/manual testing (`[[Development Workflow]]`).
6. **`importObsidianVault` (Settings Tab) vs. `vault-import.ts` Feature Parity Gap:**
   - The older server-path `importObsidianVault` (`VaultSettingsPanel`) does 1-pass import without `page_links` wikilink-to-UUID resolution or duplicate conflict choice, unlike the newer two-pass `ImportMarkdownDialog` (`vault-import.ts`).
7. **Server-Side Block Link Sanitation & CORS Env Template (`apps/api/`):**
   - `BookmarkBlockView` / `EmbedBlockView` / `HyperlinkDialog` enforce `isSafeLinkUrl` and non-same-origin `http(s)` checks client-side; `apps/api/.env.example` still lists `CORS_ORIGIN=http://localhost:5173` while Vite dev runs on `http://localhost:3000` (handled smoothly in `env.ts` when unset).

## Source Code References

- `apps/web/src/stores/shell.store.ts` — Route persistence scope.
- `apps/web/src/features/collaboration/hooks/useNotifications.ts` — Stubbed notifications.
- `apps/api/src/server.ts` — `VaultManager` precedence (`~/.kreotion/app-settings.json` vs `KREOTION_VAULT_PATH`).
- `apps/api/src/vault/vault-service.ts` & `apps/api/src/vault/vault-import.ts`.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#07 - Planning|07 - Planning]]
- **Related Documents:** [[Technical Debt]] · [[Missing Features]] · [[Routing Architecture]] · [[Notifications Inbox]]
