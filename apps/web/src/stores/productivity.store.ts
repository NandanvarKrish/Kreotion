import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type TimerMode = 'focus' | 'pomodoro';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type PomodoroPhase = 'work' | 'short-break' | 'long-break';

const POMODORO_SECONDS: Record<PomodoroPhase, number> = {
  work: 25 * 60,
  'short-break': 5 * 60,
  'long-break': 15 * 60,
};

interface ProductivityState {
  timerOpen: boolean;
  mode: TimerMode;
  status: TimerStatus;
  focusDurationMinutes: number;
  pomodoroPhase: PomodoroPhase;
  completedCycles: number;
  remainingSeconds: number;
  targetEndMs: number | null;
  setTimerOpen: (open: boolean) => void;
  openTimer: (mode: TimerMode) => void;
  selectMode: (mode: TimerMode) => void;
  setFocusDuration: (minutes: number) => void;
  startTimer: () => void;
  pauseTimer: () => void;
  resetTimer: () => void;
  skipPomodoroPhase: () => void;
  tick: () => void;
}

function durationForMode(
  mode: TimerMode,
  focusMinutes: number,
  pomodoroPhase: PomodoroPhase,
): number {
  return mode === 'focus' ? focusMinutes * 60 : POMODORO_SECONDS[pomodoroPhase];
}

export const useProductivityStore = create<ProductivityState>()(
  persist(
    (set, get) => ({
      timerOpen: false,
      mode: 'focus',
      status: 'idle',
      focusDurationMinutes: 25,
      pomodoroPhase: 'work',
      completedCycles: 0,
      remainingSeconds: 25 * 60,
      targetEndMs: null,
      setTimerOpen: (timerOpen) => {
        set({ timerOpen });
      },
      openTimer: (mode) => {
        const s = get();
        if (s.mode !== mode) {
          const nextSecs = durationForMode(
            mode,
            s.focusDurationMinutes,
            'work',
          );
          set({
            timerOpen: true,
            mode,
            status: 'idle',
            pomodoroPhase: 'work',
            remainingSeconds: nextSecs,
            targetEndMs: null,
          });
          return;
        }
        set({ timerOpen: true });
      },
      selectMode: (mode) => {
        const s = get();
        const nextSecs = durationForMode(mode, s.focusDurationMinutes, 'work');
        set({
          mode,
          status: 'idle',
          pomodoroPhase: 'work',
          remainingSeconds: nextSecs,
          targetEndMs: null,
        });
      },
      setFocusDuration: (minutes) => {
        const clamped = Math.max(1, Math.min(180, Math.round(minutes)));
        set((s) => ({
          focusDurationMinutes: clamped,
          ...(s.mode === 'focus' && s.status !== 'running'
            ? { remainingSeconds: clamped * 60, status: 'idle', targetEndMs: null }
            : {}),
        }));
      },
      startTimer: () => {
        const s = get();
        const base =
          s.remainingSeconds > 0
            ? s.remainingSeconds
            : durationForMode(s.mode, s.focusDurationMinutes, s.pomodoroPhase);
        set({
          status: 'running',
          remainingSeconds: base,
          targetEndMs: Date.now() + base * 1000,
        });
      },
      pauseTimer: () => {
        const s = get();
        if (s.status !== 'running') return;
        const left = s.targetEndMs
          ? Math.max(0, Math.ceil((s.targetEndMs - Date.now()) / 1000))
          : s.remainingSeconds;
        set({
          status: 'paused',
          remainingSeconds: left,
          targetEndMs: null,
        });
      },
      resetTimer: () => {
        const s = get();
        set({
          status: 'idle',
          remainingSeconds: durationForMode(
            s.mode,
            s.focusDurationMinutes,
            s.pomodoroPhase,
          ),
          targetEndMs: null,
        });
      },
      skipPomodoroPhase: () => {
        const s = get();
        if (s.mode !== 'pomodoro') return;
        let nextPhase: PomodoroPhase = 'work';
        let nextCycles = s.completedCycles;
        if (s.pomodoroPhase === 'work') {
          nextCycles += 1;
          nextPhase = nextCycles % 4 === 0 ? 'long-break' : 'short-break';
        } else {
          nextPhase = 'work';
        }
        set({
          pomodoroPhase: nextPhase,
          completedCycles: nextCycles,
          status: 'idle',
          remainingSeconds: POMODORO_SECONDS[nextPhase],
          targetEndMs: null,
        });
      },
      tick: () => {
        const s = get();
        if (s.status !== 'running' || !s.targetEndMs) return;
        const left = Math.max(0, Math.ceil((s.targetEndMs - Date.now()) / 1000));
        if (left > 0) {
          if (left !== s.remainingSeconds) {
            set({ remainingSeconds: left });
          }
          return;
        }

        if (s.mode === 'pomodoro') {
          const nextCycles =
            s.pomodoroPhase === 'work' ? s.completedCycles + 1 : s.completedCycles;
          const nextPhase: PomodoroPhase =
            s.pomodoroPhase === 'work'
              ? nextCycles % 4 === 0
                ? 'long-break'
                : 'short-break'
              : 'work';
          set({
            status: 'idle',
            pomodoroPhase: nextPhase,
            completedCycles: nextCycles,
            remainingSeconds: POMODORO_SECONDS[nextPhase],
            targetEndMs: null,
          });
        } else {
          set({
            status: 'idle',
            completedCycles: s.completedCycles + 1,
            remainingSeconds: s.focusDurationMinutes * 60,
            targetEndMs: null,
          });
        }
      },
    }),
    {
      name: 'kreotion-productivity-timer',
      partialize: (state) => ({
        mode: state.mode,
        focusDurationMinutes: state.focusDurationMinutes,
        pomodoroPhase: state.pomodoroPhase,
        completedCycles: state.completedCycles,
      }),
    },
  ),
);
