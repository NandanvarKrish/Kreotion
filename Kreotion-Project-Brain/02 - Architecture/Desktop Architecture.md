---
title: Desktop Architecture
type: architecture
status: not-implemented
tags:
  - kreotion
  - architecture
  - desktop
related:
  - "[[System Architecture]]"
  - "[[Local First Architecture]]"
  - "[[Missing Features]]"
---

# Desktop Architecture

> **Status:** NOT IMPLEMENTED (`UNKNOWN` future adoption — zero Tauri, Electron, or Rust desktop files exist in the repository).

---

## Verified Repository Findings

- Checked root workspace and `apps/` — there is **no `src-tauri/` directory, no `Cargo.toml`, no `.rs` source files, and no Electron configuration**.
- Instead of using a desktop native IPC bridge (Tauri commands or Electron preload), KREOTION accesses the local filesystem through a **local Node.js HTTP server (`apps/api`)** using standard Node `fs/promises`, `path`, `os`, and `node:sqlite`.
- Browser file picking uses standard HTML5 `<input type="file">` and `<input type="file" webkitdirectory>` in `ImportMarkdownDialog`, while vault switching & export accept server-local filesystem path strings in `VaultSettingsPanel`.

---

## Architectural Tradeoffs

- **Advantage:** Runs cleanly in any modern desktop browser (`npm run dev` -> `localhost:5173`) with zero Rust toolchain requirements.
- **Limitation:** Server-path fields (`VaultSettingsPanel` switch vault / export path / Obsidian server path import) assume the browser user is running on the same host as `apps/api` and must type paths manually because browsers do not expose raw absolute directory paths from folder pickers.

---

## Source Code References

- `apps/api/src/server.ts` — Node.js HTTP server supplying filesystem access to the browser SPA.
- `apps/web/src/features/workspace/components/VaultSettingsPanel.tsx` — Manual path inputs for switch vault / export / Obsidian path import.
- `apps/web/src/features/workspace/components/ImportMarkdownDialog.tsx` — Browser `FileList` + `webkitdirectory` upload bridge.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[System Architecture]] · [[Local First Architecture]] · [[Missing Features]]
