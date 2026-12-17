import { useEffect, useRef } from 'react';
import { Play, Square, Volume2, Headphones, Waves } from 'lucide-react';
import type { SoundMix, SoundPresetId } from '../types/monolith';
import type { ThemePalette } from '../utils/themes';
import { isAnySoundActive, matchSoundPreset, SOUND_PRESETS } from '../utils/focusMath';
import { soundEngine } from '../audio/soundEngine';

interface SoundViewProps {
  theme: ThemePalette;
  soundMix: SoundMix;
  onChangeMix: (mix: SoundMix) => void;
  isAudioPlaying: boolean;
  onSetAudioPlaying: (playing: boolean) => void;
  soundFxEnabled: boolean;
  onToggleSoundFx: () => void;
}

interface ChannelMeta {
  key: keyof SoundMix;
  label: string;
  description: string;
  note?: string;
}

const CHANNELS: ChannelMeta[] = [
  {
    key: 'brownNoise',
    label: 'Deep Brown Noise',
    description: 'Low-pass filtered acoustic blanket for deep masking',
  },
  {
    key: 'rainOnGlass',
    label: 'Rain on Glass',
    description: '4-layer stereo rainfall with wind swell, glass resonance & micro-patter',
  },
  {
    key: 'gamma40Hz',
    label: '40Hz Gamma Focus Beats',
    description: 'Stereo binaural carrier (200Hz L / 240Hz R)',
    note: 'Best with headphones',
  },
  {
    key: 'darkDrone',
    label: 'Warm Dark Drone',
    description: 'Subtle detuned harmonic pad with slow filter sweep',
  },
  {
    key: 'mechanicalTick',
    label: 'Soft Mechanical Tick',
    description: 'Precision 60 BPM analog escapement pulse',
  },
];

const PRESETS: Array<{ id: Exclude<SoundPresetId, 'custom'>; label: string; detail: string }> = [
  { id: 'deep-code', label: 'Deep Code', detail: 'Brown Noise + 40Hz Gamma' },
  { id: 'midnight-rain', label: 'Midnight Rain', detail: 'Spatial Rain + Dark Drone' },
  { id: 'silent', label: 'Silent', detail: 'Zero ambient layers' },
];

export function SoundView({
  theme,
  soundMix,
  onChangeMix,
  isAudioPlaying,
  onSetAudioPlaying,
  soundFxEnabled,
  onToggleSoundFx,
}: SoundViewProps) {
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const activePreset = matchSoundPreset(soundMix);
  const hasActiveLayers = isAnySoundActive(soundMix);

  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const data = new Uint8Array(new ArrayBuffer(128));
    const freqData = new Uint8Array(new ArrayBuffer(128));
    let width = 320;
    let height = 76;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const renderWave = (now: number) => {
      const tPal = themeRef.current;
      ctx.clearRect(0, 0, width, height);
      const midY = height / 2;

      // Subtle center baseline
      ctx.strokeStyle = `rgba(${tPal.neutralRgb}, 0.08)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      const hasSignal = soundEngine.getWaveformData(data);
      const hasFreq = soundEngine.getFrequencyData(freqData);
      const active = isAudioPlaying && hasActiveLayers;

      // Subtle reactive spectrum bars beneath oscilloscope line
      const barCount = 32;
      const barGap = width / barCount;
      const barW = Math.max(2, barGap * 0.48);
      for (let b = 0; b < barCount; b++) {
        let mag = 0.04;
        if (active && hasFreq) {
          mag = Math.max(0.05, freqData[b] / 255);
        } else if (active) {
          mag = 0.14 + 0.16 * Math.abs(Math.sin(now * 0.003 + b * 0.35));
        }
        const bh = mag * (height * 0.72);
        ctx.fillStyle = active
          ? `rgba(${tPal.accentRgb}, ${(0.12 + mag * 0.22).toFixed(3)})`
          : `rgba(${tPal.neutralRgb}, 0.05)`;
        ctx.fillRect(b * barGap + (barGap - barW) / 2, height - bh, barW, bh);
      }

      // Crisp oscilloscope waveform line
      ctx.strokeStyle = active ? tPal.accent : `rgba(${tPal.neutralRgb}, 0.32)`;
      ctx.lineWidth = 2;
      ctx.beginPath();

      const sliceWidth = width / (data.length - 1);
      for (let i = 0; i < data.length; i++) {
        let y = midY;
        if (active && hasSignal) {
          const v = (data[i] - 128) / 128;
          y = midY + v * (height * 0.42);
        } else if (active) {
          const t = now * 0.004;
          y = midY + Math.sin(i * 0.25 + t) * 8 * Math.sin((i / data.length) * Math.PI);
        }
        const x = i * sliceWidth;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(renderWave);
      }
    };

    if (prefersReducedMotion) {
      renderWave(performance.now());
    } else {
      rafId = window.requestAnimationFrame(renderWave);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [isAudioPlaying, hasActiveLayers]);

  const handlePresetClick = (presetId: Exclude<SoundPresetId, 'custom'>) => {
    soundEngine.unlock();
    soundEngine.playUiSound('tap', soundFxEnabled);
    const nextMix = { ...SOUND_PRESETS[presetId] };
    onChangeMix(nextMix);
    if (presetId === 'silent') {
      onSetAudioPlaying(false);
    } else {
      onSetAudioPlaying(true);
    }
  };

  const handleChannelChange = (key: keyof SoundMix, value: number) => {
    soundEngine.unlock();
    const nextMix = { ...soundMix, [key]: value };
    onChangeMix(nextMix);
    if (value > 0 && !isAudioPlaying) {
      onSetAudioPlaying(true);
    } else if (!isAnySoundActive(nextMix)) {
      onSetAudioPlaying(false);
    }
  };

  return (
    <div className="monolith-view-enter mx-auto w-full max-w-5xl">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
        {/* LEFT COLUMN: Waveform + Master Playback + Presets */}
        <section className="glass-card flex flex-col gap-6 rounded-3xl p-6 sm:p-7 lg:col-span-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-[var(--m-text)]">
                Procedural Sound Engine
              </h1>
              <p className="mt-0.5 text-xs text-[var(--m-text-secondary)]">
                Real-time Web Audio synthesis · Zero network files
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiSound('toggle', soundFxEnabled);
                if (!hasActiveLayers && !isAudioPlaying) {
                  onChangeMix({ ...SOUND_PRESETS['deep-code'] });
                  onSetAudioPlaying(true);
                } else {
                  onSetAudioPlaying(!isAudioPlaying);
                }
              }}
              aria-label={isAudioPlaying && hasActiveLayers ? 'Pause soundscape' : 'Play soundscape'}
              className={`flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] whitespace-nowrap shrink-0 ${
                isAudioPlaying && hasActiveLayers
                  ? 'bg-[var(--m-accent)] text-[var(--m-accent-contrast)] hover:bg-[var(--m-accent-hover)]'
                  : 'border border-[var(--m-border)] bg-[var(--m-elevated)] text-[var(--m-text)] hover:bg-[var(--m-elevated-hover)]'
              }`}
            >
              {isAudioPlaying && hasActiveLayers ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" />
                  <span>Stop Audio</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play Mix</span>
                </>
              )}
            </button>
          </div>

          {/* Animated Mini Waveform Visualiser */}
          <div className="rounded-2xl border border-[var(--m-border)] bg-[var(--m-inset)] p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-[var(--m-text-muted)]">
              <span className="flex items-center gap-1.5">
                <Waves className="h-3.5 w-3.5 text-[var(--m-accent-text)]" />
                <span>Live Waveform</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--m-text-secondary)]">
                {isAudioPlaying && hasActiveLayers ? 'Active' : 'Standby'}
              </span>
            </div>
            <canvas
              ref={waveCanvasRef}
              data-testid="sound-waveform-canvas"
              aria-hidden="true"
              className="block h-[76px] w-full"
            />
          </div>

          {/* One-Tap Presets */}
          <div>
            <h2 className="mb-3 text-sm font-semibold text-[var(--m-text)]">One-Tap Presets</h2>
            <div className="grid grid-cols-1 gap-2.5">
              {PRESETS.map((preset) => {
                const isSelected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handlePresetClick(preset.id)}
                    style={
                      isSelected
                        ? {
                            borderColor: 'rgba(var(--m-accent-rgb), 0.5)',
                            backgroundColor: 'rgba(var(--m-accent-rgb), 0.12)',
                          }
                        : undefined
                    }
                    className={`flex min-h-[54px] w-full items-center justify-between rounded-2xl border px-4 py-3 text-left transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] ${
                      isSelected
                        ? 'text-[var(--m-text)]'
                        : 'border-[var(--m-border)] bg-[var(--m-inset)] text-[var(--m-text)] hover:border-[var(--m-border-strong)]'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-medium">{preset.label}</p>
                      <p className="text-xs text-[var(--m-text-muted)]">{preset.detail}</p>
                    </div>
                    <span
                      className="text-xs font-medium"
                      style={{
                        color: isSelected ? 'var(--m-accent-text)' : 'var(--m-text-muted)',
                      }}
                    >
                      {isSelected ? 'Selected' : 'Load'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Global UI Sound FX Toggle */}
          <div className="border-t border-[var(--m-border)] pt-5">
            <button
              type="button"
              role="switch"
              aria-checked={soundFxEnabled}
              onClick={() => {
                soundEngine.unlock();
                onToggleSoundFx();
              }}
              className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--m-border)] bg-[var(--m-inset)] px-4 py-3 text-left transition-colors hover:border-[var(--m-border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
            >
              <div className="flex items-center gap-3">
                <Volume2 className="h-4 w-4 text-[var(--m-text-secondary)]" />
                <div>
                  <p className="text-sm font-medium text-[var(--m-text)]">UI Tap Acoustics</p>
                  <p className="text-xs text-[var(--m-text-muted)]">Crisp synthesized button feedback</p>
                </div>
              </div>
              <span
                aria-hidden="true"
                className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
                style={{
                  backgroundColor: soundFxEnabled ? 'var(--m-accent)' : 'var(--m-border-strong)',
                }}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                    soundFxEnabled ? 'translate-x-6' : 'translate-x-1'
                  }`}
                  style={{
                    backgroundColor: soundFxEnabled ? 'var(--m-accent-contrast)' : 'var(--m-card)',
                  }}
                />
              </span>
            </button>
          </div>
        </section>

        {/* RIGHT COLUMN: 5 Layer Mixer Sliders */}
        <section className="glass-card rounded-3xl p-6 sm:p-7 lg:col-span-7">
          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--m-text)]">Soundscape Mixer</h2>
            <span className="text-xs text-[var(--m-text-muted)]">Layer channels freely</span>
          </div>

          <div className="divide-y divide-[var(--m-border)]">
            {CHANNELS.map((ch) => {
              const value = soundMix[ch.key];
              const sliderId = `sound-slider-${ch.key}`;
              return (
                <div key={ch.key} className="py-4 first:pt-1 last:pb-1">
                  <div className="mb-2.5 flex items-start justify-between gap-4">
                    <div>
                      <label
                        htmlFor={sliderId}
                        className="text-sm font-medium text-[var(--m-text)]"
                      >
                        {ch.label}
                      </label>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--m-text-muted)]">
                        <span>{ch.description}</span>
                        {ch.note && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[var(--m-accent-text)]">
                              <Headphones className="h-3 w-3" />
                              <span>{ch.note}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-xs font-medium tabular-nums text-[var(--m-text-secondary)] shrink-0">
                      {value}%
                    </span>
                  </div>

                  <input
                    id={sliderId}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={value}
                    onChange={(e) => handleChannelChange(ch.key, Number(e.target.value))}
                    style={{
                      background: `linear-gradient(to right, ${
                        value > 0 ? 'var(--m-accent)' : 'var(--m-border-strong)'
                      } 0%, ${
                        value > 0 ? 'var(--m-accent)' : 'var(--m-border-strong)'
                      } ${value}%, var(--m-border) ${value}%, var(--m-border) 100%)`,
                    }}
                    className={`monolith-slider w-full ${value > 0 ? 'amber' : ''}`}
                  />
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
