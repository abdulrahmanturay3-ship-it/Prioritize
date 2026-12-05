import 'dotenv/config';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { eq } from 'drizzle-orm';
import * as schema from '../db/schema.ts';
import { resolveDatabaseConnectionConfig } from '../db/index.ts';
import {
  acquireLiveSessionSlot,
  consumeAndReserveAiQuota,
  createPostgresAiQuotaStore,
  loadAiQuotaConfig,
  reconcileAiTokenReservation,
  refreshLiveSessionSlot,
  releaseLiveSessionSlot,
  type AiQuotaStore,
} from './aiQuota.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_FOLDER = path.resolve(__dirname, '../../drizzle');

const hasAdminDbEnv = Boolean(
  process.env.SQL_HOST &&
    process.env.SQL_DB_NAME &&
    process.env.SQL_ADMIN_USER &&
    process.env.SQL_ADMIN_PASSWORD
);

function quoteIdent(ident: string): string {
  if (!/^[a-z0-9_]+$/.test(ident)) {
    throw new Error(`Unsafe SQL identifier: ${ident}`);
  }
  return `"${ident}"`;
}

/**
 * Real PostgreSQL integration & concurrency test suite.
 * Creates an isolated disposable PostgreSQL database (`prioritize_phase1_test_<rand>`),
 * simulates an existing baseline database containing `users`, applies the real Drizzle
 * additive migration from `./drizzle`, tests all concurrency & quota invariants, and
 * drops the disposable database cleanly in `after()`. Never touches production/dev app data.
 */
test('PostgreSQL Phase 01 migration & AI quota concurrency integration suite', async (t) => {
  if (!hasAdminDbEnv) {
    throw new Error(
      'PostgreSQL admin environment variables (SQL_HOST, SQL_DB_NAME, SQL_ADMIN_USER, SQL_ADMIN_PASSWORD) are required to run DB integration tests.'
    );
  }

  const adminConfig = resolveDatabaseConnectionConfig(process.env, { role: 'migration' });
  const testDbName = `prioritize_p1_test_${crypto.randomBytes(4).toString('hex')}`;

  const maintenancePool = new Pool({
    host: adminConfig.host,
    port: adminConfig.port,
    user: adminConfig.user,
    password: adminConfig.password,
    database: adminConfig.database,
    ssl: adminConfig.ssl,
    max: 2,
  });

  await maintenancePool.query(`CREATE DATABASE ${quoteIdent(testDbName)}`);

  const testPool = new Pool({
    host: adminConfig.host,
    port: adminConfig.port,
    user: adminConfig.user,
    password: adminConfig.password,
    database: testDbName,
    ssl: adminConfig.ssl,
    max: 16,
  });

  const testDb: NodePgDatabase<typeof schema> = drizzle(testPool, { schema });
  const store: AiQuotaStore = createPostgresAiQuotaStore(testDb);

  t.after(async () => {
    await testPool.end().catch(() => {});
    await maintenancePool
      .query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [testDbName]
      )
      .catch(() => {});
    await maintenancePool.query(`DROP DATABASE IF EXISTS ${quoteIdent(testDbName)}`).catch(() => {});
    await maintenancePool.end().catch(() => {});
  });

  // Step 1: Simulate existing baseline database containing `users` table + pre-existing row
  await testPool.query(`
    CREATE TABLE "users" (
      "uid" text PRIMARY KEY NOT NULL,
      "email" text NOT NULL
    );
    INSERT INTO "users" ("uid", "email") VALUES
      ('u-concurrent', 'concurrent@example.com'),
      ('u-feature', 'feature@example.com'),
      ('u-live', 'live@example.com'),
      ('u-reserve', 'reserve@example.com'),
      ('u-cascade', 'cascade@example.com');
  `);

  await t.test('Applies additive Drizzle migration cleanly without altering existing users, with indexes, checks, FK cascade, and idempotency', async () => {
    await migrate(testDb, { migrationsFolder: MIGRATIONS_FOLDER });

    // Re-running migrate is safely idempotent
    await migrate(testDb, { migrationsFolder: MIGRATIONS_FOLDER });

    // Pre-existing user rows untouched
    const userCount = await testPool.query(`SELECT count(*)::int AS c FROM "users"`);
    assert.equal(userCount.rows[0].c, 5);

    // Verify all 3 quota tables exist
    const tables = await testPool.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('ai_usage_daily', 'ai_live_sessions', 'ai_token_reservations') ORDER BY table_name`
    );
    assert.deepEqual(
      tables.rows.map((r) => r.table_name),
      ['ai_live_sessions', 'ai_token_reservations', 'ai_usage_daily']
    );

    // Verify indexes for owner lookups & expiration cleanup
    const indexes = await testPool.query(
      `SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename IN ('ai_usage_daily', 'ai_live_sessions', 'ai_token_reservations') ORDER BY indexname`
    );
    const idxNames = indexes.rows.map((r) => r.indexname);
    assert.ok(idxNames.includes('ai_usage_daily_usage_date_idx'));
    assert.ok(idxNames.includes('ai_live_sessions_owner_expires_idx'));
    assert.ok(idxNames.includes('ai_live_sessions_expires_at_idx'));
    assert.ok(idxNames.includes('ai_token_reservations_owner_date_expires_idx'));
    assert.ok(idxNames.includes('ai_token_reservations_expires_at_idx'));

    // Verify non-negative CHECK constraint rejects negative counters
    await assert.rejects(
      () =>
        testPool.query(
          `INSERT INTO "ai_usage_daily" ("owner_uid", "usage_date", "feature", "request_count", "token_count") VALUES ('u-cascade', '2026-12-03', 'jarvis', -1, 0)`
        ),
      /ai_usage_daily_request_count_nonneg/
    );

    // Verify ON DELETE CASCADE removes quota, reservation, and live session rows when user is deleted
    await testPool.query(
      `INSERT INTO "ai_usage_daily" ("owner_uid", "usage_date", "feature", "request_count", "token_count") VALUES ('u-cascade', '2026-12-03', 'jarvis', 1, 100)`
    );
    await testPool.query(
      `INSERT INTO "ai_live_sessions" ("session_id", "owner_uid", "expires_at") VALUES ('sess-cascade', 'u-cascade', now() + interval '5 minutes')`
    );
    await testPool.query(
      `INSERT INTO "ai_token_reservations" ("reservation_id", "owner_uid", "usage_date", "feature", "reserved_tokens", "expires_at") VALUES ('res-cascade', 'u-cascade', '2026-12-03', 'jarvis', 50, now() + interval '5 minutes')`
    );
    await testPool.query(`DELETE FROM "users" WHERE "uid" = 'u-cascade'`);

    const remainingDaily = await testPool.query(
      `SELECT count(*)::int AS c FROM "ai_usage_daily" WHERE "owner_uid" = 'u-cascade'`
    );
    const remainingLive = await testPool.query(
      `SELECT count(*)::int AS c FROM "ai_live_sessions" WHERE "owner_uid" = 'u-cascade'`
    );
    const remainingRes = await testPool.query(
      `SELECT count(*)::int AS c FROM "ai_token_reservations" WHERE "owner_uid" = 'u-cascade'`
    );
    assert.equal(remainingDaily.rows[0].c, 0);
    assert.equal(remainingLive.rows[0].c, 0);
    assert.equal(remainingRes.rows[0].c, 0);
  });

  await t.test('Serializes simultaneous requests across DIFFERENT AI features sharing a daily token budget', async () => {
    const config = loadAiQuotaConfig({
      AI_DAILY_REQUEST_LIMIT_JARVIS: '20',
      AI_DAILY_REQUEST_LIMIT_SEARCH: '20',
      AI_DAILY_REQUEST_LIMIT_LIVE: '20',
      AI_DAILY_TOKEN_LIMIT: '1000',
    });
    const nowMs = Date.parse('2026-12-03T12:00:00Z');

    // Launch 9 simultaneous requests across jarvis, search, and live, each reserving 350 tokens.
    // Daily token limit is 1000 => at most 2 requests (700 tokens) may be allowed; 3rd (1050) MUST be denied.
    const features: Array<'jarvis' | 'search' | 'live'> = [
      'jarvis',
      'search',
      'live',
      'jarvis',
      'search',
      'live',
      'jarvis',
      'search',
      'live',
    ];
    const results = await Promise.all(
      features.map((feature) =>
        consumeAndReserveAiQuota('u-concurrent', feature, {
          estimatedTokens: 350,
          config,
          store,
          nowMs,
        })
      )
    );

    const allowed = results.filter((r) => r.allowed);
    const denied = results.filter((r) => !r.allowed);
    assert.equal(allowed.length, 2);
    assert.equal(denied.length, 7);
    assert.ok(denied.every((r) => r.reason === 'DAILY_TOKEN_LIMIT'));

    // Exact boundary test: 300 tokens remaining (700 + 300 = 1000) succeeds; 1 more token fails!
    const exactBoundary = await consumeAndReserveAiQuota('u-concurrent', 'jarvis', {
      estimatedTokens: 300,
      config,
      store,
      nowMs,
    });
    assert.equal(exactBoundary.allowed, true);

    const oneOverBoundary = await consumeAndReserveAiQuota('u-concurrent', 'search', {
      estimatedTokens: 1,
      config,
      store,
      nowMs,
    });
    assert.equal(oneOverBoundary.allowed, false);
    assert.equal(oneOverBoundary.reason, 'DAILY_TOKEN_LIMIT');
  });

  await t.test('Serializes simultaneous requests for the SAME AI feature at exact request limit boundary', async () => {
    const config = loadAiQuotaConfig({
      AI_DAILY_REQUEST_LIMIT_JARVIS: '3',
      AI_DAILY_TOKEN_LIMIT: '100000',
    });
    const nowMs = Date.parse('2026-12-03T12:00:00Z');

    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        consumeAndReserveAiQuota('u-feature', 'jarvis', {
          estimatedTokens: 100,
          config,
          store,
          nowMs,
        })
      )
    );

    const allowed = results.filter((r) => r.allowed);
    const denied = results.filter((r) => !r.allowed);
    assert.equal(allowed.length, 3);
    assert.equal(denied.length, 7);
    assert.ok(denied.every((r) => r.reason === 'DAILY_REQUEST_LIMIT'));
  });

  await t.test('Serializes concurrent live-session acquisition from ZERO initial rows and handles expiry/refresh/release', async () => {
    const config = loadAiQuotaConfig({
      AI_MAX_CONCURRENT_LIVE_SESSIONS: '1',
      AI_LIVE_SESSION_TTL_MS: '10000',
    });
    const t0 = Date.parse('2026-12-03T12:00:00Z');

    // 8 simultaneous connections with 0 existing rows -> advisory lock allows strictly 1!
    const attempts = await Promise.all(
      Array.from({ length: 8 }, (_, idx) =>
        acquireLiveSessionSlot('u-live', `sess-race-${idx}`, {
          config,
          store,
          nowMs: t0,
        })
      )
    );
    const winners = attempts
      .map((res, idx) => ({ res, id: `sess-race-${idx}` }))
      .filter((x) => x.res.allowed);
    assert.equal(winners.length, 1);

    const activeId = winners[0].id;

    // Refresh extends TTL to t0 + 15000
    await refreshLiveSessionSlot(activeId, { config, store, nowMs: t0 + 5000 });

    // At t0 + 12000 session is STILL active (because refreshed to t0 + 15000)
    const blockedAfterRefresh = await acquireLiveSessionSlot('u-live', 'sess-blocked', {
      config,
      store,
      nowMs: t0 + 12000,
    });
    assert.equal(blockedAfterRefresh.allowed, false);

    // At t0 + 16000 session has expired -> cleaned up atomically and new session succeeds
    const afterExpiry = await acquireLiveSessionSlot('u-live', 'sess-after-expiry', {
      config,
      store,
      nowMs: t0 + 16000,
    });
    assert.equal(afterExpiry.allowed, true);
    assert.equal(afterExpiry.activeCount, 1);

    // Release clears slot immediately
    await releaseLiveSessionSlot('sess-after-expiry', { store });
    const afterRelease = await acquireLiveSessionSlot('u-live', 'sess-after-release', {
      config,
      store,
      nowMs: t0 + 17000,
    });
    assert.equal(afterRelease.allowed, true);
    await releaseLiveSessionSlot('sess-after-release', { store });
  });

  await t.test('Reconciles reservations in PostgreSQL: releases unused tokens, releases on failure, purges expired reservations', async () => {
    const config = loadAiQuotaConfig({
      AI_DAILY_REQUEST_LIMIT_JARVIS: '20',
      AI_DAILY_REQUEST_LIMIT_SEARCH: '20',
      AI_DAILY_TOKEN_LIMIT: '1000',
      AI_TOKEN_RESERVATION_TTL_MS: '5000',
    });
    const t0 = Date.parse('2026-12-03T12:00:00Z');

    // Reserve 800, reconcile actual 200 -> 600 released
    const q1 = await consumeAndReserveAiQuota('u-reserve', 'jarvis', {
      estimatedTokens: 800,
      config,
      store,
      nowMs: t0,
    });
    assert.equal(q1.allowed, true);

    const rec1 = await reconcileAiTokenReservation('u-reserve', 'jarvis', q1.reservationId, {
      usageDate: q1.usageDate,
      status: 'completed',
      actualTokens: 200,
      store,
    });
    assert.equal(rec1.chargedTokens, 200);
    assert.equal(rec1.releasedTokens, 600);

    // Second reconcile on same reservationId is a no-op
    const recDup = await reconcileAiTokenReservation('u-reserve', 'jarvis', q1.reservationId, {
      usageDate: q1.usageDate,
      status: 'completed',
      actualTokens: 200,
      store,
    });
    assert.equal(recDup.reconciled, false);

    // Reserve 800 and simulate failure -> 0 charged, all 800 released
    const q2 = await consumeAndReserveAiQuota('u-reserve', 'search', {
      estimatedTokens: 800,
      config,
      store,
      nowMs: t0 + 1000,
    });
    assert.equal(q2.allowed, true);
    const recFail = await reconcileAiTokenReservation('u-reserve', 'search', q2.reservationId, {
      usageDate: q2.usageDate,
      status: 'failed',
      actualTokens: 0,
      store,
    });
    assert.equal(recFail.chargedTokens, 0);
    assert.equal(recFail.releasedTokens, 800);

    // Reserve 750 and simulate crashed server (never reconciled), then advance past TTL (5000ms)
    const qCrash = await consumeAndReserveAiQuota('u-reserve', 'jarvis', {
      estimatedTokens: 750,
      config,
      store,
      nowMs: t0 + 2000,
    });
    assert.equal(qCrash.allowed, true);

    // Before TTL expires, requesting 100 fails (200 + 750 + 100 = 1050 > 1000)
    const blockedBeforeTtl = await consumeAndReserveAiQuota('u-reserve', 'search', {
      estimatedTokens: 100,
      config,
      store,
      nowMs: t0 + 4000,
    });
    assert.equal(blockedBeforeTtl.allowed, false);

    // After TTL expires (t0 + 8000), stale reservation is purged and 700 succeeds!
    const allowedAfterTtl = await consumeAndReserveAiQuota('u-reserve', 'search', {
      estimatedTokens: 700,
      config,
      store,
      nowMs: t0 + 8000,
    });
    assert.equal(allowedAfterTtl.allowed, true);

    const rows = await testDb
      .select()
      .from(schema.aiUsageDaily)
      .where(eq(schema.aiUsageDaily.ownerUid, 'u-reserve'));
    const totalCommitted = rows.reduce((s, r) => s + r.tokenCount, 0);
    assert.equal(totalCommitted, 200);
  });

  await t.test('Database failure fails closed (throws rather than allowing AI request)', async () => {
    const brokenPool = new Pool({
      host: '127.0.0.1',
      port: 1, // unreachable port
      user: 'nobody',
      password: 'invalid',
      database: 'nonexistent',
      connectionTimeoutMillis: 500,
    });
    const brokenStore = createPostgresAiQuotaStore(drizzle(brokenPool, { schema }));
    try {
      await assert.rejects(() =>
        consumeAndReserveAiQuota('u-err', 'jarvis', {
          estimatedTokens: 100,
          store: brokenStore,
        })
      );
    } finally {
      await brokenPool.end().catch(() => {});
    }
  });
});
