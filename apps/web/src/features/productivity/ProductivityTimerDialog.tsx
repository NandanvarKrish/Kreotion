import * as React from 'react';
import { Pause, Play, RotateCcw, SkipForward, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  useProductivityStore,
  type PomodoroPhase,
} from '@/stores/productivity.store';
import { cn } from '@/lib/utils';

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const PHASE_LABEL: Record<PomodoroPhase, string> = {
  work: 'Focus Interval (25m)',
  'short-break': 'Short Break (5m)',
  'long-break': 'Long Break (15m)',
};

export function ProductivityTimerDialog() {
  const open = useProductivityStore((s) => s.timerOpen);
  const setOpen = useProductivityStore((s) => s.setTimerOpen);
  const mode = useProductivityStore((s) => s.mode);
  const status = useProductivityStore((s) => s.status);
  const focusDurationMinutes = useProductivityStore((s) => s.focusDurationMinutes);
  const pomodoroPhase = useProductivityStore((s) => s.pomodoroPhase);
  const completedCycles = useProductivityStore((s) => s.completedCycles);
  const remainingSeconds = useProductivityStore((s) => s.remainingSeconds);
  const selectMode = useProductivityStore((s) => s.selectMode);
  const setFocusDuration = useProductivityStore((s) => s.setFocusDuration);
  const startTimer = useProductivityStore((s) => s.startTimer);
  const pauseTimer = useProductivityStore((s) => s.pauseTimer);
  const resetTimer = useProductivityStore((s) => s.resetTimer);
  const skipPomodoroPhase = useProductivityStore((s) => s.skipPomodoroPhase);
  const tick = useProductivityStore((s) => s.tick);

  React.useEffect(() => {
    if (status !== 'running') return;
    const interval = window.setInterval(() => {
      tick();
    }, 250);
    return () => {
      window.clearInterval(interval);
    };
  }, [status, tick]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-accent" />
            <span>
              {mode === 'pomodoro' ? 'Pomodoro Timer' : 'Focus Timer'}
            </span>
          </DialogTitle>
          <DialogDescription>
            {mode === 'pomodoro'
              ? 'Structured 25m deep-work sprints paired with 5m/15m breaks.'
              : 'Distraction-free countdown timer while editing inside Kreotion.'}
          </DialogDescription>
        </DialogHeader>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-surface p-1">
          <button
            type="button"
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

        {/* Countdown Display */}
        <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface/60 py-8">
          {mode === 'pomodoro' && (
            <Badge variant="outline" className="mb-2 text-[11px]">
              {PHASE_LABEL[pomodoroPhase]}
            </Badge>
          )}
          <div
            className="font-mono text-5xl font-bold tracking-tight text-foreground"
            data-testid="timer-countdown"
          >
            {formatCountdown(remainingSeconds)}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Completed sessions: {completedCycles}
          </p>
        </div>

        {/* Focus Preset Durations */}
        {mode === 'focus' && (
          <div className="flex items-center justify-center gap-1.5">
            {[15, 25, 45, 60].map((mins) => (
              <Button
                key={mins}
                type="button"
                variant={focusDurationMinutes === mins ? 'secondary' : 'outline'}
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
        <div className="flex items-center justify-center gap-2">
          {status === 'running' ? (
            <Button type="button" onClick={pauseTimer} className="min-w-[110px]">
              <Pause className="h-4 w-4" />
              Pause
            </Button>
          ) : (
            <Button type="button" onClick={startTimer} className="min-w-[110px]">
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

          {mode === 'pomodoro' && (
            <Button
              type="button"
              variant="ghost"
              onClick={skipPomodoroPhase}
              aria-label="Skip Pomodoro phase"
            >
              <SkipForward className="h-4 w-4" />
              Skip
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
