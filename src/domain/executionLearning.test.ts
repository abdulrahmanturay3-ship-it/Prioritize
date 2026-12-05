import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calibrateSuggestedMinutes,
  summarizeExecutionLearning,
  type TaskFeedbackEntry,
} from './executionLearning';

test('summarizeExecutionLearning returns calm default state when empty', () => {
  const summary = summarizeExecutionLearning([]);
  assert.equal(summary.totalCheckIns, 0);
  assert.equal(summary.averageDurationMultiplier, 1);
  assert.equal(summary.recommendedBufferMinutes, 10);
});

test('summarizeExecutionLearning detects over-running estimates and calibrates future durations', () => {
  const entries: TaskFeedbackEntry[] = [
    {
      id: 'f1',
      taskId: 't1',
      taskTitle: 'Write report',
      plannedMinutes: 30,
      actualMinutes: 45,
      completedStatus: 'COMPLETED',
      startTiming: 'ON_TIME',
      difficulty: 'TOO_LONG',
      note: '',
      recordedAt: new Date().toISOString(),
    },
    {
      id: 'f2',
      taskId: 't2',
      taskTitle: 'Review slides',
      plannedMinutes: 40,
      actualMinutes: 50,
      completedStatus: 'COMPLETED',
      startTiming: 'ON_TIME',
      difficulty: 'TOO_LONG',
      note: '',
      recordedAt: new Date().toISOString(),
    },
  ];

  const summary = summarizeExecutionLearning(entries);
  assert.equal(summary.totalCheckIns, 2);
  assert.equal(summary.completionRatePct, 100);
  assert.equal(summary.onTimeStartPct, 100);
  assert.ok(summary.averageDurationMultiplier >= 1.3);
  assert.equal(summary.topDifficulty, 'TOO_LONG');
  assert.equal(summary.recommendedBufferMinutes, 15);
  assert.ok(calibrateSuggestedMinutes(30, summary) >= 40);
});

test('summarizeExecutionLearning detects late starts and distraction patterns', () => {
  const entries: TaskFeedbackEntry[] = [
    {
      id: 'f1',
      taskId: 't1',
      taskTitle: 'Study chapter 4',
      plannedMinutes: 45,
      actualMinutes: 45,
      completedStatus: 'PARTIAL',
      startTiming: 'LATE',
      difficulty: 'DISTRACTED',
      note: 'Phone notifications',
      recordedAt: new Date().toISOString(),
    },
    {
      id: 'f2',
      taskId: 't2',
      taskTitle: 'Reply to emails',
      plannedMinutes: 30,
      actualMinutes: 30,
      completedStatus: 'COMPLETED',
      startTiming: 'LATE',
      difficulty: 'DISTRACTED',
      note: '',
      recordedAt: new Date().toISOString(),
    },
  ];

  const summary = summarizeExecutionLearning(entries);
  assert.equal(summary.completionRatePct, 50);
  assert.equal(summary.onTimeStartPct, 0);
  assert.equal(summary.topDifficulty, 'DISTRACTED');
  assert.equal(summary.recommendedBufferMinutes, 15);
});
