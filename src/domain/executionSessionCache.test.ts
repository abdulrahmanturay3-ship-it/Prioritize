import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EXECUTION_SESSION_STORAGE_KEY,
  clearExecutionSession,
  getCheckInSnoozed,
  getDismissedRescueKey,
  hydrateExecutionRefsFromSession,
  isStaleRequestSeq,
  loadExecutionSession,
  persistExecutionRefsToSession,
  setCheckInSnoozed,
  setDismissedRescueKey,
  type StorageLike,
} from './executionSessionCache';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test('persists and re-hydrates dismissed alarm keys and active snoozes for the same day', () => {
  const storage = createMemoryStorage();
  const now = 1_750_000_000_000;

  persistExecutionRefsToSession(
    '2026-12-18',
    {
      dismissedStartKeys: new Set(['block:b1']),
      dismissedEndKeys: new Set(['block:b1', 'routine:r1:2026-12-18']),
      warnedEndKeys: new Set(['block:b2']),
      snoozedUntil: new Map([
        ['end:block:b3', now + 10 * 60_000],
        ['end:block:expired', now - 1_000],
      ]),
      lastAlarmedKey: 'block:b1',
    },
    now,
    storage
  );

  const hydrated = hydrateExecutionRefsFromSession('2026-12-18', now + 5_000, storage);
  assert.equal(hydrated.dismissedStartKeys.has('block:b1'), true);
  assert.equal(hydrated.dismissedEndKeys.has('block:b1'), true);
  assert.equal(hydrated.dismissedEndKeys.has('routine:r1:2026-12-18'), true);
  assert.equal(hydrated.warnedEndKeys.has('block:b2'), true);
  assert.equal(hydrated.snoozedUntil.has('end:block:b3'), true);
  assert.equal(hydrated.snoozedUntil.has('end:block:expired'), false);
  assert.equal(hydrated.lastAlarmedKey, 'block:b1');
});

test('automatically resets dismissed alarm cache when calendar day rolls over', () => {
  const storage = createMemoryStorage();
  const now = 1_750_000_000_000;

  persistExecutionRefsToSession(
    '2026-12-18',
    {
      dismissedStartKeys: new Set(['block:b1']),
      dismissedEndKeys: new Set(['block:b1']),
      warnedEndKeys: new Set(),
      snoozedUntil: new Map([['block:b2', now + 60_000]]),
      lastAlarmedKey: 'block:b1',
    },
    now,
    storage
  );

  const nextDay = hydrateExecutionRefsFromSession('2026-12-19', now + 30_000, storage);
  assert.equal(nextDay.dismissedStartKeys.size, 0);
  assert.equal(nextDay.dismissedEndKeys.size, 0);
  assert.equal(nextDay.snoozedUntil.size, 0);
  assert.equal(nextDay.lastAlarmedKey, null);
});

test('persists check-in snooze and dismissed rescue signature without clobbering alarm refs', () => {
  const storage = createMemoryStorage();
  const now = 1_750_000_000_000;

  setCheckInSnoozed('2026-12-18', true, storage);
  setDismissedRescueKey('2026-12-18', 'rescue-sig-1', storage);
  persistExecutionRefsToSession(
    '2026-12-18',
    {
      dismissedStartKeys: new Set(['block:b9']),
      dismissedEndKeys: new Set(),
      warnedEndKeys: new Set(),
      snoozedUntil: new Map(),
      lastAlarmedKey: null,
    },
    now,
    storage
  );

  assert.equal(getCheckInSnoozed('2026-12-18', storage), true);
  assert.equal(getDismissedRescueKey('2026-12-18', storage), 'rescue-sig-1');
  assert.equal(getCheckInSnoozed('2026-12-19', storage), false);
  assert.equal(getDismissedRescueKey('2026-12-19', storage), null);

  clearExecutionSession(storage);
  assert.equal(storage.getItem(EXECUTION_SESSION_STORAGE_KEY), null);
  assert.equal(loadExecutionSession('2026-12-18', now, storage).dismissedStartKeys.length, 0);
});

test('guards stale async request sequence numbers', () => {
  assert.equal(isStaleRequestSeq(1, 2), true);
  assert.equal(isStaleRequestSeq(2, 2), false);
  assert.equal(isStaleRequestSeq(3, 4), true);
});
