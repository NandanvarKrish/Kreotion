import { BellRing, Play, Timer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useProductivityStore } from '@/stores/productivity.store';

interface TimerCompletionBannerProps {
  floating?: boolean;
}

export function TimerCompletionBanner({
  floating = false,
}: TimerCompletionBannerProps) {
  const notice = useProductivityStore((s) => s.completionNotice);
  const status = useProductivityStore((s) => s.status);
  const timerOpen = useProductivityStore((s) => s.timerOpen);
  const dismissCompletionNotice = useProductivityStore(
    (s) => s.dismissCompletionNotice,
  );
  const openTimer = useProductivityStore((s) => s.openTimer);
  const startTimer = useProductivityStore((s) => s.startTimer);

  if (!notice) return null;
  if (floating && timerOpen) return null;

  const formattedTime = new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(notice.completedAt));

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="timer-completion-notice"
      className={
        floating
          ? 'fixed right-4 bottom-4 z-50 flex w-[min(360px,calc(100vw-2rem))] items-start justify-between gap-3 rounded-xl border border-border bg-background p-3.5 shadow-overlay'
          : 'flex items-start justify-between gap-3 rounded-xl border border-accent/30 bg-accent/5 p-3 text-xs'
      }
    >
      <div className="flex min-w-0 items-start gap-2.5">
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-accent/15 text-accent">
          <BellRing className="h-4 w-4" />
        </div>
        <div className="min-w-0 space-y-1">
          <p className="text-[13px] font-semibold text-foreground">
            {notice.title}
          </p>
          <p className="text-xs text-muted-foreground">
            {notice.message}{' '}
            <span className="text-muted-foreground/80">
              ({notice.recoveredAfterRestart ? `Finished at ${formattedTime} while closed` : formattedTime})
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {floating && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  openTimer(notice.mode);
                }}
              >
                <Timer className="h-3.5 w-3.5" />
                Open timer
              </Button>
            )}
            {status === 'idle' && notice.mode === 'pomodoro' && (
              <Button
                type="button"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => {
                  startTimer();
                }}
              >
                <Play className="h-3 w-3" />
                Start next
              </Button>
            )}
          </div>
        </div>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label="Dismiss timer notification"
        onClick={dismissCompletionNotice}
      >
        <X className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
