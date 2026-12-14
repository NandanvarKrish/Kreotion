---
title: Changelog
type: knowledge
status: verified
tags:
  - kreotion
  - changelog
related:
  - "[[Architecture Decision Records]]"
  - "[[Implementation Status]]"
  - "[[Current Project Status]]"
---

# Changelog

Verified project milestones transcribed and summarized directly from `docs/CHANGELOG.md` and actual repository commits/files.

---

- **2026-12-05 — Phase 00 (Architecture & Foundation):** Created root `/docs/*.md` specifications and 16-phase roadmap (`ROADMAP.md`).
- **2026-12-05 — Phase 01 (Design System & Application Shell):** Initialized npm monorepo (`@kreotion/shared`, `@kreotion/api`, `@kreotion/web`), HSL light/dark tokens, 14 UI primitives, `AppShell`, `Sidebar`, `TopBar`, `SearchCommandDialog`, `SettingsDialog`, `HomeDashboard`, `InboxView`, `PageViewShell`.
- **2026-12-08 — Phase 02 & Phase 04 (Workspace Contracts & Advanced Block Editor):** Added `@kreotion/shared` workspace schemas, base-62 fractional indexing, ProseMirror `computeBlockDiff`, `BlockEditor` (17 block schemas, BubbleMenu, `/` Slash Commands, `@` Mentions, `BlockGutterOverlay`, KaTeX, Lowlight), debounced autosave, conflict handling, and local draft recovery.
- **2026-12-12 — Auth & Complete External BaaS Removal:** Removed all authentication gates, login/signup flows, user profiles/members UI, Supabase SDK/clients, realtime subscriptions, and DB migrations cleanly while enforcing honest `BackendNotConfiguredError` boundaries.
- **2026-12-12 — Local-First Vault Architecture:** Built `KreotionVaultService` (`node:sqlite` WAL + FTS5 + `.kreotion/` + `Workspaces/<Name>/Pages/*.md` + YAML frontmatter + `Attachments/`), `/api/vault/*` & `/api/workspaces/*` REST endpoints, `VaultSettingsPanel`, and combined `scripts/dev.mjs`.
- **2026-12-12 — Markdown File & Obsidian Vault Import:** Built `vault-import.ts`, upgraded GFM table/nested list/Obsidian syntax codec (`markdown-codec.ts`), added `/api/workspaces/:id/import/{preview,execute}` and `ImportMarkdownDialog`, added clickable `kreotion://` & `.md` link navigation in `BlockEditor`, and added 36 passing automated tests across `@kreotion/shared`, `@kreotion/api`, and `@kreotion/web`.

## Source Code References

- `docs/CHANGELOG.md` — Authoritative project changelog file.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#08 - Knowledge|08 - Knowledge]]
- **Related Documents:** [[Architecture Decision Records]] · [[Implementation Status]] · [[Current Project Status]]
