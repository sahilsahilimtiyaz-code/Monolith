import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToDateKey,
  buildHeatmapWeeks,
  calculateAnalytics,
  calculateCurrentStreak,
  calculateFocusScore,
  formatDurationLabel,
  formatTimer,
  generateDemoSessions,
  matchSoundPreset,
  SOUND_PRESETS,
  toLocalDateKey,
} from './focusMath';
import type { FocusSession } from '../types/monolith';

function makeSession(overrides: Partial<FocusSession> = {}): FocusSession {
  const now = new Date(2026, 11, 17, 10, 0, 0, 0).getTime();
  return {
    id: 's-1',
    goal: 'Deep work',
    microSteps: [],
    mode: 'timer',
    targetDurationSec: 1500,
    actualDurationSec: 1500,
    startedAt: now,
    endedAt: now + 1500 * 1000,
    dateKey: toLocalDateKey(now),
    strictMode: true,
    breaches: 0,
    totalBreachAwaySec: 0,
    completed: true,
    status: 'UNBROKEN',
    ...overrides,
  };
}

test('formatTimer renders MM:SS and HH:MM:SS cleanly', () => {
  assert.equal(formatTimer(0), '00:00');
  assert.equal(formatTimer(65), '01:05');
  assert.equal(formatTimer(1500), '25:00');
  assert.equal(formatTimer(3661), '01:01:01');
  assert.equal(formatTimer(-5), '00:00');
});

test('formatDurationLabel formats seconds, minutes, and hours', () => {
  assert.equal(formatDurationLabel(45), '45s');
  assert.equal(formatDurationLabel(1500), '25m');
  assert.equal(formatDurationLabel(5400), '1h 30m');
  assert.equal(formatDurationLabel(7200), '2h');
});

test('calculateFocusScore handles empty, unbroken, breached, and abandoned sessions', () => {
  assert.equal(calculateFocusScore([]), 0);

  const allUnbroken = [makeSession(), makeSession({ id: 's-2' })];
  assert.equal(calculateFocusScore(allUnbroken), 100);

  const allBreached = [
    makeSession({ breaches: 1, status: 'BREACHED' }),
    makeSession({ id: 's-2', breaches: 2, status: 'BREACHED' }),
  ];
  assert.equal(calculateFocusScore(allBreached), 45);

  const halfAbandoned = [
    makeSession(),
    makeSession({ id: 's-2', completed: false, status: 'BREACHED' }),
  ];
  assert.equal(calculateFocusScore(halfAbandoned), 50);
});

test('calculateCurrentStreak counts consecutive completed days up to today or yesterday', () => {
  const todayMs = new Date(2026, 11, 17, 14, 0, 0, 0).getTime();
  const todayKey = toLocalDateKey(todayMs);
  const y1 = addDaysToDateKey(todayKey, -1);
  const y2 = addDaysToDateKey(todayKey, -2);
  const gap = addDaysToDateKey(todayKey, -4);

  const streak3 = [
    makeSession({ id: '1', dateKey: todayKey }),
    makeSession({ id: '2', dateKey: y1 }),
    makeSession({ id: '3', dateKey: y2 }),
    makeSession({ id: '4', dateKey: gap }),
  ];
  assert.equal(calculateCurrentStreak(streak3, todayMs), 3);

  // Forgiving streak if today hasn't started yet but yesterday was completed
  const streakFromYesterday = [
    makeSession({ id: '2', dateKey: y1 }),
    makeSession({ id: '3', dateKey: y2 }),
  ];
  assert.equal(calculateCurrentStreak(streakFromYesterday, todayMs), 2);

  // Broken streak
  const broken = [makeSession({ id: '4', dateKey: gap })];
  assert.equal(calculateCurrentStreak(broken, todayMs), 0);
});

test('buildHeatmapWeeks builds 12 weeks x 7 days matrix with accurate intensity levels', () => {
  const todayMs = new Date(2026, 11, 17, 14, 0, 0, 0).getTime();
  const todayKey = toLocalDateKey(todayMs);
  const sessions = [
    makeSession({ id: '1', dateKey: todayKey, actualDurationSec: 90 * 60 }), // 90m -> level 3
  ];
  const weeks = buildHeatmapWeeks(sessions, todayMs, 12);
  assert.equal(weeks.length, 12);
  for (const w of weeks) {
    assert.equal(w.length, 7);
  }
  const flat = weeks.flat();
  const todayCell = flat.find((c) => c.dateKey === todayKey);
  assert.ok(todayCell);
  assert.equal(todayCell.isToday, true);
  assert.equal(todayCell.minutes, 90);
  assert.equal(todayCell.level, 3);
});

test('generateDemoSessions produces populated analytics with valid streak and unbroken/breached split', () => {
  const todayMs = new Date(2026, 11, 17, 14, 0, 0, 0).getTime();
  const demo = generateDemoSessions(todayMs);
  assert.ok(demo.length >= 30);
  const analytics = calculateAnalytics(demo, todayMs);
  assert.ok(analytics.focusScore > 80 && analytics.focusScore < 100);
  assert.ok(analytics.currentStreak >= 7);
  assert.ok(analytics.unbrokenCount > 30);
  assert.ok(analytics.breachedCount > 0);
});

import {
  DEFAULT_THEME_ID,
  getThemeById,
  MONOLITH_THEMES,
} from './themes';

test('matchSoundPreset identifies exact presets and custom mixes', () => {
  assert.equal(matchSoundPreset(SOUND_PRESETS['deep-code']), 'deep-code');
  assert.equal(matchSoundPreset(SOUND_PRESETS['midnight-rain']), 'midnight-rain');
  assert.equal(matchSoundPreset(SOUND_PRESETS.silent), 'silent');
  assert.equal(
    matchSoundPreset({ ...SOUND_PRESETS['deep-code'], mechanicalTick: 25 }),
    'custom'
  );
});

test('MONOLITH themes provide dark and light palettes with safe lookup fallback', () => {
  assert.equal(MONOLITH_THEMES.length, 5);
  const darkCount = MONOLITH_THEMES.filter((t) => t.scheme === 'dark').length;
  const lightCount = MONOLITH_THEMES.filter((t) => t.scheme === 'light').length;
  assert.equal(darkCount, 4);
  assert.equal(lightCount, 1);

  assert.equal(getThemeById('midnight-cobalt').accent, '#38BDF8');
  assert.equal(getThemeById('alabaster-daylight').scheme, 'light');
  assert.equal(getThemeById('unknown-theme').id, DEFAULT_THEME_ID);
});
