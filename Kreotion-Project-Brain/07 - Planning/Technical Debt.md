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

1. **Stale `apps/api/dist/` Build Leftovers & Empty Source Directories:**
   - `apps/api/src/lib/` and `apps/api/src/middleware/` are empty directories left over from earlier auth/Supabase removal (`clean` build recommended if stale `.js` files exist in `apps/api/dist/`).
2. **Unused `@dnd-kit/*` Packages & Dead RBAC/Profile Schemas:**
   - `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities` are declared in `apps/web/package.json` with zero imports in `src/`.
   - `packages/shared/src/rbac/workspace-permissions.ts` (`canInviteMembers`, etc.) and `UserProfile`/`WorkspaceInvitation` schemas remain unused in live single-user execution.
3. **Duplicated Small Helpers Between `vault-service.ts` and `vault-import.ts`:**
   - `toPosixPath`, `extractCustomFrontmatter`, `inferMediaKind*`, and `inferMime*` exist independently in both `vault-service.ts` and `vault-import.ts`.
4. **Resolved Previously Flagged Debt (`2026-12-15`):**
   - *Frontend Monolithic Bundle Warning:* **RESOLVED** (`vite.config.ts` manual chunks + `React.lazy` routes reduced main entry chunk from `~1.64 MB` to `265.34 kB`).
   - *`/docs/` & `README.md` Drift:* **RESOLVED** (`README.md`, all `9` `/docs/*.md` files, and `Kreotion-Project-Brain/` synchronized with verified source).
   - *Empty Placeholder `Kreotion Project Brain/` Dir:* **RESOLVED** (removed from workspace root).

## Source Code References

- `apps/api/src/lib/`, `apps/api/src/middleware/`, `apps/api/dist/` — Orphaned dirs & stale JS artifacts.
- `apps/web/package.json` — Unused `@dnd-kit/*` dependencies.
- `apps/api/src/vault/vault-service.ts` & `vault-import.ts` — Duplicate helper utilities.
- `docs/*.md` — Out-of-date architectural specifications.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#07 - Planning|07 - Planning]]
- **Related Documents:** [[Known Issues]] · [[Dependencies]] · [[Project Brain Audit Report]]
