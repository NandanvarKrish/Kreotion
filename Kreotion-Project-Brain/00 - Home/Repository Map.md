---
title: Repository Map
type: engineering
status: verified
tags:
  - kreotion
  - repository
  - structure
related:
  - "[[Kreotion Home]]"
  - "[[Master Index]]"
  - "[[Codebase Map]]"
---

# Repository Map

Verified file-system topology of the Kreotion monorepo (excluding `node_modules/`, `dist/`, `.git/`).

```text
Kreotion/
├── .env.example                        # Root environment template (API_PORT, CORS_ORIGIN, KREOTION_VAULT_PATH, VITE_API_URL)
├── .gitignore
├── LICENSE                             # MIT License
├── README.md                           # Public repository documentation
├── eslint.config.mjs                   # Root ESLint flat config (strictTypeChecked, react-hooks, react-refresh)
├── package.json                        # Root workspaces: apps/*, packages/*
├── package-lock.json
├── tsconfig.base.json                  # ES2022 strict TypeScript compiler defaults
├── scripts/
│   ├── dev.mjs                         # Spawns `npm run dev:api` (:4000) and `npm run dev:web` (:3000)
│   └── start.mjs                       # Runs built API (:4000) + static web server (:3000)
├── docs/                               # Synchronized engineering architecture, specs, roadmap & changelog
│   ├── AI_ARCHITECTURE.md
│   ├── ARCHITECTURE.md
│   ├── CHANGELOG.md
│   ├── DATABASE_SCHEMA.md
│   ├── DEVELOPMENT_GUIDE.md
│   ├── EDITOR_ARCHITECTURE.md
│   ├── PRODUCT_REQUIREMENTS.md
│   ├── ROADMAP.md
│   └── SECURITY.md
├── packages/
│   └── shared/                         # @kreotion/shared
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts
│           ├── index.test.ts
│           ├── editor.test.ts
│           ├── markdown.test.ts
│           ├── editor/block-diff.ts
│           ├── markdown/markdown-codec.ts
│           ├── markdown/yaml-frontmatter.ts
│           ├── rbac/workspace-permissions.ts
│           ├── schemas/editor.schema.ts
│           ├── schemas/vault.schema.ts
│           ├── schemas/workspace.schema.ts
│           └── utils/fractional-index.ts
├── apps/
│   ├── api/                            # @kreotion/api (Node.js local vault HTTP server)
│   │   ├── .env.example
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── config/env.ts
│   │       ├── http/response.ts
│   │       ├── lib/                    # Empty directory (historical remnant)
│   │       ├── middleware/             # Empty directory (historical remnant)
│   │       ├── server.ts
│   │       ├── server.test.ts
│   │       └── vault/
│   │           ├── vault-fs.ts
│   │           ├── vault-import.ts
│   │           ├── vault-import.test.ts
│   │           ├── vault-service.ts
│   │           ├── vault-service.test.ts
│   │           └── vault-sqlite.ts
│   └── web/                            # @kreotion/web (Vite + React SPA)
│       ├── .env.example
│       ├── index.html                  # Pre-paint theme bootstrap script + Inter/JetBrains Mono fonts
│       ├── package.json
│       ├── postcss.config.js
│       ├── tailwind.config.ts
│       ├── tsconfig.json
│       ├── vite.config.ts              # Vite + /api & /health proxies to 127.0.0.1:4000 + Vitest jsdom
│       └── src/
│           ├── App.tsx
│           ├── main.tsx
│           ├── index.css               # Tailwind layers, KaTeX & Kreotion prose styles
│           ├── vite-env.d.ts
│           ├── components/common/      # EmptyState, ErrorBoundary, KreotionLogo
│           ├── components/ui/          # 14 shadcn/ui-pattern Radix primitives
│           ├── features/collaboration/ # Stubbed useNotifications hook
│           ├── features/editor/        # BlockEditor, 10 extensions, 9 node views, hooks, services
│           ├── features/navigation/    # useWorkspacePages, pages.service.ts
│           ├── features/shell/         # AppShell, Sidebar, TopBar, Search, Settings, Home, Inbox, PageView
│           ├── features/workspace/     # useWorkspaces, ImportMarkdownDialog, VaultSettings, WorkspaceSettings
│           ├── lib/                    # api-client.ts, utils.ts
│           ├── stores/                 # shell.store.ts, theme.store.ts
│           ├── styles/tokens.css       # Semantic light & dark HSL CSS variables
│           └── test/setup.ts           # Vitest jest-dom & matchMedia setup
├── Kreotion Project Brain/             # Empty Obsidian vault folder (.obsidian/ configs only)
└── Kreotion-Project-Brain/             # Target Project Brain documentation vault (this knowledge base)
```

---

## Notable Anomalies

- `apps/api/dist/` (build artifact directory, gitignored) still holds compiled JS leftovers from pre-local-vault Supabase modules (`dist/lib/supabase.js`, `dist/middleware/auth.js`, `dist/middleware/rbac.js`, `dist/modules/workspaces/invitations.handler.js`). See [[Technical Debt]].
- `apps/api/src/lib/` and `apps/api/src/middleware/` are empty directories remaining from that cleanup.

## Source Code References

- `apps/api/src/server.ts`, `apps/api/src/vault/` — Complete active backend implementation.
- `apps/web/src/features/` — Vertical feature modules (`shell`, `workspace`, `navigation`, `editor`, `collaboration`).
- `packages/shared/src/` — Shared domain logic and schemas.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#00 - Home|00 - Home]]
- **Related Documents:** [[Codebase Map]]
