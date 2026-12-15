# Kreotion

A local-first, Obsidian-compatible productivity workspace and block-based knowledge management platform inspired by Notion.

Kreotion stores your notes as plain Markdown (`.md`) files with YAML frontmatter inside a local vault folder, indexes everything with Node.js built-in SQLite (`FTS5`) for instant cross-workspace search, and pairs a rich Tiptap block editor with built-in task management, tagging, and focus timers — running 100% locally without login gates or cloud lock-in.

---

## Implemented Features

- **Local-First Workspace & Vault Engine:** Automatically initializes and reconciles a local filesystem vault (`~/KreotionVault` by default, switchable at runtime), persisted via Markdown + YAML frontmatter, JSON metadata/task stores, binary attachments, and a `node:sqlite` (`WAL` + `FTS5`) operational index.
- **Workspaces & Nested Page Hierarchy:** Create, rename, switch, and delete workspaces; organize arbitrarily nested pages in expandable Workspace and Shared sidebar sections with ancestor breadcrumbs, page duplication, favorite pinning, and recoverable Trash.
- **Rich Tiptap Block Editor:** Lazy-loaded ProseMirror editor supporting 17 block types (Paragraph, H1–H3, Bulleted/Numbered/Checklist/Toggle lists, Quote, Obsidian-compatible Callouts, Syntax-highlighted Code Blocks with Lowlight & copy button, KaTeX Math Equations, Media blocks, Bookmarks, Embeds, Tables with row/column controls, Table of Contents, and Breadcrumbs), plus 24 `/` slash commands, `@` mentions, contextual bubble formatting, external hyperlinks (`⌘⇧K` dialog & floating popover with safe URL validation), hover gutter reordering/conversion, debounced autosave, `409` conflict resolution, and `localStorage` draft recovery.
- **Complete Tags System:** Manage tags in YAML frontmatter (`tags`) synced with SQLite `page_tags` and workspace catalog metadata; assign tags per page, rename or delete globally across `.md` files, and filter pages by single or multiple tags in the sidebar and Home dashboard.
- **Persistent Recent Pages:** Tracks page visits in SQLite and `.kreotion/metadata/recent-activity.json` across restarts, displayed in the Sidebar and Home dashboard with individual removal and confirmed clear history.
- **Full-Content Global Search (`Cmd/Ctrl + Shift + F`):** 7-column SQLite `FTS5` search (`title`, `file_path`, `workspace_name`, `tags_text`, `body_text`) with cross-workspace or single-workspace scope, highlighted match snippets, `LIKE` fallback, and one-click index rebuild.
- **Keyboard Command Palette (`Cmd/Ctrl + K`):** Central command registry executing workspace, page, context-gated editor, and productivity actions cleanly via keyboard navigation.
- **Task Manager (`TasksView`):** `All`, `Today`, `Upcoming`, and `Completed` views with priority (`Low`, `Medium`, `High`), due dates, descriptions, standalone tasks (`Databases/tasks.json`), live bidirectional sync with inline Markdown `- [ ]` / `- [x]` checklists, and a live Home dashboard `Tasks overview`.
- **Focus & Pomodoro Timers:** Shared timestamp-based timer engine supporting custom countdown presets, Stopwatch mode, customizable Pomodoro work/short-break/long-break cycles, page-reload recovery, and browser/audio/in-app completion alerts.
- **Markdown & Obsidian Vault Import / Export:** Import individual `.md` files, multi-file batches, folders (`webkitdirectory`), or full Obsidian vaults (`[[Wikilinks]]`, `[[Page|Alias]]`, `![[Embeds]]`, YAML frontmatter, `#tags`, and local attachments) with preview, missing-asset detection, and safe `skip`/`copy`/`replace` duplicate handling; export active workspace Markdown pages and attachments to any target directory.
- **Light, Dark & System Themes:** Pre-paint flash-free theme resolution backed by CSS HSL design tokens and persisted preferences.

---

## Technology Stack

- **Frontend (`@kreotion/web`):** React 19, TypeScript 5.8, Vite, Tailwind CSS 3, Radix UI primitives, Lucide React, Zustand 5, TanStack Query 5, Zod 3.
- **Editor:** Tiptap 3 (`@tiptap/react`, `@tiptap/pm`, `@tiptap/suggestion`), `lowlight`, `katex`.
- **Backend (`@kreotion/api`):** Node.js built-in HTTP server (`node:http`), `node:sqlite` (`DatabaseSync` + `FTS5`), `node:fs/promises`, `node:crypto`, `@kreotion/shared`.
- **Shared Domain (`@kreotion/shared`):** Zod contracts, base-62 fractional indexing, ProseMirror block diffing, fault-tolerant YAML frontmatter parser/serializer, Markdown <-> block codec, tag utilities.
- **Tooling & Testing:** npm workspaces, Vitest 3, Testing Library (`jsdom`), ESLint (`strictTypeChecked`).

---

## Architecture Overview

```mermaid
flowchart LR
    UI["Web App (@kreotion/web)\nReact 19 + Tiptap + TanStack Query + Zustand\nhttp://127.0.0.1:3000"]
    API["Local Vault API (@kreotion/api)\nnode:http + VaultManager.withLock\nhttp://127.0.0.1:4000"]
    DB["SQLite Index (.kreotion/index.db)\nnode:sqlite WAL + FK + 7-col FTS5"]
    FS["Local Vault Disk Storage\nPages/*.md, Databases/*.json, Attachments/"]

    UI -->|"HTTP JSON & Binary (/api/*, /health)"| API
    API <-->|"SHA-256 Reconciled Sync"| FS
    API <-->|"Transactions & Queries"| DB
```

For full technical blueprints, see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md), and the Obsidian knowledge base inside [Kreotion-Project-Brain/00 - Home/Kreotion Home.md](Kreotion-Project-Brain/00%20-%20Home/Kreotion%20Home.md).

---

## Project Directory Structure

```text
Kreotion/
├── packages/shared/        # Shared Zod schemas, YAML/Markdown codec, fractional indexing, block diffing, tag utils
├── apps/api/               # Node.js local vault HTTP server, SQLite index, Markdown/Obsidian importer & filesystem layer
├── apps/web/               # React + Vite SPA, shell navigation, Tiptap block editor, tasks, command palette & focus timers
├── scripts/
│   ├── dev.mjs             # Concurrent development runner (API :4000 + Vite :3000)
│   └── start.mjs           # Production runner serving built static frontend + API (:3000 / :4000)
├── docs/                   # Synchronized architecture, PRD, schema, editor, security, dev guide, roadmap & changelog
├── Kreotion-Project-Brain/ # Interconnected Obsidian documentation vault
├── .env.example            # Root environment variable template
├── LICENSE                 # MIT License
└── package.json            # Monorepo workspaces and scripts
```

---

## Getting Started

### Prerequisites

- **Node.js `22.5+`** (built-in `node:sqlite` support; tested on Node 24 LTS)
- **npm** (workspaces enabled)

### Installation

```bash
git clone <repository-url>
cd Kreotion
npm install
```

### Environment Variables (Optional)

KREOTION runs out of the box with sensible local defaults and requires no API keys or database credentials. Copy `.env.example` if you want to customize ports or vault location:

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `HOST` | `127.0.0.1` | Local interface bound by `apps/api` and dev/prod scripts |
| `PORT` / `API_PORT` | `4000` | HTTP port for the local `@kreotion/api` vault server |
| `CORS_ORIGIN` | `http://localhost:3000` | Allowed origin returned by `apps/api` CORS headers |
| `KREOTION_VAULT_PATH` | `~/KreotionVault` | Default vault directory (unless overridden by a switched path saved in `~/.kreotion/app-settings.json`) |
| `VITE_API_URL` | `""` | Optional API origin override when not using the `:3000` `/api` proxy |

### Running Locally

```bash
# Start both the local vault API (:4000) and Vite dev client (:3000)
npm run dev
```

Open `http://localhost:3000` in your browser.

To run the production build locally:

```bash
npm run build
npm run start
```

---

## Build & Testing

```bash
npm run build      # Compiles @kreotion/shared -> @kreotion/api -> @kreotion/web (Vite bundle)
npm run typecheck  # Runs strict TypeScript checks across all 3 workspaces
npm run lint       # Runs ESLint (strictTypeChecked) across the monorepo
npm test           # Executes Vitest unit, API integration, and React component suites (16 files, 70 tests)
```

---

## Local Storage & Data Management

By default, KREOTION initializes a portable local vault at `~/KreotionVault` (`KREOTION_VAULT_PATH`):

```text
<VaultRoot>/
├── .kreotion/
│   ├── config.json                     # Vault version & activeWorkspaceId
│   ├── index.db                        # SQLite index (9 tables + 7-col FTS5)
│   └── metadata/
│       ├── <workspaceId>.json          # Workspace metadata & tag catalog backups
│       └── recent-activity.json        # Persisted recent page visits
└── Workspaces/
    └── <Workspace Name>/
        ├── workspace.json              # Workspace identity metadata
        ├── Pages/                      # Markdown notes (.md) with YAML frontmatter & nested folders
        ├── Databases/                  # Task manager JSON stores (tasks.json, markdown-task-meta.json)
        ├── Attachments/                # Local images, audio, video, and files
        └── Templates/                  # Reserved for future templates
```

Markdown files on disk are treated as the primary source of truth. External edits to `.md` files (e.g., via another editor or Obsidian) are detected via SHA-256 content hashes and reconciled automatically into SQLite during vault inspection or page loads.

---

## Current Development Status & Known Limitations

- **Single-User Local Mode:** Authentication, user profiles, multi-user workspaces, and RBAC permission checks are not active; KREOTION is intended for single-user local operation on loopback (`127.0.0.1`).
- **Inbox Stub:** `InboxView` renders filter/empty states cleanly, while `useNotifications` currently returns an empty stub (`[]`) with no notification backend.
- **Planned Features Not Yet Implemented:** User-defined relational databases (Table/Board/Calendar/Gallery/Timeline views, relations, rollups, formulas), multi-column editor blocks, sidebar drag-and-drop page reparenting, interactive Backlinks inspector panel, template gallery, Kreotion AI (`docs/AI_ARCHITECTURE.md`), Playwright E2E tests, and native desktop (Tauri/Electron) packaging.
- **Web Timer Constraint:** Focus/Pomodoro remaining time recovers accurately across page reloads via timestamps, while chained automatic session transitions and completion notifications require the browser tab to stay open.
- **Single-Block Attachment Cleanup:** Deleting an entire page permanently cleans up its `Attachments/<pageId>/` folder, whereas removing an individual inline media block inside the editor does not immediately delete the underlying uploaded binary until page deletion.

See [docs/ROADMAP.md](docs/ROADMAP.md) for the detailed breakdown of completed phases and upcoming work.

---

## Contributing

1. Fork or branch from `main`.
2. Follow strict TypeScript and domain-slice conventions documented in [docs/DEVELOPMENT_GUIDE.md](docs/DEVELOPMENT_GUIDE.md).
3. Keep `/docs` and `Kreotion-Project-Brain/` synchronized with architectural or user-facing changes.
4. Ensure `npm run build && npm run typecheck && npm run lint && npm test` passes cleanly before submitting changes.

---

## License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for details.
