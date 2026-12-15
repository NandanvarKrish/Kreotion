---
title: Theme and Appearance
type: feature
status: verified
tags:
  - kreotion
  - feature
  - theme
  - dark-mode
related:
  - "[[Application Initialization]]"
  - "[[State Management]]"
  - "[[User Experience]]"
---

# Theme and Appearance

> **Status:** VERIFIED (`theme.store.ts`, `tokens.css`, `index.html`, `SettingsDialog.tsx`)

System-aware Light and Dark themes persisted across browser reloads via `localStorage` and CSS custom properties.

---

## Feature Traceability Map

- **Pre-Paint Script:** `apps/web/index.html` inline script toggles `.dark` on `document.documentElement` before initial paint.
- **State Store:** `useThemeStore` (`apps/web/src/stores/theme.store.ts`) validating persisted JSON against `ThemePreferenceSchema` (`packages/shared`) under `localStorage['kreotion-theme']`.
- **UI Controls:** `SettingsDialog` (`Appearance` tab with `Light`, `Dark`, `System` cards), `TopBar` quick toggle button, `HomeDashboard` quick action button, and `CommandPaletteDialog`.
- **OS Listener:** `AppShell` listens to `window.matchMedia('(prefers-color-scheme: dark)')` `change` events -> calls `syncResolvedTheme()`.
- **Design Tokens:** `apps/web/src/styles/tokens.css` (`:root` and `.dark` HSL variables) consumed by `apps/web/tailwind.config.ts`.

## Source Code References

- `apps/web/src/stores/theme.store.ts` — Zustand theme resolution & `.dark` DOM class management.
- `apps/web/index.html` — Pre-paint flash prevention script.
- `apps/web/src/styles/tokens.css` — Light & Dark color palette tokens.
- `apps/web/src/features/shell/components/SettingsDialog.tsx` — `Appearance` & `Shortcuts` tabs.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Application Initialization]] · [[State Management]] · [[User Experience]]
