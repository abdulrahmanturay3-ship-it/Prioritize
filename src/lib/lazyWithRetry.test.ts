import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isDynamicImportError,
  loadWithRetry,
  shouldAllowChunkReload,
} from './lazyWithRetry';

test('isDynamicImportError identifies Chrome, Safari, Firefox, and Vite preload failures', () => {
  assert.equal(
    isDynamicImportError(
      new TypeError(
        'Failed to fetch dynamically imported module: https://example.com/src/features/timeline/TimelineWorkspace.tsx'
      )
    ),
    true
  );
  assert.equal(
    isDynamicImportError(new TypeError('Importing a module script failed.')),
    true
  );
  assert.equal(
    isDynamicImportError(new Error('error loading dynamically imported module')),
    true
  );
  assert.equal(
    isDynamicImportError(new Error('ChunkLoadError: Loading chunk 12 failed')),
    true
  );
  assert.equal(
    isDynamicImportError(new Error('Unable to preload CSS for /assets/app.css')),
    true
  );
  assert.equal(isDynamicImportError(new Error('Cannot read properties of undefined')), false);
  assert.equal(isDynamicImportError(null), false);
});

test('shouldAllowChunkReload enforces cooldown window to prevent reload loops', () => {
  assert.equal(shouldAllowChunkReload(null, 100_000, 20_000), true);
  assert.equal(shouldAllowChunkReload(90_000, 100_000, 20_000), false);
  assert.equal(shouldAllowChunkReload(80_000, 100_000, 20_000), true);
});

test('loadWithRetry recovers when a transient dynamic import succeeds on retry', async () => {
  let attempts = 0;
  const delays: number[] = [];
  const result = await loadWithRetry(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw new TypeError('Failed to fetch dynamically imported module: /chunk.js');
      }
      return { default: 'ok' };
    },
    {
      retries: 2,
      baseDelayMs: 100,
      wait: async (ms) => {
        delays.push(ms);
      },
      onExhaustedChunkError: () => false,
    }
  );

  assert.deepEqual(result, { default: 'ok' });
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [100, 200]);
});

test('loadWithRetry does not retry non-chunk runtime errors', async () => {
  let attempts = 0;
  await assert.rejects(
    () =>
      loadWithRetry(
        async () => {
          attempts += 1;
          throw new Error('Regular application bug');
        },
        {
          retries: 2,
          wait: async () => {},
          onExhaustedChunkError: () => false,
        }
      ),
    /Regular application bug/
  );
  assert.equal(attempts, 1);
});

test('loadWithRetry invokes stale-chunk reload callback after retries are exhausted', async () => {
  let reloadCalled = false;
  await assert.rejects(
    () =>
      loadWithRetry(
        async () => {
          throw new TypeError('Failed to fetch dynamically imported module: /stale.js');
        },
        {
          retries: 1,
          wait: async () => {},
          onExhaustedChunkError: () => {
            reloadCalled = true;
            return false;
          },
        }
      ),
    /Failed to fetch dynamically imported module/
  );
  assert.equal(reloadCalled, true);
});
