---
title: Metadata Structure
type: data
status: verified
tags:
  - kreotion
  - metadata
  - json
  - yaml
related:
  - "[[Data Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Workspace Data Model]]"
  - "[[Markdown Storage]]"
---

# Metadata Structure

JSON and YAML metadata configuration files stored inside the local vault and user config directory.

---

## 1. Host Settings (`~/.kreotion/app-settings.json`)
- Managed by `VaultManager` (`apps/api/src/server.ts`).
- Schema: `{ "vaultPath": "<absolute path>" }`
- Persists the user's selected vault root directory across `apps/api` server restarts. (Skipped when `settingsPath === null` in tests).

## 2. Vault Configuration (`<VaultRoot>/.kreotion/config.json`)
- Schema (`VaultConfigJson`): `{ vaultVersion: 1, activeWorkspaceId: string | null, createdAt: ISO, updatedAt: ISO }`.
- Missing file is auto-generated; invalid JSON is backed up to `config.corrupted-<timestamp>.json` cleanly.

## 3. Workspace Metadata (`workspace.json` & `.kreotion/metadata/<id>.json`)
- Schema (`WorkspaceMetadataJson`): `{ id, name, description, slug, icon, createdAt, updatedAt }`.
- Written redundantly to both `Workspaces/<Folder>/workspace.json` and `.kreotion/metadata/<workspaceId>.json` via `persistWorkspaceMetadataFiles`.

## 4. Page Metadata (YAML Frontmatter in `.md` + `pages.frontmatter_json`)
- Reserved Kreotion frontmatter properties + arbitrary user/Obsidian custom properties preserved across round-trips.

## Source Code References

- `apps/api/src/server.ts` — `~/.kreotion/app-settings.json` persistence.
- `apps/api/src/vault/vault-service.ts` — `VaultConfigJson`, `WorkspaceMetadataJson`, `buildPageFrontmatter`.
- `packages/shared/src/markdown/yaml-frontmatter.ts` — Frontmatter parsing and serialization.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#05 - Data and Storage|05 - Data and Storage]]
- **Related Documents:** [[Data Architecture]] · [[Local First Architecture]] · [[Workspace Data Model]] · [[Markdown Storage]]
