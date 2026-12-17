import { useRef, useState } from 'react';
import { ArrowRight, Lock, ShieldCheck, Waves } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';

interface OnboardingModalProps {
  open: boolean;
  soundFxEnabled: boolean;
  onComplete: () => void;
}

const CARDS = [
  {
    icon: Lock,
    title: 'Strict Anti-Escape Lock',
    body: 'Lock your phone screen awake, detect tab switches immediately, and require a 5-second continuous hold to abandon a session early.',
    detail: 'Zero accidental quits',
  },
  {
    icon: Waves,
    title: 'Live Procedural Sound Engine',
    body: 'Mix brown noise, spatial rain on glass, true stereo 40Hz gamma beats, and dark drone synthesized in real time by your browser.',
    detail: 'Offline Web Audio synthesis',
  },
  {
    icon: ShieldCheck,
    title: '100% Free & Local Privacy',
    body: 'No subscriptions, no accounts, no cloud tracking. Every session, streak, and 9:16 Focus Receipt stays strictly on your device.',
    detail: 'Free forever · Zero servers',
  },
];

export function OnboardingModal({
  open,
  soundFxEnabled,
  onComplete,
}: OnboardingModalProps) {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);

  if (!open) return null;

  const card = CARDS[index];
  const Icon = card.icon;
  const isLast = index === CARDS.length - 1;

  const handleNext = () => {
    soundEngine.unlock();
    soundEngine.playUiSound('tap', soundFxEnabled);
    if (isLast) {
      onComplete();
    } else {
      setIndex((i) => Math.min(CARDS.length - 1, i + 1));
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="monolith-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div
        className="monolith-modal-panel glass-card w-full max-w-md rounded-3xl p-7"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
          const delta = endX - touchStartX.current;
          if (delta < -40 && index < CARDS.length - 1) {
            setIndex((i) => i + 1);
          } else if (delta > 40 && index > 0) {
            setIndex((i) => i - 1);
          }
          touchStartX.current = null;
        }}
      >
        <div className="mb-6 flex items-center justify-between">
          <span className="text-xs font-semibold tracking-widest text-[var(--m-text-secondary)]">
            MONOLITH
          </span>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playUiSound('tap', soundFxEnabled);
              onComplete();
            }}
            className="min-h-[44px] px-2 text-xs font-medium text-[var(--m-text-secondary)] hover:text-[var(--m-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            Skip
          </button>
        </div>

        <div
          className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border text-[var(--m-accent-text)]"
          style={{
            backgroundColor: 'rgba(var(--m-accent-rgb), 0.12)',
            borderColor: 'rgba(var(--m-accent-rgb), 0.35)',
          }}
        >
          <Icon className="h-6 w-6" />
        </div>

        <h2
          id="onboarding-title"
          className="text-xl font-semibold tracking-tight text-[var(--m-text)]"
        >
          {card.title}
        </h2>
        <p className="mt-2.5 min-h-[72px] text-sm leading-relaxed text-[var(--m-text-secondary)]">
          {card.body}
        </p>
        <p className="mt-3 font-mono text-xs text-[var(--m-accent-text)]">{card.detail}</p>

        {/* Card Progress & Navigation */}
        <div className="mt-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2" aria-label={`Step ${index + 1} of ${CARDS.length}`}>
            {CARDS.map((c, i) => (
              <button
                key={c.title}
                type="button"
                aria-label={`View card ${i + 1}: ${c.title}`}
                onClick={() => {
                  soundEngine.playUiSound('tap', soundFxEnabled);
                  setIndex(i);
                }}
                className="h-2 rounded-full transition-all"
                style={{
                  width: i === index ? '24px' : '8px',
                  backgroundColor: i === index ? 'var(--m-accent)' : 'var(--m-border-strong)',
                }}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={handleNext}
            className="flex min-h-[48px] items-center gap-2 rounded-2xl bg-[var(--m-accent)] px-5 py-2.5 text-sm font-semibold text-[var(--m-accent-contrast)] transition-colors hover:bg-[var(--m-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            <span>{isLast ? 'Enter Workspace' : 'Next'}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
