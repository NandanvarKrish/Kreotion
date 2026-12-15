---
title: Frontend Architecture
type: architecture
status: verified
tags:
  - kreotion
  - architecture
  - frontend
  - react
related:
  - "[[System Architecture]]"
  - "[[Application Initialization]]"
  - "[[Component Architecture]]"
  - "[[State Management]]"
  - "[[Routing Architecture]]"
---

# Frontend Architecture

> **Status:** VERIFIED (`apps/web/src/`)

KREOTION's web client is a single-page React 19 application bundled by Vite (`@vitejs/plugin-react`), styled with Tailwind CSS + HSL CSS variables, and structured into domain feature slices under `apps/web/src/features/`.

---

## Directory & Layer Architecture

| Layer | Directory | Responsibility |
| :--- | :--- | :--- |
| **Entry & Bootstrap** | `src/main.tsx`, `src/App.tsx`, `index.html` | Mounts React `StrictMode`, `QueryClientProvider`, `TooltipProvider`, and pre-paint theme class injection. |
| **UI Primitives** | `src/components/ui/`, `src/components/common/` | Reusable Radix-backed UI controls (`Dialog`, `DropdownMenu`, `ContextMenu`, `Popover`, `Sheet`, `Tooltip`, etc.), `EmptyState`, `ErrorBoundary`, `KreotionLogo`. |
| **Domain Features** | `src/features/{shell,workspace,navigation,editor,commands,tasks,productivity,collaboration}/` | Vertical slices encapsulating `components/`, `hooks/`, `services/`, `extensions/`, `views/`, `utils/`, `context/`, and `__tests__/`. |
| **Client State** | `src/stores/` | `useShellStore`, `useThemeStore`, `useProductivityStore`, and `useEditorActionsStore` (Zustand). |
| **Transport & Utils** | `src/lib/api-client.ts`, `src/lib/utils.ts` | Unified JSON fetch wrapper (`ApiRequestError`) and formatting helpers (`cn`, `formatRelativeTime`, `getGreeting`). |

---

## Feature Module Isolation

- Feature services (`workspace.service.ts`, `pages.service.ts`, `tags.service.ts`, `search.service.ts`, `recent.service.ts`, `tasks.service.ts`, `blocks.service.ts`, `media.service.ts`) encapsulate HTTP calls, keeping UI components decoupled from URL paths.
- Heavy UI/feature complexity (`BlockEditor`, `TasksView`, `SettingsDialog`, `ImportMarkdownDialog`) is `React.lazy`-loaded and manual-chunked in `vite.config.ts`. See [[Block Based Editor]] and [[Component Architecture]].

## Source Code References

- `apps/web/src/App.tsx` — Root React provider hierarchy (`QueryClientProvider`, `TooltipProvider`, `AppShell`).
- `apps/web/src/lib/api-client.ts` — `apiRequest`, `resolveApiUrl`, and `ApiRequestError`.
- `apps/web/src/features/` — Vertical slice organization.

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#02 - Architecture|02 - Architecture]]
- **Related Documents:** [[System Architecture]] · [[Application Initialization]] · [[State Management]] · [[Routing Architecture]]
