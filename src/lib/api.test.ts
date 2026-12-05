import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, apiRequest } from './api';

test('apiRequest aborts slow requests with REQUEST_TIMEOUT error', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = ((_url: unknown, init?: RequestInit) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        const err = new Error('The operation was aborted.');
        err.name = 'AbortError';
        reject(err);
      });
    })) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        apiRequest('/api/slow', {
          method: 'POST',
          token: 'test-token',
          body: { hello: 'world' },
          timeoutMs: 25,
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 0);
        assert.equal(err.code, 'REQUEST_TIMEOUT');
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest retries idempotent GET requests once on transient network error', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      throw new TypeError('Failed to fetch');
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const result = await apiRequest<{ ok: boolean }>('/api/workspace', {
      token: 'test-token',
    });
    assert.deepEqual(result, { ok: true });
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest does NOT retry non-idempotent POST without idempotencyKey', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    throw new TypeError('Connection reset');
  }) as typeof fetch;

  try {
    await assert.rejects(
      () =>
        apiRequest('/api/tasks', {
          method: 'POST',
          token: 'test-token',
          body: { title: 'Test task' },
        }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.code, 'NETWORK_ERROR');
        return true;
      }
    );
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest retries POST when explicit idempotencyKey is provided', async () => {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  let observedKey: string | undefined;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    calls += 1;
    observedKey = (init?.headers as Record<string, string> | undefined)?.['Idempotency-Key'];
    if (calls === 1) {
      throw new TypeError('Temporary drop');
    }
    return new Response(JSON.stringify({ created: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const res = await apiRequest<{ created: boolean }>('/api/tasks', {
      method: 'POST',
      token: 'test-token',
      body: { title: 'Safe retry task' },
      idempotencyKey: 'idem-123',
    });
    assert.deepEqual(res, { created: true });
    assert.equal(calls, 2);
    assert.equal(observedKey, 'idem-123');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('apiRequest preserves server status and error code on non-2xx responses', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(
      JSON.stringify({ error: 'Rate limit exceeded', code: 'RATE_LIMITED' }),
      {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      }
    )) as typeof fetch;

  try {
    await assert.rejects(
      () => apiRequest('/api/jarvis', { method: 'POST', token: 'test-token', body: {} }),
      (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 429);
        assert.equal(err.code, 'RATE_LIMITED');
        assert.equal(err.message, 'Rate limit exceeded');
        return true;
      }
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});
