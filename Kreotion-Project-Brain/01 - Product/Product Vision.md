---
title: Product Vision
type: product
status: partially-implemented
tags:
  - kreotion
  - product
  - vision
related:
  - "[[Kreotion Home]]"
  - "[[Product Requirements]]"
  - "[[Product Philosophy]]"
  - "[[Local First Architecture]]"
---

# Product Vision

> **Documented vs. Actual:**
> - `/docs/PRODUCT_REQUIREMENTS.md` and `/docs/ARCHITECTURE.md` describe KREOTION as a **multi-tenant, real-time, AI-native collaborative workspace** (Notion alternative with PostgreSQL + pgvector + Gemini API). *(PLANNED / PARTIALLY SUPERSEDED)*
> - The **active codebase** operates as a **single-user, login-free, local-first Markdown + SQLite knowledge workspace** compatible with Obsidian vaults. *(VERIFIED)*

---

## Dual-Layer Product Reality

1. **Implemented Core Vision (VERIFIED):**
   - Provide a calm, Notion-inspired workspace with nested hierarchical pages, a rich Tiptap/ProseMirror block editor, local attachment storage, instant full-text search, dark/light themes, and bidirectional Obsidian/Markdown compatibility backed by human-readable files on disk plus a local SQLite (`FTS5`) index.
   - Open directly into the user's vault without mandatory accounts, login walls, or cloud dependencies.

2. **Long-Term Planned Vision (PLANNED / NOT IMPLEMENTED):**
   - Relational databases (`Table`, `Board`, `Calendar`, `Gallery`, `Timeline` views), formulas, rollups, real-time multi-user collaboration, page ACLs/comments, templates, automation triggers, and Gemini-powered RAG/autofill as outlined in [[Existing Roadmap]].

---

## Source Code References

- `docs/PRODUCT_REQUIREMENTS.md` — Original Phase 00 SaaS vision and personas.
- `apps/api/src/vault/vault-service.ts` — Local-first vault persistence reality (`KreotionVaultService`).
- `apps/web/src/features/shell/components/AppShell.tsx` — Direct workspace shell entry without authentication.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#01 - Product|01 - Product]]
- **Related Documents:** [[Product Requirements]] · [[Product Philosophy]] · [[Local First Architecture]] · [[Project Overview]]
