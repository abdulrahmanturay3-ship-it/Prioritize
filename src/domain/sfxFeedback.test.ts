import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SFX_STORAGE_KEY,
  classifyCompletionOutcome,
  loadSfxEnabled,
  saveSfxEnabled,
} from './sfxFeedback';

test('SFX preference defaults to true and persists toggle cleanly', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };

  assert.equal(loadSfxEnabled(mockStorage), true);

  saveSfxEnabled(false, mockStorage);
  assert.equal(map.get(SFX_STORAGE_KEY), '0');
  assert.equal(loadSfxEnabled(mockStorage), false);

  saveSfxEnabled(true, mockStorage);
  assert.equal(map.get(SFX_STORAGE_KEY), '1');
  assert.equal(loadSfxEnabled(mockStorage), true);
});

test('classifyCompletionOutcome awards on_time confetti when finished before end + grace', () => {
  const endMs = Date.parse('2026-12-06T11:00:00.000Z');
  const outcome = classifyCompletionOutcome({
    nowMs: endMs + 2 * 60_000, // 2m past end, within 5m default grace
    scheduledEndMs: endMs,
    taskTitle: 'Studio mixing session',
  });

  assert.equal(outcome.kind, 'on_time');
  assert.equal(outcome.headline, 'Nailed it!');
  assert.equal(outcome.taskTitle, 'Studio mixing session');
});

test('classifyCompletionOutcome awards warm finished_late thumbs-up when finished past grace', () => {
  const endMs = Date.parse('2026-12-06T11:00:00.000Z');
  const outcome = classifyCompletionOutcome({
    nowMs: endMs + 22 * 60_000, // 22m past end
    scheduledEndMs: endMs,
    taskTitle: 'Daily business cash count',
  });

  assert.equal(outcome.kind, 'finished_late');
  assert.equal(outcome.headline, 'Late, but you showed up!');
  assert.equal(outcome.taskTitle, 'Daily business cash count');
});

test('classifyCompletionOutcome treats untimed tasks as on_time', () => {
  const outcome = classifyCompletionOutcome({
    nowMs: Date.now(),
    scheduledEndMs: null,
    taskTitle: 'Buy groceries',
  });

  assert.equal(outcome.kind, 'on_time');
});
