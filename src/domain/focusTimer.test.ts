import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFocusRemainingSeconds,
  computeLiveBlockProgress,
  extendFocusSession,
  formatCountdownClock,
  pauseFocusSession,
  resumeFocusSession,
  startFocusSession,
  triggerTimeUpSession,
} from './focusTimer';

test('focus timer counts down accurately by wall-clock time without stopping across views', () => {
  const t0 = 1_700_000_000_000;
  const session = startFocusSession({
    blockId: 'blk-1',
    taskId: 'task-1',
    taskTitle: 'Draft Proposal',
    durationMinutes: 60,
    nowMs: t0,
  });

  assert.equal(computeFocusRemainingSeconds(session, t0), 3600);
  assert.equal(computeFocusRemainingSeconds(session, t0 + 15_000), 3585);
  assert.equal(formatCountdownClock(3585), '59:45');
  assert.equal(formatCountdownClock(9000), '2:30:00');
});

test('computeLiveBlockProgress advances smoothly second-by-second from block start to end', () => {
  const startMs = new Date('2026-11-28T09:45:00Z').getTime();
  const endMs = new Date('2026-11-28T11:00:00Z').getTime(); // 75m
  const session = startFocusSession({
    blockId: 'blk-live',
    taskId: 'task-live',
    taskTitle: 'Deep Strategy',
    durationMinutes: 75,
    blockStartMs: startMs,
    blockEndMs: endMs,
    nowMs: startMs,
  });

  const mid = computeLiveBlockProgress(session, startMs + 2250_000); // half of 75m
  assert.equal(mid.progressPct, 50);
  assert.equal(mid.elapsedSeconds, 2250);
  assert.equal(mid.remainingSeconds, 2250);
  assert.equal(mid.isTimeUp, false);
  assert.equal(mid.simulatedCurrentMs, Math.round((startMs + endMs) / 2));

  const ended = triggerTimeUpSession(session, startMs + 5000);
  const doneProgress = computeLiveBlockProgress(ended, startMs + 5000);
  assert.equal(doneProgress.isTimeUp, true);
  assert.equal(doneProgress.progressPct, 100);
});

test('pausing and resuming preserves exact elapsed time and clamps at zero', () => {
  const t0 = 1_700_000_000_000;
  const running = startFocusSession({
    blockId: 'blk-2',
    taskId: 'task-2',
    taskTitle: 'Deep Work',
    durationMinutes: 30,
    nowMs: t0,
  });

  const paused = pauseFocusSession(running, t0 + 120_000);
  assert.equal(paused.isRunning, false);
  assert.equal(computeFocusRemainingSeconds(paused, t0 + 600_000), 1680);

  const resumed = resumeFocusSession(paused, t0 + 600_000);
  assert.equal(computeFocusRemainingSeconds(resumed, t0 + 630_000), 1650);

  const extended = extendFocusSession(resumed, 15, t0 + 630_000);
  assert.equal(computeFocusRemainingSeconds(extended, t0 + 630_000), 2550);
  assert.equal(extended.addedExtraMinutes, 15);

  // Far future clamps cleanly to 0
  assert.equal(computeFocusRemainingSeconds(extended, t0 + 99_999_000), 0);
});
