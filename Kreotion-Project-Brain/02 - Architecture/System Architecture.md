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

> **Status:** VERIFIED against runtime source (`apps/api`, `apps/web`, `packages/shared`).

---

## Verified Runtime Topology

KREOTION runs as a local-first client/server workspace sharing contracts via `@kreotion/shared`:

```text
Browser (React 19 + Vite SPA on 127.0.0.1:3000; static/dev proxy to :4000)
  │  HTTP JSON & Binary (/api/*, /health)
  ▼
Node.js Vault Server (apps/api/src/server.ts on 127.0.0.1:4000)
  │  Serialized VaultManager.withLock(dispatch)
  ▼
KreotionVaultService (apps/api/src/vault/vault-service.ts + vault-import.ts)
  ├── Local Filesystem (.kreotion/, Workspaces/<ws>/Pages/*.md, Databases/*.json, Attachments/)
  └── SQLite Index (node:sqlite DatabaseSync at .kreotion/index.db with WAL + busy_timeout=5000 + 7-col FTS5)
```

---

## Architectural Boundaries

1. **`packages/shared` (`@kreotion/shared`):**
   - Pure TypeScript domain contracts (Zod schemas), RBAC helper functions, fractional indexing (`generateOrderKeyBetween`, `compareOrderKeys`), ProseMirror block diffing (`computeBlockDiff`), YAML frontmatter serializer/parser (`parseYamlFrontmatter`), and Markdown/ProseMirror codec (`markdown-codec.ts`, including `extractMarkdownTasks`). Zero Node/DOM side effects.
2. **`apps/api` (`@kreotion/api`):**
   - Node.js `http.createServer` exposing REST endpoints with CORS headers, Zod/Error mapping, binary attachment streaming, and serialized vault dispatch via `VaultManager.withLock`.
   - Owns all disk I/O (`vault-fs.ts`) and SQLite operations (`vault-sqlite.ts`, `9` tables + `pages_fts`).
3. **`apps/web` (`@kreotion/web`):**
   - React + TanStack Query + Zustand + lazy-loaded Tiptap SPA communicating with `apps/api` through `apiRequest` (`src/lib/api-client.ts`) and XHR binary uploads (`media.service.ts`). `scripts/start.mjs` serves the built static frontend and local API together on `127.0.0.1:3000`.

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
