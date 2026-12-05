import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPresetRoutineSlots,
  buildProtectedBusyEventsForDate,
  computeDayTimelineBar,
  evaluateAutopilotTick,
  findConflictingRoutineOrEvent,
  formatRepeatDaysLabel,
  getActiveRoutinesForDate,
  type ExecutionSlot,
} from './routineEngine';
import { dateKeyToDayStartMs } from './scheduler';
import { AlarmSoundSchema, CreateTaskSchema } from '../shared/schemas';

const DATE_KEY = '2026-11-30'; // Monday (day 1)
const SUNDAY_KEY = '2026-11-29'; // Sunday (day 0)
const MS_PER_MIN = 60_000;

test('buildPresetRoutineSlots creates full wake-to-sleep Builder & Creator timetable', () => {
  const slots = buildPresetRoutineSlots('CREATOR_BUILDER');
  assert.ok(slots.length >= 7);
  assert.equal(slots[0].title, 'Morning Workout');
  assert.equal(slots[0].startMinutes, 480); // 8:00 AM
  assert.equal(slots[1].title, 'Build My App');
  assert.equal(slots[1].durationMinutes, 180); // 3 hours
  assert.ok(slots.some((s) => s.title.toLowerCase().includes('music')));
  assert.ok(slots.some((s) => s.title.toLowerCase().includes('supper')));
});

test('getActiveRoutinesForDate filters weekdays vs everyday routines accurately', () => {
  const slots = buildPresetRoutineSlots('CREATOR_BUILDER');
  const mondaySlots = getActiveRoutinesForDate(slots, DATE_KEY);
  const sundaySlots = getActiveRoutinesForDate(slots, SUNDAY_KEY);

  // Business & Hustle is weekdays only, so Monday has 1 more slot than Sunday
  assert.equal(mondaySlots.length, slots.length);
  assert.equal(sundaySlots.length, slots.length - 1);
  assert.equal(
    sundaySlots.some((s) => s.title === 'Business & Hustle'),
    false
  );
});

test('formatRepeatDaysLabel formats everyday, weekdays, weekends, and custom days', () => {
  assert.equal(formatRepeatDaysLabel([0, 1, 2, 3, 4, 5, 6]), 'Every day');
  assert.equal(formatRepeatDaysLabel([1, 2, 3, 4, 5]), 'Weekdays');
  assert.equal(formatRepeatDaysLabel([0, 6]), 'Weekends');
  assert.equal(formatRepeatDaysLabel([1, 3, 5]), 'Mon, Wed, Fri');
});

test('computeDayTimelineBar calculates proportional positions and now marker', () => {
  const dayStart = dateKeyToDayStartMs(DATE_KEY);
  const items = [
    {
      id: 'slot-1',
      title: 'Morning Workout',
      startMs: dayStart + 480 * MS_PER_MIN, // 8:00
      endMs: dayStart + 510 * MS_PER_MIN, // 8:30
      category: 'WORKOUT' as const,
      isCompleted: true,
      isActive: false,
    },
    {
      id: 'slot-2',
      title: 'Build My App',
      startMs: dayStart + 520 * MS_PER_MIN, // 8:40
      endMs: dayStart + 700 * MS_PER_MIN, // 11:40
      category: 'DEEP_WORK' as const,
      isCompleted: false,
      isActive: true,
    },
  ];

  const bar = computeDayTimelineBar(items, DATE_KEY, 450, 1380, dayStart + 600 * MS_PER_MIN, true);
  assert.equal(bar.segments.length, 2);
  assert.equal(bar.scheduledMinutes, 210);
  assert.ok(bar.nowMarkerPct !== null && bar.nowMarkerPct > 0 && bar.nowMarkerPct < 100);
  assert.ok(bar.segments[1].widthPct > bar.segments[0].widthPct);
});

test('evaluateAutopilotTick fires Start Ping at slot start and 5-min heads-up before end', () => {
  const dayStart = dateKeyToDayStartMs(DATE_KEY);
  const slots: ExecutionSlot[] = [
    {
      id: 'r-1',
      key: 'r-1:2026-11-30',
      title: 'Morning Workout',
      kind: 'ROUTINE',
      category: 'WORKOUT',
      startMs: dayStart + 480 * MS_PER_MIN, // 8:00
      endMs: dayStart + 510 * MS_PER_MIN, // 8:30
      alarmEnabled: true,
      warnBeforeMinutes: 5,
      isCompleted: false,
    },
    {
      id: 'r-2',
      key: 'r-2:2026-11-30',
      title: 'Build My App',
      kind: 'ROUTINE',
      category: 'DEEP_WORK',
      startMs: dayStart + 520 * MS_PER_MIN, // 8:40
      endMs: dayStart + 700 * MS_PER_MIN, // 11:40
      alarmEnabled: true,
      warnBeforeMinutes: 5,
      isCompleted: false,
    },
  ];

  // At 8:00:30 -> Start ping fires for Morning Workout, next is Build My App
  const atStart = evaluateAutopilotTick(slots, dayStart + 480.5 * MS_PER_MIN, {
    autopilotEnabled: true,
    dismissedStartKeys: new Set(),
    warnedEndKeys: new Set(),
  });
  assert.equal(atStart.currentSlot?.id, 'r-1');
  assert.equal(atStart.startPingSlot?.id, 'r-1');
  assert.equal(atStart.nextSlot?.id, 'r-2');
  assert.equal(atStart.headsUpWarningSlot, null);

  // At 8:26 -> Within 5-minute heads-up window for Morning Workout (ends 8:30)
  const atHeadsUp = evaluateAutopilotTick(slots, dayStart + 506 * MS_PER_MIN, {
    autopilotEnabled: true,
    dismissedStartKeys: new Set(['r-1:2026-11-30']),
    warnedEndKeys: new Set(),
  });
  assert.equal(atHeadsUp.startPingSlot, null);
  assert.equal(atHeadsUp.headsUpWarningSlot?.id, 'r-1');
  assert.equal(atHeadsUp.minutesLeftInCurrent, 4);

  // When autopilot is disabled, neither alarm triggers
  const muted = evaluateAutopilotTick(slots, dayStart + 480.5 * MS_PER_MIN, {
    autopilotEnabled: false,
    dismissedStartKeys: new Set(),
    warnedEndKeys: new Set(),
  });
  assert.equal(muted.startPingSlot, null);
  assert.equal(muted.headsUpWarningSlot, null);
});

test('buildProtectedBusyEventsForDate merges active routines and protects them from task overlaps', () => {
  const dayStart = dateKeyToDayStartMs(DATE_KEY);
  const routines = [
    {
      id: 'r-breakfast',
      title: 'Breakfast',
      kind: 'EVENT' as const,
      category: 'MEAL' as const,
      startMinutes: 630, // 10:30 AM
      durationMinutes: 30,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      alarmEnabled: true,
      warnBeforeMinutes: 5,
      isActive: true,
      sortOrder: 0,
    },
    {
      id: 'r-weekday-gym',
      title: 'Weekday Gym',
      kind: 'EVENT' as const,
      category: 'WORKOUT' as const,
      startMinutes: 480, // 8:00 AM
      durationMinutes: 45,
      daysOfWeek: [1, 2, 3, 4, 5],
      alarmEnabled: true,
      warnBeforeMinutes: 5,
      isActive: true,
      sortOrder: 1,
    },
  ];
  const existingEvents = [
    {
      id: 'ev-lunch',
      title: 'Lunch',
      category: 'LUNCH' as const,
      startAt: new Date(dayStart + 900 * MS_PER_MIN).toISOString(), // 3:00 PM
      endAt: new Date(dayStart + 945 * MS_PER_MIN).toISOString(),
      originIanaTz: 'UTC',
      localWallStart: '15:00',
      isLocked: true,
    },
  ];

  // Monday includes Lunch + Breakfast + Weekday Gym
  const mondayBusy = buildProtectedBusyEventsForDate(existingEvents, routines, DATE_KEY, 'UTC');
  assert.equal(mondayBusy.length, 3);

  // Sunday skips Weekday Gym
  const sundayBusy = buildProtectedBusyEventsForDate([], routines, SUNDAY_KEY, 'UTC');
  assert.equal(sundayBusy.length, 1);
  assert.equal(sundayBusy[0].title, 'Breakfast');

  // Overlap detection catches Breakfast at 10:30-11:00 and allows 12:00-13:00
  const conflictBreakfast = findConflictingRoutineOrEvent(
    dayStart + 640 * MS_PER_MIN,
    dayStart + 680 * MS_PER_MIN,
    existingEvents,
    routines,
    DATE_KEY
  );
  assert.equal(conflictBreakfast?.title, 'Breakfast');

  const noConflict = findConflictingRoutineOrEvent(
    dayStart + 720 * MS_PER_MIN,
    dayStart + 780 * MS_PER_MIN,
    existingEvents,
    routines,
    DATE_KEY
  );
  assert.equal(noConflict, null);
});

test('CreateTaskSchema accepts preferredStartTime/repeatDays and AlarmSoundSchema accepts vibrant sounds', () => {
  const parsedTask = CreateTaskSchema.safeParse({
    title: 'Design homepage',
    projectId: '11111111-1111-4111-8111-111111111111',
    priority: 'HIGH',
    estimateMinutes: 45,
    scheduleNow: true,
    scheduledDateKey: '2026-12-04',
    preferredStartTime: '14:00',
    alertEnabled: true,
    repeatDays: [1, 3, 5],
  });
  assert.equal(parsedTask.success, true);

  for (const sound of ['SIREN', 'RADAR', 'KLING', 'BUZZER', 'HORN', 'BUGLE', 'BELL', 'CHIME', 'PULSE']) {
    assert.equal(AlarmSoundSchema.safeParse(sound).success, true, `Expected ${sound} to be valid`);
  }
});

