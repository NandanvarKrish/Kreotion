# KREOTION — Changelog

All notable changes to KREOTION will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

### Authentication Removal & Open-Workspace Mode (2026-12-12)
#### Removed
- Removed all login, signup, email verification, password recovery, session verification, `onAuthStateChange` listeners, `getSession()`/`getUser()`/`signInWithPassword()` calls, `AuthGate`, `ProfileSettingsPanel`, `UserProfileMenu`, `AcceptInvitationView`, `MembersSettingsPanel`, `useWorkspaceMembers`, and `apps/api` JWT auth/RBAC middleware.
- Removed auth-gated `/api/auth/me` and workspace invitation endpoints from `apps/api/src/server.ts`.

#### Added & Changed
- Added idempotent migration `supabase/migrations/20261208000004_no_login_workspace_mode.sql` keeping RLS enabled on all tables, adding `workspaces.is_workspace_open` (`false` default so existing/private workspaces remain locked), adding `pages.is_favorite`, making author FK columns nullable, scoping `anon` policies strictly to `is_workspace_open = true` workspaces and `visibility IN ('workspace', 'shared')` pages/blocks/media/Storage, and adding `create_open_workspace` + updated `save_page_blocks` RPCs.
- Configured `apps/web/src/lib/supabase.ts` with `persistSession: false`, `autoRefreshToken: false`, `detectSessionInUrl: false`, and updated `AppShell.tsx`, `Sidebar.tsx`, `HomeDashboard.tsx`, `PageViewShell.tsx`, `SettingsDialog.tsx`, `WorkspaceSettingsPanel.tsx`, and `WorkspaceEmptyOnboarding.tsx` to open directly into the workspace.
- Updated `apps/api` (`server.ts`, `lib/supabase.ts`, `server.test.ts`), `packages/shared` nullable author fields, web tests (`AppShell.test.tsx`, `BlockEditor.test.tsx`, `WorkspaceAndPages.test.tsx`), and `docs/SECURITY.md`.

### Auth & Session Error Handling Fix (2026-12-08)
#### Fixed
- Fixed `formatAuthError` in `apps/web/src/features/auth/services/auth.service.ts` to extract `message`, `msg`, `error_description`, `code`, `details`, `hint`, and HTTP `status` from both `Error` instances and plain Supabase/PostgREST error objects (with dev console logging) instead of falling back to `"Authentication request failed"`.
- Updated `fetchCurrentSession` to distinguish invalid/expired JWT rejections (`401`/`403`/session errors, which clear stale sessions cleanly) from network/server failures (which surface the real error), and updated `fetchUserProfile` to surface `PGRST205`/`42P01` schema errors immediately without redundant fallback calls.
- Separated `sessionError` and `profileError` in `useAuthSession` (`apps/web/src/features/auth/hooks/useAuthSession.ts`), skipped `INITIAL_SESSION` overwriting `fetchCurrentSession()` validation state in `onAuthStateChange`, ensured `profileQuery` executes strictly after valid authentication, and updated `AppShell.tsx` to display `"Unable to load user profile"` vs `"Unable to verify session"` accurately.
- Updated `apps/api/src/config/env.ts` and `apps/api/src/lib/supabase.ts` to accept `SUPABASE_PUBLISHABLE_KEY` as a fallback for `SUPABASE_ANON_KEY`.

### Phase 04 — Advanced Block-Based Editor (2026-12-08)
#### Fixed
- Added idempotent migration `supabase/migrations/20261208000003_profiles_rls_backfill_and_ensure.sql` adding `profiles_insert_own` RLS policy, backfilling missing `public.profiles` rows for existing `auth.users`, adding `ensure_current_user_profile()` RPC, and refreshing the PostgREST schema cache (`NOTIFY pgrst, 'reload schema'`).
- Updated `fetchCurrentSession` and `fetchUserProfile` in `apps/web/src/features/auth/services/auth.service.ts` to handle PKCE `?code=` callbacks, validate active JWTs, and auto-heal missing profiles for existing authenticated users; added a Sign out action to the session verification error view in `AppShell.tsx`.

#### Added
- Added PostgreSQL migration `supabase/migrations/20261208000002_blocks_and_storage.sql` creating `blocks`, `page_media`, `pages.doc_version`, `save_page_blocks` atomic diff/conflict RPC, RLS policies, FTS `search_vector` triggers, and the private `workspace-assets` Storage bucket.
- Added shared base-62 fractional indexing (`fractional-index.ts`), editor Zod contracts (`editor.schema.ts`), and ProseMirror <-> `blocks` incremental diff engine (`block-diff.ts`) in `@kreotion/shared`.
- Built Tiptap + ProseMirror `BlockEditor` with stable UUID `blockId` preservation (`BlockIdentityExtension`), `Cmd/Ctrl+D` duplication, undo/redo, and 17+ block types: Paragraph, Headings 1–3, Bulleted/Numbered/To-do/Toggle lists, Quote, Callout, Divider, Code Block (Lowlight syntax highlighting, language selector, Copy), Media Blocks (Image, Video, Audio, File via Supabase Storage signed URLs + upload progress), Bookmark, Embed, Table (with dynamic controls), KaTeX Equation, Table of Contents, and Breadcrumb.
- Added contextual `EditorBubbleMenu` (Turn Into, Bold, Italic, Underline, Strike, Code, Text Color, Highlight, Alignment, Hyperlinks), searchable categorized `/` `SlashCommandMenu`, `@` Mentions for workspace members and pages, and hover `BlockGutterOverlay` (`+` insert, drag-and-drop block reordering, duplicate, delete, indent/outdent, move up/down, copy anchor link).
- Implemented debounced autosave (`usePageBlocks`) with strict DB-confirmed `Saved` state, exponential-backoff retry, `SaveConflictError` resolution banner, Realtime remote change notices, and interrupted-save local draft recovery.
- Integrated `BlockEditor` into `PageViewShell` and `AppShell` with workspace role edit-permission enforcement.

### Phase 02 — Authentication & Workspace Management (2026-12-08)
#### Added
- Added PostgreSQL migration `supabase/migrations/20261208000001_auth_profiles_workspaces_invitations.sql` extending `profiles` (`username`, `bio`) and `workspaces` (`description`), creating `workspace_invitations` and `audit_logs`, hardening `workspace_members` RBAC policies, configuring `avatars` Storage bucket RLS, and adding atomic RPCs (`create_workspace_with_owner`, `transfer_workspace_ownership`, `create_workspace_invitation`, `accept_workspace_invitation`).
- Expanded `@kreotion/shared` with profile/workspace/invitation Zod contracts and shared RBAC permission helpers (`workspace-permissions.ts`).
- Implemented Node.js API JWT authentication middleware (`requireAuth`), Postgres-backed RBAC middleware (`requireWorkspaceRole`), `GET /api/auth/me`, and secure SHA-256 token-hashed workspace invitation endpoints (`POST/DELETE /api/workspaces/:id/invitations`, `POST /api/invitations/accept`) in `apps/api`.
- Implemented complete Supabase Auth flows (`AuthGate`: sign-in, registration with username, email verification + resend, forgot password, password recovery/reset) and protected route redirection.
- Built `ProfileSettingsPanel` (with avatar upload to Supabase Storage, username, bio), `WorkspaceSettingsPanel` (rename, description, icon, owner-only confirmed delete), `MembersSettingsPanel` (role matrix, invitations, copy invite link, revoke, role updates, ownership transfer, leave/remove), and `AcceptInvitationView` (`/invite?token=...`).
- Added comprehensive unit, API RBAC, and component test suites across `@kreotion/shared`, `@kreotion/api`, and `@kreotion/web`.

### Phase 01 — Design System & Application Shell (2026-12-05)
#### Added
- Initialized npm workspace monorepo (`apps/web`, `apps/api`, `packages/shared`, `supabase/`) with strict TypeScript (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`), ESLint 9, and Vitest.
- Added shared Zod contracts and domain types (`WorkspaceSummarySchema`, `PageNodeSchema`, `UserProfileSchema`, `NotificationItemSchema`, `ThemePreferenceSchema`, API envelopes) in `packages/shared`.
- Added Node.js API server scaffold with Zod environment validation, Supabase user-scoped client helper, and `GET /health` endpoint in `apps/api`.
- Created initial PostgreSQL migration (`supabase/migrations/20261205000001_core_foundation.sql`) establishing `profiles`, `workspaces`, `workspace_members`, `pages`, `page_favorites`, `notifications`, RLS helper functions, hierarchy triggers, atomic `create_workspace_with_owner` RPC, and `supabase_realtime` publication.
- Built real Supabase + TanStack Query + Supabase Realtime data services and hooks (`useAuthSession`, `useWorkspaces`, `useWorkspacePages`, `useNotifications`) with zero mock or hardcoded application data.
- Implemented KREOTION design tokens (`tokens.css`) with Light, Dark, and System theme support and FOUC-free persistence.
- Built reusable shadcn/ui + Radix primitives (`Button`, `Input`, `DropdownMenu`, `Dialog`, `Tooltip`, `Popover`, `NavItem`, `Card`, `Avatar`, `Badge`, `ContextMenu`, `Skeleton`, `Sheet`, `Separator`, `Kbd`) and common components (`EmptyState`, `ErrorBoundary`, `KreotionLogo`).
- Built complete database-driven application shell (`AuthGate`, `WorkspaceEmptyOnboarding`, collapsible `Sidebar`, `SidebarPageTree`, `WorkspaceSwitcher`, `UserProfileMenu`, `TopBar`, `SearchCommandDialog`, `SettingsDialog`, `TrashPopover`, `HomeDashboard`, `InboxView`, `PageViewShell`) with loading, empty, and error states.

### Phase 00 — Architecture and Foundation (2026-12-05)
#### Added
- Established complete system architecture, repository layout, and module boundaries in [ARCHITECTURE.md](./ARCHITECTURE.md).
- Defined product vision, personas, and full functional & non-functional requirements in [PRODUCT_REQUIREMENTS.md](./PRODUCT_REQUIREMENTS.md).
- Created 16-phase implementation roadmap (Phase 00 through Phase 15) with exit criteria in [ROADMAP.md](./ROADMAP.md).
- Designed normalized PostgreSQL + `pgvector` schema (workspaces, pages, blocks, databases, views, cells, relations, permissions, collaboration, AI, audit logs) in [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md).
- Specified Tiptap/ProseMirror + `dnd-kit` hybrid block editor and real-time sync architecture in [EDITOR_ARCHITECTURE.md](./EDITOR_ARCHITECTURE.md).
- Designed Gemini API (`@google/genai`) + `pgvector` RAG, streaming, structured extraction, and quota controls in [AI_ARCHITECTURE.md](./AI_ARCHITECTURE.md).
- Established authentication, two-tier RBAC, PostgreSQL RLS strategy, formula sandboxing, and storage security in [SECURITY.md](./SECURITY.md).
- Defined strict TypeScript coding conventions, state boundaries, testing pyramid, and quality gates in [DEVELOPMENT_GUIDE.md](./DEVELOPMENT_GUIDE.md).
