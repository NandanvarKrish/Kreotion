import * as React from 'react';
import { Bell, BellOff, Info, Volume2, VolumeX } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  getDesktopNotificationPermission,
  requestDesktopNotificationPermission,
  type DesktopNotificationPermission,
} from '@/features/productivity/timer-notifications';
import {
  splitSecondsToHMS,
  useProductivityStore,
} from '@/stores/productivity.store';

function clampIntInput(raw: string, fallback: number, min: number, max: number): number {
  if (raw.trim() === '') return min;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function TimerSettingsPanel() {
  const mode = useProductivityStore((s) => s.mode);
  const focusVariant = useProductivityStore((s) => s.focusVariant);
  const status = useProductivityStore((s) => s.status);
  const focusDurationSeconds = useProductivityStore((s) => s.focusDurationSeconds);
  const pomodoroConfig = useProductivityStore((s) => s.pomodoroConfig);
  const browserNotificationsEnabled = useProductivityStore(
    (s) => s.browserNotificationsEnabled,
  );
  const soundEnabled = useProductivityStore((s) => s.soundEnabled);
  const setFocusDurationHMS = useProductivityStore((s) => s.setFocusDurationHMS);
  const updatePomodoroConfig = useProductivityStore((s) => s.updatePomodoroConfig);
  const setBrowserNotificationsEnabled = useProductivityStore(
    (s) => s.setBrowserNotificationsEnabled,
  );
  const setSoundEnabled = useProductivityStore((s) => s.setSoundEnabled);

  const [permission, setPermission] =
    React.useState<DesktopNotificationPermission>(() =>
      getDesktopNotificationPermission(),
    );

  const hms = React.useMemo(
    () => splitSecondsToHMS(focusDurationSeconds),
    [focusDurationSeconds],
  );

  const isLocked = status === 'running';

  const handleToggleDesktopNotifications = async () => {
    if (browserNotificationsEnabled) {
      setBrowserNotificationsEnabled(false);
      return;
    }
    const result = await requestDesktopNotificationPermission();
    setPermission(result);
    if (result === 'granted') {
      setBrowserNotificationsEnabled(true);
    }
  };

  return (
    <div
      className="space-y-4 rounded-xl border border-border bg-surface/50 p-3.5 text-xs"
      data-testid="timer-settings-panel"
    >
      {mode === 'focus' && focusVariant === 'countdown' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-medium text-foreground">
              Custom countdown duration
            </span>
            {isLocked && (
              <span className="text-[11px] text-muted-foreground">
                Pause or reset to edit
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">Hours</span>
              <Input
                type="number"
                min={0}
                max={23}
                disabled={isLocked}
                aria-label="Focus hours"
                value={hms.hours}
                onChange={(e) => {
                  const nextH = clampIntInput(e.target.value, hms.hours, 0, 23);
                  setFocusDurationHMS(nextH, hms.minutes, hms.seconds);
                }}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">
                Minutes
              </span>
              <Input
                type="number"
                min={0}
                max={59}
                disabled={isLocked}
                aria-label="Focus minutes"
                value={hms.minutes}
                onChange={(e) => {
                  const nextM = clampIntInput(e.target.value, hms.minutes, 0, 59);
                  setFocusDurationHMS(hms.hours, nextM, hms.seconds);
                }}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">
                Seconds
              </span>
              <Input
                type="number"
                min={0}
                max={59}
                disabled={isLocked}
                aria-label="Focus seconds"
                value={hms.seconds}
                onChange={(e) => {
                  const nextS = clampIntInput(e.target.value, hms.seconds, 0, 59);
                  setFocusDurationHMS(hms.hours, hms.minutes, nextS);
                }}
              />
            </label>
          </div>
        </div>
      )}

      {mode === 'pomodoro' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-medium text-foreground">
              Pomodoro intervals
            </span>
            {status !== 'idle' && (
              <span className="text-[11px] text-muted-foreground">
                Applies cleanly on next reset/session
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">
                Work (min)
              </span>
              <Input
                type="number"
                min={1}
                max={180}
                aria-label="Pomodoro work minutes"
                value={pomodoroConfig.workMinutes}
                onChange={(e) => {
                  updatePomodoroConfig({
                    workMinutes: clampIntInput(
                      e.target.value,
                      pomodoroConfig.workMinutes,
                      1,
                      180,
                    ),
                  });
                }}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">
                Short break
              </span>
              <Input
                type="number"
                min={1}
                max={60}
                aria-label="Pomodoro short break minutes"
                value={pomodoroConfig.shortBreakMinutes}
                onChange={(e) => {
                  updatePomodoroConfig({
                    shortBreakMinutes: clampIntInput(
                      e.target.value,
                      pomodoroConfig.shortBreakMinutes,
                      1,
                      60,
                    ),
                  });
                }}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">
                Long break
              </span>
              <Input
                type="number"
                min={1}
                max={90}
                aria-label="Pomodoro long break minutes"
                value={pomodoroConfig.longBreakMinutes}
                onChange={(e) => {
                  updatePomodoroConfig({
                    longBreakMinutes: clampIntInput(
                      e.target.value,
                      pomodoroConfig.longBreakMinutes,
                      1,
                      90,
                    ),
                  });
                }}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-muted-foreground">
                Long after
              </span>
              <Input
                type="number"
                min={1}
                max={12}
                aria-label="Sessions before long break"
                value={pomodoroConfig.sessionsBeforeLongBreak}
                onChange={(e) => {
                  updatePomodoroConfig({
                    sessionsBeforeLongBreak: clampIntInput(
                      e.target.value,
                      pomodoroConfig.sessionsBeforeLongBreak,
                      1,
                      12,
                    ),
                  });
                }}
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border-subtle bg-background px-3 py-2">
            <div>
              <span className="block font-medium text-foreground">
                Auto-transition sessions
              </span>
              <span className="text-[11px] text-muted-foreground">
                Start breaks and next work intervals automatically
              </span>
            </div>
            <input
              type="checkbox"
              aria-label="Auto-transition Pomodoro sessions"
              className="h-4 w-4 rounded border-border accent-accent"
              checked={pomodoroConfig.autoTransition}
              onChange={(e) => {
                updatePomodoroConfig({ autoTransition: e.target.checked });
              }}
            />
          </label>
        </div>
      )}

      {/* Notification & Chime Controls */}
      <div className="space-y-2 border-t border-border-subtle pt-3">
        <span className="block font-medium text-foreground">Notifications</span>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={soundEnabled ? 'secondary' : 'outline'}
            onClick={() => {
              setSoundEnabled(!soundEnabled);
            }}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" />
            )}
            Sound chime: {soundEnabled ? 'On' : 'Off'}
          </Button>

          <Button
            type="button"
            size="sm"
            variant={
              browserNotificationsEnabled && permission === 'granted'
                ? 'secondary'
                : 'outline'
            }
            disabled={permission === 'unsupported' || permission === 'denied'}
            onClick={() => {
              void handleToggleDesktopNotifications();
            }}
          >
            {browserNotificationsEnabled && permission === 'granted' ? (
              <Bell className="h-3.5 w-3.5 text-accent" />
            ) : (
              <BellOff className="h-3.5 w-3.5" />
            )}
            {permission === 'unsupported' && 'Desktop alerts unsupported'}
            {permission === 'denied' && 'Desktop alerts blocked'}
            {(permission === 'default' || permission === 'granted') &&
              (browserNotificationsEnabled && permission === 'granted'
                ? 'Desktop alerts: On'
                : 'Enable desktop alerts')}
          </Button>
          {permission === 'denied' && (
            <Badge variant="outline" className="text-[10px]">
              In-app alerts still active
            </Badge>
          )}
        </div>

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            Remaining time uses wall-clock timestamps and recovers accurately after
            reload. Live desktop alerts and auto-transitions require the app tab
            to stay open.
          </span>
        </p>
      </div>
    </div>
  );
}
