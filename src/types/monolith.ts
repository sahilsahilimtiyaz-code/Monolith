export type TabId = 'focus' | 'sound' | 'stats';

export type SessionMode = 'timer' | 'flow';

export type SessionStatus = 'UNBROKEN' | 'BREACHED';

export interface MicroStep {
  id: string;
  text: string;
  done: boolean;
}

export interface FocusSession {
  id: string;
  goal: string;
  microSteps: MicroStep[];
  mode: SessionMode;
  targetDurationSec: number;
  actualDurationSec: number;
  startedAt: number;
  endedAt: number;
  dateKey: string; // YYYY-MM-DD in local time
  strictMode: boolean;
  breaches: number;
  totalBreachAwaySec: number;
  completed: boolean;
  status: SessionStatus;
}

export interface SoundMix {
  brownNoise: number; // 0..100
  rainOnGlass: number; // 0..100
  gamma40Hz: number; // 0..100
  darkDrone: number; // 0..100
  mechanicalTick: number; // 0..100
}

export type SoundPresetId = 'deep-code' | 'midnight-rain' | 'silent' | 'custom';

export type ThemeId =
  | 'obsidian-amber'
  | 'carbon-emerald'
  | 'midnight-cobalt'
  | 'titanium-rose'
  | 'alabaster-daylight';

export interface AppSettings {
  soundFxEnabled: boolean;
  demoStatsEnabled: boolean;
  onboardingCompleted: boolean;
  theme: ThemeId;
}

export interface HeatmapDay {
  dateKey: string;
  minutes: number;
  sessions: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
  isToday: boolean;
}

export interface FocusAnalytics {
  focusScore: number;
  totalHours: number;
  totalMinutes: number;
  currentStreak: number;
  unbrokenCount: number;
  breachedCount: number;
  totalSessions: number;
  heatmapWeeks: HeatmapDay[][]; // 12 columns x 7 rows (Sun..Sat)
}
