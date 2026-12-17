import type {
  FocusAnalytics,
  FocusSession,
  HeatmapDay,
  SoundMix,
  SoundPresetId,
} from '../types/monolith';

export const SOUND_PRESETS: Record<Exclude<SoundPresetId, 'custom'>, SoundMix> = {
  'deep-code': {
    brownNoise: 58,
    rainOnGlass: 0,
    gamma40Hz: 32,
    darkDrone: 0,
    mechanicalTick: 0,
  },
  'midnight-rain': {
    brownNoise: 0,
    rainOnGlass: 65,
    gamma40Hz: 0,
    darkDrone: 40,
    mechanicalTick: 0,
  },
  silent: {
    brownNoise: 0,
    rainOnGlass: 0,
    gamma40Hz: 0,
    darkDrone: 0,
    mechanicalTick: 0,
  },
};

export function matchSoundPreset(mix: SoundMix): SoundPresetId {
  const keys = Object.keys(SOUND_PRESETS) as Array<Exclude<SoundPresetId, 'custom'>>;
  for (const key of keys) {
    const preset = SOUND_PRESETS[key];
    if (
      mix.brownNoise === preset.brownNoise &&
      mix.rainOnGlass === preset.rainOnGlass &&
      mix.gamma40Hz === preset.gamma40Hz &&
      mix.darkDrone === preset.darkDrone &&
      mix.mechanicalTick === preset.mechanicalTick
    ) {
      return key;
    }
  }
  return 'custom';
}

export function isAnySoundActive(mix: SoundMix): boolean {
  return (
    mix.brownNoise > 0 ||
    mix.rainOnGlass > 0 ||
    mix.gamma40Hz > 0 ||
    mix.darkDrone > 0 ||
    mix.mechanicalTick > 0
  );
}

export function formatTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatDurationLabel(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  if (clamped < 60) {
    return `${clamped}s`;
  }
  const totalMinutes = Math.round(clamped / 60);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) {
    return `${hours}h ${mins}m`;
  }
  if (hours > 0) {
    return `${hours}h`;
  }
  return `${mins}m`;
}

export function toLocalDateKey(epochMs: number): string {
  const d = new Date(epochMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays, 12, 0, 0, 0);
  return toLocalDateKey(dt.getTime());
}

export function getDayOfWeekFromKey(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0).getDay(); // 0=Sun..6=Sat
}

export function calculateFocusScore(sessions: FocusSession[]): number {
  if (sessions.length === 0) {
    return 0;
  }
  const completedCount = sessions.filter((s) => s.completed).length;
  const unbrokenCount = sessions.filter((s) => s.status === 'UNBROKEN').length;

  const completionRate = completedCount / sessions.length;
  const unbrokenRate = unbrokenCount / sessions.length;

  return Math.round((completionRate * 0.45 + unbrokenRate * 0.55) * 100);
}

export function calculateCurrentStreak(
  sessions: FocusSession[],
  nowMs: number = Date.now()
): number {
  const activeDates = new Set<string>();
  for (const s of sessions) {
    if (s.completed) {
      activeDates.add(s.dateKey);
    }
  }
  if (activeDates.size === 0) {
    return 0;
  }

  const todayKey = toLocalDateKey(nowMs);
  const yesterdayKey = addDaysToDateKey(todayKey, -1);

  let cursorKey: string | null = null;
  if (activeDates.has(todayKey)) {
    cursorKey = todayKey;
  } else if (activeDates.has(yesterdayKey)) {
    cursorKey = yesterdayKey;
  } else {
    return 0;
  }

  let streak = 0;
  while (cursorKey && activeDates.has(cursorKey)) {
    streak += 1;
    cursorKey = addDaysToDateKey(cursorKey, -1);
  }
  return streak;
}

export function getIntensityLevel(minutes: number): 0 | 1 | 2 | 3 | 4 {
  if (minutes <= 0) return 0;
  if (minutes < 30) return 1;
  if (minutes < 60) return 2;
  if (minutes < 120) return 3;
  return 4;
}

export function buildHeatmapWeeks(
  sessions: FocusSession[],
  nowMs: number = Date.now(),
  numWeeks: number = 12
): HeatmapDay[][] {
  const todayKey = toLocalDateKey(nowMs);
  const todayDow = getDayOfWeekFromKey(todayKey); // 0=Sun..6=Sat

  // Aggregate minutes and counts per dateKey
  const byDate = new Map<string, { seconds: number; sessions: number }>();
  for (const s of sessions) {
    const prev = byDate.get(s.dateKey) ?? { seconds: 0, sessions: 0 };
    byDate.set(s.dateKey, {
      seconds: prev.seconds + s.actualDurationSec,
      sessions: prev.sessions + 1,
    });
  }

  // Current week Sunday
  const currentSundayKey = addDaysToDateKey(todayKey, -todayDow);
  const firstSundayKey = addDaysToDateKey(currentSundayKey, -(numWeeks - 1) * 7);

  const weeks: HeatmapDay[][] = [];
  for (let w = 0; w < numWeeks; w++) {
    const week: HeatmapDay[] = [];
    for (let d = 0; d < 7; d++) {
      const dateKey = addDaysToDateKey(firstSundayKey, w * 7 + d);
      const isFuture = dateKey > todayKey;
      const entry = byDate.get(dateKey);
      const minutes = entry ? Math.round(entry.seconds / 60) : 0;
      week.push({
        dateKey,
        minutes,
        sessions: entry ? entry.sessions : 0,
        level: isFuture ? 0 : getIntensityLevel(minutes),
        isFuture,
        isToday: dateKey === todayKey,
      });
    }
    weeks.push(week);
  }
  return weeks;
}

export function calculateAnalytics(
  sessions: FocusSession[],
  nowMs: number = Date.now()
): FocusAnalytics {
  const totalSeconds = sessions.reduce((acc, s) => acc + s.actualDurationSec, 0);
  const totalMinutes = Math.round(totalSeconds / 60);
  const totalHours = Math.round((totalSeconds / 3600) * 10) / 10;
  const unbrokenCount = sessions.filter((s) => s.status === 'UNBROKEN').length;
  const breachedCount = sessions.filter((s) => s.status === 'BREACHED').length;

  return {
    focusScore: calculateFocusScore(sessions),
    totalHours,
    totalMinutes,
    currentStreak: calculateCurrentStreak(sessions, nowMs),
    unbrokenCount,
    breachedCount,
    totalSessions: sessions.length,
    heatmapWeeks: buildHeatmapWeeks(sessions, nowMs, 12),
  };
}

const DEMO_GOALS = [
  'Architect procedural audio synthesizer',
  'Refactor state synchronization loop',
  'Write quarterly engineering specification',
  'Audit mobile touch ergonomics & layout',
  'Deep reading: Designing Data-Intensive Systems',
  'Ship telemetry-free analytics heatmap',
  'Review pull requests & benchmark render loop',
  'Synthesize user research notes into roadmap',
  'Optimize canvas particle frame budget',
  'Draft product launch narrative & script',
];

export function generateDemoSessions(nowMs: number = Date.now()): FocusSession[] {
  const todayKey = toLocalDateKey(nowMs);
  const sessions: FocusSession[] = [];

  // Deterministic pattern across 80 days with an unbroken 8-day recent streak
  const activeDayOffsets = [
    0, 0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 20, 21, 22, 24,
    25, 27, 29, 30, 32, 35, 36, 38, 40, 42, 44, 47, 50, 52, 55, 58, 61, 64, 68,
    72, 76,
  ];

  const durationsMin = [50, 25, 90, 50, 25, 45, 50, 90, 25, 60];

  activeDayOffsets.forEach((daysAgo, idx) => {
    const dateKey = addDaysToDateKey(todayKey, -daysAgo);
    const [y, m, d] = dateKey.split('-').map(Number);
    const hour = 9 + (idx % 9);
    const startedAt = new Date(y, m - 1, d, hour, 15, 0, 0).getTime();
    const durationMin = durationsMin[idx % durationsMin.length];
    const durationSec = durationMin * 60;
    const endedAt = startedAt + durationSec * 1000;

    // 4 breached sessions scattered realistically
    const isBreached = idx === 11 || idx === 19 || idx === 28 || idx === 35;
    const breaches = isBreached ? (idx === 19 ? 2 : 1) : 0;

    sessions.push({
      id: `demo-${idx}-${dateKey}`,
      goal: DEMO_GOALS[idx % DEMO_GOALS.length],
      microSteps: [
        { id: `ms-${idx}-1`, text: 'Define core scope', done: true },
        { id: `ms-${idx}-2`, text: 'Execute without context switch', done: !isBreached },
      ],
      mode: idx % 6 === 0 ? 'flow' : 'timer',
      targetDurationSec: idx % 6 === 0 ? 0 : durationSec,
      actualDurationSec: durationSec,
      startedAt,
      endedAt,
      dateKey,
      strictMode: true,
      breaches,
      totalBreachAwaySec: breaches * 11,
      completed: true,
      status: breaches === 0 ? 'UNBROKEN' : 'BREACHED',
    });
  });

  // Sort newest first
  return sessions.sort((a, b) => b.startedAt - a.startedAt);
}
