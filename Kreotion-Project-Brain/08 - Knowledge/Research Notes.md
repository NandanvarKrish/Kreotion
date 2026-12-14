---
title: Research Notes
type: knowledge
status: verified
tags:
  - kreotion
  - research
  - codebase-audit
related:
  - "[[Project Brain Audit Report]]"
  - "[[Technical Debt]]"
  - "[[Known Issues]]"
---

# Research Notes

Concrete technical observations uncovered during direct static reverse engineering of the repository.

---

## 1. Documentation vs. Runtime Drift in Root `/docs/`
Inspecting `docs/` alongside `apps/` revealed that `docs/CHANGELOG.md` and `docs/ROADMAP.md` were updated through `2026-12-12`, whereas `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/AI_ARCHITECTURE.md`, `docs/PRODUCT_REQUIREMENTS.md`, `docs/DEVELOPMENT_GUIDE.md`, and `docs/SECURITY.md` still document `2026-12-05` PostgreSQL / `pgvector` / `Vercel` / `BackendNotConfiguredError` designs. Future contributors should consult this `Kreotion-Project-Brain/` as the accurate source of truth for actual code.

## 2. Stale Build Artifacts in `apps/api/dist/`
Even though `apps/api/src/lib/` and `apps/api/src/middleware/` are empty directories after authentication/Supabase removal, `apps/api/dist/` still retains untracked compiled files from older phases (`dist/lib/supabase.js`, `dist/middleware/auth.js`, `dist/middleware/rbac.js`, `dist/modules/workspaces/invitations.handler.js`). None of these are imported by `apps/api/src/server.ts`.

## 3. Link-Protocol Hardening Discovery in Tiptap `Link`
Tiptap's `@tiptap/extension-link` strips custom URI schemes unless explicitly allowlisted via `protocols` and `isAllowedUri`. `BlockEditor.tsx` explicitly overrides `isAllowedUri` for `kreotion://` and relative `.md` targets and handles anchor click events directly on `<EditorContent onClick>` rather than relying solely on ProseMirror `handleClick` plugins.

## 4. Unused `@dnd-kit` Dependency Observation
`apps/web/package.json` includes `@dnd-kit/core`, `@dnd-kit/sortable`, and `@dnd-kit/utilities`, yet static search across `apps/web/src` confirms zero imports; `BlockGutterOverlay.tsx` implements HTML5 `draggable` + move up/down actions instead.

## Source Code References

- `docs/` vs `apps/api/src/vault/` — Architectural drift comparison.
- `apps/api/dist/` — Stale JS build artifacts.
- `apps/web/src/features/editor/components/BlockEditor.tsx` — Tiptap `Link.configure` + `onClick` handler.
- `apps/web/package.json` — Unused `@dnd-kit/*` declarations.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#08 - Knowledge|08 - Knowledge]]
- **Related Documents:** [[Project Brain Audit Report]] · [[Technical Debt]] · [[Known Issues]] · [[Lessons Learned]]
