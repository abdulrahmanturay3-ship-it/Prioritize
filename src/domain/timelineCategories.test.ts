import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDayBoundaryAnchors,
  classifyTimelineItemType,
  getRoutineFlavor,
  shouldAllowFocusTimer,
  shouldCountTowardDailyTasks,
  shouldFireGentleAnchorPing,
  shouldTrackMissedOrCheckIn,
} from './timelineCategories';
import { buildDayBlueprintFromOnboarding, createInitialOnboardingDraft } from './blueprint';
import { evaluateAutopilotTick, type ExecutionSlot } from './routineEngine';
import { dateKeyToDayStartMs } from './scheduler';

const DAY_KEY = '2026-12-07';
const DAY_START = dateKeyToDayStartMs(DAY_KEY);
const MIN = 60_000;

test('classifyTimelineItemType separates Day Anchors, Daily Routines, and Focus Tasks', () => {
  // 1. Anchors
  assert.equal(classifyTimelineItemType({ title: 'Wake Up' }), 'anchor');
  assert.equal(classifyTimelineItemType({ title: 'Wind Down & Sleep' }), 'anchor');
  assert.equal(classifyTimelineItemType({ title: 'Sleep' }), 'anchor');
  assert.equal(classifyTimelineItemType({ title: 'Bedtime' }), 'anchor');

  // 2. Daily Routines / Life Perks
  assert.equal(classifyTimelineItemType({ title: 'Breakfast' }), 'routine');
  assert.equal(classifyTimelineItemType({ title: 'Lunch break', category: 'LUNCH' }), 'routine');
  assert.equal(classifyTimelineItemType({ title: 'Supper & Eat Food', category: 'MEAL' }), 'routine');
  assert.equal(classifyTimelineItemType({ title: 'Workout & reset', category: 'WORKOUT' }), 'routine');
  assert.equal(classifyTimelineItemType({ title: 'Evening Entertainment' }), 'routine');
  assert.equal(classifyTimelineItemType({ title: 'Netflix & Chill' }), 'routine');
  assert.equal(classifyTimelineItemType({ title: 'Family time & errands' }), 'routine');

  // 3. Focus Tasks
  assert.equal(
    classifyTimelineItemType({ title: 'Deep work sprint', kind: 'BLOCK', category: 'DEEP_WORK' }),
    'task'
  );
  assert.equal(
    classifyTimelineItemType({ title: 'Business & client follow-ups', kind: 'BLOCK' }),
    'task'
  );
  assert.equal(
    classifyTimelineItemType({ title: 'Study / learn a new skill', kind: 'BLOCK' }),
    'task'
  );
  assert.equal(
    classifyTimelineItemType({ title: 'Morning meeting', kind: 'EVENT', category: 'MEETING' }),
    'task'
  );
});

test('category rules enforce zero focus timer/guilt for anchors & routines and task-only completion counts', () => {
  assert.equal(shouldCountTowardDailyTasks('anchor'), false);
  assert.equal(shouldCountTowardDailyTasks('routine'), false);
  assert.equal(shouldCountTowardDailyTasks('task'), true);

  assert.equal(shouldAllowFocusTimer('anchor'), false);
  assert.equal(shouldAllowFocusTimer('routine'), false);
  assert.equal(shouldAllowFocusTimer('task'), true);

  assert.equal(shouldTrackMissedOrCheckIn('anchor'), false);
  assert.equal(shouldTrackMissedOrCheckIn('routine'), false);
  assert.equal(shouldTrackMissedOrCheckIn('task'), true);

  assert.equal(shouldFireGentleAnchorPing('anchor'), true);
  assert.equal(shouldFireGentleAnchorPing('routine'), false);
  assert.equal(shouldFireGentleAnchorPing('task'), false);
});

test('buildDayBoundaryAnchors emits single-timestamp Wake Up and Wind Down & Sleep markers', () => {
  const anchors = buildDayBoundaryAnchors({ wakeMinutes: 420, sleepMinutes: 1380 }, DAY_KEY);
  assert.equal(anchors.length, 2);
  assert.equal(anchors[0].itemType, 'anchor');
  assert.equal(anchors[0].anchorRole, 'wake');
  assert.equal(anchors[0].title, 'Wake Up');
  assert.equal(anchors[0].timeMs, DAY_START + 420 * MIN);

  assert.equal(anchors[1].itemType, 'anchor');
  assert.equal(anchors[1].anchorRole, 'sleep');
  assert.equal(anchors[1].title, 'Wind Down & Sleep');
  assert.equal(anchors[1].timeMs, DAY_START + 1380 * MIN);
  assert.equal(anchors[1].isNextDay, false);
});

test('buildDayBoundaryAnchors supports night-owl past-midnight bedtimes and late wake times without clamping to 6:00 PM', () => {
  // Waking at 9:00 AM (540) and sleeping at 1:30 AM (90)
  const nightOwl = buildDayBoundaryAnchors({ wakeMinutes: 540, sleepMinutes: 90 }, DAY_KEY);
  assert.equal(nightOwl[0].minutesFromMidnight, 540);
  assert.equal(nightOwl[0].timeMs, DAY_START + 540 * MIN);
  assert.equal(nightOwl[1].minutesFromMidnight, 90);
  assert.equal(nightOwl[1].isNextDay, true);
  assert.equal(nightOwl[1].timeMs, DAY_START + (90 + 1440) * MIN);
  assert.ok(nightOwl[1].timeMs > nightOwl[0].timeMs, 'Past-midnight sleep must sort after Wake Up');

  // Waking at 2:00 PM (840) and sleeping at 5:00 AM (300)
  const lateShift = buildDayBoundaryAnchors({ wakeMinutes: 840, sleepMinutes: 300 }, DAY_KEY);
  assert.equal(lateShift[0].minutesFromMidnight, 840);
  assert.equal(lateShift[1].minutesFromMidnight, 300);
  assert.equal(lateShift[1].isNextDay, true);
  assert.equal(lateShift[1].timeMs, DAY_START + (300 + 1440) * MIN);
});

test('getRoutineFlavor classifies meals, workout, entertainment, and general care', () => {
  assert.equal(getRoutineFlavor('Breakfast'), 'meal');
  assert.equal(getRoutineFlavor('Supper'), 'meal');
  assert.equal(getRoutineFlavor('Morning Workout'), 'workout');
  assert.equal(getRoutineFlavor('Evening Entertainment'), 'entertainment');
  assert.equal(getRoutineFlavor('Family time'), 'care');
});

test('evaluateAutopilotTick fires gentle start ping for anchors, zero alarms for routines, full lifecycle for tasks', () => {
  const wakeAnchor: ExecutionSlot = {
    id: 'anchor-wake',
    key: 'anchor:wake',
    title: 'Wake Up',
    kind: 'EVENT',
    itemType: 'anchor',
    category: 'OTHER',
    startMs: DAY_START + 420 * MIN, // 7:00 AM
    endMs: DAY_START + 420 * MIN, // single timestamp, no duration
    alarmEnabled: true,
    warnBeforeMinutes: 0,
    isCompleted: false,
  };

  const lunchRoutine: ExecutionSlot = {
    id: 'routine-lunch',
    key: 'routine:lunch',
    title: 'Lunch',
    kind: 'ROUTINE',
    itemType: 'routine',
    category: 'MEAL',
    startMs: DAY_START + 720 * MIN, // 12:00 PM
    endMs: DAY_START + 765 * MIN, // 12:45 PM
    alarmEnabled: true,
    warnBeforeMinutes: 5,
    isCompleted: false,
  };

  const deepWorkTask: ExecutionSlot = {
    id: 'blk-1',
    key: 'block:blk-1',
    title: 'Ship API Refactor',
    kind: 'BLOCK',
    itemType: 'task',
    category: 'DEEP_WORK',
    startMs: DAY_START + 540 * MIN, // 9:00 AM
    endMs: DAY_START + 600 * MIN, // 10:00 AM
    alarmEnabled: true,
    warnBeforeMinutes: 5,
    isCompleted: false,
    blockId: 'blk-1',
    taskId: 'task-1',
  };

  const baseOpts = {
    autopilotEnabled: true,
    dismissedStartKeys: new Set<string>(),
    dismissedEndKeys: new Set<string>(),
    warnedEndKeys: new Set<string>(),
  };

  // At 7:00 AM -> Wake Up anchor fires gentle Reminder Ping ONLY (never currentSlot, never endAlarm)
  const atWake = evaluateAutopilotTick([wakeAnchor, deepWorkTask, lunchRoutine], DAY_START + 420 * MIN, baseOpts);
  assert.equal(atWake.startPingSlot?.key, 'anchor:wake');
  assert.equal(atWake.currentSlot, null);
  assert.equal(atWake.endAlarmSlot, null);

  // At 12:00 PM (Lunch start) -> Routine NEVER triggers start ping, end alarm, or current focus slot
  const atLunchStart = evaluateAutopilotTick(
    [wakeAnchor, lunchRoutine],
    DAY_START + 720 * MIN,
    { ...baseOpts, dismissedStartKeys: new Set(['anchor:wake']) }
  );
  assert.equal(atLunchStart.startPingSlot, null);
  assert.equal(atLunchStart.endAlarmSlot, null);
  assert.equal(atLunchStart.currentSlot, null);

  // At 12:45 PM (Lunch end) -> Routine NEVER triggers end banking alarm
  const atLunchEnd = evaluateAutopilotTick(
    [lunchRoutine],
    DAY_START + 765 * MIN,
    baseOpts
  );
  assert.equal(atLunchEnd.endAlarmSlot, null);

  // At 9:00 AM -> Focus Task triggers start ping and is currentSlot
  const atTaskStart = evaluateAutopilotTick(
    [wakeAnchor, deepWorkTask, lunchRoutine],
    DAY_START + 540 * MIN,
    { ...baseOpts, dismissedStartKeys: new Set(['anchor:wake']) }
  );
  assert.equal(atTaskStart.startPingSlot?.key, 'block:blk-1');
  assert.equal(atTaskStart.currentSlot?.key, 'block:blk-1');

  // At 10:00 AM -> Focus Task triggers end banking alarm
  const atTaskEnd = evaluateAutopilotTick(
    [deepWorkTask],
    DAY_START + 600 * MIN,
    { ...baseOpts, dismissedStartKeys: new Set(['block:blk-1']) }
  );
  assert.equal(atTaskEnd.endAlarmSlot?.key, 'block:blk-1');
});

test('buildDayBlueprintFromOnboarding maps Wake/Sleep to user anchor bounds, meals/workout to daily routines, and work items to tasks', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.wakeMinutes = 420; // 7:00 AM
  draft.sleepMinutes = 1380; // 11:00 PM
  draft.anchors = [
    { id: 'wake', title: 'Wake Up', category: 'OTHER', startTime: '07:00', endTime: '07:30', enabled: true },
    { id: 'lunch', title: 'Lunch break', category: 'LUNCH', startTime: '12:30', endTime: '13:15', enabled: true },
    { id: 'meeting', title: 'Team standup', category: 'MEETING', startTime: '10:00', endTime: '10:30', enabled: true },
    { id: 'sleep', title: 'Sleep', category: 'BREAK', startTime: '23:00', endTime: '23:30', enabled: true },
  ];
  draft.tasks = [
    { id: 't1', title: 'Deep work sprint', estimateMinutes: 60, priority: 'HIGH' },
    { id: 't2', title: 'Workout & reset', estimateMinutes: 45, priority: 'MEDIUM' },
  ];

  const { workspace } = buildDayBlueprintFromOnboarding(draft, DAY_START + 8 * 60 * MIN);

  // Wake Up & Sleep saved as user boundary times (anchors), NOT duration events or tasks
  assert.equal(workspace.user.wakeMinutes, 420);
  assert.equal(workspace.user.sleepMinutes, 1380);
  assert.equal(
    workspace.events.some((e) => /wake|sleep/i.test(e.title)),
    false
  );

  // Lunch & Workout mapped into daily repeating routines (`itemType: 'routine'`, `alarmEnabled: false`)
  const routines = workspace.routines ?? [];
  const lunch = routines.find((r) => /lunch/i.test(r.title));
  const workout = routines.find((r) => /workout/i.test(r.title));
  assert.ok(lunch, 'Lunch should map to daily routine');
  assert.equal(lunch.itemType, 'routine');
  assert.deepEqual(lunch.daysOfWeek, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(lunch.alarmEnabled, false);

  assert.ok(workout, 'Workout starter should map to daily routine');
  assert.equal(workout.itemType, 'routine');
  assert.equal(workout.alarmEnabled, false);

  // Deep work sprint remains a full focus Task with a scheduled block
  assert.equal(workspace.tasks.some((t) => t.title === 'Deep work sprint'), true);
  assert.equal(workspace.tasks.some((t) => /workout/i.test(t.title)), false);
  assert.equal(workspace.blocks.length >= 1, true);
});
