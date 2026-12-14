---
title: System Architecture
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - system
related:
  - "[[Kreotion Home]]"
  - "[[Frontend Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Data Architecture]]"
  - "[[API Integrations]]"
---

# System Architecture

> **Status:** VERIFIED against runtime source (`apps/api`, `apps/web`, `packages/shared`). Note that `docs/ARCHITECTURE.md` (dated `2026-12-05`) is outdated and still describes PostgreSQL/pgvector/Vercel.

---

## Verified Runtime Topology

KREOTION runs as a two-process local-first client/server workspace sharing contracts via `@kreotion/shared`:

```text
Browser (React 19 + Vite SPA on :5173)
  │  HTTP JSON & Binary (/api/*, /health proxied by Vite -> 127.0.0.1:4000)
  ▼
Node.js Vault Server (apps/api/src/server.ts on :4000)
  │  Serialized VaultManager write lock
  ▼
KreotionVaultService (apps/api/src/vault/vault-service.ts + vault-import.ts)
  ├── Local Filesystem (.kreotion/, Workspaces/<ws>/Pages/*.md, Attachments/)
  └── SQLite Index (node:sqlite DatabaseSync at .kreotion/index.db with WAL + FTS5)
```

---

## Architectural Boundaries

1. **`packages/shared` (`@kreotion/shared`):**
   - Pure TypeScript domain contracts (Zod schemas), RBAC helper functions, fractional indexing (`generateOrderKeyBetween`), ProseMirror block diffing (`computeBlockDiff`), YAML frontmatter serializer/parser (`parseYamlFrontmatter`), and Markdown/ProseMirror codec (`markdown-codec.ts`). Zero Node/DOM side effects.
2. **`apps/api` (`@kreotion/api`):**
   - Node.js `http.createServer` exposing REST endpoints with CORS headers, Zod/Error mapping, binary attachment streaming, and serialized mutation concurrency via `VaultManager.withLock`.
   - Owns all disk I/O (`vault-fs.ts`) and SQLite operations (`vault-sqlite.ts`).
3. **`apps/web` (`@kreotion/web`):**
   - React + TanStack Query + Zustand + Tiptap SPA communicating with `apps/api` through `apiRequest` (`src/lib/api-client.ts`) and XHR binary uploads (`media.service.ts`).

---

## Planned vs. Actual Divergence

- No reverse proxy / cloud deployment config (`vercel.json`, Dockerfiles), no PostgreSQL client, no `@google/genai`, and no WebSocket/Realtime channels exist in live source code.

## Source Code References

- `apps/api/src/server.ts` — `VaultManager` singleton, HTTP routing, `withLock` concurrency serializer.
- `apps/api/src/vault/vault-service.ts` — `KreotionVaultService` lifecycle and CRUD engine.
- `apps/web/vite.config.ts` — Dev proxy forwarding `/api` and `/health` to `http://127.0.0.1:4000`.
- `packages/shared/src/index.ts` — Shared contract exports.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[Frontend Architecture]] · [[Local First Architecture]] · [[Data Architecture]] · [[API Integrations]]
