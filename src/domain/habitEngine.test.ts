import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFreeTimeGaps,
  computeHabitStreak,
  computeOverallExecutionStreak,
  createStarterHabits,
} from './habitEngine';
import type { FocusSessionRecord, Habit, HabitLog } from './types';
import { dateKeyToDayStartMs } from './scheduler';

test('computeHabitStreak counts consecutive daily logs and tolerates unfinished today', () => {
  const habit: Habit = {
    id: 'h1',
    title: 'Drink 2L water',
    category: 'HEALTH',
    icon: 'droplets',
    targetPerDay: 1,
    daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
    reminderMinutes: null,
    isActive: true,
    sortOrder: 0,
  };

  const logs: HabitLog[] = [
    { id: 'l1', habitId: 'h1', routineId: null, localDate: '2026-11-28', completedCount: 1, completedAt: '' },
    { id: 'l2', habitId: 'h1', routineId: null, localDate: '2026-11-27', completedCount: 1, completedAt: '' },
    { id: 'l3', habitId: 'h1', routineId: null, localDate: '2026-11-26', completedCount: 1, completedAt: '' },
  ];

  // Today (2026-11-29) not yet done -> streak stays alive at 3
  const beforeToday = computeHabitStreak(habit, logs, '2026-11-29');
  assert.equal(beforeToday.completedToday, false);
  assert.equal(beforeToday.currentStreak, 3);
  assert.equal(beforeToday.bestStreak, 3);

  // Completing today bumps streak to 4
  const afterToday = computeHabitStreak(
    habit,
    [
      ...logs,
      { id: 'l4', habitId: 'h1', routineId: null, localDate: '2026-11-29', completedCount: 1, completedAt: '' },
    ],
    '2026-11-29'
  );
  assert.equal(afterToday.completedToday, true);
  assert.equal(afterToday.currentStreak, 4);
  assert.equal(afterToday.bestStreak, 4);
});

test('computeHabitStreak skips unscheduled rest days without breaking weekday streak', () => {
  // 2026-11-30 is Monday, 2026-11-29 is Sunday, 2026-11-28 is Saturday, 2026-11-27 is Friday
  const weekdayHabit: Habit = {
    id: 'h-wk',
    title: 'Morning gym',
    category: 'FITNESS',
    icon: 'dumbbell',
    targetPerDay: 1,
    daysOfWeek: [1, 2, 3, 4, 5],
    reminderMinutes: 480,
    isActive: true,
    sortOrder: 0,
  };

  const logs: HabitLog[] = [
    { id: 'a', habitId: 'h-wk', routineId: null, localDate: '2026-11-30', completedCount: 1, completedAt: '' },
    { id: 'b', habitId: 'h-wk', routineId: null, localDate: '2026-11-27', completedCount: 1, completedAt: '' },
    { id: 'c', habitId: 'h-wk', routineId: null, localDate: '2026-11-26', completedCount: 1, completedAt: '' },
  ];

  const stats = computeHabitStreak(weekdayHabit, logs, '2026-11-30');
  assert.equal(stats.currentStreak, 3);
});

test('computeOverallExecutionStreak merges habit logs and completed focus sessions', () => {
  const logs: HabitLog[] = [
    { id: '1', habitId: 'h1', routineId: null, localDate: '2026-11-29', completedCount: 1, completedAt: '' },
    { id: '2', habitId: 'h1', routineId: null, localDate: '2026-11-27', completedCount: 1, completedAt: '' },
  ];
  const sessions: FocusSessionRecord[] = [
    {
      id: 's1',
      taskId: 't1',
      routineId: null,
      title: 'Build feature',
      projectName: 'App',
      localDate: '2026-11-28',
      plannedMinutes: 45,
      actualMinutes: 45,
      addedExtraMinutes: 0,
      outcome: 'COMPLETED',
      energyAfter: 'ENERGIZED',
      reflectionNote: '',
      completedAt: '2026-11-28T15:00:00.000Z',
    },
  ];

  const res = computeOverallExecutionStreak(logs, sessions, '2026-11-29');
  assert.equal(res.currentStreak, 3);
  assert.equal(res.activeDaysLast30, 3);
});

test('computeFreeTimeGaps finds meaningful open breathing gaps between items', () => {
  const dateKey = '2026-11-29';
  const base = dateKeyToDayStartMs(dateKey);
  const intervals = [
    { startMs: base + 9 * 60 * 60_000, endMs: base + 10 * 60 * 60_000 }, // 9-10
    { startMs: base + 10 * 60 * 60_000 + 10 * 60_000, endMs: base + 11 * 60 * 60_000 }, // 10:10-11 (10m gap too small)
    { startMs: base + 12 * 60 * 60_000 + 30 * 60_000, endMs: base + 13 * 60 * 60_000 }, // 12:30-13 (90m gap)
  ];

  const gaps = computeFreeTimeGaps(intervals, dateKey, 7 * 60, 22 * 60, 25);
  assert.equal(gaps.length, 1);
  assert.equal(gaps[0].durationMinutes, 90);
});

test('createStarterHabits returns 4 clean starter habits', () => {
  const list = createStarterHabits();
  assert.equal(list.length, 4);
  assert.ok(list.every((h) => h.title.length > 0 && h.daysOfWeek.length > 0));
});
