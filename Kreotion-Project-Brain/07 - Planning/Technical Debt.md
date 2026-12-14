---
title: Technical Debt
type: planning
status: verified
tags:
  - kreotion
  - technical-debt
related:
  - "[[Known Issues]]"
  - "[[Dependencies]]"
  - "[[Project Brain Audit Report]]"
---

# Technical Debt

Verified code, dependency, artifact, and documentation debt discovered in the repository.

---

1. **Outdated `/docs/` Specifications (`docs/ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `AI_ARCHITECTURE.md`, `SECURITY.md`, `DEVELOPMENT_GUIDE.md`, `PRODUCT_REQUIREMENTS.md`):**
   - Multiple docs still describe removed Supabase / PostgreSQL / `pgvector` / Vercel architecture or `BackendNotConfiguredError`, creating contradictions with `apps/api/src/vault/`.
2. **Stale `apps/api/dist/` Build Leftovers & Empty Source Directories:**
   - `apps/api/src/lib/` and `apps/api/src/middleware/` are empty directories, while `apps/api/dist/` still contains leftover compiled JS files (`dist/lib/supabase.js`, `dist/middleware/auth.js`, `dist/middleware/rbac.js`, `dist/modules/workspaces/invitations.handler.js`) from prior phases. Clean `rm -rf apps/api/dist && npm run build` has not been run yet.
3. **Unused `@dnd-kit/*` Packages & Dead RBAC/Profile Schemas:**
   - `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` are declared in `apps/web/package.json` with zero imports in `src/`.
   - `packages/shared/src/rbac/workspace-permissions.ts` (`canInviteMembers`, etc.) and `UserProfile`/`WorkspaceInvitation` schemas remain untested/unused in live UI/API execution.
4. **Duplicated Small Helpers Between `vault-service.ts` and `vault-import.ts`:**
   - `toPosixPath`, `extractCustomFrontmatter`, `inferMediaKind*`, and `inferMime*` exist independently in both `vault-service.ts` and `vault-import.ts`.
5. **Monolithic Frontend Bundle (`apps/web`):**
   - `vite build` warns about `~1.64 MB` JS chunk size (`~496 kB` gzip) due to bundling Tiptap, Lowlight (`common`), and KaTeX synchronously in one chunk (`[[Performance Considerations]]`).
6. **`README.md` Minimal & Empty Placeholder Vault (`Kreotion Project Brain/`):**
   - Root `README.md` contains only `# Kreotion`; `Kreotion Project Brain/` contains only `.obsidian/` config files and empty folders.

## Source Code References

- `apps/api/src/lib/`, `apps/api/src/middleware/`, `apps/api/dist/` — Orphaned dirs & stale JS artifacts.
- `apps/web/package.json` — Unused `@dnd-kit/*` dependencies.
- `apps/api/src/vault/vault-service.ts` & `vault-import.ts` — Duplicate helper utilities.
- `docs/*.md` — Out-of-date architectural specifications.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#07 - Planning|07 - Planning]]
- **Related Documents:** [[Known Issues]] · [[Dependencies]] · [[Project Brain Audit Report]]
