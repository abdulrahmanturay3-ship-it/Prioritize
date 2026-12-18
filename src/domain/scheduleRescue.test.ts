import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateQuietRescue, identifyNeedleMoverTask } from './scheduleRescue';
import { computeDayCapacity, dateKeyToDayStartMs } from './scheduler';
import type { FixedEvent, ScheduleBlock, Task, UserSettings } from './types';

const MS_PER_MIN = 60_000;
const DATE_KEY = '2026-12-18';
const DAY_START = dateKeyToDayStartMs(DATE_KEY);

const BASE_SETTINGS: UserSettings = {
  uid: 'founder-1',
  email: 'founder@prioritize.app',
  displayName: 'Alex Founder',
  ianaTimezone: 'UTC',
  bufferMinutes: 10,
  workStartMinutes: 9 * 60,
  workEndMinutes: 17 * 60,
  workDays: [1, 2, 3, 4, 5],
  hasCompletedOnboarding: true,
  scheduleVersion: 1,
};

function makeTask(partial: Partial<Task> & { id: string; title: string }): Task {
  return {
    projectId: 'inbox',
    notes: '',
    status: 'SCHEDULED',
    priority: 'MEDIUM',
    estimateMinutes: 60,
    remainingMinutes: 60,
    splittable: false,
    minChunkMinutes: 30,
    deadlineKind: 'NONE',
    dueAt: null,
    dueLocalDate: null,
    version: 1,
    subtasks: [],
    ...partial,
  };
}

function makeBlock(id: string, taskId: string, startMin: number, durationMin: number): ScheduleBlock {
  const startMs = DAY_START + startMin * MS_PER_MIN;
  const endMs = startMs + durationMin * MS_PER_MIN;
  return {
    id,
    taskId,
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    originIanaTz: 'UTC',
    localWallStart: `${DATE_KEY}T09:00`,
    status: 'SCHEDULED',
    isLocked: false,
    scheduleVersion: 1,
  };
}

function makeEvent(id: string, title: string, startMin: number, durationMin: number): FixedEvent {
  const startMs = DAY_START + startMin * MS_PER_MIN;
  const endMs = startMs + durationMin * MS_PER_MIN;
  return {
    id,
    title,
    category: 'MEETING',
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString(),
    originIanaTz: 'UTC',
    localWallStart: `${DATE_KEY}T12:00`,
    isLocked: true,
  };
}

test('stays completely quiet on a clean, balanced founder day', () => {
  const nowMs = DAY_START + 9 * 60 * MS_PER_MIN; // 9:00 AM
  const tasks = [
    makeTask({ id: 't1', title: 'Ship v2 billing flow', priority: 'HIGH', estimateMinutes: 90, remainingMinutes: 90 }),
    makeTask({ id: 't2', title: 'Review design mockups', priority: 'MEDIUM', estimateMinutes: 45, remainingMinutes: 45 }),
  ];
  const blocks = [
    makeBlock('b1', 't1', 9 * 60 + 30, 90),
    makeBlock('b2', 't2', 13 * 60, 45),
  ];
  const capacity = computeDayCapacity(DATE_KEY, BASE_SETTINGS, [], blocks, []);

  const assessment = evaluateQuietRescue({
    dateKey: DATE_KEY,
    nowMs,
    settings: BASE_SETTINGS,
    events: [],
    tasks,
    blocks,
    capacity,
    elapsedUnconfirmed: [],
  });

  assert.equal(assessment.shouldSurface, false);
  assert.equal(assessment.signal, null);
  assert.equal(assessment.severity, 'calm');
  assert.equal(assessment.protectedNeedleMoverTitle, 'Ship v2 billing flow');
});

test('surfaces proactively when blocks slip behind and protects the #1 needle-mover', () => {
  const nowMs = DAY_START + 11 * 60 * MS_PER_MIN; // 11:00 AM
  const tasks = [
    makeTask({
      id: 't-top',
      title: 'Finalize Investor Memo',
      priority: 'HIGH',
      deadlineKind: 'HARD_INSTANT',
      estimateMinutes: 90,
      remainingMinutes: 90,
    }),
    makeTask({
      id: 't-mid',
      title: 'Clean up CRM tags',
      priority: 'LOW',
      estimateMinutes: 60,
      remainingMinutes: 60,
    }),
  ];
  const b1 = makeBlock('b1', 't-top', 9 * 60, 90); // 9:00-10:30 (slipped!)
  const b2 = makeBlock('b2', 't-mid', 11 * 60, 60);
  const events = [makeEvent('e1', 'Customer Demo', 12 * 60, 60)];
  const blocks = [b1, b2];
  const capacity = computeDayCapacity(DATE_KEY, BASE_SETTINGS, events, blocks, []);

  const assessment = evaluateQuietRescue({
    dateKey: DATE_KEY,
    nowMs,
    settings: BASE_SETTINGS,
    events,
    tasks,
    blocks,
    capacity,
    elapsedUnconfirmed: [b1],
  });

  assert.equal(assessment.shouldSurface, true);
  assert.equal(assessment.signal, 'BEHIND_SCHEDULE');
  assert.equal(assessment.protectedNeedleMoverTitle, 'Finalize Investor Memo');
  assert.ok(assessment.primaryPlan, 'Expected a 1-tap primary rescue plan');
  assert.equal(assessment.primaryPlan.option.hardValid, true);
  assert.ok(
    assessment.headline.includes('Finalize Investor Memo'),
    `Expected headline to reference #1 priority, got: ${assessment.headline}`
  );
  // Primary plan should NOT defer the #1 investor memo to tomorrow
  const deferredTop = assessment.primaryPlan.option.changes.some(
    (c) => c.taskId === 't-top' && c.action === 'DEFER_TOMORROW'
  );
  assert.equal(deferredTop, false);
});

test('surfaces on an overbooked day and prefers deferring lower-priority work to Tomorrow', () => {
  const nowMs = DAY_START + 13 * 60 * MS_PER_MIN; // 1:00 PM (only 4h left before 5 PM)
  const tasks = [
    makeTask({ id: 't-high', title: 'Close Enterprise Contract', priority: 'HIGH', estimateMinutes: 120, remainingMinutes: 120 }),
    makeTask({ id: 't-med', title: 'Record product walkthrough', priority: 'MEDIUM', estimateMinutes: 90, remainingMinutes: 90 }),
    makeTask({ id: 't-low', title: 'Organize Notion wiki', priority: 'LOW', estimateMinutes: 90, remainingMinutes: 90 }),
  ];
  const blocks = [
    makeBlock('b1', 't-high', 13 * 60, 120),
    makeBlock('b2', 't-med', 15 * 60, 90),
    makeBlock('b3', 't-low', 16 * 60 + 30, 90),
  ];
  const capacity = computeDayCapacity(DATE_KEY, BASE_SETTINGS, [], blocks, []);

  const assessment = evaluateQuietRescue({
    dateKey: DATE_KEY,
    nowMs,
    settings: BASE_SETTINGS,
    events: [],
    tasks,
    blocks,
    capacity,
    elapsedUnconfirmed: [],
  });

  assert.equal(assessment.shouldSurface, true);
  assert.equal(assessment.signal, 'OVERLOADED');
  assert.ok(assessment.primaryPlan);
  assert.equal(assessment.primaryPlan.option.hardValid, true);
  // Must keep Close Enterprise Contract on Today
  const deferredHigh = assessment.primaryPlan.option.changes.some(
    (c) => c.taskId === 't-high' && c.action === 'DEFER_TOMORROW'
  );
  assert.equal(deferredHigh, false);
  // Should defer lower-priority item to Tomorrow
  const deferredLow = assessment.primaryPlan.option.changes.some(
    (c) => c.taskId === 't-low' && c.action === 'DEFER_TOMORROW'
  );
  assert.equal(deferredLow, true);
});

test('supports on-demand founder rescue ("Running behind?") even on a clean day', () => {
  const nowMs = DAY_START + 10 * 60 * MS_PER_MIN; // 10:00 AM
  const tasks = [
    makeTask({ id: 't1', title: 'Write launch announcement', priority: 'HIGH', estimateMinutes: 60, remainingMinutes: 60 }),
    makeTask({ id: 't2', title: 'Inbox zero', priority: 'LOW', estimateMinutes: 45, remainingMinutes: 45 }),
  ];
  const blocks = [
    makeBlock('b1', 't1', 10 * 60, 60),
    makeBlock('b2', 't2', 11 * 60 + 15, 45),
  ];
  const capacity = computeDayCapacity(DATE_KEY, BASE_SETTINGS, [], blocks, []);

  const assessment = evaluateQuietRescue({
    dateKey: DATE_KEY,
    nowMs,
    settings: BASE_SETTINGS,
    events: [],
    tasks,
    blocks,
    capacity,
    elapsedUnconfirmed: [],
    forceManual: true,
  });

  assert.equal(assessment.shouldSurface, true);
  assert.equal(assessment.isManual, true);
  assert.equal(assessment.signal, 'MANUAL_CHECK');
  assert.ok(assessment.primaryPlan);
  assert.ok(
    assessment.primaryPlan.option.changes.some((c) => c.action !== 'KEEP'),
    'Manual rescue must propose at least one concrete adjustment'
  );
  assert.equal(
    assessment.alternativePlans.every((p) => !p.option.isAdvisoryOnly),
    true,
    'Inline quick presets should exclude advisory boundary overrides when hard-valid plans exist'
  );
});

test('identifies deadline + high priority task as #1 needle-mover over earlier low-priority block', () => {
  const tasks = [
    makeTask({ id: 'low', title: 'Sort receipts', priority: 'LOW' }),
    makeTask({ id: 'top', title: 'Pitch Series A partner', priority: 'HIGH', deadlineKind: 'HARD_INSTANT' }),
  ];
  const blocks = [
    makeBlock('b1', 'low', 9 * 60, 30),
    makeBlock('b2', 'top', 14 * 60, 60),
  ];

  const top = identifyNeedleMoverTask(DATE_KEY, blocks, tasks);
  assert.equal(top?.id, 'top');
});
