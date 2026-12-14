---
title: AI Architecture
type: integration
status: planned
tags:
  - kreotion
  - ai
  - gemini
  - pgvector
related:
  - "[[External Services]]"
  - "[[Missing Features]]"
  - "[[Existing Roadmap]]"
---

# AI Architecture

> **Status:** PLANNED / NOT IMPLEMENTED (Documented in `docs/AI_ARCHITECTURE.md`; zero code or AI SDK dependencies exist in the repository).

---

## Planned Design (From `docs/AI_ARCHITECTURE.md`)
- Intended to use **Google Gemini API** (`@google/genai` SDK on Node.js `apps/api/src/modules/ai`) + **PostgreSQL `pgvector`** (`ai_embeddings` 1536-dim HNSW) + `ai_jobs` outbox queue.
- Planned workflows: inline block transform streaming (SSE), Workspace RAG Q&A with page citations, database property AI autofill, and natural-language schema generation.

## Actual Codebase Reality (VERIFIED)
- `@google/genai` is NOT in any `package.json`.
- `apps/api/src/modules/` does NOT exist in active TypeScript source (only legacy compiled JS remnants in `apps/api/dist/modules/workspaces/`).
- No Gemini API keys, SSE endpoints, vector embeddings, or "Ask AI" editor actions exist in `apps/web` or `apps/api/src/`.

## Source Code References

- `docs/AI_ARCHITECTURE.md` — Planned Phase 13 design specification.
- `apps/api/package.json` & `apps/web/package.json` — Confirm absence of AI SDKs.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#06 - Integrations|06 - Integrations]]
- **Related Documents:** [[External Services]] · [[Missing Features]] · [[Existing Roadmap]]
