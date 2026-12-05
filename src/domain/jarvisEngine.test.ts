import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDailyBriefing, parseLocalJarvisCommand } from './jarvisEngine';
import type { DayCapacitySummary } from './types';

test('parseLocalJarvisCommand parses repeating routine with time and duration cleanly', () => {
  const res = parseLocalJarvisCommand('Workout every day at 7am for 45m', '2026-11-29');
  assert.equal(res.actions.length, 1);
  assert.equal(res.actions[0].type, 'ADD_ROUTINE');
  if (res.actions[0].type === 'ADD_ROUTINE') {
    assert.equal(res.actions[0].payload.title, 'Workout');
    assert.equal(res.actions[0].payload.startMinutes, 420);
    assert.equal(res.actions[0].payload.durationMinutes, 45);
    assert.deepEqual(res.actions[0].payload.daysOfWeek, [0, 1, 2, 3, 4, 5, 6]);
    assert.equal(res.actions[0].payload.category, 'WORKOUT');
  }

  const weekdayRes = parseLocalJarvisCommand('Add workout every weekday at 8am for 45m', '2026-11-29');
  assert.equal(weekdayRes.actions[0].type, 'ADD_ROUTINE');
  if (weekdayRes.actions[0].type === 'ADD_ROUTINE') {
    assert.equal(weekdayRes.actions[0].payload.title, 'workout');
    assert.equal(weekdayRes.actions[0].payload.startMinutes, 480);
    assert.deepEqual(weekdayRes.actions[0].payload.daysOfWeek, [1, 2, 3, 4, 5]);
  }
});

test('parseLocalJarvisCommand parses daily habit creation and keeps helpful duration', () => {
  const res = parseLocalJarvisCommand('Add habit Stretch 10m every day', '2026-11-29');
  assert.equal(res.actions.length, 1);
  assert.equal(res.actions[0].type, 'ADD_HABIT');
  if (res.actions[0].type === 'ADD_HABIT') {
    assert.equal(res.actions[0].payload.title, 'Stretch 10m');
    assert.equal(res.actions[0].payload.category, 'FITNESS');
  }

  const water = parseLocalJarvisCommand('Add habit drink water daily', '2026-11-29');
  assert.equal(water.actions[0].type, 'ADD_HABIT');
  if (water.actions[0].type === 'ADD_HABIT') {
    assert.equal(water.actions[0].payload.category, 'HEALTH');
  }
});

test('parseLocalJarvisCommand triggers schedule recovery when behind', () => {
  const res = parseLocalJarvisCommand('I overslept 1 hour, fix my day', '2026-11-29');
  assert.equal(res.actions.length, 1);
  assert.equal(res.actions[0].type, 'TRIGGER_RECOVERY');
  if (res.actions[0].type === 'TRIGGER_RECOVERY') {
    assert.equal(res.actions[0].payload.extraMinutes, 60);
  }
});

test('parseLocalJarvisCommand parses personal rule saving', () => {
  const res = parseLocalJarvisCommand('Remember never schedule heavy work after 8pm', '2026-11-29');
  assert.equal(res.actions[0].type, 'SAVE_RULE');
});

test('buildDailyBriefing produces overload briefing when day is overloaded', () => {
  const capacity: DayCapacitySummary = {
    dateKey: '2026-11-29',
    workWindowMinutes: 480,
    fixedEventMinutes: 120,
    bufferMinutesReserved: 30,
    openTaskCapacityMinutes: 330,
    plannedTaskMinutes: 420,
    remainingFreeMinutes: 0,
    overflowMinutes: 90,
    isOverloaded: true,
  };

  const card = buildDailyBriefing({
    nowMs: new Date('2026-11-29T13:00:00').getTime(),
    todayKey: '2026-11-29',
    firstName: 'Alex',
    blocks: [],
    tasks: [],
    routines: [],
    habits: [],
    completedHabitsCount: 0,
    capacity,
  });

  assert.ok(card);
  assert.equal(card.mode, 'MIDDAY');
  assert.equal(card.actionKind, 'RECOVER');
});
