import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectAdaptiveRoutineSuggestion,
  loadDismissedAdaptiveRoutineIds,
  markAdaptiveRoutineHandled,
} from './adaptiveRhythm';

test('detectAdaptiveRoutineSuggestion proposes a daily rhythm from wake + meal anchor', () => {
  const lunchIso = new Date(2026, 11, 6, 12, 30, 0).toISOString();
  const suggestion = detectAdaptiveRoutineSuggestion({
    user: {
      wakeMinutes: 7 * 60,
      sleepMinutes: 22 * 60 + 30,
      workStartMinutes: 8 * 60,
      hasCompletedOnboarding: true,
    },
    events: [{ title: 'Lunch break', category: 'LUNCH', startAt: lunchIso }],
    routines: [],
  });

  assert.ok(suggestion);
  assert.match(suggestion.headline, /7(?::00)? AM/);
  assert.match(suggestion.headline, /12:30 PM/);
});

test('detectAdaptiveRoutineSuggestion returns null when user already has 3+ active routines', () => {
  const suggestion = detectAdaptiveRoutineSuggestion({
    user: {
      wakeMinutes: 7 * 60,
      sleepMinutes: 23 * 60,
      workStartMinutes: 8 * 60,
      hasCompletedOnboarding: true,
    },
    events: [],
    routines: [
      { title: 'Wake', category: 'WORKOUT', startMinutes: 420, isActive: true },
      { title: 'Lunch', category: 'MEAL', startMinutes: 750, isActive: true },
      { title: 'Wind down', category: 'WIND_DOWN', startMinutes: 1350, isActive: true },
    ],
  });

  assert.equal(suggestion, null);
});

test('markAdaptiveRoutineHandled persists dismissed IDs and suppresses repeated prompt', () => {
  const store = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };

  const first = detectAdaptiveRoutineSuggestion({
    user: {
      wakeMinutes: 450,
      sleepMinutes: 1380,
      workStartMinutes: 510,
      hasCompletedOnboarding: true,
    },
    events: [],
    routines: [],
  });
  assert.ok(first);

  markAdaptiveRoutineHandled(first.id, mockStorage);
  const dismissed = loadDismissedAdaptiveRoutineIds(mockStorage);
  assert.equal(dismissed.has(first.id), true);

  const second = detectAdaptiveRoutineSuggestion({
    user: {
      wakeMinutes: 450,
      sleepMinutes: 1380,
      workStartMinutes: 510,
      hasCompletedOnboarding: true,
    },
    events: [],
    routines: [],
    dismissedIds: dismissed,
  });
  assert.equal(second, null);
});
