import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyGeminiError, withGeminiRetry } from './geminiErrorHandler.ts';

test('classifies Gemini 429 hard quota exhaustion without retrying', () => {
  const err = new Error(
    JSON.stringify({
      error: {
        code: 429,
        message:
          'You exceeded your current quota, please check your plan and billing details. For more information on this error, head to: https://aistudio.google.com/docs/rate-limits.',
        status: 'RESOURCE_EXHAUSTED',
      },
    })
  );

  const result = classifyGeminiError(err, 'Charlie Blue');
  assert.equal(result.httpStatus, 429);
  assert.equal(result.code, 'GEMINI_QUOTA_EXCEEDED');
  assert.equal(result.retryable, false);
  assert.match(result.userMessage, /Charlie Blue/);
  assert.match(result.userMessage, /Settings > Secrets/);
  assert.equal(result.retryAfterSeconds, 60);
});

test('classifies transient 429 rate limit as retryable with parsed retry delay', () => {
  const err = Object.assign(new Error('Rate limit reached. Please retry in 12.4s.'), {
    status: 429,
  });

  const result = classifyGeminiError(err, 'Charlie Blue');
  assert.equal(result.httpStatus, 429);
  assert.equal(result.code, 'GEMINI_RATE_LIMITED');
  assert.equal(result.retryable, true);
  assert.equal(result.retryAfterSeconds, 13);
});

test('classifies 403 PERMISSION_DENIED and 400 API_KEY_INVALID accurately', () => {
  const forbidden = Object.assign(new Error('PERMISSION_DENIED: API key lacks access'), {
    status: 403,
  });
  const res403 = classifyGeminiError(forbidden);
  assert.equal(res403.httpStatus, 403);
  assert.equal(res403.code, 'GEMINI_AUTH_ERROR');
  assert.equal(res403.retryable, false);
  assert.match(res403.userMessage, /Settings > Secrets/);

  const invalidKey = Object.assign(new Error('API_KEY_INVALID: API key not valid.'), {
    status: 400,
  });
  const res400 = classifyGeminiError(invalidKey);
  assert.equal(res400.httpStatus, 400);
  assert.equal(res400.code, 'GEMINI_AUTH_ERROR');
  assert.equal(res400.retryable, false);
});

test('classifies 503 UNAVAILABLE as retryable 503', () => {
  const err = new Error(
    JSON.stringify({
      error: {
        code: 503,
        message: 'The model is overloaded. Please try again later.',
        status: 'UNAVAILABLE',
      },
    })
  );

  const result = classifyGeminiError(err);
  assert.equal(result.httpStatus, 503);
  assert.equal(result.code, 'GEMINI_TEMPORARILY_UNAVAILABLE');
  assert.equal(result.retryable, true);
});

test('withGeminiRetry retries transient errors with backoff and succeeds', async () => {
  let attempts = 0;
  const delays: number[] = [];

  const value = await withGeminiRetry(
    async () => {
      attempts += 1;
      if (attempts < 3) {
        throw Object.assign(new Error('503 UNAVAILABLE: overloaded'), { status: 503 });
      }
      return 'ok';
    },
    {
      maxRetries: 2,
      baseDelayMs: 100,
      sleep: async (ms) => {
        delays.push(ms);
      },
    }
  );

  assert.equal(value, 'ok');
  assert.equal(attempts, 3);
  assert.equal(delays.length, 2);
  assert.ok(delays[0] >= 100);
  assert.ok(delays[1] >= 200);
});

test('withGeminiRetry fails fast on hard billing quota exhaustion without extra retries', async () => {
  let attempts = 0;
  const delays: number[] = [];

  await assert.rejects(
    () =>
      withGeminiRetry(
        async () => {
          attempts += 1;
          throw new Error(
            JSON.stringify({
              error: {
                code: 429,
                message: 'You exceeded your current quota, please check your plan and billing details.',
                status: 'RESOURCE_EXHAUSTED',
              },
            })
          );
        },
        {
          maxRetries: 2,
          baseDelayMs: 100,
          sleep: async (ms) => {
            delays.push(ms);
          },
        }
      ),
    /RESOURCE_EXHAUSTED/
  );

  assert.equal(attempts, 1);
  assert.equal(delays.length, 0);
});

test('withGeminiModelFallback fails over from overloaded 503 primary model to active fallback model', async () => {
  const { GEMINI_TEXT_MODEL_CHAIN, withGeminiModelFallback } = await import(
    './geminiErrorHandler.ts'
  );
  const calledModels: string[] = [];
  const fallbacks: Array<{ from: string; to: string; code: string }> = [];

  const { result, modelUsed } = await withGeminiModelFallback(
    GEMINI_TEXT_MODEL_CHAIN,
    async (model) => {
      calledModels.push(model);
      if (model === 'gemini-4-hydrogen') {
        throw Object.assign(new Error('503 UNAVAILABLE: model overloaded'), { status: 503 });
      }
      return { reply: 'Planned smoothly!' };
    },
    {
      retriesPerModel: 1,
      baseDelayMs: 50,
      sleep: async () => {},
      onFallback: (from, to, classified) => {
        fallbacks.push({ from, to, code: classified.code });
      },
    }
  );

  assert.deepEqual(result, { reply: 'Planned smoothly!' });
  assert.equal(modelUsed, 'gemini-3.1-flash-lite');
  assert.deepEqual(calledModels, [
    'gemini-4-hydrogen',
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ]);
  assert.deepEqual(fallbacks, [
    {
      from: 'gemini-4-hydrogen',
      to: 'gemini-3.1-flash-lite',
      code: 'GEMINI_TEMPORARILY_UNAVAILABLE',
    },
  ]);
});

test('withGeminiModelFallback fails fast on hard billing quota exhaustion without invoking fallback model', async () => {
  const { GEMINI_TEXT_MODEL_CHAIN, withGeminiModelFallback } = await import(
    './geminiErrorHandler.ts'
  );
  const calledModels: string[] = [];

  await assert.rejects(
    () =>
      withGeminiModelFallback(
        GEMINI_TEXT_MODEL_CHAIN,
        async (model) => {
          calledModels.push(model);
          throw new Error(
            JSON.stringify({
              error: {
                code: 429,
                message:
                  'You exceeded your current quota, please check your plan and billing details.',
                status: 'RESOURCE_EXHAUSTED',
              },
            })
          );
        },
        {
          retriesPerModel: 1,
          baseDelayMs: 50,
          sleep: async () => {},
        }
      ),
    /RESOURCE_EXHAUSTED/
  );

  assert.deepEqual(calledModels, ['gemini-4-hydrogen']);
});
