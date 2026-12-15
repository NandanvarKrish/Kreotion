import * as React from 'react';
import {
  CheckCircle2,
  Clock,
  History,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Settings2,
  SkipForward,
  Timer,
  Trash2,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { TimerCompletionBanner } from '@/features/productivity/TimerCompletionBanner';
import { TimerSettingsPanel } from '@/features/productivity/TimerSettingsPanel';
import {
  formatTimerClock,
  resolvePomodoroPhaseSeconds,
  useProductivityStore,
  type PomodoroConfig,
  type PomodoroPhase,
} from '@/stores/productivity.store';
import { cn } from '@/lib/utils';

let activeEngineLoopCount = 0;

function describePomodoroPhase(
  phase: PomodoroPhase,
  config: PomodoroConfig,
): string {
  switch (phase) {
    case 'work':
      return `Work Session (${String(config.workMinutes)}m)`;
    case 'short-break':
      return `Short Break (${String(config.shortBreakMinutes)}m)`;
    case 'long-break':
      return `Long Break (${String(config.longBreakMinutes)}m)`;
  }
}

export function ProductivityTimerDialog() {
  const open = useProductivityStore((s) => s.timerOpen);
  const setOpen = useProductivityStore((s) => s.setTimerOpen);
  const mode = useProductivityStore((s) => s.mode);
  const focusVariant = useProductivityStore((s) => s.focusVariant);
  const status = useProductivityStore((s) => s.status);
  const focusDurationSeconds = useProductivityStore((s) => s.focusDurationSeconds);
  const pomodoroConfig = useProductivityStore((s) => s.pomodoroConfig);
  const pomodoroPhase = useProductivityStore((s) => s.pomodoroPhase);
  const completedCycles = useProductivityStore((s) => s.completedCycles);
  const focusCompletedSessions = useProductivityStore(
    (s) => s.focusCompletedSessions,
  );
  const activeSessionDurationSeconds = useProductivityStore(
    (s) => s.activeSessionDurationSeconds,
  );
  const remainingSeconds = useProductivityStore((s) => s.remainingSeconds);
  const elapsedSeconds = useProductivityStore((s) => s.elapsedSeconds);
  const pendingModeSwitch = useProductivityStore((s) => s.pendingModeSwitch);
  const sessionHistory = useProductivityStore((s) => s.sessionHistory);

  const selectMode = useProductivityStore((s) => s.selectMode);
  const confirmModeSwitch = useProductivityStore((s) => s.confirmModeSwitch);
  const cancelModeSwitch = useProductivityStore((s) => s.cancelModeSwitch);
  const setFocusVariant = useProductivityStore((s) => s.setFocusVariant);
  const setFocusDuration = useProductivityStore((s) => s.setFocusDuration);
  const startTimer = useProductivityStore((s) => s.startTimer);
  const pauseTimer = useProductivityStore((s) => s.pauseTimer);
  const resetTimer = useProductivityStore((s) => s.resetTimer);
  const resetPomodoroCycle = useProductivityStore((s) => s.resetPomodoroCycle);
  const skipPomodoroPhase = useProductivityStore((s) => s.skipPomodoroPhase);
  const saveStopwatchEntry = useProductivityStore((s) => s.saveStopwatchEntry);
  const clearSessionHistory = useProductivityStore((s) => s.clearSessionHistory);
  const tick = useProductivityStore((s) => s.tick);

  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const originalTitleRef = React.useRef<string | null>(null);

  // Centralized single-interval runner + background visibility/focus catch-up
  React.useEffect(() => {
    if (status !== 'running') return;
    if (activeEngineLoopCount > 0) return;

    activeEngineLoopCount += 1;
    const syncNow = () => {
      useProductivityStore.getState().tick(Date.now());
    };

    const interval = window.setInterval(syncNow, 250);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncNow);

    return () => {
      activeEngineLoopCount = Math.max(0, activeEngineLoopCount - 1);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncNow);
    };
  }, [status, tick]);

  // Reflect active timer in browser tab title and restore cleanly on pause/stop
  React.useEffect(() => {
    if (typeof document === 'undefined') return;
    if (status === 'running') {
      if (originalTitleRef.current === null) {
        originalTitleRef.current = document.title;
      }
      const clock =
        mode === 'focus' && focusVariant === 'stopwatch'
          ? formatTimerClock(elapsedSeconds)
          : formatTimerClock(remainingSeconds);
      const label =
        mode === 'pomodoro'
          ? pomodoroPhase === 'work'
            ? 'Work'
            : pomodoroPhase === 'short-break'
              ? 'Break'
              : 'Long Break'
          : focusVariant === 'stopwatch'
            ? 'Stopwatch'
            : 'Focus';
      document.title = `${clock} · ${label} — KREOTION`;
      return;
    }

    if (originalTitleRef.current !== null) {
      document.title = originalTitleRef.current;
      originalTitleRef.current = null;
    }
  }, [elapsedSeconds, focusVariant, mode, pomodoroPhase, remainingSeconds, status]);

  React.useEffect(() => {
    return () => {
      if (typeof document !== 'undefined' && originalTitleRef.current !== null) {
        document.title = originalTitleRef.current;
        originalTitleRef.current = null;
      }
    };
  }, []);

  const totalDurationSeconds = React.useMemo(() => {
    if (status !== 'idle' && activeSessionDurationSeconds > 0) {
      return activeSessionDurationSeconds;
    }
    if (mode === 'pomodoro') {
      return resolvePomodoroPhaseSeconds(pomodoroPhase, pomodoroConfig);
    }
    return Math.max(1, focusDurationSeconds);
  }, [
    activeSessionDurationSeconds,
    focusDurationSeconds,
    mode,
    pomodoroConfig,
    pomodoroPhase,
    status,
  ]);

  const isStopwatch = mode === 'focus' && focusVariant === 'stopwatch';
  const progressRatio = isStopwatch
    ? 0
    : Math.max(
        0,
        Math.min(
          1,
          (totalDurationSeconds - remainingSeconds) / totalDurationSeconds,
        ),
      );
  const progressPercent = Math.round(progressRatio * 100);

  const cycleSpan = Math.max(1, pomodoroConfig.sessionsBeforeLongBreak);
  const cyclePosition =
    pomodoroPhase === 'work'
      ? (completedCycles % cycleSpan) + 1
      : completedCycles % cycleSpan === 0 && completedCycles > 0
        ? cycleSpan
        : completedCycles % cycleSpan;
  const filledCycleDots =
    completedCycles === 0
      ? 0
      : completedCycles % cycleSpan === 0 && pomodoroPhase === 'long-break'
        ? cycleSpan
        : completedCycles % cycleSpan;

  const displayTime = isStopwatch
    ? formatTimerClock(elapsedSeconds)
    : formatTimerClock(remainingSeconds);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-accent" />
            <span>
              {mode === 'pomodoro' ? 'Pomodoro Timer' : 'Focus Timer'}
            </span>
          </DialogTitle>
          <DialogDescription>
            {mode === 'pomodoro'
              ? `Work (${String(pomodoroConfig.workMinutes)}m) paired with short (${String(pomodoroConfig.shortBreakMinutes)}m) and long (${String(pomodoroConfig.longBreakMinutes)}m) breaks.`
              : isStopwatch
                ? 'Elapsed time stopwatch for open-ended deep-work sessions.'
                : 'Customizable countdown timer powered by wall-clock timestamps.'}
          </DialogDescription>
        </DialogHeader>

        {/* In-App Completion Notification Banner */}
        <TimerCompletionBanner />

        {/* Mode Switcher */}
        <div
          role="tablist"
          aria-label="Timer mode"
          className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'focus'}
            onClick={() => {
              selectMode('focus');
            }}
            className={cn(
              'rounded-md py-1.5 text-xs font-medium transition-colors',
              mode === 'focus'
                ? 'bg-background text-foreground shadow-subtle'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Focus Timer
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'pomodoro'}
            onClick={() => {
              selectMode('pomodoro');
            }}
            className={cn(
              'rounded-md py-1.5 text-xs font-medium transition-colors',
              mode === 'pomodoro'
                ? 'bg-background text-foreground shadow-subtle'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Pomodoro Timer
          </button>
        </div>

        {/* Active Session Guard Prompt when switching modes */}
        {pendingModeSwitch && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs">
            <span className="text-foreground">
              Active timer running. Stop &amp; switch to{' '}
              {pendingModeSwitch === 'pomodoro' ? 'Pomodoro' : 'Focus'}?
            </span>
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[11px]"
                onClick={cancelModeSwitch}
              >
                Keep
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={confirmModeSwitch}
              >
                Switch
              </Button>
            </div>
          </div>
        )}

        {/* Focus Variant Switcher (Countdown vs Stopwatch) */}
        {mode === 'focus' && (
          <div className="flex items-center justify-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={focusVariant === 'countdown' ? 'secondary' : 'ghost'}
              disabled={status === 'running'}
              onClick={() => {
                setFocusVariant('countdown');
              }}
              className="h-7 text-xs"
            >
              <Timer className="h-3.5 w-3.5" />
              Countdown
            </Button>
            <Button
              type="button"
              size="sm"
              variant={focusVariant === 'stopwatch' ? 'secondary' : 'ghost'}
              disabled={status === 'running'}
              onClick={() => {
                setFocusVariant('stopwatch');
              }}
              className="h-7 text-xs"
            >
              <Clock className="h-3.5 w-3.5" />
              Stopwatch
            </Button>
          </div>
        )}

        {/* Main Timer Display Card */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface/60 px-5 py-7">
          {mode === 'pomodoro' && (
            <div className="mb-3 flex flex-col items-center gap-2">
              <Badge
                variant={pomodoroPhase === 'work' ? 'accent' : 'secondary'}
                className="text-[11px]"
                data-testid="pomodoro-phase-badge"
              >
                {describePomodoroPhase(pomodoroPhase, pomodoroConfig)}
              </Badge>

              <div
                className="flex items-center gap-1.5"
                aria-label={`Cycle session ${String(cyclePosition)} of ${String(cycleSpan)}`}
              >
                {Array.from({ length: cycleSpan }, (_, idx) => {
                  const completed = idx < filledCycleDots;
                  const activeCurrent =
                    pomodoroPhase === 'work' && idx === filledCycleDots;
                  return (
                    <span
                      key={idx}
                      className={cn(
                        'h-2 w-2 rounded-full transition-colors',
                        completed
                          ? 'bg-accent'
                          : activeCurrent
                            ? 'ring-2 ring-accent bg-transparent'
                            : 'bg-border',
                      )}
                    />
                  );
                })}
                <span className="ml-1 text-[11px] text-muted-foreground">
                  {cyclePosition}/{cycleSpan}
                </span>
              </div>
            </div>
          )}

          {mode === 'focus' && (
            <Badge variant="outline" className="mb-2 text-[11px]">
              {isStopwatch ? 'Stopwatch' : 'Focus Countdown'}
            </Badge>
          )}

          <div
            className="font-mono text-5xl font-bold tracking-tight text-foreground tabular-nums"
            data-testid="timer-countdown"
          >
            {displayTime}
          </div>

          {!isStopwatch && (
            <div className="mt-4 w-full max-w-[260px] space-y-1">
              <div
                role="progressbar"
                aria-label="Timer progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressPercent}
                className="h-1.5 w-full overflow-hidden rounded-full bg-border-subtle"
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-200"
                  style={{ width: `${String(progressPercent)}%` }}
                />
              </div>
            </div>
          )}

          <p className="mt-2.5 text-xs text-muted-foreground">
            {mode === 'pomodoro'
              ? `Completed work sessions: ${String(completedCycles)}`
              : isStopwatch
                ? status === 'running'
                  ? 'Tracking elapsed focus time'
                  : 'Count up freely with pause & resume'
                : `Completed sessions: ${String(focusCompletedSessions)}`}
          </p>
        </div>

        {/* Focus Presets */}
        {mode === 'focus' && focusVariant === 'countdown' && (
          <div className="flex items-center justify-center gap-1.5">
            {[15, 25, 45, 60].map((mins) => (
              <Button
                key={mins}
                type="button"
                variant={
                  focusDurationSeconds === mins * 60 ? 'secondary' : 'outline'
                }
                size="sm"
                disabled={status === 'running'}
                onClick={() => {
                  setFocusDuration(mins);
                }}
              >
                {mins}m
              </Button>
            ))}
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {status === 'running' ? (
            <Button
              type="button"
              onClick={() => {
                pauseTimer();
              }}
              className="min-w-[112px]"
            >
              <Pause className="h-4 w-4" />
              Pause
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => {
                startTimer();
              }}
              className="min-w-[112px]"
            >
              <Play className="h-4 w-4" />
              {status === 'paused' ? 'Resume' : 'Start'}
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            onClick={resetTimer}
            aria-label="Reset timer"
          >
            <RotateCcw className="h-4 w-4" />
            Reset
          </Button>

          {isStopwatch && elapsedSeconds > 0 && (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                saveStopwatchEntry();
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
              Save session
            </Button>
          )}

          {mode === 'pomodoro' && (
            <>
              <Button
                type="button"
                variant="ghost"
                onClick={skipPomodoroPhase}
                aria-label="Skip Pomodoro phase"
              >
                <SkipForward className="h-4 w-4" />
                Skip
              </Button>
              <Button
                type="button"
                variant="ghost"
                onClick={resetPomodoroCycle}
                aria-label="Reset Pomodoro cycle"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reset cycle
              </Button>
            </>
          )}
        </div>

        {/* Footer Toggles: Settings & Completed History */}
        <div className="flex items-center justify-between border-t border-border-subtle pt-3">
          <Button
            type="button"
            size="sm"
            variant={settingsOpen ? 'secondary' : 'ghost'}
            onClick={() => {
              setSettingsOpen((v) => !v);
            }}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Settings
          </Button>

          <Button
            type="button"
            size="sm"
            variant={historyOpen ? 'secondary' : 'ghost'}
            onClick={() => {
              setHistoryOpen((v) => !v);
            }}
          >
            <History className="h-3.5 w-3.5" />
            History ({sessionHistory.length})
          </Button>
        </div>

        {settingsOpen && <TimerSettingsPanel />}

        {historyOpen && (
          <div
            className="space-y-2 rounded-xl border border-border bg-surface/50 p-3 text-xs"
            data-testid="timer-history-panel"
          >
            <div className="flex items-center justify-between">
              <span className="font-medium text-foreground">
                Completed sessions
              </span>
              {sessionHistory.length > 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px] text-muted-foreground hover:text-destructive"
                  onClick={clearSessionHistory}
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </Button>
              )}
            </div>

            {sessionHistory.length === 0 ? (
              <p className="py-2 text-center text-[11px] text-muted-foreground">
                Completed focus and Pomodoro sessions will appear here.
              </p>
            ) : (
              <ul className="max-h-40 space-y-1 overflow-y-auto">
                {sessionHistory.slice(0, 12).map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between rounded-md border border-border-subtle bg-background px-2.5 py-1.5"
                  >
                    <span className="font-medium text-foreground capitalize">
                      {item.mode === 'pomodoro'
                        ? `Pomodoro · ${item.phase.replace('-', ' ')}`
                        : item.phase === 'stopwatch'
                          ? 'Focus · Stopwatch'
                          : 'Focus · Countdown'}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {formatTimerClock(item.durationSeconds)} ·{' '}
                      {new Intl.DateTimeFormat(undefined, {
                        hour: 'numeric',
                        minute: '2-digit',
                      }).format(new Date(item.completedAt))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
