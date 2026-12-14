---
title: Feature Note Template
type: template
status: verified
tags:
  - kreotion
  - template
related:
  - "[[Master Index]]"
---

# {{Feature Name}}

> **Status:** VERIFIED | PARTIALLY IMPLEMENTED | UI ONLY | PLANNED | NOT IMPLEMENTED  
> **Domain:** {{Feature Domain}}

---

## Purpose & Behavior
Concise summary of what this feature does for the user or system.

## Implementation Traceability (UI -> State -> Service -> Storage)
- **UI Entry Point:** `apps/web/src/...`
- **Components:** `ComponentName`
- **State / Hooks:** `useHookName` / `useStoreName`
- **Frontend Service:** `*.service.ts`
- **API Endpoints:** `METHOD /api/...`
- **Backend / Storage Engine:** `KreotionVaultService` / SQLite / Filesystem
- **Shared Types & Schemas:** `packages/shared/src/...`

## How It Works
Step-by-step data flow and side effects verified against actual code.

## Dependencies & Relationships
- Links to related `[[System Architecture]]`, `[[Data Architecture]]`, and sibling feature notes.

## Limitations & Gaps
Verified constraints, missing pieces, or edge cases.

## Source Code References
- `relative/path/to/file.ts` — Exported symbols and responsibility.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#09 - Templates|09 - Templates]]
- **Related Documents:** [[Architecture Note Template]] · [[Decision Record Template]] · [[Feature Inventory]]
