import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enqueueOfflineMutation,
  flushOfflineQueue,
  readOfflineQueue,
  type QueuedMutation,
} from './offlineQueue';

test('flushOfflineQueue handles empty queue cleanly outside browser', async () => {
  const calls: QueuedMutation[] = [];
  const res = await flushOfflineQueue(async (item) => {
    calls.push(item);
  });
  assert.deepEqual(res, { flushed: 0, remaining: 0 });
  assert.equal(calls.length, 0);
});

test('flushOfflineQueue drops permanent 404 mutations immediately while retrying network errors', async () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    },
  };

  try {
    enqueueOfflineMutation({ path: '/api/checkin', method: 'POST', body: { blockId: 'stale' } });
    enqueueOfflineMutation({ path: '/api/settings', method: 'PATCH', body: { alarmVibrate: false } });

    const res = await flushOfflineQueue(async (item) => {
      if (item.path === '/api/checkin') {
        const err = Object.assign(new Error('Block not found'), { status: 404 });
        throw err;
      }
      const netErr = Object.assign(new Error('Network down'), { status: 0 });
      throw netErr;
    });

    assert.equal(res.flushed, 0);
    assert.equal(res.remaining, 1);
    const remaining = readOfflineQueue();
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].path, '/api/settings');
    assert.equal(remaining[0].retries, 1);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});
