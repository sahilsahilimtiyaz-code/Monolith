import { useEffect, useState } from 'react';
import { BarChart3, Check, Trash2, Volume2, X } from 'lucide-react';
import type { AppSettings, ThemeId } from '../types/monolith';
import { MONOLITH_THEMES } from '../utils/themes';
import { soundEngine } from '../audio/soundEngine';

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onClearAllData: () => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  settings,
  onUpdateSettings,
  onClearAllData,
  onClose,
}: SettingsModalProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmClear(false);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelectTheme = (themeId: ThemeId) => {
    soundEngine.unlock();
    soundEngine.playUiSound('tap', settings.soundFxEnabled);
    onUpdateSettings({ ...settings, theme: themeId });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="monolith-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
    >
      <div className="monolith-modal-panel glass-card max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 id="settings-modal-title" className="text-base font-semibold text-[var(--m-text)]">
            Settings
          </h2>
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiSound('tap', settings.soundFxEnabled);
              setConfirmClear(false);
              onClose();
            }}
            aria-label="Close settings"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--m-text-secondary)] hover:bg-[var(--m-elevated-hover)] hover:text-[var(--m-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Theme Selector */}
        <div className="mb-5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold tracking-wide text-[var(--m-text-secondary)]">
              Appearance Theme
            </span>
            <span className="text-[11px] text-[var(--m-text-muted)]">
              {MONOLITH_THEMES.find((t) => t.id === settings.theme)?.name}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2">
            {MONOLITH_THEMES.map((t) => {
              const selected = settings.theme === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleSelectTheme(t.id)}
                  aria-pressed={selected}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
                  style={{
                    backgroundColor: selected ? 'rgba(var(--m-accent-rgb), 0.12)' : 'var(--m-inset)',
                    borderColor: selected ? 'rgba(var(--m-accent-rgb), 0.55)' : 'var(--m-border)',
                  }}
                >
                  <div className="flex items-center gap-3">
                    {/* Dual swatch preview: surface + accent */}
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                      style={{
                        backgroundColor: t.bgCanvas,
                        borderColor: t.borderStrong,
                      }}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: t.accent }}
                      />
                    </span>
                    <div>
                      <p className="text-sm font-medium text-[var(--m-text)]">{t.name}</p>
                      <p className="text-[11px] text-[var(--m-text-muted)]">{t.subtitle}</p>
                    </div>
                  </div>
                  {selected && (
                    <Check className="h-4 w-4 shrink-0 text-[var(--m-accent-text)]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--m-border)] pt-5">
          {/* UI Sound FX Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={settings.soundFxEnabled}
            onClick={() => {
              soundEngine.unlock();
              const next = !settings.soundFxEnabled;
              soundEngine.playUiSound('toggle', next);
              onUpdateSettings({ ...settings, soundFxEnabled: next });
            }}
            className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--m-border)] bg-[var(--m-inset)] px-4 py-3 text-left transition-colors hover:border-[var(--m-border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            <div className="flex items-center gap-3">
              <Volume2 className="h-4 w-4 text-[var(--m-text-secondary)]" />
              <div>
                <p className="text-sm font-medium text-[var(--m-text)]">UI Tap Sound FX</p>
                <p className="text-xs text-[var(--m-text-muted)]">Synthesized tactile audio clicks</p>
              </div>
            </div>
            <span
              aria-hidden="true"
              className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              style={{
                backgroundColor: settings.soundFxEnabled ? 'var(--m-accent)' : 'var(--m-border-strong)',
              }}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  settings.soundFxEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
                style={{
                  backgroundColor: settings.soundFxEnabled ? 'var(--m-accent-contrast)' : 'var(--m-card)',
                }}
              />
            </span>
          </button>

          {/* Load Demo Stats Toggle */}
          <button
            type="button"
            role="switch"
            aria-checked={settings.demoStatsEnabled}
            onClick={() => {
              soundEngine.playUiSound('toggle', settings.soundFxEnabled);
              onUpdateSettings({
                ...settings,
                demoStatsEnabled: !settings.demoStatsEnabled,
              });
            }}
            className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-2xl border border-[var(--m-border)] bg-[var(--m-inset)] px-4 py-3 text-left transition-colors hover:border-[var(--m-border-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
          >
            <div className="flex items-center gap-3">
              <BarChart3 className="h-4 w-4 text-[var(--m-accent-text)]" />
              <div>
                <p className="text-sm font-medium text-[var(--m-text)]">Load Demo Stats</p>
                <p className="text-xs text-[var(--m-text-muted)]">
                  Showcase 12-week heatmap & sample history
                </p>
              </div>
            </div>
            <span
              aria-hidden="true"
              className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
              style={{
                backgroundColor: settings.demoStatsEnabled ? 'var(--m-accent)' : 'var(--m-border-strong)',
              }}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full transition-transform ${
                  settings.demoStatsEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
                style={{
                  backgroundColor: settings.demoStatsEnabled ? 'var(--m-accent-contrast)' : 'var(--m-card)',
                }}
              />
            </span>
          </button>
        </div>

        {/* Local Storage Reset */}
        <div className="mt-6 border-t border-[var(--m-border)] pt-5">
          {!confirmClear ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playUiSound('tap', settings.soundFxEnabled);
                setConfirmClear(true);
              }}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-red-500/25 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-[var(--m-danger-text)] transition-colors hover:bg-red-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Local Session Data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiSound('breach', settings.soundFxEnabled);
                  onClearAllData();
                  setConfirmClear(false);
                  onClose();
                }}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl bg-red-500 px-3 py-2 text-xs font-semibold text-white hover:bg-red-400"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="flex min-h-[44px] flex-1 items-center justify-center rounded-xl border border-[var(--m-border)] bg-[var(--m-elevated)] px-3 py-2 text-xs font-medium text-[var(--m-text)]"
              >
                Cancel
              </button>
            </div>
          )}
          <p className="mt-3 text-center text-[11px] text-[var(--m-text-muted)]">
            100% client-side · Zero servers · Stored in browser localStorage
          </p>
        </div>
      </div>
    </div>
  );
}
