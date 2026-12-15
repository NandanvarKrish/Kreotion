import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ProductivityTimerDialog } from '@/features/productivity/ProductivityTimerDialog';
import { TimerCompletionBanner } from '@/features/productivity/TimerCompletionBanner';
import {
  DEFAULT_POMODORO_CONFIG,
  formatTimerClock,
  useProductivityStore,
} from '@/stores/productivity.store';

function resetTimerStore() {
  window.localStorage.removeItem('kreotion-productivity-timer');
  useProductivityStore.setState({
    timerOpen: false,
    mode: 'focus',
    focusVariant: 'countdown',
    status: 'idle',
    focusDurationMinutes: 25,
    focusDurationSeconds: 1500,
    pomodoroConfig: { ...DEFAULT_POMODORO_CONFIG },
    pomodoroPhase: 'work',
    completedCycles: 0,
    focusCompletedSessions: 0,
    activeSessionDurationSeconds: 1500,
    remainingSeconds: 1500,
    targetEndMs: null,
    elapsedSeconds: 0,
    stopwatchAccumulatedMs: 0,
    stopwatchStartedAtMs: null,
    browserNotificationsEnabled: false,
    soundEnabled: false,
    pendingModeSwitch: null,
    lastNotifiedToken: null,
    completionNotice: null,
    sessionHistory: [],
  });
}

describe('Focus Timer & Pomodoro Timer Engine + UI', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-15T10:00:00.000Z'));
    resetTimerStore();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('supports custom HH:MM:SS focus countdown, timestamp accuracy across background intervals, pause, resume, and reset', () => {
    useProductivityStore.setState({ timerOpen: true });

    render(
      <TooltipProvider>
        <ProductivityTimerDialog />
        <TimerCompletionBanner floating />
      </TooltipProvider>,
    );

    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('25:00');
    expect(formatTimerClock(3723)).toBe('01:02:03');

    // Open settings & configure 1h 2m 3s
    fireEvent.click(screen.getByRole('button', { name: /Settings/i }));
    fireEvent.change(screen.getByLabelText('Focus hours'), {
      target: { value: '1' },
    });
    fireEvent.change(screen.getByLabelText('Focus minutes'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Focus seconds'), {
      target: { value: '3' },
    });

    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:02:03');

    // Start countdown
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(useProductivityStore.getState().status).toBe('running');

    // Simulate background clock jump of 63 seconds + visibilitychange catch-up
    act(() => {
      vi.setSystemTime(new Date('2026-12-15T10:01:03.000Z'));
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      });
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:01:00');

    // Pause -> clock advances while paused must not reduce remaining time
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(useProductivityStore.getState().status).toBe('paused');
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:01:00');

    // Resume and Reset
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(useProductivityStore.getState().status).toBe('running');
    fireEvent.click(screen.getByRole('button', { name: 'Reset timer' }));
    expect(useProductivityStore.getState().status).toBe('idle');
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:02:03');
  });

  it('supports Stopwatch mode in Focus Timer with real elapsed tracking, pause/resume, save to history, and reset', () => {
    useProductivityStore.setState({ timerOpen: true });

    render(
      <TooltipProvider>
        <ProductivityTimerDialog />
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Stopwatch' }));
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00');

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => {
      vi.advanceTimersByTime(45_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:45');

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:45');

    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    act(() => {
      vi.advanceTimersByTime(20_000);
    });
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('01:05');

    // Save stopwatch session to real history
    fireEvent.click(screen.getByRole('button', { name: /Save session/i }));
    expect(useProductivityStore.getState().sessionHistory).toHaveLength(1);
    expect(useProductivityStore.getState().sessionHistory[0]?.durationSeconds).toBe(
      65,
    );
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('00:00');
  });

  it('handles customizable Pomodoro intervals, long breaks, cycle reset, and auto-transition without duplicate notifications', () => {
    const requestPermission = vi.fn().mockResolvedValue('granted');
    const notificationSpy = vi.fn();

    class MockNotification {
      static permission: NotificationPermission = 'default';
      static requestPermission = requestPermission;
      onclick: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        notificationSpy(title, options);
      }
      close() {}
    }

    vi.stubGlobal('Notification', MockNotification);

    useProductivityStore.setState({ timerOpen: true, mode: 'pomodoro' });

    render(
      <TooltipProvider>
        <ProductivityTimerDialog />
      </TooltipProvider>,
    );

    // Permission is NOT requested automatically before explicit opt-in
    expect(requestPermission).not.toHaveBeenCalled();

    // Open Settings and customize Pomodoro + enable auto-transition + desktop alerts
    fireEvent.click(screen.getByRole('button', { name: /Settings/i }));
    fireEvent.change(screen.getByLabelText('Pomodoro work minutes'), {
      target: { value: '10' },
    });
    fireEvent.change(screen.getByLabelText('Pomodoro short break minutes'), {
      target: { value: '2' },
    });
    fireEvent.change(screen.getByLabelText('Pomodoro long break minutes'), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText('Sessions before long break'), {
      target: { value: '2' },
    });
    fireEvent.click(
      screen.getByLabelText('Auto-transition Pomodoro sessions'),
    );

    // Opt in to desktop alerts
    MockNotification.permission = 'granted';
    useProductivityStore.getState().setBrowserNotificationsEnabled(true);

    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('10:00');

    // Start Session 1 (10m Work)
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    const targetEnd1 = useProductivityStore.getState().targetEndMs ?? 0;
    expect(targetEnd1).toBeGreaterThan(0);

    // Trigger completion and verify multiple rapid ticks do NOT send duplicate notifications
    act(() => {
      useProductivityStore.getState().tick(targetEnd1);
      useProductivityStore.getState().tick(targetEnd1);
      useProductivityStore.getState().tick(targetEnd1 + 100);
    });

    expect(notificationSpy).toHaveBeenCalledTimes(1);
    expect(useProductivityStore.getState().pomodoroPhase).toBe('short-break');
    expect(useProductivityStore.getState().completedCycles).toBe(1);
    // Auto-transition kept status running for the 2m short break
    expect(useProductivityStore.getState().status).toBe('running');
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('02:00');
    expect(screen.getByTestId('timer-completion-notice')).toHaveTextContent(
      'Work interval complete',
    );

    // Complete short break -> transitions back to work (Session 2 of 2)
    const breakEnd = useProductivityStore.getState().targetEndMs ?? 0;
    expect(breakEnd).toBeGreaterThan(0);
    act(() => {
      useProductivityStore.getState().tick(breakEnd);
    });
    expect(notificationSpy).toHaveBeenCalledTimes(2);
    expect(useProductivityStore.getState().pomodoroPhase).toBe('work');

    // Complete Session 2 -> triggers Long Break (8m) after 2 work sessions!
    const workEnd2 = useProductivityStore.getState().targetEndMs ?? 0;
    expect(workEnd2).toBeGreaterThan(0);
    act(() => {
      useProductivityStore.getState().tick(workEnd2);
    });
    expect(useProductivityStore.getState().pomodoroPhase).toBe('long-break');
    expect(useProductivityStore.getState().completedCycles).toBe(2);
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('08:00');

    // Reset cycle returns cleanly to Work Session 1 (10:00, 0 cycles)
    fireEvent.click(
      screen.getByRole('button', { name: 'Reset Pomodoro cycle' }),
    );
    expect(useProductivityStore.getState().pomodoroPhase).toBe('work');
    expect(useProductivityStore.getState().completedCycles).toBe(0);
    expect(useProductivityStore.getState().status).toBe('idle');
    expect(screen.getByTestId('timer-countdown')).toHaveTextContent('10:00');
  });

  it('recovers active and expired timers cleanly across application restarts without duplicate runs', () => {
    const startMs = Date.now();
    // Scenario 1: Still running after reload (e.g. 120s remaining)
    useProductivityStore.setState({
      mode: 'focus',
      focusVariant: 'countdown',
      status: 'running',
      focusDurationMinutes: 10,
      focusDurationSeconds: 600,
      activeSessionDurationSeconds: 600,
      remainingSeconds: 600,
      targetEndMs: startMs + 120_000,
    });

    act(() => {
      useProductivityStore
        .getState()
        .tick(startMs, { recoveredAfterRestart: true });
    });

    expect(useProductivityStore.getState().status).toBe('running');
    expect(useProductivityStore.getState().remainingSeconds).toBe(120);

    // Scenario 2: App reopened after targetEndMs passed while closed -> completes once, sets idle, no fake auto-chain
    useProductivityStore.setState({
      mode: 'pomodoro',
      pomodoroConfig: { ...DEFAULT_POMODORO_CONFIG, autoTransition: true },
      pomodoroPhase: 'work',
      status: 'running',
      activeSessionDurationSeconds: 1500,
      targetEndMs: startMs - 60_000,
      lastNotifiedToken: null,
    });

    act(() => {
      useProductivityStore
        .getState()
        .tick(startMs, { recoveredAfterRestart: true });
    });

    const recovered = useProductivityStore.getState();
    expect(recovered.status).toBe('idle');
    expect(recovered.pomodoroPhase).toBe('short-break');
    expect(recovered.completedCycles).toBe(1);
    expect(recovered.completionNotice?.recoveredAfterRestart).toBe(true);
    expect(recovered.sessionHistory).toHaveLength(1);
  });

  it('guards active timer when user clicks another mode tab until confirmed', () => {
    useProductivityStore.setState({ timerOpen: true, mode: 'focus' });

    render(
      <TooltipProvider>
        <ProductivityTimerDialog />
      </TooltipProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Pomodoro Timer' }));

    expect(
      screen.getByText(/Active timer running\. Stop & switch to Pomodoro\?/i),
    ).toBeInTheDocument();

    // Keeping current session cancels switch
    fireEvent.click(screen.getByRole('button', { name: 'Keep' }));
    expect(useProductivityStore.getState().mode).toBe('focus');
    expect(useProductivityStore.getState().status).toBe('running');

    // Confirming switch transitions cleanly
    fireEvent.click(screen.getByRole('tab', { name: 'Pomodoro Timer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Switch' }));
    expect(useProductivityStore.getState().mode).toBe('pomodoro');
    expect(useProductivityStore.getState().status).toBe('idle');
  });
});
