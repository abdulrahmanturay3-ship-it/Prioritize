import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTaskEditToBlocks,
  buildPendingCheckInQueue,
  canStartTimelineItem,
  describeUpcomingAlarmState,
  filterCheckInEligibleBlocks,
  formatMissedReasonMemoryText,
  getTimelineItemPhase,
  selectActiveTimelineEntryId,
} from './timelineExecution';
import type { ScheduleBlock } from './types';
import { evaluateAutopilotTick, type ExecutionSlot } from './routineEngine';
import { dateKeyToDayStartMs } from './scheduler';

const DATE_KEY = '2026-12-07';
const MS_PER_MIN = 60_000;

function atTime(hour24: number, minute = 0): number {
  return dateKeyToDayStartMs(DATE_KEY) + (hour24 * 60 + minute) * MS_PER_MIN;
}

test('real-world scenario: slept at 5am, woke at 2pm, at 6:20pm with 6:40pm Focus Task', () => {
  const clientPrep = {
    id: 'client-prep',
    title: 'Client proposal prep',
    startMs: atTime(8, 0),
    endMs: atTime(8, 30),
    isCompleted: false,
    isMissed: false,
    alarmEnabled: true,
    durationMinutes: 30,
  };
  const deepWork = {
    id: 'deep-work',
    title: 'Project sprint',
    startMs: atTime(10, 0),
    endMs: atTime(12, 0),
    isCompleted: false,
    isMissed: false,
    alarmEnabled: true,
    durationMinutes: 120,
    blockId: 'blk-deep',
  };
  const eveningTask = {
    id: 'evening-sprint',
    title: 'Ship release notes',
    startMs: atTime(18, 40), // 6:40 PM
    endMs: atTime(19, 20),   // 7:20 PM
    isCompleted: false,
    isMissed: false,
    alarmEnabled: true,
    durationMinutes: 40,
    blockId: 'blk-evening-sprint',
  };

  const entries: Array<{
    id: string;
    title: string;
    startMs: number;
    endMs: number;
    isCompleted: boolean;
    isMissed: boolean;
    alarmEnabled: boolean;
    durationMinutes: number;
    blockId?: string;
  }> = [clientPrep, deepWork, eveningTask];
  const now620pm = atTime(18, 20); // 6:20 PM

  // 1. At 6:20 PM, 6:40 PM Focus Task is strictly UPCOMING — CANNOT be started early & NOT active
  assert.equal(getTimelineItemPhase(eveningTask, now620pm), 'UPCOMING');
  assert.equal(canStartTimelineItem(eveningTask, now620pm), false);
  assert.equal(selectActiveTimelineEntryId(entries, now620pm, null), null);

  // Even if a stale focusSession id points to eveningTask before 6:40 PM, it must NOT render as active
  assert.equal(selectActiveTimelineEntryId(entries, now620pm, 'blk-evening-sprint'), null);

  // 2. Hero waiting banner shows alarm armed for 6:40 PM in 20m (not started)
  const waiting = describeUpcomingAlarmState(eveningTask, now620pm, true);
  assert.equal(waiting.alarmArmed, true);
  assert.equal(waiting.minutesUntilStart, 20);
  assert.match(waiting.statusLabel, /Alarm armed/);
  assert.match(waiting.statusLabel, /20m/);

  // 3. Morning missed Focus Tasks stay unconfirmed (never auto-completed) and enter check-in queue in order
  const checkInQueue = buildPendingCheckInQueue(entries, now620pm);
  assert.deepEqual(
    checkInQueue.map((e) => e.id),
    ['client-prep', 'deep-work']
  );
  // Past unconfirmed items cannot be started in the past either
  assert.equal(canStartTimelineItem(clientPrep, now620pm), false);

  // 4. Autopilot alarm at 6:20 PM is strictly OFF
  const slots: ExecutionSlot[] = entries.map((e) => ({
    id: e.id,
    key: e.id,
    title: e.title,
    kind: e.blockId ? 'BLOCK' : 'ROUTINE',
    category: 'DEEP_WORK',
    itemType: 'task',
    startMs: e.startMs,
    endMs: e.endMs,
    alarmEnabled: e.alarmEnabled,
    warnBeforeMinutes: 5,
    isCompleted: e.isCompleted,
    isMissed: e.isMissed,
    blockId: e.blockId,
  }));

  const tick620 = evaluateAutopilotTick(slots, now620pm, {
    autopilotEnabled: true,
    dismissedStartKeys: new Set(),
    dismissedEndKeys: new Set(),
    warnedEndKeys: new Set(),
  });
  assert.equal(tick620.currentSlot, null);
  assert.equal(tick620.startPingSlot, null);
  assert.equal(tick620.endAlarmSlot, null);
  assert.equal(tick620.nextSlot?.id, 'evening-sprint');

  // 5. At 6:40 PM sharp: alarm rings AND Focus Task becomes active automatically!
  const now640pm = atTime(18, 40);
  assert.equal(getTimelineItemPhase(eveningTask, now640pm), 'ACTIVE');
  assert.equal(canStartTimelineItem(eveningTask, now640pm), true);
  assert.equal(selectActiveTimelineEntryId(entries, now640pm, null), 'evening-sprint');

  const tick640 = evaluateAutopilotTick(slots, now640pm, {
    autopilotEnabled: true,
    dismissedStartKeys: new Set(),
    dismissedEndKeys: new Set(),
    warnedEndKeys: new Set(),
  });
  assert.equal(tick640.currentSlot?.id, 'evening-sprint');
  assert.equal(tick640.startPingSlot?.id, 'evening-sprint');

  // 6. At 7:20:30 PM if user never touched it: NOT auto-completed, enters check-in queue + end alarm fires
  const now720pm = atTime(19, 20) + 30_000;
  assert.equal(getTimelineItemPhase(eveningTask, now720pm), 'PAST_UNCONFIRMED');
  assert.equal(selectActiveTimelineEntryId(entries, now720pm, null), null);
  assert.deepEqual(
    buildPendingCheckInQueue(entries, now720pm).map((e) => e.id),
    ['client-prep', 'deep-work', 'evening-sprint']
  );

  const tick720 = evaluateAutopilotTick(slots, now720pm, {
    autopilotEnabled: true,
    dismissedStartKeys: new Set(['evening-sprint']),
    dismissedEndKeys: new Set(),
    warnedEndKeys: new Set(['evening-sprint']),
  });
  assert.equal(tick720.endAlarmSlot?.id, 'evening-sprint');
});

test('completed and missed items leave the check-in queue and active selection immediately', () => {
  const now = atTime(14, 0);
  const doneItem = {
    id: 'a',
    startMs: atTime(8, 0),
    endMs: atTime(8, 30),
    isCompleted: true,
    isMissed: false,
  };
  const missedItem = {
    id: 'b',
    startMs: atTime(9, 0),
    endMs: atTime(10, 0),
    isCompleted: false,
    isMissed: true,
  };
  const activeItem = {
    id: 'c',
    startMs: atTime(13, 30),
    endMs: atTime(14, 30),
    isCompleted: false,
    isMissed: false,
  };

  assert.equal(getTimelineItemPhase(doneItem, now), 'COMPLETED');
  assert.equal(getTimelineItemPhase(missedItem, now), 'MISSED');
  assert.equal(getTimelineItemPhase(activeItem, now), 'ACTIVE');
  assert.equal(buildPendingCheckInQueue([doneItem, missedItem, activeItem], now).length, 0);
  assert.equal(selectActiveTimelineEntryId([doneItem, missedItem, activeItem], now), 'c');
});

test('formatMissedReasonMemoryText captures quick reason and custom user explanation cleanly', () => {
  const start = atTime(8, 0);
  const withBoth = formatMissedReasonMemoryText(
    'Breakfast',
    start,
    'Slept late',
    'Slept at 5am, woke up at 2pm'
  );
  assert.match(withBoth, /Missed "Breakfast"/);
  assert.match(withBoth, /Slept late — Slept at 5am, woke up at 2pm/);

  const reasonOnly = formatMissedReasonMemoryText('Workout', start, 'Low energy', '');
  assert.match(reasonOnly, /Missed "Workout"/);
  assert.match(reasonOnly, /Low energy/);
});

test('filterCheckInEligibleBlocks excludes Wake Up, Sleep, Breakfast, Workout, and yesterday blocks', () => {
  const mkBlock = (id: string, taskId: string, dateKey: string, startMin: number, durMin: number): ScheduleBlock => {
    const startMs = dateKeyToDayStartMs(dateKey) + startMin * MS_PER_MIN;
    return {
      id,
      taskId,
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(startMs + durMin * MS_PER_MIN).toISOString(),
      originIanaTz: 'UTC',
      localWallStart: `${dateKey}T08:30`,
      status: 'SCHEDULED',
      isLocked: false,
      scheduleVersion: 1,
    };
  };

  const tasks = new Map([
    ['t-wake', { id: 't-wake', title: 'Wake Up', status: 'SCHEDULED' as const }],
    ['t-sleep', { id: 't-sleep', title: 'Wind Down & Sleep', status: 'SCHEDULED' as const }],
    ['t-workout', { id: 't-workout', title: 'Workout', status: 'SCHEDULED' as const }],
    ['t-breakfast', { id: 't-breakfast', title: 'Breakfast', status: 'SCHEDULED' as const }],
    ['t-work', { id: 't-work', title: 'Work on app marketing', status: 'SCHEDULED' as const }],
    ['t-yesterday', { id: 't-yesterday', title: 'Ship launch blog', status: 'SCHEDULED' as const }],
  ]);

  const blocks: ScheduleBlock[] = [
    mkBlock('b-wake', 't-wake', DATE_KEY, 8 * 60 + 30, 15),
    mkBlock('b-sleep', 't-sleep', DATE_KEY, 23 * 60, 30),
    mkBlock('b-workout', 't-workout', DATE_KEY, 18 * 60 + 30, 45),
    mkBlock('b-breakfast', 't-breakfast', DATE_KEY, 9 * 60, 30),
    mkBlock('b-work', 't-work', DATE_KEY, 9 * 60, 120),
    mkBlock('b-yesterday', 't-yesterday', '2026-12-06', 10 * 60, 60),
  ];

  const eligible = filterCheckInEligibleBlocks(blocks, tasks, DATE_KEY);
  assert.deepEqual(
    eligible.map((b) => b.id),
    ['b-work']
  );
});

test('rescheduling a MISSED 9:00-11:00 task to 11:30-1:00 at 11:42 AM immediately reactivates it as live instead of jumping 10h ahead', () => {
  const marketingBlock: ScheduleBlock = {
    id: 'blk-marketing',
    taskId: 'task-marketing',
    startAt: new Date(atTime(9, 0)).toISOString(),
    endAt: new Date(atTime(11, 0)).toISOString(),
    originIanaTz: 'UTC',
    localWallStart: `${DATE_KEY}T09:00`,
    status: 'MISSED',
    isLocked: false,
    scheduleVersion: 1,
  };
  const musicBlock: ScheduleBlock = {
    id: 'blk-music',
    taskId: 'task-music',
    startAt: new Date(atTime(22, 0)).toISOString(),
    endAt: new Date(atTime(23, 0)).toISOString(),
    originIanaTz: 'UTC',
    localWallStart: `${DATE_KEY}T22:00`,
    status: 'SCHEDULED',
    isLocked: false,
    scheduleVersion: 1,
  };

  const now1142 = atTime(11, 42);

  // User edits missed marketing block to 11:30 AM for 90 minutes (11:30 AM - 1:00 PM)
  const result = applyTaskEditToBlocks({
    blocks: [marketingBlock, musicBlock],
    taskId: 'task-marketing',
    targetBlockId: 'blk-marketing',
    isTaskCompleted: false,
    estimateMinutes: 90,
    scheduledDateKey: DATE_KEY,
    startHHMM: '11:30',
    fallbackDateKey: DATE_KEY,
  });

  assert.equal(result.reactivatedFromMissed, true);
  assert.equal(result.updatedBlock?.status, 'SCHEDULED');
  assert.equal(new Date(result.updatedBlock!.startAt).getTime(), atTime(11, 30));
  assert.equal(new Date(result.updatedBlock!.endAt).getTime(), atTime(13, 0));

  const timelineEntries = result.nextBlocks.map((b) => ({
    id: b.id,
    blockId: b.id,
    startMs: new Date(b.startAt).getTime(),
    endMs: new Date(b.endAt).getTime(),
    isCompleted: b.status === 'COMPLETED',
    isMissed: b.status === 'MISSED',
  }));

  // Immediately live at 11:42 AM — does NOT stay MISSED and does NOT jump 10h 18m to 10:00 PM music
  assert.equal(getTimelineItemPhase(timelineEntries[0], now1142), 'ACTIVE');
  assert.equal(canStartTimelineItem(timelineEntries[0], now1142), true);
  assert.equal(selectActiveTimelineEntryId(timelineEntries, now1142), 'blk-marketing');
});

test('editing an unscheduled task with a start time creates a new SCHEDULED block sorted chronologically', () => {
  const eveningBlock: ScheduleBlock = {
    id: 'blk-evening',
    taskId: 'task-evening',
    startAt: new Date(atTime(20, 0)).toISOString(),
    endAt: new Date(atTime(21, 0)).toISOString(),
    originIanaTz: 'UTC',
    localWallStart: `${DATE_KEY}T20:00`,
    status: 'SCHEDULED',
    isLocked: false,
    scheduleVersion: 1,
  };

  const result = applyTaskEditToBlocks({
    blocks: [eveningBlock],
    taskId: 'task-new',
    targetBlockId: null,
    isTaskCompleted: false,
    estimateMinutes: 60,
    scheduledDateKey: DATE_KEY,
    startHHMM: '14:00',
    fallbackDateKey: DATE_KEY,
    createNewBlock: ({ startAt, endAt, localWallStart }) => ({
      id: 'blk-created',
      taskId: 'task-new',
      startAt,
      endAt,
      originIanaTz: 'UTC',
      localWallStart,
      status: 'SCHEDULED',
      isLocked: false,
      scheduleVersion: 1,
    }),
  });

  assert.equal(result.createdBlock?.id, 'blk-created');
  assert.equal(result.createdBlock?.status, 'SCHEDULED');
  assert.deepEqual(
    result.nextBlocks.map((b) => b.id),
    ['blk-created', 'blk-evening']
  );
});

test('confirmation is ONLY asked when a task end time is due, NEVER before (11:00 PM - 11:45 PM task)', () => {
  const startMs = atTime(23, 0); // 11:00 PM
  const endMs = atTime(23, 45); // 11:45 PM
  const entry = {
    id: 'blk-marketing-11pm',
    title: 'Marketing your app',
    startMs,
    endMs,
    isCompleted: false,
    isMissed: false,
  };
  const slot: ExecutionSlot = {
    id: entry.id,
    key: entry.id,
    title: entry.title,
    kind: 'BLOCK',
    category: 'DEEP_WORK',
    itemType: 'task',
    startMs,
    endMs,
    alarmEnabled: true,
    warnBeforeMinutes: 5,
    isCompleted: false,
    isMissed: false,
    blockId: entry.id,
  };

  // Before start (8:00 PM, 10:59 PM), at start (11:00 PM), and 1 minute before due (11:44 PM):
  // NEVER ask "Did you finish?" before endMs!
  for (const probeMs of [
    atTime(20, 0),
    atTime(22, 59),
    atTime(23, 0),
    atTime(23, 44),
    endMs - 1,
  ]) {
    assert.equal(
      buildPendingCheckInQueue([entry], probeMs).length,
      0,
      `Check-in queue must be empty before 11:45 PM (probe=${new Date(probeMs).toISOString()})`
    );
    const tick = evaluateAutopilotTick([slot], probeMs, {
      autopilotEnabled: true,
      dismissedStartKeys: new Set([entry.id]),
      dismissedEndKeys: new Set(),
      warnedEndKeys: new Set(),
    });
    assert.equal(
      tick.endAlarmSlot,
      null,
      `End confirmation alarm must NOT fire before 11:45 PM (probe=${new Date(probeMs).toISOString()})`
    );
  }

  // At 11:45 PM sharp (time is due): NOW confirmation triggers!
  assert.equal(getTimelineItemPhase(entry, endMs), 'PAST_UNCONFIRMED');
  assert.deepEqual(
    buildPendingCheckInQueue([entry], endMs).map((e) => e.id),
    [entry.id]
  );
  const dueTick = evaluateAutopilotTick([slot], endMs + 1_000, {
    autopilotEnabled: true,
    dismissedStartKeys: new Set([entry.id]),
    dismissedEndKeys: new Set(),
    warnedEndKeys: new Set([entry.id]),
  });
  assert.equal(dueTick.endAlarmSlot?.id, entry.id);
});

test('buildPendingCheckInQueue never fires retroactive check-ins for items that ended before onboardingCompletedAt or item createdAt', () => {
  const onboardingAt730pm = atTime(19, 30);
  const now815pm = atTime(20, 15);

  const items = [
    // Ended at 8:45 AM — before user finished onboarding at 7:30 PM
    { id: 'morning-task', startMs: atTime(8, 0), endMs: atTime(8, 45), isCompleted: false, isMissed: false },
    // Ended at 7:00 PM — before user finished onboarding at 7:30 PM
    { id: 'evening-before-setup', startMs: atTime(18, 15), endMs: atTime(19, 0), isCompleted: false, isMissed: false },
    // Created at 8:10 PM with an earlier end time (7:55 PM) — must NOT trigger immediately upon creation
    { id: 'just-created-past', startMs: atTime(7, 0), endMs: atTime(19, 55), isCompleted: false, isMissed: false, createdAtMs: atTime(20, 10) },
    // Created at 7:35 PM, ran 7:40 PM - 8:05 PM, now 8:15 PM — genuinely elapsed while app was active!
    { id: 'genuinely-elapsed', startMs: atTime(19, 40), endMs: atTime(20, 5), isCompleted: false, isMissed: false, createdAtMs: atTime(19, 35) },
  ];

  const queue = buildPendingCheckInQueue(items, now815pm, { activeSinceMs: onboardingAt730pm });
  assert.deepEqual(
    queue.map((q) => q.id),
    ['genuinely-elapsed']
  );
});


