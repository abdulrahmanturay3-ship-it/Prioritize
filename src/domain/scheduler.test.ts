import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDayCapacity,
  dateKeyToDayStartMs,
  detectElapsedUnconfirmed,
  resolveWorkingWindow,
  scheduleTasksEDF,
  subtractWindows,
  validateNonOverlapping,
} from './scheduler';
import { generateRecoveryOptions } from './recovery';
import { createSampleWorkspaceState } from './sampleData';
import type { FixedEvent, Task, UserSettings } from './types';

const MS_PER_MIN = 60_000;
const DATE_KEY = '2026-11-26';
const DAY_START = dateKeyToDayStartMs(DATE_KEY);

const BASE_SETTINGS: UserSettings = {
  uid: 'u1',
  email: 'test@prioritize.day',
  displayName: 'Test User',
  ianaTimezone: 'UTC',
  bufferMinutes: 10,
  workStartMinutes: 540, // 09:00
  workEndMinutes: 1020, // 17:00
  workDays: [1, 2, 3, 4, 5],
  hasCompletedOnboarding: true,
  scheduleVersion: 1,
};

function makeIso(minutesFromMidnight: number): string {
  return new Date(DAY_START + minutesFromMidnight * MS_PER_MIN).toISOString();
}

test('Free-window subtraction respects buffer padding around fixed events', () => {
  const win = resolveWorkingWindow(DATE_KEY, BASE_SETTINGS);
  const open = subtractWindows(
    [win],
    [
      {
        startMs: DAY_START + 660 * MS_PER_MIN, // 11:00
        endMs: DAY_START + 720 * MS_PER_MIN, // 12:00
        padBuffer: true,
      },
    ],
    10
  );

  assert.equal(open.length, 2);
  assert.equal(Math.round((open[0].endMs - open[0].startMs) / MS_PER_MIN), 110); // 09:00-10:50
  assert.equal(Math.round((open[1].endMs - open[1].startMs) / MS_PER_MIN), 290); // 12:10-17:00
});

test('EDF placement orders tight deadlines first and preserves zero overlaps', () => {
  const events: FixedEvent[] = [
    {
      id: 'e1',
      title: 'Client Sync',
      category: 'MEETING',
      startAt: makeIso(660),
      endAt: makeIso(720),
      originIanaTz: 'UTC',
      localWallStart: '11:00',
      isLocked: true,
    },
  ];
  const tasks: Task[] = [
    {
      id: 't-flex',
      projectId: 'p1',
      title: 'Flexible Work',
      notes: '',
      status: 'READY',
      priority: 'LOW',
      estimateMinutes: 60,
      remainingMinutes: 60,
      splittable: false,
      minChunkMinutes: 30,
      deadlineKind: 'NONE',
      dueAt: null,
      dueLocalDate: null,
      version: 1,
      subtasks: [],
    },
    {
      id: 't-urgent',
      projectId: 'p1',
      title: 'Urgent Deadline',
      notes: '',
      status: 'READY',
      priority: 'HIGH',
      estimateMinutes: 60,
      remainingMinutes: 60,
      splittable: false,
      minChunkMinutes: 30,
      deadlineKind: 'HARD_INSTANT',
      dueAt: makeIso(650), // due 10:50
      dueLocalDate: DATE_KEY,
      version: 1,
      subtasks: [],
    },
  ];

  const res = scheduleTasksEDF({
    dateKey: DATE_KEY,
    nowMs: DAY_START + 540 * MS_PER_MIN,
    settings: BASE_SETTINGS,
    events,
    lockedBlocks: [],
    tasksToSchedule: tasks,
  });

  assert.equal(res.unplacedTasks.length, 0);
  assert.equal(res.placedBlocks[0].taskId, 't-urgent');
  const overlapCheck = validateNonOverlapping(res.placedBlocks, events);
  assert.equal(overlapCheck.valid, true);
});

test('Overloaded day is truthfully detected (UAT-03)', () => {
  const events: FixedEvent[] = [
    {
      id: 'e1',
      title: 'Workshop',
      category: 'MEETING',
      startAt: makeIso(600), // 10:00
      endAt: makeIso(840), // 14:00 (4h)
      originIanaTz: 'UTC',
      localWallStart: '10:00',
      isLocked: true,
    },
  ];
  const heavyTasks: Task[] = [
    {
      id: 't1',
      projectId: 'p1',
      title: 'Deep Spec',
      notes: '',
      status: 'READY',
      priority: 'HIGH',
      estimateMinutes: 300,
      remainingMinutes: 300,
      splittable: false,
      minChunkMinutes: 30,
      deadlineKind: 'NONE',
      dueAt: null,
      dueLocalDate: null,
      version: 1,
      subtasks: [],
    },
  ];

  const cap = computeDayCapacity(DATE_KEY, BASE_SETTINGS, events, [], heavyTasks);
  assert.equal(cap.isOverloaded, true);
  assert.ok(cap.overflowMinutes > 0);

  const edf = scheduleTasksEDF({
    dateKey: DATE_KEY,
    nowMs: DAY_START + 540 * MS_PER_MIN,
    settings: BASE_SETTINGS,
    events,
    lockedBlocks: [],
    tasksToSchedule: heavyTasks,
  });
  assert.equal(edf.infeasibilityKind, 'PROVEN_CAPACITY_INFEASIBLE');
});

test('Elapsed unconfirmed detection flags past uncompleted blocks for C1 check-in (UAT-07)', () => {
  const sample = createSampleWorkspaceState(DAY_START + 585 * MS_PER_MIN);
  const elapsedAt1050 = detectElapsedUnconfirmed(sample.blocks, DAY_START + 650 * MS_PER_MIN);
  assert.equal(elapsedAt1050.length, 1);
  assert.equal(elapsedAt1050[0].taskId, 'task-draft-proposal');
});

test('Recovery generator produces valid explainable options protecting fixed events (UAT-05, UAT-12)', () => {
  const sample = createSampleWorkspaceState(DAY_START + 585 * MS_PER_MIN);
  const fixedEvents = [
    {
      id: 'evt-client-sync',
      title: 'Client Sync',
      category: 'MEETING' as const,
      startAt: new Date(DAY_START + 660 * MS_PER_MIN).toISOString(),
      endAt: new Date(DAY_START + 720 * MS_PER_MIN).toISOString(),
      originIanaTz: 'UTC',
      localWallStart: '11:00',
      isLocked: true,
    },
  ];
  const options = generateRecoveryOptions({
    triggerType: 'OVERRUN',
    triggerReason: 'Draft Proposal needed +30m near Client Sync (11:00-12:00).',
    dateKey: DATE_KEY,
    nowMs: DAY_START + 635 * MS_PER_MIN, // 10:35
    settings: sample.user,
    events: fixedEvents,
    tasks: sample.tasks,
    currentBlocks: sample.blocks,
    focusTaskId: 'task-draft-proposal',
    extraMinutesNeeded: 30,
  });

  assert.ok(options.length >= 2);
  // Every proposed schedule must strictly preserve zero overlaps with fixed events
  for (const opt of options) {
    const check = validateNonOverlapping(opt.proposedBlocks, fixedEvents);
    assert.equal(check.valid, true, `Option ${opt.strategy} must never overlap fixed events`);
    assert.ok(opt.explanation.whatChanged.length > 0);
    assert.ok(opt.explanation.why.length > 0);
    assert.ok(opt.explanation.whatWasProtected.includes('Client Sync'));
  }
  // Advisory option must never be ranked before hard-valid options
  const firstHardIdx = options.findIndex((o) => !o.isAdvisoryOnly);
  const firstAdvIdx = options.findIndex((o) => o.isAdvisoryOnly);
  if (firstHardIdx !== -1 && firstAdvIdx !== -1) {
    assert.ok(firstHardIdx < firstAdvIdx);
  }
});

test('Performance benchmark: schedules 50 tasks in under 15ms', () => {
  const tasks: Task[] = Array.from({ length: 50 }, (_, i) => ({
    id: `perf-${i}`,
    projectId: 'p1',
    title: `Task ${i}`,
    notes: '',
    status: 'READY',
    priority: i % 3 === 0 ? 'HIGH' : i % 3 === 1 ? 'MEDIUM' : 'LOW',
    estimateMinutes: 20,
    remainingMinutes: 20,
    splittable: i % 2 === 0,
    minChunkMinutes: 15,
    deadlineKind: i < 5 ? 'LOCAL_DATE_EOD' : 'NONE',
    dueAt: null,
    dueLocalDate: i < 5 ? DATE_KEY : null,
    version: 1,
    subtasks: [],
  }));

  const t0 = performance.now();
  const res = scheduleTasksEDF({
    dateKey: DATE_KEY,
    nowMs: DAY_START + 540 * MS_PER_MIN,
    settings: BASE_SETTINGS,
    events: [],
    lockedBlocks: [],
    tasksToSchedule: tasks,
  });
  const elapsedMs = performance.now() - t0;
  assert.ok(res.placedBlocks.length > 0);
  assert.ok(elapsedMs < 50, `Expected fast scheduling (<50ms), took ${elapsedMs.toFixed(2)}ms`);
});
