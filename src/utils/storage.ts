import type { AppSettings, FocusSession, SoundMix } from '../types/monolith';
import { SOUND_PRESETS } from './focusMath';

import { DEFAULT_THEME_ID, getThemeById } from './themes';

const KEYS = {
  SESSIONS: 'monolith_sessions_v1',
  SETTINGS: 'monolith_settings_v1',
  SOUND_MIX: 'monolith_sound_mix_v1',
  DRAFT_GOAL: 'monolith_draft_goal_v1',
  DRAFT_DURATION_MIN: 'monolith_draft_duration_min_v1',
};

export const DEFAULT_SETTINGS: AppSettings = {
  soundFxEnabled: true,
  demoStatsEnabled: false,
  onboardingCompleted: false,
  theme: DEFAULT_THEME_ID,
};

export function loadSessions(): FocusSession[] {
  try {
    const raw = localStorage.getItem(KEYS.SESSIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: FocusSession[]): void {
  try {
    localStorage.setItem(KEYS.SESSIONS, JSON.stringify(sessions));
  } catch {
    // Ignore quota errors
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      theme: getThemeById(parsed.theme).id,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
}

export function loadSoundMix(): SoundMix {
  try {
    const raw = localStorage.getItem(KEYS.SOUND_MIX);
    if (!raw) return SOUND_PRESETS['deep-code'];
    return { ...SOUND_PRESETS.silent, ...JSON.parse(raw) };
  } catch {
    return SOUND_PRESETS['deep-code'];
  }
}

export function saveSoundMix(mix: SoundMix): void {
  try {
    localStorage.setItem(KEYS.SOUND_MIX, JSON.stringify(mix));
  } catch {
    // Ignore quota errors
  }
}

export function loadDraftGoal(): string {
  try {
    return localStorage.getItem(KEYS.DRAFT_GOAL) ?? '';
  } catch {
    return '';
  }
}

export function saveDraftGoal(goal: string): void {
  try {
    localStorage.setItem(KEYS.DRAFT_GOAL, goal);
  } catch {
    // Ignore
  }
}

export function loadDraftDurationMin(): number {
  try {
    const raw = localStorage.getItem(KEYS.DRAFT_DURATION_MIN);
    const num = raw ? Number(raw) : 25;
    if (Number.isFinite(num) && num >= 5 && num <= 180) return num;
    return 25;
  } catch {
    return 25;
  }
}

export function saveDraftDurationMin(minutes: number): void {
  try {
    localStorage.setItem(KEYS.DRAFT_DURATION_MIN, String(minutes));
  } catch {
    // Ignore
  }
}

export function clearAllStoredData(): void {
  try {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore
  }
}
