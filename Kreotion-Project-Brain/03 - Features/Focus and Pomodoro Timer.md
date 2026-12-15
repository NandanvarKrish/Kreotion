---
title: Focus and Pomodoro Timer
type: feature
status: verified
tags:
  - kreotion
  - feature
  - productivity
  - timer
  - pomodoro
related:
  - "[[Search and Command Palette]]"
  - "[[State Management]]"
  - "[[Component Architecture]]"
---

# Focus and Pomodoro Timer

> **Status:** VERIFIED (`apps/web/src/stores/productivity.store.ts`, `apps/web/src/features/productivity/ProductivityTimerDialog.tsx`, `TimerSettingsPanel.tsx`, `TimerCompletionBanner.tsx`)

Unified timestamp-driven focus tool providing separate **Focus Timer** (custom countdown and elapsed stopwatch) and **Pomodoro Timer** workflows with restart recovery and completion alerts.

---

## Purpose & Functionality

- **Shared Timestamp Engine (`useProductivityStore`):** Computes countdown remaining time from `targetEndMs - nowMs` and stopwatch elapsed time from `stopwatchAccumulatedMs + (nowMs - stopwatchStartedAtMs)`, avoiding drift caused by throttled intervals or re-renders.
- **Focus Mode (`countdown` and `stopwatch`):**
  - Countdown presets (`15m`, `25m`, `45m`, `60m`) plus custom `Hours / Minutes / Seconds` inputs (`setFocusDurationHMS`), `HH:MM:SS` / `MM:SS` formatting (`formatTimerClock`), linear progress bar, and `Start` / `Pause` / `Resume` / `Reset`.
  - Stopwatch counts up open-ended deep-work sessions with `Pause` / `Resume`, `Reset`, and explicit `Save session` logging into history.
- **Pomodoro Mode:**
  - Defaults to `25m` work, `5m` short break, `15m` long break every `4` completed work sessions.
  - Configurable Work (`1–180m`), Short Break (`1–60m`), Long Break (`1–90m`), Sessions before long break (`1–12`), and optional `Auto-transition sessions` toggle.
  - Displays current phase badge, cycle dots (`1/N`), `Skip`, `Reset` current interval, and `Reset cycle` (`focusCompletedSessions` is tracked separately from `completedCycles`).
- **Notifications & Reliability:**
  - Single active interval loop (`activeEngineLoopCount` guard) plus `visibilitychange` and `window.focus` catch-up ticks and `document.title` sync.
  - Token deduplication (`lastNotifiedToken`) guarantees each session fires at most once across rapid ticks and reload recovery.
  - Explicit-opt-in Web `Notification` alerts (never requested automatically on mount), gentle Web Audio API chime (`timer-notifications.ts`), and in-app fallback `TimerCompletionBanner` (inside dialog and floating bottom-right in `AppShell`).
- **Persistence & Restart Recovery (`localStorage['kreotion-productivity-timer']`):** Persists settings, active running/paused timestamps, cycle counts, and up to 50 real completed sessions (`sessionHistory`). `onRehydrateStorage` runs `tick(Date.now(), { recoveredAfterRestart: true })` to resume mid-countdown timers cleanly or finalize expired sessions once without fabricating chained background cycles.

---

## Feature Traceability Map

- **UI Entry Points:** `Sidebar` (`Focus timer` NavItem + isolated `SidebarTimerBadge`), `TopBar` (`TopBarTimerChip`), `CommandPaletteDialog` (`Open Focus Timer`, `Open Pomodoro Timer`), `ProductivityTimerDialog`.
- **State:** `useProductivityStore` (`apps/web/src/stores/productivity.store.ts`).
- **Notifications Helper:** `apps/web/src/features/productivity/timer-notifications.ts`.

---

## Known Limitations

- **Browser Tab Closed Behavior:** As a browser web app without a background service worker daemon, live desktop notifications, audio chimes, and chained Pomodoro `autoTransition` phases do not execute while the Kreotion tab is closed; reopening recovers the elapsed/remaining time or marks a single expired session complete via stored wall-clock timestamps.

---

## Source Code References

- `apps/web/src/stores/productivity.store.ts` — Shared Zustand store, timestamp engine, and restart rehydration.
- `apps/web/src/features/productivity/ProductivityTimerDialog.tsx` — Focus & Pomodoro UI, single-loop runner, and session history panel.
- `apps/web/src/features/productivity/TimerSettingsPanel.tsx` — Custom duration inputs, Pomodoro interval settings, and opt-in notification permission controls.
- `apps/web/src/features/productivity/TimerCompletionBanner.tsx` — Inline and floating in-app completion notice.
- `apps/web/src/features/productivity/timer-notifications.ts` — Web `Notification` API and Web Audio chime helpers.
- `apps/web/src/features/productivity/__tests__/FocusPomodoroTimer.test.tsx` — Reliability, background jump, reload recovery, and deduplication tests (5 tests).

---

## Navigation

- **Hierarchy:** [[Master Index]] → [[Kreotion Home]] → [[Master Index#03 - Features|03 - Features]]
- **Related Documents:** [[Search and Command Palette]] · [[State Management]] · [[Component Architecture]]
