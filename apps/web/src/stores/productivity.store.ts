import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  playTimerCompletionChime,
  sendDesktopTimerNotification,
} from '@/features/productivity/timer-notifications';

export type TimerMode = 'focus' | 'pomodoro';
export type FocusVariant = 'countdown' | 'stopwatch';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type PomodoroPhase = 'work' | 'short-break' | 'long-break';

export interface PomodoroConfig {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  sessionsBeforeLongBreak: number;
  autoTransition: boolean;
}

export interface TimerSessionRecord {
  id: string;
  mode: TimerMode;
  phase: PomodoroPhase | 'focus' | 'stopwatch';
  durationSeconds: number;
  completedAt: string;
}

export interface TimerCompletionNotice {
  id: string;
  token: string;
  mode: TimerMode;
  phase: PomodoroPhase | 'focus';
  title: string;
  message: string;
  completedAt: string;
  recoveredAfterRestart: boolean;
}

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  workMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsBeforeLongBreak: 4,
  autoTransition: false,
};

const MAX_HISTORY_RECORDS = 50;
const MAX_FOCUS_DURATION_SECONDS = 23 * 3600 + 59 * 60 + 59;

export function formatTimerClock(
  totalSeconds: number,
  alwaysShowHours = false,
): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0 || alwaysShowHours) {
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function splitSecondsToHMS(totalSeconds: number): {
  hours: number;
  minutes: number;
  seconds: number;
} {
  const safe = Math.max(1, Math.min(MAX_FOCUS_DURATION_SECONDS, Math.round(totalSeconds)));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { hours, minutes, seconds };
}

export function resolvePomodoroPhaseSeconds(
  phase: PomodoroPhase,
  config: PomodoroConfig,
): number {
  switch (phase) {
    case 'work':
      return config.workMinutes * 60;
    case 'short-break':
      return config.shortBreakMinutes * 60;
    case 'long-break':
      return config.longBreakMinutes * 60;
  }
}

function resolveConfiguredDurationSeconds(state: {
  mode: TimerMode;
  focusDurationSeconds: number;
  focusDurationMinutes: number;
  pomodoroPhase: PomodoroPhase;
  pomodoroConfig: PomodoroConfig;
}): number {
  if (state.mode === 'pomodoro') {
    return resolvePomodoroPhaseSeconds(state.pomodoroPhase, state.pomodoroConfig);
  }
  return Math.max(
    1,
    state.focusDurationSeconds || state.focusDurationMinutes * 60,
  );
}

function getNextPomodoroPhase(
  currentPhase: PomodoroPhase,
  completedWorkCount: number,
  sessionsBeforeLongBreak: number,
): PomodoroPhase {
  if (currentPhase === 'work') {
    return completedWorkCount % sessionsBeforeLongBreak === 0
      ? 'long-break'
      : 'short-break';
  }
  return 'work';
}

function buildCompletionCopy(input: {
  mode: TimerMode;
  completedPhase: PomodoroPhase | 'focus';
  nextPomodoroPhase?: PomodoroPhase;
  autoStarted?: boolean;
}): { title: string; message: string } {
  if (input.mode === 'focus') {
    return {
      title: 'Focus session complete',
      message: 'Your focus countdown finished.',
    };
  }
  if (input.completedPhase === 'work') {
    const breakLabel =
      input.nextPomodoroPhase === 'long-break' ? 'Long break' : 'Short break';
    return {
      title: 'Work interval complete',
      message: input.autoStarted
        ? `${breakLabel} started automatically.`
        : `Ready for your ${breakLabel.toLowerCase()}.`,
    };
  }
  return {
    title:
      input.completedPhase === 'long-break'
        ? 'Long break finished'
        : 'Short break finished',
    message: input.autoStarted
      ? 'Next work session started automatically.'
      : 'Ready for your next focus interval.',
  };
}

function makeCompletionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `session-${String(Date.now())}-${String(Math.random()).slice(2, 8)}`;
}

interface ProductivityState {
  timerOpen: boolean;
  mode: TimerMode;
  focusVariant: FocusVariant;
  status: TimerStatus;
  focusDurationMinutes: number;
  focusDurationSeconds: number;
  pomodoroConfig: PomodoroConfig;
  pomodoroPhase: PomodoroPhase;
  completedCycles: number;
  focusCompletedSessions: number;
  activeSessionDurationSeconds: number;
  remainingSeconds: number;
  targetEndMs: number | null;
  elapsedSeconds: number;
  stopwatchAccumulatedMs: number;
  stopwatchStartedAtMs: number | null;
  browserNotificationsEnabled: boolean;
  soundEnabled: boolean;
  pendingModeSwitch: TimerMode | null;
  lastNotifiedToken: string | null;
  completionNotice: TimerCompletionNotice | null;
  sessionHistory: TimerSessionRecord[];
  setTimerOpen: (open: boolean) => void;
  openTimer: (mode: TimerMode) => void;
  selectMode: (mode: TimerMode, force?: boolean) => void;
  confirmModeSwitch: () => void;
  cancelModeSwitch: () => void;
  setFocusVariant: (variant: FocusVariant) => void;
  setFocusDuration: (minutes: number) => void;
  setFocusDurationHMS: (hours: number, minutes: number, seconds: number) => void;
  updatePomodoroConfig: (partial: Partial<PomodoroConfig>) => void;
  setBrowserNotificationsEnabled: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  startTimer: (nowMs?: number) => void;
  pauseTimer: (nowMs?: number) => void;
  resetTimer: () => void;
  resetPomodoroCycle: () => void;
  skipPomodoroPhase: () => void;
  tick: (
    nowMs?: number,
    options?: { recoveredAfterRestart?: boolean },
  ) => void;
  dismissCompletionNotice: () => void;
  clearSessionHistory: () => void;
  saveStopwatchEntry: (nowMs?: number) => void;
}

export const useProductivityStore = create<ProductivityState>()(
  persist(
    (set, get) => ({
      timerOpen: false,
      mode: 'focus',
      focusVariant: 'countdown',
      status: 'idle',
      focusDurationMinutes: 25,
      focusDurationSeconds: 25 * 60,
      pomodoroConfig: DEFAULT_POMODORO_CONFIG,
      pomodoroPhase: 'work',
      completedCycles: 0,
      focusCompletedSessions: 0,
      activeSessionDurationSeconds: 25 * 60,
      remainingSeconds: 25 * 60,
      targetEndMs: null,
      elapsedSeconds: 0,
      stopwatchAccumulatedMs: 0,
      stopwatchStartedAtMs: null,
      browserNotificationsEnabled: false,
      soundEnabled: true,
      pendingModeSwitch: null,
      lastNotifiedToken: null,
      completionNotice: null,
      sessionHistory: [],

      setTimerOpen: (timerOpen) => {
        set({ timerOpen, ...(timerOpen ? {} : { pendingModeSwitch: null }) });
      },

      openTimer: (requestedMode) => {
        const s = get();
        if (s.mode !== requestedMode) {
          if (s.status === 'idle') {
            const nextSecs = resolveConfiguredDurationSeconds({
              mode: requestedMode,
              focusDurationSeconds: s.focusDurationSeconds,
              focusDurationMinutes: s.focusDurationMinutes,
              pomodoroPhase: 'work',
              pomodoroConfig: s.pomodoroConfig,
            });
            set({
              timerOpen: true,
              mode: requestedMode,
              status: 'idle',
              pomodoroPhase: 'work',
              remainingSeconds: nextSecs,
              activeSessionDurationSeconds: nextSecs,
              targetEndMs: null,
              elapsedSeconds: 0,
              stopwatchAccumulatedMs: 0,
              stopwatchStartedAtMs: null,
              pendingModeSwitch: null,
            });
            return;
          }
          set({ timerOpen: true, pendingModeSwitch: requestedMode });
          return;
        }
        set({ timerOpen: true, pendingModeSwitch: null });
      },

      selectMode: (requestedMode, force = false) => {
        const s = get();
        if (s.mode === requestedMode) {
          set({ pendingModeSwitch: null });
          return;
        }
        if (s.status !== 'idle' && !force) {
          set({ pendingModeSwitch: requestedMode });
          return;
        }
        const nextSecs = resolveConfiguredDurationSeconds({
          mode: requestedMode,
          focusDurationSeconds: s.focusDurationSeconds,
          focusDurationMinutes: s.focusDurationMinutes,
          pomodoroPhase: 'work',
          pomodoroConfig: s.pomodoroConfig,
        });
        set({
          mode: requestedMode,
          status: 'idle',
          pomodoroPhase: 'work',
          remainingSeconds: nextSecs,
          activeSessionDurationSeconds: nextSecs,
          targetEndMs: null,
          elapsedSeconds: 0,
          stopwatchAccumulatedMs: 0,
          stopwatchStartedAtMs: null,
          pendingModeSwitch: null,
        });
      },

      confirmModeSwitch: () => {
        const s = get();
        if (!s.pendingModeSwitch) return;
        s.selectMode(s.pendingModeSwitch, true);
      },

      cancelModeSwitch: () => {
        set({ pendingModeSwitch: null });
      },

      setFocusVariant: (focusVariant) => {
        const s = get();
        if (s.focusVariant === focusVariant) return;
        if (s.status === 'running') return;
        const durationSecs = Math.max(
          1,
          s.focusDurationSeconds || s.focusDurationMinutes * 60,
        );
        set({
          focusVariant,
          status: 'idle',
          targetEndMs: null,
          remainingSeconds: durationSecs,
          activeSessionDurationSeconds: durationSecs,
          elapsedSeconds: 0,
          stopwatchAccumulatedMs: 0,
          stopwatchStartedAtMs: null,
        });
      },

      setFocusDuration: (minutes) => {
        const clampedMins = Math.max(1, Math.min(180, Math.round(minutes)));
        const totalSecs = clampedMins * 60;
        set((s) => ({
          focusDurationMinutes: clampedMins,
          focusDurationSeconds: totalSecs,
          ...(s.mode === 'focus' && s.focusVariant === 'countdown' && s.status !== 'running'
            ? {
                remainingSeconds: totalSecs,
                activeSessionDurationSeconds: totalSecs,
                status: 'idle',
                targetEndMs: null,
              }
            : {}),
        }));
      },

      setFocusDurationHMS: (hours, minutes, seconds) => {
        const safeHours = Math.max(0, Math.min(23, Math.floor(hours)));
        const safeMinutes = Math.max(0, Math.min(59, Math.floor(minutes)));
        const safeSeconds = Math.max(0, Math.min(59, Math.floor(seconds)));
        const total = Math.max(
          1,
          Math.min(
            MAX_FOCUS_DURATION_SECONDS,
            safeHours * 3600 + safeMinutes * 60 + safeSeconds,
          ),
        );
        const derivedMinutes = Math.max(1, Math.round(total / 60));
        set((s) => ({
          focusDurationSeconds: total,
          focusDurationMinutes: derivedMinutes,
          ...(s.mode === 'focus' && s.focusVariant === 'countdown' && s.status !== 'running'
            ? {
                remainingSeconds: total,
                activeSessionDurationSeconds: total,
                status: 'idle',
                targetEndMs: null,
              }
            : {}),
        }));
      },

      updatePomodoroConfig: (partial) => {
        const current = get().pomodoroConfig;
        const next: PomodoroConfig = {
          workMinutes:
            partial.workMinutes !== undefined
              ? Math.max(1, Math.min(180, Math.round(partial.workMinutes)))
              : current.workMinutes,
          shortBreakMinutes:
            partial.shortBreakMinutes !== undefined
              ? Math.max(1, Math.min(60, Math.round(partial.shortBreakMinutes)))
              : current.shortBreakMinutes,
          longBreakMinutes:
            partial.longBreakMinutes !== undefined
              ? Math.max(1, Math.min(90, Math.round(partial.longBreakMinutes)))
              : current.longBreakMinutes,
          sessionsBeforeLongBreak:
            partial.sessionsBeforeLongBreak !== undefined
              ? Math.max(
                  1,
                  Math.min(12, Math.round(partial.sessionsBeforeLongBreak)),
                )
              : current.sessionsBeforeLongBreak,
          autoTransition:
            partial.autoTransition !== undefined
              ? partial.autoTransition
              : current.autoTransition,
        };
        set((s) => {
          const nextPhaseSecs = resolvePomodoroPhaseSeconds(s.pomodoroPhase, next);
          return {
            pomodoroConfig: next,
            ...(s.mode === 'pomodoro' && s.status === 'idle'
              ? {
                  remainingSeconds: nextPhaseSecs,
                  activeSessionDurationSeconds: nextPhaseSecs,
                }
              : {}),
          };
        });
      },

      setBrowserNotificationsEnabled: (browserNotificationsEnabled) => {
        set({ browserNotificationsEnabled });
      },

      setSoundEnabled: (soundEnabled) => {
        set({ soundEnabled });
      },

      startTimer: (nowMs = Date.now()) => {
        const s = get();
        if (s.status === 'running') return;

        if (s.mode === 'focus' && s.focusVariant === 'stopwatch') {
          const accumulated =
            s.status === 'paused' ? s.stopwatchAccumulatedMs : 0;
          set({
            status: 'running',
            stopwatchAccumulatedMs: accumulated,
            stopwatchStartedAtMs: nowMs,
            elapsedSeconds: Math.floor(accumulated / 1000),
            targetEndMs: null,
            completionNotice: null,
          });
          return;
        }

        const configuredSecs = resolveConfiguredDurationSeconds(s);
        const baseSecs =
          s.status === 'paused' && s.remainingSeconds > 0
            ? s.remainingSeconds
            : configuredSecs;
        const sessionDurationSecs =
          s.status === 'paused' && s.activeSessionDurationSeconds > 0
            ? s.activeSessionDurationSeconds
            : configuredSecs;

        set({
          status: 'running',
          remainingSeconds: baseSecs,
          activeSessionDurationSeconds: sessionDurationSecs,
          targetEndMs: nowMs + baseSecs * 1000,
          completionNotice: null,
        });
      },

      pauseTimer: (nowMs = Date.now()) => {
        const s = get();
        if (s.status !== 'running') return;

        if (s.mode === 'focus' && s.focusVariant === 'stopwatch') {
          const added =
            s.stopwatchStartedAtMs !== null
              ? Math.max(0, nowMs - s.stopwatchStartedAtMs)
              : 0;
          const totalAccumulated = s.stopwatchAccumulatedMs + added;
          set({
            status: 'paused',
            stopwatchAccumulatedMs: totalAccumulated,
            stopwatchStartedAtMs: null,
            elapsedSeconds: Math.floor(totalAccumulated / 1000),
          });
          return;
        }

        const left = s.targetEndMs
          ? Math.max(0, Math.ceil((s.targetEndMs - nowMs) / 1000))
          : s.remainingSeconds;
        set({
          status: 'paused',
          remainingSeconds: left,
          targetEndMs: null,
        });
      },

      resetTimer: () => {
        const s = get();
        if (s.mode === 'focus' && s.focusVariant === 'stopwatch') {
          set({
            status: 'idle',
            elapsedSeconds: 0,
            stopwatchAccumulatedMs: 0,
            stopwatchStartedAtMs: null,
          });
          return;
        }
        const configuredSecs = resolveConfiguredDurationSeconds(s);
        set({
          status: 'idle',
          remainingSeconds: configuredSecs,
          activeSessionDurationSeconds: configuredSecs,
          targetEndMs: null,
        });
      },

      resetPomodoroCycle: () => {
        const s = get();
        const workSecs = resolvePomodoroPhaseSeconds('work', s.pomodoroConfig);
        set({
          pomodoroPhase: 'work',
          completedCycles: 0,
          status: 'idle',
          remainingSeconds: workSecs,
          activeSessionDurationSeconds: workSecs,
          targetEndMs: null,
        });
      },

      skipPomodoroPhase: () => {
        const s = get();
        if (s.mode !== 'pomodoro') return;
        const nextCycles =
          s.pomodoroPhase === 'work' ? s.completedCycles + 1 : s.completedCycles;
        const nextPhase = getNextPomodoroPhase(
          s.pomodoroPhase,
          nextCycles,
          s.pomodoroConfig.sessionsBeforeLongBreak,
        );
        const nextSecs = resolvePomodoroPhaseSeconds(nextPhase, s.pomodoroConfig);
        set({
          pomodoroPhase: nextPhase,
          completedCycles: nextCycles,
          status: 'idle',
          remainingSeconds: nextSecs,
          activeSessionDurationSeconds: nextSecs,
          targetEndMs: null,
        });
      },

      tick: (nowMs = Date.now(), options) => {
        const s = get();
        if (s.status !== 'running') return;

        // Stopwatch engine branch
        if (s.mode === 'focus' && s.focusVariant === 'stopwatch') {
          if (s.stopwatchStartedAtMs === null) return;
          const totalMs =
            s.stopwatchAccumulatedMs + Math.max(0, nowMs - s.stopwatchStartedAtMs);
          const nextElapsed = Math.floor(totalMs / 1000);
          if (nextElapsed !== s.elapsedSeconds) {
            set({ elapsedSeconds: nextElapsed });
          }
          return;
        }

        // Countdown engine branch (shared for Focus countdown & Pomodoro)
        if (!s.targetEndMs) return;
        const left = Math.max(0, Math.ceil((s.targetEndMs - nowMs) / 1000));
        if (left > 0) {
          if (left !== s.remainingSeconds) {
            set({ remainingSeconds: left });
          }
          return;
        }

        // Completion reached — guard against duplicate notifications via unique token
        const completionToken = `${s.mode}:${s.mode === 'pomodoro' ? s.pomodoroPhase : 'focus'}:${String(s.targetEndMs)}`;
        if (s.lastNotifiedToken === completionToken) {
          return;
        }

        const recoveredAfterRestart = options?.recoveredAfterRestart ?? false;
        const completedDuration =
          s.activeSessionDurationSeconds > 0
            ? s.activeSessionDurationSeconds
            : resolveConfiguredDurationSeconds(s);
        const completedAtIso = new Date(s.targetEndMs).toISOString();

        const record: TimerSessionRecord = {
          id: makeCompletionId(),
          mode: s.mode,
          phase: s.mode === 'pomodoro' ? s.pomodoroPhase : 'focus',
          durationSeconds: completedDuration,
          completedAt: completedAtIso,
        };
        const nextHistory = [record, ...s.sessionHistory].slice(
          0,
          MAX_HISTORY_RECORDS,
        );

        if (s.mode === 'pomodoro') {
          const nextCycles =
            s.pomodoroPhase === 'work'
              ? s.completedCycles + 1
              : s.completedCycles;
          const nextPhase = getNextPomodoroPhase(
            s.pomodoroPhase,
            nextCycles,
            s.pomodoroConfig.sessionsBeforeLongBreak,
          );
          const nextSecs = resolvePomodoroPhaseSeconds(
            nextPhase,
            s.pomodoroConfig,
          );
          const shouldAutoStart =
            s.pomodoroConfig.autoTransition && !recoveredAfterRestart;
          const copy = buildCompletionCopy({
            mode: 'pomodoro',
            completedPhase: s.pomodoroPhase,
            nextPomodoroPhase: nextPhase,
            autoStarted: shouldAutoStart,
          });
          const notice: TimerCompletionNotice = {
            id: makeCompletionId(),
            token: completionToken,
            mode: 'pomodoro',
            phase: s.pomodoroPhase,
            title: copy.title,
            message: copy.message,
            completedAt: completedAtIso,
            recoveredAfterRestart,
          };

          set({
            status: shouldAutoStart ? 'running' : 'idle',
            pomodoroPhase: nextPhase,
            completedCycles: nextCycles,
            remainingSeconds: nextSecs,
            activeSessionDurationSeconds: nextSecs,
            targetEndMs: shouldAutoStart ? nowMs + nextSecs * 1000 : null,
            lastNotifiedToken: completionToken,
            completionNotice: notice,
            sessionHistory: nextHistory,
          });

          if (!recoveredAfterRestart) {
            if (s.soundEnabled) playTimerCompletionChime();
            if (s.browserNotificationsEnabled) {
              sendDesktopTimerNotification({
                title: copy.title,
                body: copy.message,
                tag: completionToken,
              });
            }
          }
          return;
        }

        // Focus countdown completion
        const focusDurationSecs = Math.max(
          1,
          s.focusDurationSeconds || s.focusDurationMinutes * 60,
        );
        const copy = buildCompletionCopy({
          mode: 'focus',
          completedPhase: 'focus',
        });
        const notice: TimerCompletionNotice = {
          id: makeCompletionId(),
          token: completionToken,
          mode: 'focus',
          phase: 'focus',
          title: copy.title,
          message: copy.message,
          completedAt: completedAtIso,
          recoveredAfterRestart,
        };

        set({
          status: 'idle',
          focusCompletedSessions: s.focusCompletedSessions + 1,
          remainingSeconds: focusDurationSecs,
          activeSessionDurationSeconds: focusDurationSecs,
          targetEndMs: null,
          lastNotifiedToken: completionToken,
          completionNotice: notice,
          sessionHistory: nextHistory,
        });

        if (!recoveredAfterRestart) {
          if (s.soundEnabled) playTimerCompletionChime();
          if (s.browserNotificationsEnabled) {
            sendDesktopTimerNotification({
              title: copy.title,
              body: copy.message,
              tag: completionToken,
            });
          }
        }
      },

      dismissCompletionNotice: () => {
        set({ completionNotice: null });
      },

      clearSessionHistory: () => {
        set({ sessionHistory: [] });
      },

      saveStopwatchEntry: (nowMs = Date.now()) => {
        const s = get();
        if (s.mode !== 'focus' || s.focusVariant !== 'stopwatch') return;
        const added =
          s.status === 'running' && s.stopwatchStartedAtMs !== null
            ? Math.max(0, nowMs - s.stopwatchStartedAtMs)
            : 0;
        const totalSeconds = Math.floor(
          (s.stopwatchAccumulatedMs + added) / 1000,
        );
        if (totalSeconds <= 0) return;

        const record: TimerSessionRecord = {
          id: makeCompletionId(),
          mode: 'focus',
          phase: 'stopwatch',
          durationSeconds: totalSeconds,
          completedAt: new Date(nowMs).toISOString(),
        };
        set({
          status: 'idle',
          elapsedSeconds: 0,
          stopwatchAccumulatedMs: 0,
          stopwatchStartedAtMs: null,
          sessionHistory: [record, ...s.sessionHistory].slice(
            0,
            MAX_HISTORY_RECORDS,
          ),
        });
      },
    }),
    {
      name: 'kreotion-productivity-timer',
      partialize: (state) => ({
        mode: state.mode,
        focusVariant: state.focusVariant,
        status: state.status,
        focusDurationMinutes: state.focusDurationMinutes,
        focusDurationSeconds: state.focusDurationSeconds,
        pomodoroConfig: state.pomodoroConfig,
        pomodoroPhase: state.pomodoroPhase,
        completedCycles: state.completedCycles,
        focusCompletedSessions: state.focusCompletedSessions,
        activeSessionDurationSeconds: state.activeSessionDurationSeconds,
        remainingSeconds: state.remainingSeconds,
        targetEndMs: state.targetEndMs,
        elapsedSeconds: state.elapsedSeconds,
        stopwatchAccumulatedMs: state.stopwatchAccumulatedMs,
        stopwatchStartedAtMs: state.stopwatchStartedAtMs,
        browserNotificationsEnabled: state.browserNotificationsEnabled,
        soundEnabled: state.soundEnabled,
        lastNotifiedToken: state.lastNotifiedToken,
        sessionHistory: state.sessionHistory,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // Delay microtask slightly so Zustand state reference is attached cleanly
        queueMicrotask(() => {
          useProductivityStore
            .getState()
            .tick(Date.now(), { recoveredAfterRestart: true });
        });
      },
    },
  ),
);
