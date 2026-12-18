import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  EnvironmentConfigurationError,
  validateRuntimeEnvironment,
} from './envConfig.ts';
import {
  createGracefulShutdownController,
  createHealthHandlers,
  isStaticAssetRequestPath,
} from './lifecycle.ts';
import {
  getLiveReconnectDelayMs,
  shouldReconnectLiveVoice,
} from '../domain/liveVoiceReconnect.ts';
import {
  attachPoolErrorHandler,
  isTransientIdleDisconnectError,
  resolveDatabaseConnectionConfig,
} from '../db/index.ts';

const VALID_PROD_ENV: NodeJS.ProcessEnv = {
  NODE_ENV: 'production',
  PORT: '8080',
  APP_URL: 'https://app.example.com',
  CORS_ALLOWED_ORIGINS: 'https://app.example.com',
  SQL_HOST: '/cloudsql/example-proj:us-central1:prioritize-db',
  SQL_DB_NAME: 'prioritize',
  SQL_USER: 'prioritize_app',
  SQL_PASSWORD: 'super-secret-db-password-value',
  CRON_SECRET: 'super-secret-cron-token-123456',
  FIREBASE_PROJECT_ID: 'example-firebase-proj',
};

describe('Phase 02 — Environment Configuration Validation', () => {
  it('validates a complete production config without exposing secrets in summary', () => {
    const result = validateRuntimeEnvironment(VALID_PROD_ENV);
    assert.equal(result.isProduction, true);
    assert.equal(result.port, 8080);
    assert.equal(result.appUrl, 'https://app.example.com');
    assert.equal(result.summary.database.hostType, 'unix_socket');
    assert.equal(result.summary.integrations.geminiConfigured, false);
    assert.equal(result.summary.integrations.stripeConfigured, false);
    assert.ok(
      result.summary.warnings.some((w) => w.includes('GEMINI_API_KEY')),
      'Should warn when optional GEMINI_API_KEY is omitted without crashing'
    );
    const serialized = JSON.stringify(result.summary);
    assert.equal(serialized.includes('super-secret-db-password-value'), false);
    assert.equal(serialized.includes('super-secret-cron-token-123456'), false);
  });

  it('warns when APP_URL is omitted in production and rejects non-HTTPS APP_URL', () => {
    const withoutAppUrl = validateRuntimeEnvironment({ ...VALID_PROD_ENV, APP_URL: '' });
    assert.equal(withoutAppUrl.appUrl, null);
    assert.ok(
      withoutAppUrl.summary.warnings.some((w) => w.includes('APP_URL')),
      'Should warn when APP_URL is omitted in production'
    );

    assert.throws(
      () =>
        validateRuntimeEnvironment({
          ...VALID_PROD_ENV,
          APP_URL: 'http://app.example.com',
        }),
      (err: unknown) =>
        err instanceof EnvironmentConfigurationError &&
        err.issues.some((i) => i.includes('https://'))
    );
  });

  it('rejects wildcard CORS origins, invalid PORT, and weak CRON_SECRET while warning when scheduler auth is omitted', () => {
    const withoutScheduler = validateRuntimeEnvironment({
      ...VALID_PROD_ENV,
      CRON_SECRET: '',
    });
    assert.equal(withoutScheduler.summary.integrations.scheduler.cronSecretConfigured, false);
    assert.equal(withoutScheduler.summary.integrations.scheduler.oidcConfigured, false);
    assert.ok(
      withoutScheduler.summary.warnings.some((w) => w.includes('CRON_SECRET')),
      'Should warn when scheduler auth is omitted in production'
    );

    assert.throws(
      () =>
        validateRuntimeEnvironment({
          ...VALID_PROD_ENV,
          CORS_ALLOWED_ORIGINS: '*',
          PORT: '99999',
          CRON_SECRET: 'short',
        }),
      (err: unknown) =>
        err instanceof EnvironmentConfigurationError &&
        err.issues.some((i) => i.includes('wildcard')) &&
        err.issues.some((i) => i.includes('PORT')) &&
        err.issues.some((i) => i.includes('CRON_SECRET'))
    );
  });

  it('rejects missing runtime database credentials cleanly', () => {
    assert.throws(
      () =>
        validateRuntimeEnvironment({
          ...VALID_PROD_ENV,
          SQL_PASSWORD: '',
        }),
      EnvironmentConfigurationError
    );
  });

  it('allows development startup on port 3000 even when container proxy sets PORT=8080', () => {
    const devResult = validateRuntimeEnvironment(
      {
        NODE_ENV: 'development',
        PORT: '8080',
        SQL_HOST: '127.0.0.1',
        SQL_DB_NAME: 'postgres',
        SQL_USER: 'dev_user',
        SQL_PASSWORD: 'dev_password',
      },
      { fallbackFirebaseProjectId: 'fallback-dev-proj' }
    );
    assert.equal(devResult.isProduction, false);
    assert.equal(devResult.port, 3000);
    assert.equal(devResult.summary.integrations.firebaseProjectId, 'fallback-dev-proj');
  });

  it('allows development pre-warming without SQL_* vars while warning clearly', () => {
    const devPrewarm = validateRuntimeEnvironment(
      {
        NODE_ENV: 'development',
        PORT: '8080',
      },
      { fallbackFirebaseProjectId: 'fallback-dev-proj' }
    );
    assert.equal(devPrewarm.isProduction, false);
    assert.equal(devPrewarm.port, 3000);
    assert.equal(devPrewarm.dbConfig, null);
    assert.ok(devPrewarm.summary.warnings.some((w) => w.includes('SQL_HOST')));
  });
});

describe('Phase 02 — Health Probes (/healthz & /readyz) and Static Asset Detection', () => {
  it('returns 200 on /healthz and /readyz when healthy, and 503 when DB down or shutting down', async () => {
    let dbOk = true;
    let draining = false;
    const { healthz, readyz } = createHealthHandlers({
      checkDatabase: async () => dbOk,
      isShuttingDown: () => draining,
    });

    const app = express();
    app.get('/healthz', healthz);
    app.get('/readyz', readyz);

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;
    const base = `http://127.0.0.1:${port}`;

    try {
      const h1 = await fetch(`${base}/healthz`);
      assert.equal(h1.status, 200);
      assert.equal(h1.headers.get('cache-control'), 'no-store');
      const h1Json = (await h1.json()) as { status: string };
      assert.equal(h1Json.status, 'ok');

      const r1 = await fetch(`${base}/readyz`);
      assert.equal(r1.status, 200);
      const r1Json = (await r1.json()) as { status: string; checks: { database: string } };
      assert.equal(r1Json.status, 'ready');
      assert.equal(r1Json.checks.database, 'ok');

      // Database outage => /healthz stays 200 (process alive), /readyz returns 503
      dbOk = false;
      const h2 = await fetch(`${base}/healthz`);
      assert.equal(h2.status, 200);
      const r2 = await fetch(`${base}/readyz`);
      assert.equal(r2.status, 503);
      const r2Json = (await r2.json()) as { checks: { database: string } };
      assert.equal(r2Json.checks.database, 'unavailable');

      // Graceful shutdown draining => both return 503
      dbOk = true;
      draining = true;
      const h3 = await fetch(`${base}/healthz`);
      assert.equal(h3.status, 503);
      const r3 = await fetch(`${base}/readyz`);
      assert.equal(r3.status, 503);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('distinguishes missing static asset paths from SPA client routes', () => {
    assert.equal(isStaticAssetRequestPath('/assets/index-abc123.js'), true);
    assert.equal(isStaticAssetRequestPath('/assets/missing.css'), true);
    assert.equal(isStaticAssetRequestPath('/favicon.png'), true);
    assert.equal(isStaticAssetRequestPath('/icons/icon-512.svg?v=1'), true);
    assert.equal(isStaticAssetRequestPath('/'), false);
    assert.equal(isStaticAssetRequestPath('/today'), false);
    assert.equal(isStaticAssetRequestPath('/dashboard/settings'), false);
  });
});

describe('Phase 02 — Graceful Shutdown Lifecycle (HTTP + WebSocket + DB Pool)', () => {
  it('drains in-flight HTTP requests, closes open WebSockets with 1001, stops timers, and closes DB', async () => {
    const app = express();
    let releaseSlowRequest!: () => void;
    const slowRequestStarted = new Promise<void>((resolve) => {
      app.get('/slow', (_req, res) => {
        resolve();
        new Promise<void>((r) => {
          releaseSlowRequest = r;
        }).then(() => {
          res.status(200).json({ ok: true });
        });
      });
    });

    const server = http.createServer(app);
    const wss = new WebSocketServer({ server, path: '/api/live' });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as { port: number }).port;

    let timersStopped = false;
    let dbClosed = false;
    let exitCode: number | null = null;

    const controller = createGracefulShutdownController({
      httpServer: server,
      wss,
      timeoutMs: 4_000,
      stopTimers: () => {
        timersStopped = true;
      },
      closeDatabase: async () => {
        dbClosed = true;
      },
      onExit: (code) => {
        exitCode = code;
      },
    });

    // Open a WebSocket client and capture close code
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/live`);
    const wsCloseCodePromise = new Promise<number>((resolve) => {
      ws.on('close', (code) => resolve(code));
    });
    await new Promise<void>((resolve) => ws.once('open', resolve));

    // Start an in-flight HTTP request
    const slowFetch = fetch(`http://127.0.0.1:${port}/slow`);
    await slowRequestStarted;

    // Trigger shutdown while request & WS are active
    assert.equal(controller.isShuttingDown(), false);
    const shutdownPromise = controller.shutdown('SIGTERM');
    assert.equal(controller.isShuttingDown(), true);

    // Duplicate signal should be idempotent and return the same promise
    assert.equal(controller.shutdown('SIGINT'), shutdownPromise);

    // Release the in-flight request so server.close() can finish draining
    releaseSlowRequest();
    const slowRes = await slowFetch;
    assert.equal(slowRes.status, 200);

    await shutdownPromise;
    const wsCloseCode = await wsCloseCodePromise;

    assert.equal(wsCloseCode, 1001);
    assert.equal(timersStopped, true);
    assert.equal(dbClosed, true);
    assert.equal(exitCode, 0);
  });
});

describe('Phase 02 — Live Voice WebSocket Reconnect Policy', () => {
  it('reconnects on transient Cloud Run / network close codes up to max attempts', () => {
    assert.equal(
      shouldReconnectLiveVoice({ closeCode: 1001, userInitiatedClose: false, attempt: 0 }),
      true
    );
    assert.equal(
      shouldReconnectLiveVoice({ closeCode: 1006, userInitiatedClose: false, attempt: 2 }),
      true
    );
    assert.equal(
      shouldReconnectLiveVoice({ closeCode: 1012, userInitiatedClose: false, attempt: 1 }),
      true
    );
    // Exhausted retries
    assert.equal(
      shouldReconnectLiveVoice({ closeCode: 1006, userInitiatedClose: false, attempt: 3 }),
      false
    );
  });

  it('never reconnects on normal close, auth/entitlement/quota errors, or user disconnect', () => {
    for (const code of [1000, 1008, 4001, 4403, 4429]) {
      assert.equal(
        shouldReconnectLiveVoice({ closeCode: code, userInitiatedClose: false, attempt: 0 }),
        false,
        `Should not retry close code ${code}`
      );
    }
    assert.equal(
      shouldReconnectLiveVoice({ closeCode: 1001, userInitiatedClose: true, attempt: 0 }),
      false
    );
  });

  it('computes bounded exponential backoff delays', () => {
    assert.equal(getLiveReconnectDelayMs(0), 1000);
    assert.equal(getLiveReconnectDelayMs(1), 2000);
    assert.equal(getLiveReconnectDelayMs(2), 4000);
    assert.equal(getLiveReconnectDelayMs(3), 8000);
    assert.equal(getLiveReconnectDelayMs(10), 8000);
  });
});

describe('Phase 02 — PostgreSQL Pool Idle Disconnect Resilience', () => {
  it('classifies expected scale-to-zero and proxy idle terminations as transient', () => {
    assert.equal(
      isTransientIdleDisconnectError(new Error('Connection terminated unexpectedly')),
      true
    );
    assert.equal(
      isTransientIdleDisconnectError(Object.assign(new Error('admin shutdown'), { code: '57P01' })),
      true
    );
    assert.equal(
      isTransientIdleDisconnectError(Object.assign(new Error('reset'), { code: 'ECONNRESET' })),
      true
    );
    assert.equal(
      isTransientIdleDisconnectError(Object.assign(new Error('password authentication failed'), { code: '28P01' })),
      false
    );
  });

  it('logs transient idle disconnects as recoverable info and real errors as error', () => {
    const handlers: Array<(err: Error) => void> = [];
    const fakePool = {
      on(_event: string, listener: (err: Error) => void) {
        handlers.push(listener);
        return fakePool;
      },
    } as unknown as Parameters<typeof attachPoolErrorHandler>[0];

    const infos: string[] = [];
    const errors: string[] = [];
    attachPoolErrorHandler(fakePool, {
      info: (msg?: unknown) => infos.push(String(msg)),
      error: (msg?: unknown) => errors.push(String(msg)),
    });

    assert.equal(handlers.length, 1);
    handlers[0](new Error('Connection terminated unexpectedly'));
    assert.equal(infos.length, 1);
    assert.equal(errors.length, 0);
    assert.ok(infos[0].includes('db_pool_idle_client_recycled'));

    handlers[0](Object.assign(new Error('password authentication failed'), { code: '28P01' }));
    assert.equal(errors.length, 1);
    assert.ok(errors[0].includes('db_pool_idle_client_error'));
  });

  it('defaults idleTimeoutMillis to 15s for scale-to-zero safety while honoring overrides', () => {
    const defaultCfg = resolveDatabaseConnectionConfig(VALID_PROD_ENV);
    assert.equal(defaultCfg.idleTimeoutMillis, 15_000);

    const customCfg = resolveDatabaseConnectionConfig({
      ...VALID_PROD_ENV,
      SQL_POOL_IDLE_TIMEOUT_MS: '25000',
    });
    assert.equal(customCfg.idleTimeoutMillis, 25_000);
  });
});

