import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Expand,
  Infinity as InfinityIcon,
  Lock,
  Minimize,
  Play,
  Plus,
  ScrollText,
  ShieldAlert,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  FocusSession,
  MicroStep,
  SessionMode,
  SoundMix,
} from '../types/monolith';
import type { ThemePalette } from '../utils/themes';
import {
  formatDurationLabel,
  formatTimer,
  isAnySoundActive,
  matchSoundPreset,
  toLocalDateKey,
} from '../utils/focusMath';
import { soundEngine } from '../audio/soundEngine';
import { KineticCanvas, type KineticPhase } from './KineticCanvas';

interface FocusViewProps {
  theme: ThemePalette;
  draftGoal: string;
  onDraftGoalChange: (val: string) => void;
  draftDurationMin: number;
  onDraftDurationMinChange: (min: number) => void;
  soundMix: SoundMix;
  isAudioPlaying: boolean;
  onToggleAudio: () => void;
  soundFxEnabled: boolean;
  onSessionSaved: (session: FocusSession) => void;
  onOpenReceipt: (session: FocusSession) => void;
  onOpenSoundTab: () => void;
  onRuntimeStateChange?: (state: { active: boolean; displaySeconds: number }) => void;
}

const PRESET_MINUTES = [15, 25, 50, 90] as const;
const HOLD_ABANDON_MS = 5000;

export function FocusView({
  theme,
  draftGoal,
  onDraftGoalChange,
  draftDurationMin,
  onDraftDurationMinChange,
  soundMix,
  isAudioPlaying,
  onToggleAudio,
  soundFxEnabled,
  onSessionSaved,
  onOpenReceipt,
  onOpenSoundTab,
  onRuntimeStateChange,
}: FocusViewProps) {
  const [mode, setMode] = useState<SessionMode>('timer');
  const [strictMode, setStrictMode] = useState<boolean>(true);
  const [microSteps, setMicroSteps] = useState<MicroStep[]>([]);
  const [newStepText, setNewStepText] = useState('');

  // Session runtime state
  const [phase, setPhase] = useState<KineticPhase>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [startedAt, setStartedAt] = useState<number>(0);
  const [breaches, setBreaches] = useState(0);
  const [totalBreachAwaySec, setTotalBreachAwaySec] = useState(0);
  const [lastBreachAwaySec, setLastBreachAwaySec] = useState<number | null>(null);
  const [showBreachOverlay, setShowBreachOverlay] = useState(false);
  const [fractureToken, setFractureToken] = useState(0);
  const [completedSession, setCompletedSession] = useState<FocusSession | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // 5-second Hold-to-Abandon state
  const [holdProgress, setHoldProgress] = useState(0); // 0..1
  const [isHoldingAbandon, setIsHoldingAbandon] = useState(false);
  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);
  const lastVibrateTickRef = useRef<number>(0);

  // Wake Lock & Visibility refs
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const hiddenAtRef = useRef<number | null>(null);
  const timerIntervalRef = useRef<number | null>(null);

  const targetSec = mode === 'timer' ? draftDurationMin * 60 : 0;
  const remainingSec = mode === 'timer' ? Math.max(0, targetSec - elapsedSec) : elapsedSec;

  useEffect(() => {
    onRuntimeStateChange?.({
      active: phase === 'focusing',
      displaySeconds: remainingSec,
    });
  }, [phase, remainingSec, onRuntimeStateChange]);

  const progress =
    phase === 'completed'
      ? 1
      : mode === 'timer'
        ? targetSec > 0
          ? Math.min(1, elapsedSec / targetSec)
          : 0
        : Math.min(1, elapsedSec / 3600);

  const releaseWakeLock = useCallback(async () => {
    if (wakeLockRef.current) {
      try {
        await wakeLockRef.current.release();
      } catch {
        // Ignore
      }
      wakeLockRef.current = null;
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen');
    } catch {
      // Graceful fallback when unsupported or battery saver blocks wake lock
    }
  }, []);

  const finalizeSession = useCallback(
    (completed: boolean, overrideElapsed?: number, overrideBreaches?: number, overrideAwaySec?: number) => {
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      void releaseWakeLock();

      const now = Date.now();
      const actualSec = Math.max(
        1,
        overrideElapsed ?? (mode === 'timer' && completed ? targetSec : elapsedSec)
      );
      const finalBreaches = overrideBreaches ?? breaches;
      const finalAway = overrideAwaySec ?? totalBreachAwaySec;
      const cleanGoal = draftGoal.trim() || 'Deep Focus Block';

      const session: FocusSession = {
        id: `sess-${now}-${Math.random().toString(36).slice(2, 7)}`,
        goal: cleanGoal,
        microSteps: microSteps.map((s) => ({ ...s })),
        mode,
        targetDurationSec: targetSec,
        actualDurationSec: actualSec,
        startedAt: startedAt || now - actualSec * 1000,
        endedAt: now,
        dateKey: toLocalDateKey(now),
        strictMode,
        breaches: finalBreaches,
        totalBreachAwaySec: finalAway,
        completed,
        status: completed && finalBreaches === 0 ? 'UNBROKEN' : 'BREACHED',
      };

      if (!completed) {
        setFractureToken((t) => t + 1);
        soundEngine.playUiSound('breach', soundFxEnabled);
      } else {
        soundEngine.playUiSound('complete', soundFxEnabled);
      }

      setCompletedSession(session);
      setPhase('completed');
      setShowBreachOverlay(false);
      onSessionSaved(session);
    },
    [
      breaches,
      draftGoal,
      elapsedSec,
      microSteps,
      mode,
      onSessionSaved,
      releaseWakeLock,
      soundFxEnabled,
      startedAt,
      strictMode,
      targetSec,
      totalBreachAwaySec,
    ]
  );

  // Accurate clock-based 250ms tick during focusing
  useEffect(() => {
    if (phase !== 'focusing') return;

    const tick = () => {
      const now = Date.now();
      const sec = Math.floor((now - startedAt) / 1000);
      if (mode === 'timer' && sec >= targetSec) {
        setElapsedSec(targetSec);
        finalizeSession(true, targetSec);
        return;
      }
      setElapsedSec(sec);
    };

    tick();
    timerIntervalRef.current = window.setInterval(tick, 250);

    return () => {
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [phase, startedAt, mode, targetSec, finalizeSession]);

  // Strict Mode Page Visibility breach detection
  useEffect(() => {
    if (phase !== 'focusing' || !strictMode) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current !== null) {
        const awaySec = Math.max(1, Math.round((Date.now() - hiddenAtRef.current) / 1000));
        hiddenAtRef.current = null;
        setBreaches((b) => b + 1);
        setTotalBreachAwaySec((t) => t + awaySec);
        setLastBreachAwaySec(awaySec);
        setShowBreachOverlay(true);
        setFractureToken((t) => t + 1);
        soundEngine.playUiSound('breach', soundFxEnabled);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate([120, 60, 120]);
          } catch {
            // Ignore
          }
        }
        void requestWakeLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [phase, strictMode, soundFxEnabled, requestWakeLock]);

  // Fullscreen listener & cleanup
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      void releaseWakeLock();
      if (holdRafRef.current !== null) {
        window.cancelAnimationFrame(holdRafRef.current);
      }
    };
  }, [releaseWakeLock]);

  const toggleFullscreen = async () => {
    soundEngine.playUiSound('tap', soundFxEnabled);
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Gracefully ignore in sandboxed iframes
    }
  };

  const handleAddMicroStep = () => {
    const trimmed = newStepText.trim();
    if (!trimmed || microSteps.length >= 4) return;
    soundEngine.playUiSound('tap', soundFxEnabled);
    setMicroSteps((prev) => [
      ...prev,
      { id: `step-${Date.now()}-${prev.length}`, text: trimmed, done: false },
    ]);
    setNewStepText('');
  };

  const handleToggleMicroStep = (id: string) => {
    soundEngine.playUiSound('toggle', soundFxEnabled);
    setMicroSteps((prev) =>
      prev.map((s) => (s.id === id ? { ...s, done: !s.done } : s))
    );
  };

  const handleRemoveMicroStep = (id: string) => {
    soundEngine.playUiSound('tap', soundFxEnabled);
    setMicroSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const handleStartSession = () => {
    if (!draftGoal.trim()) {
      setValidationError('Enter your single target before locking in.');
      soundEngine.playUiSound('breach', soundFxEnabled);
      return;
    }
    setValidationError(null);
    soundEngine.unlock();
    soundEngine.playUiSound('toggle', soundFxEnabled);
    setElapsedSec(0);
    setBreaches(0);
    setTotalBreachAwaySec(0);
    setLastBreachAwaySec(null);
    setShowBreachOverlay(false);
    setCompletedSession(null);
    setStartedAt(Date.now());
    setPhase('focusing');
    void requestWakeLock();
  };

  const cancelHoldAbandon = useCallback(() => {
    if (holdRafRef.current !== null) {
      window.cancelAnimationFrame(holdRafRef.current);
      holdRafRef.current = null;
    }
    setIsHoldingAbandon(false);
    setHoldProgress(0);
  }, []);

  const startHoldAbandon = () => {
    if (phase !== 'focusing') return;
    soundEngine.unlock();
    setIsHoldingAbandon(true);
    holdStartRef.current = performance.now();
    lastVibrateTickRef.current = 0;

    const stepHold = (now: number) => {
      const elapsed = now - holdStartRef.current;
      const pct = Math.min(1, elapsed / HOLD_ABANDON_MS);
      setHoldProgress(pct);

      const secIndex = Math.floor(elapsed / 1000);
      if (secIndex > lastVibrateTickRef.current && secIndex < 5) {
        lastVibrateTickRef.current = secIndex;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(25);
          } catch {
            // Ignore
          }
        }
      }

      if (pct >= 1) {
        holdRafRef.current = null;
        setIsHoldingAbandon(false);
        setHoldProgress(0);
        finalizeSession(false);
        return;
      }
      holdRafRef.current = window.requestAnimationFrame(stepHold);
    };

    holdRafRef.current = window.requestAnimationFrame(stepHold);
  };

  const handleResetToIdle = () => {
    soundEngine.playUiSound('tap', soundFxEnabled);
    setPhase('idle');
    setCompletedSession(null);
    setElapsedSec(0);
    setBreaches(0);
    setTotalBreachAwaySec(0);
    setLastBreachAwaySec(null);
    setShowBreachOverlay(false);
    setMicroSteps((prev) => prev.map((s) => ({ ...s, done: false })));
  };

  const presetName = matchSoundPreset(soundMix);
  const soundLabel =
    presetName === 'deep-code'
      ? 'Deep Code'
      : presetName === 'midnight-rain'
        ? 'Midnight Rain'
        : presetName === 'silent'
          ? 'Silent'
          : 'Custom Mix';
  const soundHasLayers = isAnySoundActive(soundMix);

  const ringCircumference = 2 * Math.PI * 18;
  const holdOffset = ringCircumference * (1 - holdProgress);

  const timerReadoutColor =
    phase === 'completed'
      ? completedSession?.status === 'UNBROKEN'
        ? 'var(--m-success-text)'
        : 'var(--m-danger-text)'
      : phase === 'focusing'
        ? 'var(--m-accent-text)'
        : 'var(--m-text)';

  return (
    <div
      className="mx-auto w-full max-w-5xl"
      data-focus-phase={phase}
      data-strict-mode={strictMode ? 'on' : 'off'}
    >
      {/* Responsive 2-column grid on desktop (lg:), single vertical flow on mobile */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* LEFT / TOP COLUMN: Kinetic Canvas + Primary Timer */}
        <section className="glass-card relative flex flex-col items-center justify-between rounded-3xl p-6 sm:p-8 lg:col-span-7">
          {/* Top bar inside canvas card */}
          <div className="flex w-full items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-[var(--m-text-secondary)]">
              <span className="whitespace-nowrap">
                {mode === 'flow' ? 'Flow State' : `${draftDurationMin}m Timer`}
              </span>
              <span aria-hidden="true">·</span>
              <span
                className="whitespace-nowrap"
                style={{
                  color: strictMode ? 'var(--m-accent-text)' : 'var(--m-text-secondary)',
                }}
              >
                {strictMode ? 'Strict' : 'Standard'}
              </span>
              {phase === 'focusing' && breaches > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap text-[var(--m-danger-text)]">
                    {breaches} Breach
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleAudio}
                aria-label={isAudioPlaying ? 'Mute ambient soundscape' : 'Play ambient soundscape'}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-3 py-2 text-xs font-medium text-[var(--m-text)] transition-colors hover:bg-[var(--m-elevated-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] whitespace-nowrap shrink-0"
              >
                {isAudioPlaying && soundHasLayers ? (
                  <Volume2 className="h-4 w-4 text-[var(--m-accent-text)]" />
                ) : (
                  <VolumeX className="h-4 w-4 text-[var(--m-text-muted)]" />
                )}
                <span>{isAudioPlaying && soundHasLayers ? soundLabel : 'Sound Off'}</span>
              </button>

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--m-border)] bg-[var(--m-elevated)] text-[var(--m-text-secondary)] transition-colors hover:bg-[var(--m-elevated-hover)] hover:text-[var(--m-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
              >
                {isFullscreen ? <Minimize className="h-4 w-4" /> : <Expand className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {/* Kinetic Canvas Ring + Central Tabular Timer */}
          <div className="relative my-4 flex h-[286px] w-[286px] items-center justify-center sm:h-[326px] sm:w-[326px]">
            <KineticCanvas
              phase={phase}
              progress={progress}
              fractureToken={fractureToken}
              breachedState={breaches > 0}
              theme={theme}
              audioActive={isAudioPlaying && soundHasLayers}
            />

            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <span className="text-xs font-medium tracking-wider text-[var(--m-text-secondary)]">
                {phase === 'idle'
                  ? mode === 'flow'
                    ? 'Open Stopwatch'
                    : 'Ready to Lock In'
                  : phase === 'focusing'
                    ? mode === 'flow'
                      ? 'Flow Elapsed'
                      : 'Time Remaining'
                    : completedSession?.status === 'UNBROKEN'
                      ? 'Session Unbroken'
                      : 'Session Recorded'}
              </span>

              <div
                data-testid="timer-readout"
                style={{ color: timerReadoutColor }}
                className="mt-1 font-mono text-5xl font-semibold tracking-tight tabular-nums transition-colors sm:text-6xl"
              >
                {phase === 'idle'
                  ? mode === 'flow'
                    ? '00:00'
                    : formatTimer(draftDurationMin * 60)
                  : formatTimer(
                      phase === 'completed' && completedSession
                        ? completedSession.actualDurationSec
                        : remainingSec
                    )}
              </div>

              {phase !== 'idle' && (
                <p className="mt-2 max-w-[190px] truncate text-xs font-medium text-[var(--m-text-secondary)]">
                  {draftGoal.trim() || 'Deep Focus Block'}
                </p>
              )}
            </div>
          </div>

          {/* Active Micro-Steps Checkable List underneath timer during focus */}
          {phase === 'focusing' && microSteps.length > 0 && (
            <div className="mb-5 w-full max-w-md border-t border-[var(--m-border)] pt-4">
              <p className="mb-2 text-xs font-medium text-[var(--m-text-secondary)]">
                Micro-steps ({microSteps.filter((s) => s.done).length}/{microSteps.length})
              </p>
              <ul className="space-y-1.5">
                {microSteps.map((step) => (
                  <li key={step.id}>
                    <button
                      type="button"
                      onClick={() => handleToggleMicroStep(step.id)}
                      className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--m-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
                    >
                      <span
                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors"
                        style={{
                          borderColor: step.done ? 'rgb(var(--m-success-rgb))' : 'var(--m-border-strong)',
                          backgroundColor: step.done ? 'rgba(var(--m-success-rgb), 0.16)' : 'transparent',
                          color: 'var(--m-success-text)',
                        }}
                      >
                        {step.done && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span
                        className={
                          step.done
                            ? 'text-[var(--m-text-muted)] line-through'
                            : 'text-[var(--m-text)]'
                        }
                      >
                        {step.text}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Primary Action Bar at bottom of Focus Card */}
          <div className="w-full max-w-md">
            {phase === 'idle' && (
              <button
                type="button"
                onClick={handleStartSession}
                className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[var(--m-accent)] px-6 py-3.5 text-sm font-semibold text-[var(--m-accent-contrast)] transition-all hover:bg-[var(--m-accent-hover)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Start Focus Session</span>
              </button>
            )}

            {phase === 'focusing' && (
              <div className="flex flex-col gap-2.5">
                {mode === 'flow' && (
                  <button
                    type="button"
                    onClick={() => finalizeSession(true)}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-black transition-all hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <Check className="h-4 w-4" />
                    <span>Complete Flow Session</span>
                  </button>
                )}

                {strictMode ? (
                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onPointerDown={startHoldAbandon}
                      onPointerUp={cancelHoldAbandon}
                      onPointerLeave={cancelHoldAbandon}
                      onPointerCancel={cancelHoldAbandon}
                      onKeyDown={(e) => {
                        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                          e.preventDefault();
                          startHoldAbandon();
                        }
                      }}
                      onKeyUp={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') {
                          cancelHoldAbandon();
                        }
                      }}
                      aria-label="Hold for 5 seconds to abandon session"
                      className="relative flex min-h-[52px] w-full select-none items-center justify-center gap-3 overflow-hidden rounded-2xl border border-red-500/35 bg-red-500/10 px-5 py-3 text-sm font-medium text-[var(--m-danger-text)] transition-colors hover:bg-red-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-y-0 left-0 bg-red-500/25 transition-none"
                        style={{ width: `${holdProgress * 100}%` }}
                      />
                      <svg
                        className="relative h-10 w-10 -rotate-90 shrink-0"
                        viewBox="0 0 44 44"
                        aria-hidden="true"
                      >
                        <circle
                          cx="22"
                          cy="22"
                          r="18"
                          fill="none"
                          stroke="rgba(239,68,68,0.22)"
                          strokeWidth="3"
                        />
                        <circle
                          cx="22"
                          cy="22"
                          r="18"
                          fill="none"
                          stroke="#EF4444"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={holdOffset}
                        />
                      </svg>
                      <span className="relative">
                        {isHoldingAbandon
                          ? `Keep holding (${Math.ceil((1 - holdProgress) * 5)}s)...`
                          : 'Hold 5s to Abandon Session'}
                      </span>
                    </button>
                    <p className="text-xs text-[var(--m-text-muted)]">
                      Strict Mode prevents accidental exits.
                    </p>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => finalizeSession(false)}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-5 py-3 text-sm font-medium text-[var(--m-text)] transition-colors hover:bg-[var(--m-elevated-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
                  >
                    <Square className="h-4 w-4" />
                    <span>End Session Early</span>
                  </button>
                )}
              </div>
            )}

            {phase === 'completed' && completedSession && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between rounded-2xl border border-[var(--m-border)] bg-[var(--m-inset)] px-4 py-3 text-xs text-[var(--m-text-secondary)]">
                  <span>{formatDurationLabel(completedSession.actualDurationSec)} focused</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {completedSession.breaches === 0
                      ? '0 Distractions'
                      : `${completedSession.breaches} Breach`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        completedSession.status === 'UNBROKEN'
                          ? 'var(--m-success-text)'
                          : 'var(--m-danger-text)',
                    }}
                  >
                    {completedSession.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playUiSound('tap', soundFxEnabled);
                      onOpenReceipt(completedSession);
                    }}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                  >
                    <ScrollText className="h-4 w-4" />
                    <span>Download Focus Receipt</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetToIdle}
                    className="flex min-h-[48px] items-center justify-center rounded-2xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-5 py-3 text-sm font-medium text-[var(--m-text)] transition-colors hover:bg-[var(--m-elevated-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
                  >
                    New Session
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT / BOTTOM COLUMN: Single Target, Micro-steps, Duration Presets & Strict Lock */}
        <section className="glass-card flex flex-col gap-6 rounded-3xl p-6 sm:p-7 lg:col-span-5">
          {/* Single Target Input */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="single-target-input"
                className="text-sm font-semibold text-[var(--m-text)]"
              >
                Single Target
              </label>
              <span className="text-xs text-[var(--m-text-muted)]">One outcome</span>
            </div>
            <input
              id="single-target-input"
              type="text"
              maxLength={80}
              disabled={phase === 'focusing'}
              value={draftGoal}
              onChange={(e) => {
                onDraftGoalChange(e.target.value);
                if (validationError) setValidationError(null);
              }}
              placeholder="e.g., Ship procedural audio synthesizer"
              className="min-h-[48px] w-full rounded-xl border border-[var(--m-border)] bg-[var(--m-inset)] px-4 py-3 text-sm text-[var(--m-text)] placeholder:text-[var(--m-text-muted)] focus:border-[var(--m-accent)] focus:outline-none focus:ring-1 focus:ring-[var(--m-accent)] disabled:opacity-60"
            />
            {validationError && (
              <p className="mt-2 text-xs font-medium text-[var(--m-danger-text)]" role="alert">
                {validationError}
              </p>
            )}
          </div>

          {/* Optional Micro-Steps Builder */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label
                htmlFor="micro-step-input"
                className="text-sm font-semibold text-[var(--m-text)]"
              >
                Micro-steps
              </label>
              <span className="text-xs text-[var(--m-text-muted)]">{microSteps.length}/4 optional</span>
            </div>

            {phase !== 'focusing' && microSteps.length < 4 && (
              <div className="flex gap-2">
                <input
                  id="micro-step-input"
                  type="text"
                  maxLength={60}
                  value={newStepText}
                  onChange={(e) => setNewStepText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddMicroStep();
                    }
                  }}
                  placeholder="Add tiny checkable step..."
                  className="min-h-[44px] flex-1 rounded-xl border border-[var(--m-border)] bg-[var(--m-inset)] px-3.5 py-2 text-sm text-[var(--m-text)] placeholder:text-[var(--m-text-muted)] focus:border-[var(--m-accent)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddMicroStep}
                  disabled={!newStepText.trim()}
                  aria-label="Add micro-step"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--m-border)] bg-[var(--m-elevated)] text-[var(--m-text)] transition-colors hover:bg-[var(--m-elevated-hover)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            )}

            {microSteps.length > 0 && (
              <ul className="mt-2.5 space-y-1.5">
                {microSteps.map((step) => (
                  <li
                    key={step.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-3 py-2 text-xs text-[var(--m-text-secondary)]"
                  >
                    <span className={step.done ? 'text-[var(--m-text-muted)] line-through' : ''}>
                      {step.text}
                    </span>
                    {phase !== 'focusing' && (
                      <button
                        type="button"
                        onClick={() => handleRemoveMicroStep(step.id)}
                        aria-label={`Remove ${step.text}`}
                        className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--m-text-muted)] hover:bg-[var(--m-elevated-hover)] hover:text-[var(--m-text)]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Duration & Mode Selector */}
          <div className="border-t border-[var(--m-border)] pt-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--m-text)]">Duration</span>
              <span className="font-mono text-xs tabular-nums text-[var(--m-accent-text)]">
                {mode === 'flow' ? 'Open Flow' : `${draftDurationMin} min`}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {PRESET_MINUTES.map((min) => {
                const active = mode === 'timer' && draftDurationMin === min;
                return (
                  <button
                    key={min}
                    type="button"
                    disabled={phase === 'focusing'}
                    onClick={() => {
                      soundEngine.playUiSound('tap', soundFxEnabled);
                      setMode('timer');
                      onDraftDurationMinChange(min);
                    }}
                    style={
                      active
                        ? {
                            borderColor: 'rgba(var(--m-accent-rgb), 0.6)',
                            backgroundColor: 'rgba(var(--m-accent-rgb), 0.14)',
                            color: 'var(--m-accent-text)',
                          }
                        : undefined
                    }
                    className={`min-h-[44px] rounded-xl border font-mono text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] disabled:opacity-50 ${
                      active
                        ? ''
                        : 'border-[var(--m-border)] bg-[var(--m-elevated)] text-[var(--m-text)] hover:bg-[var(--m-elevated-hover)]'
                    }`}
                  >
                    {min}m
                  </button>
                );
              })}

              <button
                type="button"
                disabled={phase === 'focusing'}
                onClick={() => {
                  soundEngine.playUiSound('tap', soundFxEnabled);
                  setMode('flow');
                }}
                aria-label="Flow State open stopwatch"
                style={
                  mode === 'flow'
                    ? {
                        borderColor: 'rgba(var(--m-accent-rgb), 0.6)',
                        backgroundColor: 'rgba(var(--m-accent-rgb), 0.14)',
                        color: 'var(--m-accent-text)',
                      }
                    : undefined
                }
                className={`flex min-h-[44px] items-center justify-center gap-1 rounded-xl border text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] disabled:opacity-50 ${
                  mode === 'flow'
                    ? ''
                    : 'border-[var(--m-border)] bg-[var(--m-elevated)] text-[var(--m-text)] hover:bg-[var(--m-elevated-hover)]'
                }`}
              >
                <InfinityIcon className="h-3.5 w-3.5" />
                <span>Flow</span>
              </button>
            </div>

            {mode === 'timer' && (
              <div className="mt-4">
                <label htmlFor="custom-duration-slider" className="sr-only">
                  Custom session duration in minutes
                </label>
                <input
                  id="custom-duration-slider"
                  type="range"
                  min={5}
                  max={180}
                  step={5}
                  disabled={phase === 'focusing'}
                  value={draftDurationMin}
                  onChange={(e) => onDraftDurationMinChange(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, var(--m-accent) 0%, var(--m-accent) ${
                      ((draftDurationMin - 5) / (180 - 5)) * 100
                    }%, var(--m-border) ${
                      ((draftDurationMin - 5) / (180 - 5)) * 100
                    }%, var(--m-border) 100%)`,
                  }}
                  className="monolith-slider amber w-full disabled:opacity-50"
                />
                <div className="mt-1.5 flex justify-between font-mono text-[11px] tabular-nums text-[var(--m-text-muted)]">
                  <span>5m</span>
                  <span>60m</span>
                  <span>120m</span>
                  <span>180m</span>
                </div>
              </div>
            )}
          </div>

          {/* Strict Mode Anti-Escape Switch + Soundscape Shortcut */}
          <div className="flex flex-col gap-3 border-t border-[var(--m-border)] pt-5">
            <button
              type="button"
              role="switch"
              aria-checked={strictMode}
              disabled={phase === 'focusing'}
              onClick={() => {
                soundEngine.playUiSound('toggle', soundFxEnabled);
                setStrictMode((v) => !v);
              }}
              className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--m-border)] bg-[var(--m-inset)] px-4 py-3 text-left transition-colors hover:border-[var(--m-border-strong)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
            >
              <div className="flex items-center gap-3">
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={
                    strictMode
                      ? {
                          backgroundColor: 'rgba(var(--m-accent-rgb), 0.14)',
                          color: 'var(--m-accent-text)',
                        }
                      : {
                          backgroundColor: 'var(--m-elevated)',
                          color: 'var(--m-text-secondary)',
                        }
                  }
                >
                  <Lock className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-[var(--m-text)]">Strict Anti-Escape</p>
                  <p className="text-xs text-[var(--m-text-muted)]">
                    Tab-switch breach alert · 5s hold to quit
                  </p>
                </div>
              </div>

              <span
                aria-hidden="true"
                className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                style={{
                  backgroundColor: strictMode ? 'var(--m-accent)' : 'var(--m-border-strong)',
                }}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    strictMode ? 'translate-x-6' : 'translate-x-1'
                  }`}
                  style={{
                    backgroundColor: strictMode ? 'var(--m-accent-contrast)' : 'var(--m-card)',
                  }}
                />
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playUiSound('tap', soundFxEnabled);
                onOpenSoundTab();
              }}
              className="flex min-h-[44px] items-center justify-between rounded-xl px-2 py-1 text-xs text-[var(--m-text-secondary)] transition-colors hover:text-[var(--m-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
            >
              <span>Soundscape preset: {soundLabel}</span>
              <span className="text-[var(--m-accent-text)]">Configure mixer →</span>
            </button>
          </div>
        </section>
      </div>

      {/* Sharp Red "FOCUS BREACHED" Overlay when Strict Mode detects tab switch */}
      {showBreachOverlay && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="breach-title"
          className="monolith-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
        >
          <div className="monolith-breach-panel glass-card w-full max-w-md rounded-3xl border border-red-500/45 p-7 text-center shadow-2xl">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-500/15 text-[var(--m-danger-text)]">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <h2
              id="breach-title"
              className="text-xl font-bold tracking-tight text-[var(--m-danger-text)]"
            >
              FOCUS BREACHED — You left for {lastBreachAwaySec ?? 1}s
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--m-text-secondary)]">
              Strict Mode logged a distraction breach for this session. Return to your single target and stay locked in.
            </p>
            <div className="mt-4 flex items-center justify-center gap-2 font-mono text-xs text-[var(--m-danger-text)] tabular-nums">
              <AlertTriangle className="h-3.5 w-3.5" />
              <span>Total breaches this session: {breaches}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiSound('tap', soundFxEnabled);
                setShowBreachOverlay(false);
              }}
              className="mt-6 flex min-h-[48px] w-full items-center justify-center rounded-2xl bg-red-500 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              Return to Focus
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
