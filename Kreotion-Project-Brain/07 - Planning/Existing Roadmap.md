---
title: Existing Roadmap
type: planning
status: planned
tags:
  - kreotion
  - roadmap
related:
  - "[[Implementation Status]]"
  - "[[Missing Features]]"
  - "[[Future Development Opportunities]]"
---

# Existing Roadmap

Summary of the repository's existing 16-phase roadmap (`docs/ROADMAP.md`), clearly separated from current implementation reality.

---

## Existing Repository Roadmap Summary (`docs/ROADMAP.md`)
- **00–05:** Architecture, Design System & Shell, Workspace Management (Auth removed), Page Hierarchy, Block-Based Editor, Editor Interactions.
- **06–09:** Relational Database Engine, Multi-View Rendering (`Table`, `Board`, `List`, `Calendar`, `Gallery`, `Timeline`), Relations/Rollups/Formulas, Tasks & Sprint Hubs.
- **10–12:** Collaboration & Page ACLs, Hybrid FTS + Trigram Search & Backlinks, Templates + Markdown/CSV/JSON Import & Export.
- **13–15:** Kreotion AI (`@google/genai` + `pgvector`), Security/E2E Optimization, Production Deployment (`Vercel` + Node.js).

## Structural Misalignment Noted
- `docs/ROADMAP.md` was last updated `2026-12-08` and still frames Phases 06–15 around multi-tenant PostgreSQL/Vercel/Supabase concepts, whereas the codebase pivoted on `2026-12-12` to **single-user local-first Markdown + SQLite (`index.db`)** (`[[Architecture Decision Records]]`).

## Source Code References

- `docs/ROADMAP.md` — Full 16-phase plan document.
- `docs/CHANGELOG.md` — Authoritative record of post-Dec-8 architectural changes.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#07 - Planning|07 - Planning]]
- **Related Documents:** [[Implementation Status]] · [[Missing Features]] · [[Future Development Opportunities]]
