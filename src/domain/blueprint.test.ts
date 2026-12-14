import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPersonaDefaultsToDraft,
  applyStressLevelToDraft,
  buildDayBlueprintFromOnboarding,
  buildHumanBoundaryAnchors,
  computeOnboardingPreviewTimeline,
  computeSleepAndWakeMetrics,
  createInitialOnboardingDraft,
  parseHHMMToMinutes,
  rebalanceHumanBoundaryAnchorsForWakeSleep,
  updateAnchorStartTime,
} from './blueprint';
import { dateKeyToDayStartMs, hasTimeOverlap, zonedDateKeyToDayStartMs } from './scheduler';
import { buildPendingCheckInQueue, getTimelineItemPhase } from './timelineExecution';
import { evaluateAutopilotTick } from './routineEngine';

const DAY_KEY = '2026-11-28';
const DAY_START = dateKeyToDayStartMs(DAY_KEY);
const NOW_MS = DAY_START + 9 * 60 * 60_000;

test('computeSleepAndWakeMetrics calculates standard and past-midnight schedules accurately', () => {
  // 07:30 wake (450) -> 22:30 sleep (1350) = 15h awake, 9h sleep
  const standard = computeSleepAndWakeMetrics(450, 1350);
  assert.equal(standard.awakeDurationMinutes, 900);
  assert.equal(standard.sleepDurationMinutes, 540);
  assert.equal(standard.sleepHoursLabel, '9h');
  assert.equal(standard.awakeHoursLabel, '15h');

  // Night owl: 08:30 wake (510) -> 00:30 sleep (30) = 16h awake, 8h sleep
  const nightOwl = computeSleepAndWakeMetrics(510, 30);
  assert.equal(nightOwl.awakeDurationMinutes, 960);
  assert.equal(nightOwl.sleepDurationMinutes, 480);
  assert.equal(nightOwl.sleepHoursLabel, '8h');
});

test('applyStressLevelToDraft tunes breathing room buffers automatically', () => {
  let draft = createInitialOnboardingDraft('Europe/London');
  draft = applyStressLevelToDraft(draft, 'CALM');
  assert.equal(draft.stressLevel, 'CALM');
  assert.equal(draft.bufferMinutes, 5);

  draft = applyStressLevelToDraft(draft, 'OVERWHELMED');
  assert.equal(draft.stressLevel, 'OVERWHELMED');
  assert.equal(draft.bufferMinutes, 15);

  draft.primaryGoal = 'DEEP_FOCUS';
  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.equal(result.workspace.user.stressLevel, 'OVERWHELMED');
  assert.equal(result.workspace.user.primaryGoal, 'DEEP_FOCUS');
  assert.equal(result.workspace.user.bufferMinutes, 15);
});

test('buildDayBlueprintFromOnboarding produces conflict-free blocks protecting fixed anchors', () => {
  let draft = createInitialOnboardingDraft('Europe/London');
  draft = applyPersonaDefaultsToDraft(draft, 'ARTIST');
  draft.displayName = 'Maya';
  draft.bufferMinutes = 15;

  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.equal(result.workspace.user.displayName, 'Maya');
  assert.equal(result.workspace.user.persona, 'ARTIST');
  assert.equal(result.workspace.user.bufferMinutes, 15);
  assert.ok(
    result.workspace.events.length + (result.workspace.routines?.length ?? 0) >= 1,
    'Expected starter protected routines or fixed events'
  );
  assert.ok(result.workspace.blocks.length >= 2, 'Expected starter tasks scheduled');

  // Verify zero overlap between scheduled task blocks and protected fixed events / routines
  for (const block of result.workspace.blocks) {
    const bStart = new Date(block.startAt).getTime();
    const bEnd = new Date(block.endAt).getTime();
    for (const ev of result.workspace.events) {
      const eStart = new Date(ev.startAt).getTime();
      const eEnd = new Date(ev.endAt).getTime();
      assert.equal(
        hasTimeOverlap(bStart, bEnd, eStart, eEnd),
        false,
        `Block overlapped protected event ${ev.title}`
      );
    }
    for (const routine of result.workspace.routines ?? []) {
      const rStart = DAY_START + routine.startMinutes * 60_000;
      const rEnd = rStart + routine.durationMinutes * 60_000;
      assert.equal(
        hasTimeOverlap(bStart, bEnd, rStart, rEnd),
        false,
        `Block overlapped daily routine ${routine.title}`
      );
    }
  }
});

test('buildDayBlueprintFromOnboarding detects overload honestly when priorities exceed capacity', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.workStartMinutes = 540; // 09:00
  draft.workEndMinutes = 720; // 12:00 (3h window)
  draft.anchors = [
    {
      id: 'a1',
      title: 'Long Workshop',
      category: 'MEETING',
      startTime: '09:30',
      endTime: '11:30',
      enabled: true,
    },
  ];
  draft.tasks = [
    { id: 't1', title: 'Heavy Deck', estimateMinutes: 120, priority: 'HIGH' },
    { id: 't2', title: 'Budget Audit', estimateMinutes: 90, priority: 'MEDIUM' },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.ok(result.unplacedTaskIds.length >= 1, 'Expected unplaced tasks when capacity is exceeded');
  assert.equal(result.workspace.blocks.length, 0);
});

test('buildDayBlueprintFromOnboarding respects empty tasks and skipped anchors for a clean empty day', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.anchors = draft.anchors.map((a) => ({ ...a, enabled: false }));
  draft.tasks = [];

  const result = buildDayBlueprintFromOnboarding(draft, NOW_MS);
  assert.equal(result.workspace.tasks.length, 0);
  assert.equal(result.workspace.blocks.length, 0);
  assert.equal(result.workspace.events.length, 0);
});

test('buildDayBlueprintFromOnboarding never schedules focus blocks before the user wakes up', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.wakeMinutes = 600; // 10:00 AM
  draft.sleepMinutes = 120; // 2:00 AM (next day)
  draft.tasks = [
    { id: 't1', title: 'Deep work sprint', estimateMinutes: 60, priority: 'HIGH' },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, DAY_START + 6 * 60 * 60_000);
  assert.equal(result.workspace.user.wakeMinutes, 600);
  assert.equal(result.workspace.user.sleepMinutes, 120);
  assert.ok(result.workspace.user.workStartMinutes >= 630, 'Work window should start after wake up');
  assert.ok(result.workspace.blocks.length >= 1, 'Expected focus block to be scheduled');
  const firstStartMs = new Date(result.workspace.blocks[0].startAt).getTime();
  assert.ok(
    firstStartMs >= DAY_START + 600 * 60_000,
    'Scheduled task must never start before the user wakes up'
  );
});

test('buildDayBlueprintFromOnboarding schedules mid-day onboarding tasks ahead of nowMs instead of in the past', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.wakeMinutes = 420; // 7:00 AM
  draft.sleepMinutes = 1350; // 10:30 PM
  draft.workStartMinutes = 540; // 9:00 AM
  draft.workEndMinutes = 1080; // 6:00 PM
  draft.anchors = draft.anchors.map((a) => ({ ...a, enabled: false }));
  draft.tasks = [
    { id: 't1', title: 'Deep work sprint', estimateMinutes: 60, priority: 'HIGH' },
    { id: 't2', title: 'Client follow-ups', estimateMinutes: 45, priority: 'MEDIUM' },
  ];

  // User completes onboarding at 1:20 PM
  const afternoonNowMs = DAY_START + (13 * 60 + 20) * 60_000;
  const result = buildDayBlueprintFromOnboarding(draft, afternoonNowMs);
  assert.equal(result.workspace.blocks.length, 2);
  for (const blk of result.workspace.blocks) {
    assert.ok(
      new Date(blk.startAt).getTime() >= afternoonNowMs,
      `Expected onboarding task ${blk.id} to start at/after 1:20 PM, got ${blk.startAt}`
    );
  }
});

test('buildHumanBoundaryAnchors generates non-overlapping morning tea, breakfast, lunch, walk, and supper across wake profiles', () => {
  for (const [wake, sleep] of [
    [360, 1290], // Early bird: 6:00 AM - 9:30 PM
    [420, 1350], // Classic: 7:00 AM - 10:30 PM
    [600, 90], // Night owl: 10:00 AM - 1:30 AM
  ]) {
    const anchors = buildHumanBoundaryAnchors(wake, sleep);
    assert.equal(anchors.length, 5);
    assert.deepEqual(
      anchors.map((a) => a.title),
      ['Morning tea & start', 'Breakfast', 'Lunch break', 'Go for a walk', 'Supper']
    );

    let prevEnd = -1;
    for (const anchor of anchors) {
      const start = parseHHMMToMinutes(anchor.startTime);
      const end = parseHHMMToMinutes(anchor.endTime);
      assert.ok(end > start, `Expected ${anchor.title} end > start`);
      assert.ok(start >= prevEnd, `Expected ${anchor.title} (${start}) >= prevEnd (${prevEnd})`);
      prevEnd = end;
    }
  }
});

test('rebalanceHumanBoundaryAnchorsForWakeSleep shifts unedited boundaries while preserving custom times and toggles', () => {
  const initial = buildHumanBoundaryAnchors(420, 1350).map((a) =>
    a.id === 'boundary-walk' ? { ...a, enabled: true } : a
  );
  const editedBreakfast = initial.map((a) =>
    a.id === 'boundary-breakfast' ? updateAnchorStartTime(a, '08:15') : a
  );
  const rebalanced = rebalanceHumanBoundaryAnchorsForWakeSleep(
    editedBreakfast,
    360, // shift wake from 7:00 AM -> 6:00 AM
    1320,
    new Set(['boundary-breakfast'])
  );

  const tea = rebalanced.find((a) => a.id === 'boundary-morning-tea')!;
  const breakfast = rebalanced.find((a) => a.id === 'boundary-breakfast')!;
  const walk = rebalanced.find((a) => a.id === 'boundary-walk')!;

  assert.equal(tea.startTime, '06:15', 'Unedited morning tea should follow 6:00 AM wake');
  assert.equal(breakfast.startTime, '08:15', 'Manually edited breakfast time must be preserved');
  assert.equal(breakfast.endTime, '08:45', 'Breakfast duration should stay 30m');
  assert.equal(walk.enabled, true, 'Enabled toggle for Go for a walk must be preserved');
});

test('buildDayBlueprintFromOnboarding turns enabled human boundaries into protected daily routines without task overlap', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.wakeMinutes = 420;
  draft.sleepMinutes = 1350;
  draft.anchors = buildHumanBoundaryAnchors(420, 1350).map((a) => ({
    ...a,
    enabled: true,
  }));
  draft.tasks = [
    { id: 't1', title: 'Ship quarterly roadmap', estimateMinutes: 60, priority: 'HIGH' },
    { id: 't2', title: 'Review partner deck', estimateMinutes: 45, priority: 'MEDIUM' },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, DAY_START + 8 * 60 * 60_000);
  const routineTitles = (result.workspace.routines ?? []).map((r) => r.title);
  assert.deepEqual(routineTitles, [
    'Morning tea & start',
    'Breakfast',
    'Lunch break',
    'Go for a walk',
    'Supper',
  ]);
  for (const routine of result.workspace.routines ?? []) {
    assert.equal(routine.itemType, 'routine');
    assert.equal(routine.alarmEnabled, false);
  }
  assert.equal(result.workspace.blocks.length, 2);

  for (const block of result.workspace.blocks) {
    const bStart = new Date(block.startAt).getTime();
    const bEnd = new Date(block.endAt).getTime();
    for (const routine of result.workspace.routines ?? []) {
      const rStart = DAY_START + routine.startMinutes * 60_000;
      const rEnd = rStart + routine.durationMinutes * 60_000;
      assert.equal(
        hasTimeOverlap(bStart, bEnd, rStart, rEnd),
        false,
        `Focus block overlapped human boundary ${routine.title}`
      );
    }
  }
});

test('server-side IANA timezone onboarding at 8:50 PM PST schedules evening tasks ahead of nowMs with zero premature check-ins', () => {
  const tz = 'America/Los_Angeles';
  const pstDayStart = zonedDateKeyToDayStartMs('2026-12-09', tz);
  const now850pmPst = pstDayStart + (20 * 60 + 50) * 60_000; // 8:50 PM PST (04:50 UTC next day!)

  const draft = createInitialOnboardingDraft(tz);
  draft.wakeMinutes = 450; // 7:30 AM
  draft.sleepMinutes = 23 * 60; // 11:00 PM Wind Down
  draft.workStartMinutes = 510;
  draft.workEndMinutes = 22 * 60 + 30;
  draft.anchors = buildHumanBoundaryAnchors(draft.wakeMinutes, draft.sleepMinutes);
  draft.tasks = [
    { id: 't-mkt', title: 'Marketing your app', estimateMinutes: 45, priority: 'HIGH' },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, now850pmPst, undefined, {
    useUserTimezone: true,
  });

  assert.equal(result.workspace.blocks.length, 1, 'Expected Marketing your app to be scheduled');
  const blk = result.workspace.blocks[0];
  const startMs = new Date(blk.startAt).getTime();
  const endMs = new Date(blk.endAt).getTime();

  assert.ok(
    startMs >= now850pmPst,
    `Expected task to start at/after 8:50 PM PST, got ${blk.startAt}`
  );
  assert.ok(
    endMs <= pstDayStart + 23 * 60 * 60_000,
    `Expected task to finish before 11:00 PM PST wind-down, got ${blk.endAt}`
  );

  const checkInItems = buildPendingCheckInQueue(
    [{ id: blk.id, startMs, endMs, isCompleted: false, isMissed: false }],
    now850pmPst
  );
  assert.equal(checkInItems.length, 0, 'Must NOT trigger premature check-in right after onboarding');
});

test('onboarding task set for 11:00 PM in user timezone is saved at 11:00 PM local time (not UTC-shifted into the past)', () => {
  const tz = 'America/Los_Angeles';
  const pstDayStart = zonedDateKeyToDayStartMs('2026-12-09', tz);
  const now8pmPst = pstDayStart + 20 * 60 * 60_000; // 8:00 PM PST
  const expected11pmPst = pstDayStart + 23 * 60 * 60_000; // 11:00 PM PST

  const draft = createInitialOnboardingDraft(tz);
  draft.wakeMinutes = 480;
  draft.sleepMinutes = 60; // 1:00 AM next day
  draft.anchors = draft.anchors.map((a) => ({ ...a, enabled: false }));
  draft.tasks = [
    {
      id: 't-mkt-11pm',
      title: 'Marketing your app',
      estimateMinutes: 45,
      priority: 'HIGH',
      preferredStartTime: '23:00',
    },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, now8pmPst, undefined, {
    useUserTimezone: true,
  });

  assert.equal(result.workspace.blocks.length, 1);
  const blk = result.workspace.blocks[0];
  const startMs = new Date(blk.startAt).getTime();
  const endMs = new Date(blk.endAt).getTime();

  assert.equal(startMs, expected11pmPst, 'Task must start at exact 11:00 PM PST');
  assert.equal(endMs, expected11pmPst + 45 * 60_000, 'Task must end at 11:45 PM PST');
  assert.equal(
    getTimelineItemPhase({ startMs, endMs, isCompleted: false, isMissed: false }, now8pmPst),
    'UPCOMING'
  );
  assert.equal(
    buildPendingCheckInQueue([{ id: blk.id, startMs, endMs, isCompleted: false, isMissed: false }], now8pmPst).length,
    0
  );

  const autopilot = evaluateAutopilotTick(
    [
      {
        id: blk.id,
        key: blk.id,
        title: 'Marketing your app',
        kind: 'BLOCK',
        category: 'DEEP_WORK',
        itemType: 'task',
        startMs,
        endMs,
        alarmEnabled: true,
        warnBeforeMinutes: 5,
        isCompleted: false,
        isMissed: false,
        blockId: blk.id,
      },
    ],
    now8pmPst,
    {
      autopilotEnabled: true,
      dismissedStartKeys: new Set(),
      dismissedEndKeys: new Set(),
      warnedEndKeys: new Set(),
    }
  );
  assert.equal(autopilot.endAlarmSlot, null, 'End confirmation must NOT fire before 11:45 PM');
  assert.equal(autopilot.startPingSlot, null, 'Start ping must NOT fire 3 hours early');
});

test('onboarding task with already-elapsed preferredStartTime rolls cleanly to tomorrow so it never starts past-due', () => {
  const tz = 'UTC';
  const dayStart = zonedDateKeyToDayStartMs('2026-12-09', tz);
  const now2pm = dayStart + 14 * 60 * 60_000;

  const draft = createInitialOnboardingDraft(tz);
  draft.anchors = draft.anchors.map((a) => ({ ...a, enabled: false }));
  draft.tasks = [
    {
      id: 't-morning',
      title: 'Morning outreach',
      estimateMinutes: 45,
      priority: 'HIGH',
      preferredStartTime: '09:00',
    },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, now2pm, undefined, {
    useUserTimezone: true,
  });

  assert.equal(result.workspace.blocks.length, 1);
  const startMs = new Date(result.workspace.blocks[0].startAt).getTime();
  assert.ok(startMs > now2pm, 'Already-elapsed preferred start time must roll to tomorrow');
});

test('computeOnboardingPreviewTimeline anchors Step 5 preview to real nowMs instead of hardcoded 9:00 AM', () => {
  const draft = createInitialOnboardingDraft('UTC');
  draft.wakeMinutes = 450; // 7:30 AM
  draft.sleepMinutes = 23 * 60; // 11:00 PM
  draft.anchors = buildHumanBoundaryAnchors(draft.wakeMinutes, draft.sleepMinutes);
  draft.tasks = [
    { id: 't1', title: 'Marketing your app', estimateMinutes: 45, priority: 'HIGH' },
  ];

  // 8:50 PM local time
  const now850pm = DAY_START + (20 * 60 + 50) * 60_000;
  const preview = computeOnboardingPreviewTimeline(draft, now850pm);
  const taskItem = preview.find((item) => item.kind === 'task');
  assert.ok(taskItem, 'Expected Marketing your app in Step 5 preview');
  assert.ok(
    taskItem.startMinutes >= 20 * 60 + 50,
    `Expected preview task start >= 8:50 PM (1250m), got ${taskItem.startMinutes}m`
  );
  assert.equal(taskItem.isTomorrow, false);
});

test('late-night onboarding past sleep window stamps onboardingCompletedAt and places first task cleanly on Tomorrow morning', () => {
  const tz = 'UTC';
  const dayStart = zonedDateKeyToDayStartMs('2026-12-13', tz);
  const now1055pm = dayStart + (22 * 60 + 55) * 60_000; // 10:55 PM — past 10:30 PM sleep!

  const draft = createInitialOnboardingDraft(tz);
  draft.wakeMinutes = 450; // 7:30 AM
  draft.sleepMinutes = 22 * 60 + 30; // 10:30 PM
  draft.workStartMinutes = 540; // 9:00 AM
  draft.workEndMinutes = 1080; // 6:00 PM
  draft.anchors = buildHumanBoundaryAnchors(draft.wakeMinutes, draft.sleepMinutes);
  draft.tasks = [
    { id: 't-launch', title: 'Ship Q2 Launch Page', estimateMinutes: 60, priority: 'HIGH' },
  ];

  const result = buildDayBlueprintFromOnboarding(draft, now1055pm, undefined, {
    useUserTimezone: true,
  });

  assert.equal(result.workspace.user.onboardingCompletedAt, new Date(now1055pm).toISOString());
  assert.equal(result.workspace.blocks.length, 1, 'Starter task should roll cleanly onto Tomorrow morning');
  assert.equal(result.workspace.tasks[0].status, 'SCHEDULED');
  const startMs = new Date(result.workspace.blocks[0].startAt).getTime();
  assert.ok(startMs > now1055pm, 'Rolled task must start tomorrow morning after nowMs');
});


