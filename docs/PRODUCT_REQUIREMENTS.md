# KREOTION — Product Requirements Document (PRD)

> **Status:** Phase 00 Baseline  
> **Last Updated:** 2026-12-05

---

## 1. Product Vision

**KREOTION** is an all-in-one, AI-native collaborative workspace that unifies **long-form knowledge management**, **structured relational databases**, **project and task execution**, and **context-aware intelligence** inside a fast, calm, keyboard-first interface.

Unlike fragmented tools where docs, tasks, wikis, and AI live in separate silos, KREOTION treats every piece of knowledge as composable blocks and structured records that connect across a workspace.

---

## 2. Target User Personas

1. **Product & Engineering Teams:** Need interconnected PRDs, architecture specs, sprint backlogs, bug trackers, and engineering wikis with live collaboration and AI summarization.
2. **Founders & Operations Leads:** Need company wikis, OKR trackers, hiring pipelines, CRM databases, and meeting notes in one searchable workspace.
3. **Individual Power Users & Researchers:** Need deep nested notebooks, personal task managers, reading libraries, and AI synthesis over their own notes.

---

## 3. Core Functional Modules & Requirements

### 3.1 Workspace & Identity Management
- **Direct Workspace Entry:** KREOTION opens directly into workspaces without a login or registration layer (`apps/web`), backed by clean service interfaces awaiting a replacement database backend.
- **Multi-Workspace Support:** Users can belong to multiple workspaces and switch seamlessly without re-authenticating.
- **Workspace Settings:** Name, icon, URL slug, member roster, pending email invitations, domain/link defaults, and deletion safeguards.
- **Role-Based Access Control:** `Owner`, `Admin`, `Member`, and `Guest` roles at the workspace level, plus granular per-page/database sharing overrides (`Full Access`, `Can Edit`, `Can Comment`, `Can View`).

### 3.2 Navigation & Page Hierarchy
- **Collapsible Sidebar:** Workspace switcher, Quick Search trigger, AI Assistant trigger, Favorites, Teamspaces / Shared Pages, Private Pages, and Trash.
- **Infinite Nesting:** Pages can contain sub-pages to arbitrary depth, rendered as an expandable/collapsible lazy-loaded tree.
- **Drag-and-Drop Reordering:** Reparenting and reordering pages directly in the sidebar via `dnd-kit`.
- **Breadcrumbs & Backlinks:** Top navigation bar showing full ancestor path, page icon/title, favorite toggle, share popover, page info/history, and backlink references.
- **Soft Delete & Trash:** Deleted pages move to Trash with recoverable restore or permanent purge.

### 3.3 Block-Based Rich-Text Editor
- **Block Architecture:** Every paragraph, heading (`H1`–`H3`), bulleted/numbered/to-do list, toggle, quote, callout, code block (syntax-highlighted), divider, image, file attachment, bookmark, table, column layout, and database embed is a first-class block.
- **Slash Command Menu (`/`):** Fuzzy-searchable command palette at caret position to insert any block type, embed a database, or invoke Kreotion AI.
- **Keyboard-First Editing:** Full Markdown shortcuts (`# `, `- `, `[] `, `> `, ```` ``` ````), `Tab`/`Shift+Tab` block nesting, `Cmd/Ctrl+D` duplicate, multi-block selection, and keyboard navigation.
- **Floating Formatting Toolbar:** Appears on text selection for bold, italic, underline, strikethrough, inline code, link, text/background color, inline equation/mention, and "Ask AI".
- **Block Drag Handles & Action Menu:** Hover handle (`⋮⋮`) to drag-reorder blocks (including multi-column side-by-side drops), turn block into another type, copy block anchor link, duplicate, comment, or delete.
- **Page Appearance:** Custom emoji/SVG icon, cover image (upload or curated gallery), full-width vs. standard reading width toggle, font style (`Sans`, `Serif`, `Mono`), and locked-page read-only mode.

### 3.4 Relational Databases & Views
- **Database Creation:** Full-page databases and inline embedded databases inside any page; linked database views pointing to an existing source database with independent filters/sorts.
- **Rich Property System:**
  - `Title` (mandatory primary text linked to row page title)
  - `Text`, `Number` (formatted: decimal, currency, percent), `Select`, `Multi-Select`, `Status` (To-do / In Progress / Complete groups), `Date` (single & range, time, reminders), `Person` (workspace members), `Checkbox`, `URL`, `Email`, `Phone`, `Files & Media`
  - `Relation` (bidirectional or unidirectional links to rows in same/another database)
  - `Rollup` (aggregations over related rows: count, sum, avg, min, max, unique, percent checked)
  - `Formula` (sandboxed expression engine supporting string, math, date, logical, and property references)
  - System properties: `Created Time`, `Created By`, `Last Edited Time`, `Last Edited By`, `ID` (auto-incrementing prefix ID like `KRE-42`)
- **Multiple Views (Shared Data, Independent View Config):**
  - **Table View:** Resizable/reorderable columns, frozen title column, inline cell editing, column summary footer (sum, count, empty %).
  - **Board (Kanban) View:** Group by `Status`, `Select`, or `Person`; drag cards across columns and reorder within columns via `dnd-kit`; configurable card preview properties.
  - **List View:** Clean compact row list with configurable trailing property badges.
  - **Calendar View:** Month/week grid plotted by any `Date` property; drag events to reschedule.
  - **Gallery View:** Visual card grid with page cover or file-property thumbnail previews.
  - **Timeline View:** Horizontal date-range Gantt bar chart with zoom levels (day/week/month/quarter) and drag-to-resize dates.
- **Query Engine:** Compound `AND`/`OR` filter groups, multi-level sorting, grouping/sub-grouping, view-level search, and property visibility toggles.

### 3.5 Tasks & Project Management
- **Project Workflows:** Pre-configured or custom `Projects` and `Tasks` database templates linked via Relations & Rollups (e.g., project completion % rolled up from task statuses).
- **Task Semantics:** Sub-tasks (self-relation), task dependencies (`Blocked by` / `Blocking`), due dates, priorities, assignees, and sprint cycles.
- **My Tasks Hub:** Dedicated workspace view aggregating tasks assigned to the current user across all workspace databases, grouped by due date and status.

### 3.6 Collaboration & Communication
- **Inline & Page Comments:** Threaded discussions attached to a page or a specific text selection/block; resolve/reopen workflow.
- **Mentions:** `@user` notifications, `@page` / `[[page]]` bidirectional links, and `@date` relative/absolute date pills.
- **Real-Time Presence & Live Sync:** Active viewer avatars in top bar, live cursor/block focus indicators, and real-time updates across connected clients.
- **Notifications Inbox:** Unread mentions, comment replies, task assignments, and page share alerts with mark-read and deep-link navigation.
- **Page Version History:** Periodic and manual snapshots allowing users to inspect and restore earlier page states.

### 3.7 Global Search & Discovery
- **Command Palette (`Cmd/Ctrl + K`):** Instant search across page titles, block content, and database rows.
- **Hybrid Search:** Combines PostgreSQL Full-Text Search (`tsvector` + trigram fuzzy matching) with `pgvector` semantic similarity search.
- **Scoped Filtering:** Filter results by workspace section, author, date edited, or "Titles only".

### 3.8 Templates, Import & Export
- **Template Gallery:** Built-in starter templates (Meeting Notes, Engineering Spec, Sprint Board, OKR Tracker, CRM, Wiki Home) plus user-created workspace templates.
- **Database Templates:** Recurring/default row templates inside any database (e.g., "Bug Report" auto-populates description headings and default priority).
- **Import:** Markdown (`.md`), CSV (into new or existing database), and Notion-compatible Markdown+CSV zip archives.
- **Export:** Clean Markdown (`.md`), JSON, CSV (for database views), and printable PDF layout.

### 3.9 Kreotion AI
- **Inline Writing Assistant:** Summarize page, improve writing, fix grammar, change tone, translate, expand, extract action items, or generate draft from prompt — streamed directly into an accept/replace/insert preview.
- **Workspace Q&A (RAG):** Conversational AI sidebar grounded in workspace pages and database records (strictly respecting the user's RLS permissions) with clickable source citations.
- **AI Autofill & Structured Extraction:** Generate database properties (summaries, tags, sentiment, action items) from row page content using Gemini structured JSON outputs.
- **Natural-Language Database & Project Builder:** Describe a workflow ("Build a product launch tracker with milestones and owners") and Kreotion AI scaffolds the database schema, views, and starter items.

---

## 4. Non-Functional Requirements

| Category | Target |
| :--- | :--- |
| **Performance** | Initial shell load `< 1.5s`; editor keystroke latency `< 16ms`; page switch `< 200ms` (cached) / `< 500ms` (uncached); search response `< 300ms`. |
| **Accessibility** | WCAG 2.1 AA compliance: full keyboard navigation, ARIA roles on trees/menus/dialogs, sufficient contrast in Light & Dark modes. |
| **Responsive Design** | Desktop-first power workspace (`>= 1024px`) with graceful tablet and mobile drawer navigation, readable editor, and scrollable database views. |
| **Reliability** | Zero silent data loss: optimistic local edits paired with retryable saves, visible sync status (`Saved` / `Saving...` / `Offline`), and error boundaries. |
| **Security** | Strict PostgreSQL RLS on 100% of tenant tables; zero client-exposed secret keys; sanitized rich text; sandboxed formula execution; audit trails. |

---

## 5. Out of Scope (Initial SaaS v1)
- Native desktop Electron/Tauri wrappers or iOS/Android native binaries (responsive web PWA only in v1).
- Public unauthenticated custom-domain site publishing with SEO SSR (public read-only share links via token are in scope; custom domains are post-v1).
- Third-party OAuth marketplace integrations (Slack/GitHub/Jira webhooks) beyond core webhook/automation primitives (scheduled post-Phase 15).
