import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFrictionInsights, detectLearnedRoutineSuggestions } from './patternLearning';
import { encodeHabitIconMeta } from './habitEngine';
import type { FocusSessionRecord, Habit, HabitLog, RoutineSlot, ScheduleBlock } from './types';
import type { TaskFeedbackEntry } from './executionLearning';

test('detectLearnedRoutineSuggestions detects consistent habits, repeated focus sessions, and skips existing routines', () => {
  const habits: Habit[] = [
    {
      id: 'h-sing',
      title: 'Practice singing',
      category: 'CREATIVE',
      icon: encodeHabitIconMeta('flame', 120, 14),
      targetPerDay: 1,
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: 1020,
      isActive: true,
      sortOrder: 0,
    },
    {
      id: 'h-already',
      title: 'Morning Workout',
      category: 'FITNESS',
      icon: 'dumbbell',
      targetPerDay: 1,
      daysOfWeek: [1, 2, 3, 4, 5],
      reminderMinutes: 480,
      isActive: true,
      sortOrder: 1,
    },
  ];

  const habitLogs: HabitLog[] = [
    { id: '1', habitId: 'h-sing', routineId: null, localDate: '2026-12-07', completedCount: 1, completedAt: '2026-12-07T17:05:00Z' },
    { id: '2', habitId: 'h-sing', routineId: null, localDate: '2026-12-08', completedCount: 1, completedAt: '2026-12-08T17:10:00Z' },
    { id: '3', habitId: 'h-sing', routineId: null, localDate: '2026-12-09', completedCount: 1, completedAt: '2026-12-09T17:00:00Z' },
    { id: '4', habitId: 'h-already', routineId: null, localDate: '2026-12-07', completedCount: 1, completedAt: '2026-12-07T08:00:00Z' },
    { id: '5', habitId: 'h-already', routineId: null, localDate: '2026-12-08', completedCount: 1, completedAt: '2026-12-08T08:00:00Z' },
    { id: '6', habitId: 'h-already', routineId: null, localDate: '2026-12-09', completedCount: 1, completedAt: '2026-12-09T08:00:00Z' },
  ];

  const focusSessions: FocusSessionRecord[] = [
    {
      id: 'fs1',
      taskId: 't1',
      routineId: null,
      title: 'Product Polish',
      projectName: 'App',
      localDate: '2026-12-07',
      plannedMinutes: 45,
      actualMinutes: 50,
      addedExtraMinutes: 5,
      outcome: 'COMPLETED',
      energyAfter: 'ENERGIZED',
      reflectionNote: '',
      completedAt: '2026-12-07T11:50:00',
    },
    {
      id: 'fs2',
      taskId: 't2',
      routineId: null,
      title: 'Product Polish',
      projectName: 'App',
      localDate: '2026-12-08',
      plannedMinutes: 45,
      actualMinutes: 40,
      addedExtraMinutes: 0,
      outcome: 'COMPLETED',
      energyAfter: 'STEADY',
      reflectionNote: '',
      completedAt: '2026-12-08T11:40:00',
    },
  ];

  const existingRoutines: RoutineSlot[] = [
    {
      id: 'r1',
      title: 'Morning Workout',
      kind: 'EVENT',
      category: 'WORKOUT',
      startMinutes: 480,
      durationMinutes: 30,
      daysOfWeek: [1, 2, 3, 4, 5],
      alarmEnabled: false,
      warnBeforeMinutes: 0,
      isActive: true,
      sortOrder: 0,
    },
  ];

  const suggestions = detectLearnedRoutineSuggestions({
    habits,
    habitLogs,
    focusSessions,
    existingRoutines,
    wakeMinutes: 450,
    todayKey: '2026-12-09',
  });

  assert.ok(
    suggestions.some((s) => s.title === 'Practice singing' && s.durationMinutes === 120 && s.startMinutes === 1020),
    'should suggest Practice singing from 3-day habit logs'
  );
  assert.ok(
    suggestions.some((s) => s.title === 'Product Polish' && s.source === 'REPEATED_FOCUS'),
    'should suggest Product Polish from repeated focus sessions'
  );
  assert.equal(
    suggestions.some((s) => s.title === 'Morning Workout'),
    false,
    'should not duplicate existing active routines'
  );
});

test('computeFrictionInsights aggregates difficulty breakdown and actionable coaching', () => {
  const feedbackEntries: TaskFeedbackEntry[] = [
    {
      id: 'f1',
      taskId: 't1',
      taskTitle: 'Design onboarding',
      plannedMinutes: 30,
      actualMinutes: 50,
      completedStatus: 'COMPLETED',
      startTiming: 'ON_TIME',
      difficulty: 'TOO_LONG',
      note: '',
      recordedAt: '2026-12-08T14:00:00Z',
    },
    {
      id: 'f2',
      taskId: 't2',
      taskTitle: 'Write tests',
      plannedMinutes: 45,
      actualMinutes: 60,
      completedStatus: 'PARTIAL',
      startTiming: 'LATE',
      difficulty: 'DISTRACTED',
      note: '',
      recordedAt: '2026-12-09T14:00:00Z',
    },
    {
      id: 'f3',
      taskId: 't3',
      taskTitle: 'Inbox triage',
      plannedMinutes: 20,
      actualMinutes: 30,
      completedStatus: 'COMPLETED',
      startTiming: 'ON_TIME',
      difficulty: 'DISTRACTED',
      note: '',
      recordedAt: '2026-12-09T16:00:00Z',
    },
  ];

  const blocks: ScheduleBlock[] = [
    {
      id: 'b1',
      taskId: 't4',
      startAt: '2026-12-08T10:00:00Z',
      endAt: '2026-12-08T11:00:00Z',
      originIanaTz: 'UTC',
      localWallStart: '10:00',
      status: 'MISSED',
      isLocked: false,
      scheduleVersion: 1,
    },
  ];

  const summary = computeFrictionInsights({
    feedbackEntries,
    focusSessions: [],
    blocks,
    todayKey: '2026-12-09',
  });

  assert.equal(summary.totalObservations, 3);
  assert.equal(summary.missedBlocksCount, 1);
  assert.equal(summary.frictionBreakdown[0].tag, 'DISTRACTED');
  assert.equal(summary.frictionBreakdown[0].count, 2);
  assert.equal(summary.topObstacle, 'Got distracted');
  assert.ok(summary.nextWeekAdjustment.length > 10);
});
