import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BarChart2, Check, Disc, Palette, Settings, Waves } from 'lucide-react';
import type {
  AppSettings,
  FocusSession,
  SoundMix,
  TabId,
  ThemeId,
} from './types/monolith';
import {
  calculateAnalytics,
  formatTimer,
  generateDemoSessions,
  isAnySoundActive,
  SOUND_PRESETS,
} from './utils/focusMath';
import { getThemeById, MONOLITH_THEMES } from './utils/themes';
import {
  clearAllStoredData,
  DEFAULT_SETTINGS,
  loadDraftDurationMin,
  loadDraftGoal,
  loadSessions,
  loadSettings,
  loadSoundMix,
  saveDraftDurationMin,
  saveDraftGoal,
  saveSessions,
  saveSettings,
  saveSoundMix,
} from './utils/storage';
import { soundEngine } from './audio/soundEngine';
import { FocusView } from './components/FocusView';
import { SoundView } from './components/SoundView';
import { StatsView } from './components/StatsView';
import { OnboardingModal } from './components/OnboardingModal';
import { SettingsModal } from './components/SettingsModal';
import { ReceiptModal } from './components/ReceiptModal';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('focus');
  const [sessions, setSessions] = useState<FocusSession[]>(() => loadSessions());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [soundMix, setSoundMix] = useState<SoundMix>(() => loadSoundMix());
  const [draftGoal, setDraftGoal] = useState<string>(() => loadDraftGoal());
  const [draftDurationMin, setDraftDurationMin] = useState<number>(() =>
    loadDraftDurationMin()
  );

  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [receiptSession, setReceiptSession] = useState<FocusSession | null>(null);
  const [focusRuntime, setFocusRuntime] = useState<{
    active: boolean;
    displaySeconds: number;
  }>({ active: false, displaySeconds: 0 });

  const themeMenuRef = useRef<HTMLDivElement | null>(null);
  const theme = useMemo(() => getThemeById(settings.theme), [settings.theme]);

  // Apply active theme CSS custom properties cleanly to :root
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.id;
    root.style.colorScheme = theme.scheme;
    if (theme.scheme === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
    }

    root.style.setProperty('--m-bg', theme.bgCanvas);
    root.style.setProperty('--m-header', theme.bgHeader);
    root.style.setProperty('--m-card', theme.bgCard);
    root.style.setProperty('--m-inset', theme.bgInset);
    root.style.setProperty('--m-elevated', theme.bgElevated);
    root.style.setProperty('--m-elevated-hover', theme.bgElevatedHover);
    root.style.setProperty('--m-border', theme.borderSubtle);
    root.style.setProperty('--m-border-strong', theme.borderStrong);
    root.style.setProperty('--m-text', theme.textPrimary);
    root.style.setProperty('--m-text-secondary', theme.textSecondary);
    root.style.setProperty('--m-text-muted', theme.textMuted);
    root.style.setProperty('--m-accent', theme.accent);
    root.style.setProperty('--m-accent-hover', theme.accentHover);
    root.style.setProperty('--m-accent-text', theme.accentText);
    root.style.setProperty('--m-accent-contrast', theme.accentContrast);
    root.style.setProperty('--m-accent-rgb', theme.accentRgb);
    root.style.setProperty('--m-neutral-rgb', theme.neutralRgb);
    root.style.setProperty('--m-success-rgb', theme.successRgb);
    root.style.setProperty('--m-success-text', theme.successText);
    root.style.setProperty('--m-danger-rgb', theme.dangerRgb);
    root.style.setProperty('--m-danger-text', theme.dangerText);
    root.style.setProperty('--m-card-shadow', theme.cardShadow);
  }, [theme]);

  // Close theme menu on outside click or Escape
  useEffect(() => {
    if (!themeMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (
        themeMenuRef.current &&
        !themeMenuRef.current.contains(e.target as Node)
      ) {
        setThemeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [themeMenuOpen]);

  // Support ?autostart=1 to bypass onboarding for instant workspace entry
  const autostartBypass = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);

  const showOnboarding = !settings.onboardingCompleted && !autostartBypass;

  // Sync procedural audio engine cleanly whenever mix or play state changes
  useEffect(() => {
    soundEngine.setAmbientPlaying(isAudioPlaying, soundMix);
  }, [isAudioPlaying, soundMix]);

  // Clean up Web Audio context and timers on unmount
  useEffect(() => {
    return () => {
      soundEngine.dispose();
    };
  }, []);

  const visibleSessions = useMemo(() => {
    if (!settings.demoStatsEnabled) return sessions;
    const demo = generateDemoSessions();
    return [...sessions, ...demo].sort((a, b) => b.startedAt - a.startedAt);
  }, [sessions, settings.demoStatsEnabled]);

  const analytics = useMemo(
    () => calculateAnalytics(visibleSessions),
    [visibleSessions]
  );

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const handleSelectTheme = (themeId: ThemeId) => {
    soundEngine.unlock();
    soundEngine.playUiSound('tap', settings.soundFxEnabled);
    handleUpdateSettings({ ...settings, theme: themeId });
    setThemeMenuOpen(false);
  };

  const handleChangeMix = (mix: SoundMix) => {
    setSoundMix(mix);
    saveSoundMix(mix);
  };

  const handleToggleAudioFromFocus = () => {
    soundEngine.unlock();
    soundEngine.playUiSound('toggle', settings.soundFxEnabled);
    if (!isAnySoundActive(soundMix)) {
      const next = { ...SOUND_PRESETS['deep-code'] };
      handleChangeMix(next);
      setIsAudioPlaying(true);
      return;
    }
    setIsAudioPlaying((p) => !p);
  };

  const handleSessionSaved = useCallback((session: FocusSession) => {
    setSessions((prev) => {
      const next = [session, ...prev];
      saveSessions(next);
      return next;
    });
  }, []);

  const handleClearAll = () => {
    clearAllStoredData();
    setSessions([]);
    setDraftGoal('');
    setDraftDurationMin(25);
    setSoundMix(SOUND_PRESETS['deep-code']);
    setIsAudioPlaying(false);
    const nextSettings: AppSettings = {
      ...DEFAULT_SETTINGS,
      onboardingCompleted: true,
      theme: settings.theme,
    };
    setSettings(nextSettings);
    saveSettings(nextSettings);
  };

  const switchTab = (tab: TabId) => {
    soundEngine.unlock();
    soundEngine.playUiSound('tap', settings.soundFxEnabled);
    setActiveTab(tab);
  };

  const navItems: Array<{ id: TabId; label: string; icon: typeof Disc }> = [
    { id: 'focus', label: 'Focus', icon: Disc },
    { id: 'sound', label: 'Sound', icon: Waves },
    { id: 'stats', label: 'Stats', icon: BarChart2 },
  ];

  return (
    <div className="min-h-screen bg-[var(--m-bg)] text-[var(--m-text)] flex flex-col transition-colors duration-200">
      {/* Compact Sticky Header (52px high) — 3-zone layout */}
      <header
        style={{ backgroundColor: 'var(--m-header)' }}
        className="sticky top-0 z-30 h-[52px] border-b border-[var(--m-border)] backdrop-blur-md transition-colors duration-200"
      >
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-6 px-4 sm:px-6">
          {/* Zone 1: Brand wordmark */}
          <span className="text-sm font-bold tracking-[0.22em] text-[var(--m-text)] whitespace-nowrap shrink-0">
            MONOLITH
          </span>

          {/* Zone 2: Desktop Navigation Tabs */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  style={{
                    color: active ? 'var(--m-accent-text)' : 'var(--m-text-secondary)',
                  }}
                  className="relative flex min-h-[40px] items-center px-2 text-sm font-medium transition-colors hover:text-[var(--m-text)] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] rounded-lg"
                >
                  <span>{item.label}</span>
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: 'var(--m-accent)' }}
                    className={`absolute bottom-0.5 left-2 right-2 h-[2px] rounded-full transition-all duration-200 ${
                      active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Live Focus Shortcut (when running off-tab) + Theme Switcher + Settings */}
          <div className="flex items-center gap-1.5 shrink-0">
            {focusRuntime.active && activeTab !== 'focus' && (
              <button
                type="button"
                onClick={() => switchTab('focus')}
                aria-label="Return to active focus timer"
                style={{
                  borderColor: 'rgba(var(--m-accent-rgb), 0.45)',
                  backgroundColor: 'rgba(var(--m-accent-rgb), 0.12)',
                  color: 'var(--m-accent-text)',
                }}
                className="flex min-h-[36px] items-center gap-2 rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold tabular-nums transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)] whitespace-nowrap"
              >
                <span>{formatTimer(focusRuntime.displaySeconds)}</span>
                <span className="font-sans text-[11px] font-medium">Focus</span>
              </button>
            )}

            <div className="relative" ref={themeMenuRef}>
              <button
                type="button"
                onClick={() => {
                  soundEngine.unlock();
                  soundEngine.playUiSound('tap', settings.soundFxEnabled);
                  setThemeMenuOpen((v) => !v);
                }}
                aria-label="Choose theme"
                aria-expanded={themeMenuOpen}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--m-text-secondary)] transition-colors hover:bg-[var(--m-elevated-hover)] hover:text-[var(--m-text)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
              >
                <Palette className="h-4 w-4" />
              </button>

              {themeMenuOpen && (
                <div
                  role="dialog"
                  aria-label="Theme selector"
                  className="monolith-popover-panel glass-card absolute right-0 top-[50px] z-50 w-64 rounded-2xl p-2 shadow-2xl"
                >
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-[var(--m-text-muted)]">
                    Themes
                  </p>
                  <div className="space-y-1">
                    {MONOLITH_THEMES.map((t) => {
                      const selected = t.id === settings.theme;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectTheme(t.id)}
                          aria-pressed={selected}
                          style={
                            selected
                              ? {
                                  backgroundColor: 'rgba(var(--m-accent-rgb), 0.14)',
                                  borderColor: 'rgba(var(--m-accent-rgb), 0.45)',
                                }
                              : { borderColor: 'transparent' }
                          }
                          className="flex min-h-[44px] w-full items-center justify-between gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-colors hover:bg-[var(--m-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              aria-hidden="true"
                              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
                              style={{
                                backgroundColor: t.bgCanvas,
                                borderColor: t.borderStrong,
                              }}
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: t.accent }}
                              />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[var(--m-text)]">
                                {t.name}
                              </p>
                              <p className="truncate text-[10px] text-[var(--m-text-muted)]">
                                {t.subtitle}
                              </p>
                            </div>
                          </div>
                          {selected && (
                            <Check className="h-3.5 w-3.5 shrink-0 text-[var(--m-accent-text)]" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.unlock();
                soundEngine.playUiSound('tap', settings.soundFxEnabled);
                setThemeMenuOpen(false);
                setSettingsOpen(true);
              }}
              aria-label="Open settings"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[var(--m-text-secondary)] transition-colors hover:bg-[var(--m-elevated-hover)] hover:text-[var(--m-text)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--m-accent)]"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area with bottom thumb-nav clearance on mobile */}
      <main className="flex-1 px-4 pt-5 pb-24 sm:px-6 md:py-8">
        {/* Keep FocusView mounted across tab switches so running timer, Wake Lock, and Strict Mode persist */}
        <div className={activeTab === 'focus' ? 'monolith-view-enter block' : 'hidden'}>
          <FocusView
            theme={theme}
            draftGoal={draftGoal}
            onDraftGoalChange={(val) => {
              setDraftGoal(val);
              saveDraftGoal(val);
            }}
            draftDurationMin={draftDurationMin}
            onDraftDurationMinChange={(min) => {
              setDraftDurationMin(min);
              saveDraftDurationMin(min);
            }}
            soundMix={soundMix}
            isAudioPlaying={isAudioPlaying}
            onToggleAudio={handleToggleAudioFromFocus}
            soundFxEnabled={settings.soundFxEnabled}
            onSessionSaved={handleSessionSaved}
            onOpenReceipt={(sess) => setReceiptSession(sess)}
            onOpenSoundTab={() => setActiveTab('sound')}
            onRuntimeStateChange={setFocusRuntime}
          />
        </div>

        {activeTab === 'sound' && (
          <SoundView
            theme={theme}
            soundMix={soundMix}
            onChangeMix={handleChangeMix}
            isAudioPlaying={isAudioPlaying}
            onSetAudioPlaying={setIsAudioPlaying}
            soundFxEnabled={settings.soundFxEnabled}
            onToggleSoundFx={() => {
              const next = !settings.soundFxEnabled;
              soundEngine.playUiSound('toggle', next);
              handleUpdateSettings({ ...settings, soundFxEnabled: next });
            }}
          />
        )}

        {activeTab === 'stats' && (
          <StatsView
            sessions={visibleSessions}
            analytics={analytics}
            demoStatsEnabled={settings.demoStatsEnabled}
            soundFxEnabled={settings.soundFxEnabled}
            onOpenReceipt={(sess) => setReceiptSession(sess)}
            onOpenSettings={() => setSettingsOpen(true)}
            onGoToFocus={() => setActiveTab('focus')}
          />
        )}
      </main>

      {/* Mobile Bottom Thumb-Friendly Tab Bar (60px high; 52+60 = 112px <= 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        style={{ backgroundColor: 'var(--m-header)' }}
        className="fixed bottom-0 left-0 right-0 z-40 grid h-[60px] grid-cols-3 border-t border-[var(--m-border)] backdrop-blur-md md:hidden transition-colors duration-200"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              aria-current={active ? 'page' : undefined}
              style={{
                color: active ? 'var(--m-accent-text)' : 'var(--m-text-muted)',
              }}
              className="relative flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors hover:text-[var(--m-text)] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--m-accent)]"
            >
              <span
                aria-hidden="true"
                style={{ backgroundColor: 'var(--m-accent)' }}
                className={`absolute top-0 h-[2px] w-10 rounded-full transition-all duration-200 ${
                  active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                }`}
              />
              <Icon className="h-5 w-5" />
              <span className="text-[11px] font-medium tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <OnboardingModal
        open={showOnboarding}
        soundFxEnabled={settings.soundFxEnabled}
        onComplete={() =>
          handleUpdateSettings({ ...settings, onboardingCompleted: true })
        }
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
        onClearAllData={handleClearAll}
        onClose={() => setSettingsOpen(false)}
      />

      <ReceiptModal
        session={receiptSession}
        focusScore={analytics.focusScore}
        theme={theme}
        soundFxEnabled={settings.soundFxEnabled}
        onClose={() => setReceiptSession(null)}
      />
    </div>
  );
}
