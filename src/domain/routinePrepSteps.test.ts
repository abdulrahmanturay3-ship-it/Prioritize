import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  summarizeExecutionLearning,
  type TaskFeedbackEntry,
} from './executionLearning';
import {
  analyzeRoutineDifficultyAndPrepSteps,
  buildSubtasksFromPrepSteps,
  mergePrepSteps,
} from './routinePrepSteps';

function makeEntry(overrides: Partial<TaskFeedbackEntry> = {}): TaskFeedbackEntry {
  return {
    id: overrides.id ?? `fb-${Math.random().toString(36).slice(2, 8)}`,
    taskId: overrides.taskId ?? 'task-1',
    taskTitle: overrides.taskTitle ?? 'Deep work app sprint',
    plannedMinutes: overrides.plannedMinutes ?? 60,
    actualMinutes: overrides.actualMinutes ?? 60,
    completedStatus: overrides.completedStatus ?? 'COMPLETED',
    startTiming: overrides.startTiming ?? 'ON_TIME',
    difficulty: overrides.difficulty ?? 'SMOOTH',
    note: overrides.note ?? '',
    recordedAt: overrides.recordedAt ?? new Date().toISOString(),
  };
}

describe('routinePrepSteps', () => {
  it('flags high-difficulty routines from matching past execution friction and auto-populates targeted prep-steps', () => {
    const entries: TaskFeedbackEntry[] = [
      makeEntry({
        taskTitle: 'Deep Work App Build',
        plannedMinutes: 60,
        actualMinutes: 85,
        completedStatus: 'PARTIAL',
        startTiming: 'LATE',
        difficulty: 'DISTRACTED',
      }),
      makeEntry({
        taskTitle: 'Coding Focus Block',
        plannedMinutes: 60,
        actualMinutes: 80,
        completedStatus: 'DEFERRED',
        startTiming: 'LATE',
        difficulty: 'DISTRACTED',
      }),
    ];
    const summary = summarizeExecutionLearning(entries);

    const analysis = analyzeRoutineDifficultyAndPrepSteps(
      {
        title: 'Deep Work Sprint',
        category: 'DEEP_WORK',
        durationMinutes: 90,
        startMinutes: 540,
      },
      entries,
      summary
    );

    assert.equal(analysis.difficultyLevel, 'HIGH');
    assert.equal(analysis.shouldAutoPopulate, true);
    assert.equal(analysis.dominantFriction, 'DISTRACTED');
    assert.equal(analysis.matchedCheckInCount, 2);
    assert.ok(analysis.suggestedSteps.length >= 3 && analysis.suggestedSteps.length <= 4);
    assert.ok(
      analysis.suggestedSteps.some((s) => s.title.toLowerCase().includes('silence phone')),
      'Expected distraction-specific prep step'
    );
    assert.ok(
      analysis.suggestedSteps.some((s) => s.title.toLowerCase().includes('5 minutes before')),
      'Expected late-start staging prep step'
    );
  });

  it('uses global execution learning summary when no direct task title matches exist', () => {
    const entries: TaskFeedbackEntry[] = [
      makeEntry({
        taskTitle: 'Tax paperwork',
        plannedMinutes: 45,
        actualMinutes: 65,
        completedStatus: 'PARTIAL',
        startTiming: 'LATE',
        difficulty: 'LOW_ENERGY',
      }),
      makeEntry({
        taskTitle: 'Grocery run',
        plannedMinutes: 30,
        actualMinutes: 45,
        completedStatus: 'DEFERRED',
        startTiming: 'LATE',
        difficulty: 'LOW_ENERGY',
      }),
    ];
    const summary = summarizeExecutionLearning(entries);

    const analysis = analyzeRoutineDifficultyAndPrepSteps(
      {
        title: 'Evening Music Production',
        category: 'CREATIVE',
        durationMinutes: 90,
        startMinutes: 1140,
      },
      entries,
      summary
    );

    assert.equal(analysis.matchedCheckInCount, 0);
    assert.equal(analysis.difficultyLevel, 'HIGH');
    assert.equal(analysis.shouldAutoPopulate, true);
    assert.equal(analysis.dominantFriction, 'LOW_ENERGY');
    assert.ok(
      analysis.suggestedSteps.some((s) => s.title.toLowerCase().includes('water')),
      'Expected low-energy reset prep step'
    );
  });

  it('keeps simple short routines with smooth history at LOW difficulty without forced auto-population', () => {
    const entries: TaskFeedbackEntry[] = [
      makeEntry({
        taskTitle: 'Lunch break',
        plannedMinutes: 30,
        actualMinutes: 30,
        completedStatus: 'COMPLETED',
        startTiming: 'ON_TIME',
        difficulty: 'SMOOTH',
      }),
      makeEntry({
        taskTitle: 'Breakfast meal',
        plannedMinutes: 30,
        actualMinutes: 30,
        completedStatus: 'COMPLETED',
        startTiming: 'ON_TIME',
        difficulty: 'SMOOTH',
      }),
    ];
    const summary = summarizeExecutionLearning(entries);

    const analysis = analyzeRoutineDifficultyAndPrepSteps(
      {
        title: 'Lunch',
        category: 'MEAL',
        durationMinutes: 30,
        startMinutes: 750,
      },
      entries,
      summary
    );

    assert.equal(analysis.difficultyLevel, 'LOW');
    assert.equal(analysis.shouldAutoPopulate, false);
    assert.ok(analysis.suggestedSteps.length >= 2);
  });

  it('deduplicates merged prep-steps case-insensitively and converts them to valid task subtasks', () => {
    const merged = mergePrepSteps(
      ['Fill water bottle', '  '],
      ['fill water bottle', 'Lay out shoes', 'Warm up 3m']
    );
    assert.deepEqual(merged, ['Fill water bottle', 'Lay out shoes', 'Warm up 3m']);

    const subtasks = buildSubtasksFromPrepSteps('task-42', merged);
    assert.equal(subtasks.length, 3);
    assert.equal(subtasks[0].taskId, 'task-42');
    assert.equal(subtasks[0].title, 'Fill water bottle');
    assert.equal(subtasks[0].isCompleted, false);
    assert.equal(subtasks[2].sortOrder, 2);
  });
});
