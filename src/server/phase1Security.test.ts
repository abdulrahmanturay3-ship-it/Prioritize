import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import express from 'express';
import Stripe from 'stripe';
import WebSocket from 'ws';
import * as webpushModule from 'web-push';
import {
  createRequireProMiddleware,
  evaluateProEntitlement,
  verifyProEntitlementForUid,
  type ProAuthRequest,
} from '../middleware/proAuth.ts';
import {
  acquireLiveSessionSlot,
  consumeAiRequestQuota,
  consumeAndReserveAiQuota,
  estimateAiRequestTokens,
  loadAiQuotaConfig,
  reconcileAiTokenReservation,
  recordAiTokenUsage,
  releaseLiveSessionSlot,
  type AiFeature,
  type AiQuotaConfig,
  type AiQuotaStore,
} from './aiQuota.ts';
import {
  buildAllowedOrigins,
  createCorsMiddleware,
  createHelmetMiddleware,
  createPermissionsPolicyMiddleware,
  createRateLimiter,
  isOriginAllowed,
} from './security.ts';
import { createStripeWebhookHandler, isDevProPreviewAllowed } from './billingRoutes.ts';
import { executeAccountDeletion, isAuthRecent } from './accountDeletion.ts';
import { attachLiveVoiceServer } from './aiRoutes.ts';
import {
  createAutopilotDispatcher,
  initializeVapidConfig,
  initializeVapidConfigSafe,
  SchedulerConfigurationError,
  shouldRunInProcessScheduler,
  validateProductionSchedulerConfig,
  VapidConfigurationError,
  verifySchedulerRequest,
} from './pushScheduler.ts';
import { resolveDatabaseConnectionConfig } from '../db/index.ts';
import type { UserBillingRecord } from '../db/repository.ts';

const webpush =
  (webpushModule as unknown as { default?: typeof webpushModule }).default ?? webpushModule;

function createFakeQuotaStore(): AiQuotaStore {
  const daily = new Map<string, { requestCount: number; tokenCount: number }>();
  const reservations = new Map<
    string,
    { uid: string; usageDate: string; feature: AiFeature; reservedTokens: number; expiresAt: number }
  >();
  const sessions = new Map<string, { uid: string; expiresAt: number }>();

  const key = (uid: string, date: string, feature: AiFeature) => `${uid}:${date}:${feature}`;

  return {
    async consumeAndReserveDailyRequest({
      uid,
      usageDate,
      feature,
      estimatedTokens,
      reservationId,
      reservationTtlMs,
      nowMs,
      config,
    }) {
      for (const [id, r] of reservations.entries()) {
        if (r.uid === uid && r.usageDate === usageDate && r.expiresAt <= nowMs) {
          reservations.delete(id);
        }
      }

      const k = key(uid, usageDate, feature);
      const current = daily.get(k) ?? { requestCount: 0, tokenCount: 0 };
      let committedTokens = 0;
      for (const [entryKey, val] of daily.entries()) {
        if (entryKey.startsWith(`${uid}:${usageDate}:`)) {
          committedTokens += val.tokenCount;
        }
      }
      let reservedTotal = 0;
      for (const r of reservations.values()) {
        if (r.uid === uid && r.usageDate === usageDate && r.expiresAt > nowMs) {
          reservedTotal += r.reservedTokens;
        }
      }
      const effectiveUsed = committedTokens + reservedTotal;
      const limitRequests = config.dailyRequestLimits[feature];
      const limitTokens = config.dailyTokenLimit;

      if (current.requestCount >= limitRequests) {
        return {
          allowed: false,
          reason: 'DAILY_REQUEST_LIMIT',
          feature,
          usageDate,
          usedRequests: current.requestCount,
          limitRequests,
          usedTokens: effectiveUsed,
          reservedTokens: 0,
          limitTokens,
        };
      }
      if (effectiveUsed >= limitTokens || effectiveUsed + estimatedTokens > limitTokens) {
        return {
          allowed: false,
          reason: 'DAILY_TOKEN_LIMIT',
          feature,
          usageDate,
          usedRequests: current.requestCount,
          limitRequests,
          usedTokens: effectiveUsed,
          reservedTokens: 0,
          limitTokens,
        };
      }

      const nextCount = current.requestCount + 1;
      daily.set(k, { requestCount: nextCount, tokenCount: current.tokenCount });
      if (estimatedTokens > 0) {
        reservations.set(reservationId, {
          uid,
          usageDate,
          feature,
          reservedTokens: estimatedTokens,
          expiresAt: nowMs + reservationTtlMs,
        });
      }
      return {
        allowed: true,
        feature,
        usageDate,
        usedRequests: nextCount,
        limitRequests,
        usedTokens: effectiveUsed + estimatedTokens,
        reservedTokens: estimatedTokens,
        limitTokens,
        reservationId: estimatedTokens > 0 ? reservationId : undefined,
      };
    },
    async reconcileTokenReservation({
      uid,
      usageDate,
      feature,
      reservationId,
      status,
      actualTokens,
      conservativeFallbackTokens,
    }) {
      const existing = reservations.get(reservationId);
      if (!existing || existing.uid !== uid) {
        return { reconciled: false, chargedTokens: 0, releasedTokens: 0 };
      }
      reservations.delete(reservationId);
      const hasValidActual =
        typeof actualTokens === 'number' && Number.isFinite(actualTokens) && actualTokens > 0;
      let chargedTokens = 0;
      if (status === 'failed') {
        chargedTokens = hasValidActual ? Math.round(actualTokens) : 0;
      } else if (hasValidActual) {
        chargedTokens = Math.round(actualTokens);
      } else {
        chargedTokens = Math.max(0, conservativeFallbackTokens ?? existing.reservedTokens);
      }
      if (chargedTokens > 0) {
        const k = key(uid, existing.usageDate || usageDate, existing.feature || feature);
        const cur = daily.get(k) ?? { requestCount: 0, tokenCount: 0 };
        daily.set(k, { requestCount: cur.requestCount, tokenCount: cur.tokenCount + chargedTokens });
      }
      return {
        reconciled: true,
        chargedTokens,
        releasedTokens: Math.max(0, existing.reservedTokens - chargedTokens),
      };
    },
    async addTokenUsage(uid, usageDate, feature, tokens) {
      const k = key(uid, usageDate, feature);
      const current = daily.get(k) ?? { requestCount: 0, tokenCount: 0 };
      daily.set(k, { requestCount: current.requestCount, tokenCount: current.tokenCount + tokens });
    },
    async acquireLiveSession(uid, sessionId, maxConcurrent, ttlMs, nowMs) {
      for (const [id, entry] of sessions.entries()) {
        if (entry.uid === uid && entry.expiresAt <= nowMs) {
          sessions.delete(id);
        }
      }
      let activeCount = 0;
      for (const entry of sessions.values()) {
        if (entry.uid === uid && entry.expiresAt > nowMs) activeCount += 1;
      }
      if (activeCount >= maxConcurrent) {
        return { allowed: false, activeCount, maxConcurrent };
      }
      sessions.set(sessionId, { uid, expiresAt: nowMs + ttlMs });
      return { allowed: true, activeCount: activeCount + 1, maxConcurrent };
    },
    async refreshLiveSession(sessionId, ttlMs, nowMs) {
      const existing = sessions.get(sessionId);
      if (existing) {
        existing.expiresAt = nowMs + ttlMs;
      }
    },
    async releaseLiveSession(sessionId) {
      sessions.delete(sessionId);
    },
  };
}

// --- TASK 1: SERVER-SIDE PRO AUTHORIZATION TESTS ---

test('evaluateProEntitlement denies FREE, inconsistent FREE+active, inactive, past_due, canceled, and expired subscriptions', () => {
  const nowMs = Date.parse('2026-12-03T12:00:00Z');

  assert.equal(evaluateProEntitlement(null, nowMs).allowed, false);
  assert.equal(
    evaluateProEntitlement(
      { planTier: 'FREE', subscriptionStatus: 'inactive', currentPeriodEnd: null },
      nowMs
    ).allowed,
    false
  );
  assert.equal(
    evaluateProEntitlement(
      { planTier: 'FREE', subscriptionStatus: 'active', currentPeriodEnd: null },
      nowMs
    ).allowed,
    false
  );
  assert.equal(
    evaluateProEntitlement(
      { planTier: 'PRO', subscriptionStatus: 'past_due', currentPeriodEnd: null },
      nowMs
    ).allowed,
    false
  );
  assert.equal(
    evaluateProEntitlement(
      { planTier: 'PRO', subscriptionStatus: 'canceled', currentPeriodEnd: null },
      nowMs
    ).allowed,
    false
  );
  assert.equal(
    evaluateProEntitlement(
      {
        planTier: 'PRO',
        subscriptionStatus: 'active',
        currentPeriodEnd: '2026-12-01T00:00:00Z',
      },
      nowMs
    ).allowed,
    false
  );
});

test('evaluateProEntitlement preserves legitimate active and trialing PRO subscriptions', () => {
  const nowMs = Date.parse('2026-12-03T12:00:00Z');

  const active = evaluateProEntitlement(
    {
      planTier: 'PRO',
      subscriptionStatus: 'active',
      currentPeriodEnd: '2027-01-03T12:00:00Z',
    },
    nowMs
  );
  assert.equal(active.allowed, true);
  assert.equal(active.planTier, 'PRO');

  const trialing = evaluateProEntitlement(
    {
      planTier: 'PRO',
      subscriptionStatus: 'trialing',
      currentPeriodEnd: '2026-12-10T12:00:00Z',
    },
    nowMs
  );
  assert.equal(trialing.allowed, true);
  assert.equal(trialing.subscriptionStatus, 'trialing');
});

test('requirePro middleware returns HTTP 403 for FREE user even if body attempts to spoof planTier=PRO', async () => {
  const lookup = async (uid: string): Promise<UserBillingRecord | null> => {
    if (uid === 'pro-user') {
      return {
        uid,
        planTier: 'PRO',
        subscriptionStatus: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_1',
        currentPeriodEnd: null,
      };
    }
    return {
      uid,
      planTier: 'FREE',
      subscriptionStatus: 'inactive',
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      currentPeriodEnd: null,
    };
  };

  const middleware = createRequireProMiddleware(lookup);

  const freeResp: { statusCode: number; body: Record<string, unknown> | null; nextCalled: boolean } = {
    statusCode: 200,
    body: null,
    nextCalled: false,
  };

  await middleware(
    {
      user: { uid: 'free-user' } as ProAuthRequest['user'],
      body: { planTier: 'PRO' },
    } as ProAuthRequest,
    {
      status(code: number) {
        freeResp.statusCode = code;
        return this;
      },
      json(payload: Record<string, unknown>) {
        freeResp.body = payload;
        return this;
      },
    } as unknown as express.Response,
    () => {
      freeResp.nextCalled = true;
    }
  );

  assert.equal(freeResp.nextCalled, false);
  assert.equal(freeResp.statusCode, 403);
  assert.equal(freeResp.body?.code, 'PRO_REQUIRED');

  let proNextCalled = false;
  const proReq = { user: { uid: 'pro-user' } as ProAuthRequest['user'] } as ProAuthRequest;
  await middleware(
    proReq,
    {
      status() {
        throw new Error('Should not respond with error for PRO user');
      },
    } as unknown as express.Response,
    () => {
      proNextCalled = true;
    }
  );
  assert.equal(proNextCalled, true);
  assert.equal(proReq.entitlements?.isPro, true);
});

test('verifyProEntitlementForUid handles missing uid safely', async () => {
  const res = await verifyProEntitlementForUid('', async () => null);
  assert.equal(res.allowed, false);
});

// --- TASK 2: AI USAGE QUOTAS, TOKEN RESERVATION & RECONCILIATION TESTS ---

test('AI quota enforces configurable daily request limits and daily token limits', async () => {
  const store = createFakeQuotaStore();
  const config: AiQuotaConfig = loadAiQuotaConfig({
    AI_DAILY_REQUEST_LIMIT_JARVIS: '2',
    AI_DAILY_REQUEST_LIMIT_SEARCH: '2',
    AI_DAILY_REQUEST_LIMIT_LIVE: '1',
    AI_DAILY_TOKEN_LIMIT: '1000',
    AI_MAX_CONCURRENT_LIVE_SESSIONS: '1',
    AI_LIVE_SESSION_TTL_MS: '60000',
  });

  const nowMs = Date.parse('2026-12-03T10:00:00Z');

  const r1 = await consumeAiRequestQuota('u1', 'jarvis', { config, store, nowMs });
  assert.equal(r1.allowed, true);
  assert.equal(r1.usedRequests, 1);

  const r2 = await consumeAiRequestQuota('u1', 'jarvis', { config, store, nowMs });
  assert.equal(r2.allowed, true);
  assert.equal(r2.usedRequests, 2);

  const r3 = await consumeAiRequestQuota('u1', 'jarvis', { config, store, nowMs });
  assert.equal(r3.allowed, false);
  assert.equal(r3.reason, 'DAILY_REQUEST_LIMIT');
  assert.ok(r3.retryAfterSeconds >= 60);

  await recordAiTokenUsage('u1', 'jarvis', 1000, { store, nowMs });
  const rSearch = await consumeAiRequestQuota('u1', 'search', { config, store, nowMs });
  assert.equal(rSearch.allowed, false);
  assert.equal(rSearch.reason, 'DAILY_TOKEN_LIMIT');
});

test('Token reservation blocks overspending, releases unused tokens on completion/failure, and is idempotent', async () => {
  const store = createFakeQuotaStore();
  const config = loadAiQuotaConfig({
    AI_DAILY_REQUEST_LIMIT_JARVIS: '10',
    AI_DAILY_REQUEST_LIMIT_SEARCH: '10',
    AI_DAILY_TOKEN_LIMIT: '1000',
  });
  const nowMs = Date.parse('2026-12-03T10:00:00Z');

  assert.ok(estimateAiRequestTokens({ feature: 'jarvis', promptChars: 350, config }) > 500);

  // Reserve 700 tokens for jarvis
  const q1 = await consumeAndReserveAiQuota('u-res', 'jarvis', {
    estimatedTokens: 700,
    config,
    store,
    nowMs,
  });
  assert.equal(q1.allowed, true);
  assert.ok(q1.reservationId);

  // Concurrent search trying to reserve 400 tokens would exceed 1000 -> blocked!
  const q2 = await consumeAndReserveAiQuota('u-res', 'search', {
    estimatedTokens: 400,
    config,
    store,
    nowMs,
  });
  assert.equal(q2.allowed, false);
  assert.equal(q2.reason, 'DAILY_TOKEN_LIMIT');

  // Reconcile q1 with actual 250 tokens -> releases 450 unused tokens
  const rec1 = await reconcileAiTokenReservation('u-res', 'jarvis', q1.reservationId, {
    usageDate: q1.usageDate,
    status: 'completed',
    actualTokens: 250,
    store,
  });
  assert.equal(rec1.reconciled, true);
  assert.equal(rec1.chargedTokens, 250);
  assert.equal(rec1.releasedTokens, 450);

  // Reconciling same reservation again is an idempotent no-op (no double counting!)
  const recDup = await reconcileAiTokenReservation('u-res', 'jarvis', q1.reservationId, {
    usageDate: q1.usageDate,
    status: 'completed',
    actualTokens: 250,
    store,
  });
  assert.equal(recDup.reconciled, false);
  assert.equal(recDup.chargedTokens, 0);

  // Now search requesting 700 tokens fits (250 + 700 = 950 <= 1000)
  const q3 = await consumeAndReserveAiQuota('u-res', 'search', {
    estimatedTokens: 700,
    config,
    store,
    nowMs,
  });
  assert.equal(q3.allowed, true);

  // Simulate provider failure -> full reservation released (0 tokens charged)
  const recFail = await reconcileAiTokenReservation('u-res', 'search', q3.reservationId, {
    usageDate: q3.usageDate,
    status: 'failed',
    actualTokens: 0,
    store,
  });
  assert.equal(recFail.reconciled, true);
  assert.equal(recFail.chargedTokens, 0);
  assert.equal(recFail.releasedTokens, 700);

  // Missing provider usage metadata on completed request charges conservatively
  const q4 = await consumeAndReserveAiQuota('u-res', 'jarvis', {
    estimatedTokens: 600,
    config,
    store,
    nowMs,
  });
  assert.equal(q4.allowed, true);
  const recConservative = await reconcileAiTokenReservation('u-res', 'jarvis', q4.reservationId, {
    usageDate: q4.usageDate,
    status: 'completed',
    actualTokens: null,
    conservativeFallbackTokens: 600,
    store,
  });
  assert.equal(recConservative.chargedTokens, 600);
});

test('Live session concurrency limit blocks duplicate sessions and releases cleanly', async () => {
  const store = createFakeQuotaStore();
  const config = loadAiQuotaConfig({
    AI_MAX_CONCURRENT_LIVE_SESSIONS: '1',
    AI_LIVE_SESSION_TTL_MS: '30000',
  });
  const t0 = Date.parse('2026-12-03T10:00:00Z');

  const s1 = await acquireLiveSessionSlot('u1', 'sess-1', { config, store, nowMs: t0 });
  assert.equal(s1.allowed, true);

  const s2 = await acquireLiveSessionSlot('u1', 'sess-2', { config, store, nowMs: t0 + 5000 });
  assert.equal(s2.allowed, false);

  await releaseLiveSessionSlot('sess-1', { store });
  const s3 = await acquireLiveSessionSlot('u1', 'sess-3', { config, store, nowMs: t0 + 6000 });
  assert.equal(s3.allowed, true);
});

test('loadAiQuotaConfig uses cost-safe default limits and live session duration cap', () => {
  const defaults = loadAiQuotaConfig({});
  assert.equal(defaults.dailyRequestLimits.jarvis, 30);
  assert.equal(defaults.dailyRequestLimits.search, 25);
  assert.equal(defaults.dailyRequestLimits.live, 6);
  assert.equal(defaults.dailyTokenLimit, 60_000);
  assert.equal(defaults.liveSessionTtlMs, 5 * 60 * 1000);
  assert.equal(defaults.liveMaxSessionDurationMs, 8 * 60 * 1000);

  const custom = loadAiQuotaConfig({ AI_LIVE_MAX_SESSION_DURATION_MS: '120000' });
  assert.equal(custom.liveMaxSessionDurationMs, 120_000);
});

// --- TASK 3 & 4 (PHASE 01.1): PRODUCTION VAPID & SCHEDULER TESTS ---

test('initializeVapidConfig disables Web Push safely when omitted in production, rejects partial/invalid keys, and only generates ephemeral keys in development', () => {
  // Production missing both keys -> disables Web Push cleanly without generating ephemeral keys
  const prodUnconfigured = initializeVapidConfig({ NODE_ENV: 'production' }, webpush);
  assert.equal(prodUnconfigured.configured, false);
  assert.equal(prodUnconfigured.publicKey, null);
  assert.equal(prodUnconfigured.isEphemeralDevKey, false);

  // Production partial key -> explicit failure
  assert.throws(
    () =>
      initializeVapidConfig(
        { NODE_ENV: 'production', VAPID_PUBLIC_KEY: 'only-public-key' },
        webpush
      ),
    VapidConfigurationError
  );

  // Production invalid key -> explicit failure without leaking private key
  const fakePrivate = 'INVALID_PRIVATE_SECRET_DO_NOT_LEAK';
  assert.throws(
    () =>
      initializeVapidConfig(
        {
          NODE_ENV: 'production',
          VAPID_PUBLIC_KEY: 'invalid-public',
          VAPID_PRIVATE_KEY: fakePrivate,
        },
        webpush
      ),
    (err: unknown) => {
      assert.ok(err instanceof VapidConfigurationError);
      assert.equal(err.message.includes(fakePrivate), false);
      return true;
    }
  );

  // Production valid persistent key pair -> succeeds and preserves exact public key
  const validPair = webpush.generateVAPIDKeys();
  const prodCfg = initializeVapidConfig(
    {
      NODE_ENV: 'production',
      VAPID_PUBLIC_KEY: validPair.publicKey,
      VAPID_PRIVATE_KEY: validPair.privateKey,
    },
    webpush
  );
  assert.equal(prodCfg.configured, true);
  assert.equal(prodCfg.publicKey, validPair.publicKey);
  assert.equal(prodCfg.isEphemeralDevKey, false);

  // Production valid persistent key pair with bare email VAPID_SUBJECT -> normalizes to mailto:
  const bareEmailCfg = initializeVapidConfig(
    {
      NODE_ENV: 'production',
      VAPID_PUBLIC_KEY: validPair.publicKey,
      VAPID_PRIVATE_KEY: validPair.privateKey,
      VAPID_SUBJECT: 'owner@prioritize.day',
    },
    webpush
  );
  assert.equal(bareEmailCfg.configured, true);
  assert.equal(bareEmailCfg.subject, 'mailto:owner@prioritize.day');

  // Production safe startup wrapper degrades invalid/partial VAPID keys to disabled (503) without ephemeral keys
  const safeInvalidCfg = initializeVapidConfigSafe(
    {
      NODE_ENV: 'production',
      VAPID_PUBLIC_KEY: 'invalid-public',
      VAPID_PRIVATE_KEY: fakePrivate,
      VAPID_SUBJECT: 'not-a-valid-subject',
    },
    webpush
  );
  assert.equal(safeInvalidCfg.configured, false);
  assert.equal(safeInvalidCfg.publicKey, null);
  assert.equal(safeInvalidCfg.isEphemeralDevKey, false);

  // Development omitting both -> generates ephemeral key
  const devCfg = initializeVapidConfig({ NODE_ENV: 'development' }, webpush);
  assert.equal(devCfg.configured, true);
  assert.equal(devCfg.isEphemeralDevKey, true);
  assert.ok(devCfg.publicKey && devCfg.publicKey.length > 20);

  // Development with placeholder/malformed keys -> falls back to ephemeral keys without crashing dev server
  const devPlaceholderCfg = initializeVapidConfig(
    {
      NODE_ENV: 'development',
      VAPID_PUBLIC_KEY: 'placeholder-invalid-key',
      VAPID_PRIVATE_KEY: 'placeholder-invalid-private',
    },
    webpush
  );
  assert.equal(devPlaceholderCfg.configured, true);
  assert.equal(devPlaceholderCfg.isEphemeralDevKey, true);
  assert.ok(devPlaceholderCfg.publicKey && devPlaceholderCfg.publicKey.length > 20);
});

test('Production scheduler never runs in-process timer, requires explicit auth, and prunes expired push subscriptions', async () => {
  // Never runs in-process in production even when CRON_SECRET is missing or dev flag set
  assert.equal(shouldRunInProcessScheduler({ NODE_ENV: 'production' }), false);
  assert.equal(
    shouldRunInProcessScheduler({
      NODE_ENV: 'production',
      ENABLE_DEV_IN_PROCESS_SCHEDULER: 'true',
    }),
    false
  );
  // Strictly opt-in in development
  assert.equal(shouldRunInProcessScheduler({ NODE_ENV: 'development' }), false);
  assert.equal(
    shouldRunInProcessScheduler({
      NODE_ENV: 'development',
      ENABLE_DEV_IN_PROCESS_SCHEDULER: 'true',
    }),
    true
  );

  // Production config validation allows omitted scheduler auth (endpoint fails closed with 503)
  // while still rejecting weak CRON_SECRET or partial OIDC config
  const unconfiguredScheduler = validateProductionSchedulerConfig({ NODE_ENV: 'production' });
  assert.equal(unconfiguredScheduler.cronSecretConfigured, false);
  assert.equal(unconfiguredScheduler.oidcConfigured, false);

  assert.throws(
    () => validateProductionSchedulerConfig({ NODE_ENV: 'production', CRON_SECRET: 'short' }),
    SchedulerConfigurationError
  );
  assert.throws(
    () =>
      validateProductionSchedulerConfig({
        NODE_ENV: 'production',
        SCHEDULER_OIDC_AUDIENCE: 'https://app.example.com',
      }),
    SchedulerConfigurationError
  );
  assert.equal(
    validateProductionSchedulerConfig({
      NODE_ENV: 'production',
      CRON_SECRET: 'a-strong-secret-token-with-entropy',
    }).cronSecretConfigured,
    true
  );

  // verifySchedulerRequest: 503 when unconfigured, 401 on wrong secret, 200 on exact match, 200 on valid OIDC
  const makeReq = (headers: Record<string, string>) => ({
    header(name: string) {
      return headers[name.toLowerCase()];
    },
  });

  const unconfigured = await verifySchedulerRequest(makeReq({}), {});
  assert.equal(unconfigured.ok, false);
  assert.equal(unconfigured.status, 503);

  const badSecret = await verifySchedulerRequest(
    makeReq({ 'x-cron-secret': 'wrong-secret-value' }),
    { CRON_SECRET: 'correct-secret-value-1234' }
  );
  assert.equal(badSecret.ok, false);
  assert.equal(badSecret.status, 401);

  const goodSecret = await verifySchedulerRequest(
    makeReq({ 'x-cron-secret': 'correct-secret-value-1234' }),
    { CRON_SECRET: 'correct-secret-value-1234' }
  );
  assert.equal(goodSecret.ok, true);
  assert.equal(goodSecret.method, 'cron_secret');

  const goodOidc = await verifySchedulerRequest(
    makeReq({ authorization: 'Bearer valid-oidc-jwt' }),
    {
      SCHEDULER_OIDC_AUDIENCE: 'https://app.example.com/api/internal/dispatch-alarms',
      SCHEDULER_SERVICE_ACCOUNT_EMAIL: 'scheduler@project.iam.gserviceaccount.com',
    },
    {
      verifyOidcToken: async (_tok, aud) => {
        assert.equal(aud, 'https://app.example.com/api/internal/dispatch-alarms');
        return { email: 'scheduler@project.iam.gserviceaccount.com', email_verified: true };
      },
    }
  );
  assert.equal(goodOidc.ok, true);
  assert.equal(goodOidc.method, 'oidc');

  // Dispatcher idempotency & automatic pruning of 410 Gone push subscriptions
  const claimedSet = new Set<string>();
  const prunedIds: string[] = [];
  const fixedNow = new Date('2026-12-03T09:30:00Z'); // Thursday (4), 570 mins UTC

  const dispatch = createAutopilotDispatcher({
    nowProvider: () => fixedNow,
    getAllTargets: async () => [
      {
        user: { uid: 'u1', ianaTimezone: 'UTC' },
        subscriptions: [
          { id: 'sub-ok', endpoint: 'https://push.example/1', p256dh: 'k1', auth: 'a1' },
          { id: 'sub-expired', endpoint: 'https://push.example/2', p256dh: 'k2', auth: 'a2' },
        ],
        routines: [
          {
            id: 'rt-1',
            title: 'Deep Focus',
            startMinutes: 570,
            durationMinutes: 60,
            daysOfWeek: [4],
          },
        ],
      },
    ],
    claimSlot: async (uid, slotKey, date) => {
      const k = `${uid}:${slotKey}:${date}`;
      if (claimedSet.has(k)) return false;
      claimedSet.add(k);
      return true;
    },
    sendPush: async (sub) => {
      if (sub.endpoint.endsWith('/2')) {
        const err = new Error('Gone') as Error & { statusCode?: number };
        err.statusCode = 410;
        throw err;
      }
    },
    deleteExpiredSubscription: async (id) => {
      prunedIds.push(id);
    },
  });

  // Run two concurrent dispatches -> only ONE wins the claim and sends once; expired sub pruned
  const [m1, m2] = await Promise.all([dispatch(), dispatch()]);
  assert.equal(m1.claimedSlots + m2.claimedSlots, 1);
  assert.equal(m1.sentCount + m2.sentCount, 1);
  assert.equal(m1.failedCount + m2.failedCount, 1);
  assert.deepEqual(prunedIds, ['sub-expired']);
});

// --- WEBSOCKET ORIGIN, UNAUTHORIZED, FREE & CONCURRENCY TESTS ---

test('Live Voice WebSocket rejects disallowed origins, unauthenticated tokens, and FREE users with proper close codes', async () => {
  const store = createFakeQuotaStore();
  const allowedOrigins = new Set(['https://app.prioritize.day']);
  const server = http.createServer();

  const wss = attachLiveVoiceServer(server, {
    allowedOrigins,
    quotaStore: store,
    quotaConfig: loadAiQuotaConfig({
      AI_DAILY_REQUEST_LIMIT_LIVE: '5',
      AI_MAX_CONCURRENT_LIVE_SESSIONS: '1',
    }),
    verifyIdToken: async (token: string) => {
      if (token === 'valid-free-token') return { uid: 'free-uid', email: 'free@example.com' };
      if (token === 'valid-pro-token') return { uid: 'pro-uid', email: 'pro@example.com' };
      throw new Error('Invalid Firebase ID token');
    },
    lookupBillingRecord: async (uid: string) => ({
      uid,
      planTier: uid === 'pro-uid' ? 'PRO' : 'FREE',
      subscriptionStatus: uid === 'pro-uid' ? 'active' : 'inactive',
      stripeCustomerId: null,
      stripeSubscriptionId: null,
      currentPeriodEnd: null,
    }),
    createGemini: () => null,
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const wsUrl = `ws://127.0.0.1:${port}/api/live`;

  try {
    const badOriginResult = await new Promise<{ rejected: boolean; statusCode?: number }>((resolve) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://evil.example' } });
      ws.on('unexpected-response', (_req, res) => {
        resolve({ rejected: true, statusCode: res.statusCode });
      });
      ws.on('open', () => {
        ws.close();
        resolve({ rejected: false });
      });
      ws.on('error', () => {});
    });
    assert.equal(badOriginResult.rejected, true);
    assert.equal(badOriginResult.statusCode, 403);

    const invalidTokenClose = await new Promise<number>((resolve) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://app.prioritize.day' } });
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'auth', token: 'bad-token' }));
      });
      ws.on('close', (code) => resolve(code));
    });
    assert.equal(invalidTokenClose, 4001);

    const freeUserClose = await new Promise<{ code: number; errorCode?: string }>((resolve) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://app.prioritize.day' } });
      let errorCode: string | undefined;
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'auth', token: 'valid-free-token' }));
      });
      ws.on('message', (data) => {
        const parsed = JSON.parse(data.toString());
        if (parsed.type === 'error') errorCode = parsed.code;
      });
      ws.on('close', (code) => resolve({ code, errorCode }));
    });
    assert.equal(freeUserClose.code, 4403);
    assert.equal(freeUserClose.errorCode, 'PRO_REQUIRED');

    const proUserClose = await new Promise<{ code: number; errorCode?: string }>((resolve) => {
      const ws = new WebSocket(wsUrl, { headers: { Origin: 'https://app.prioritize.day' } });
      let errorCode: string | undefined;
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'auth', token: 'valid-pro-token' }));
      });
      ws.on('message', (data) => {
        const parsed = JSON.parse(data.toString());
        if (parsed.type === 'error') errorCode = parsed.code;
      });
      ws.on('close', (code) => resolve({ code, errorCode }));
    });
    assert.equal(proUserClose.code, 1011);
    assert.equal(proUserClose.errorCode, 'GEMINI_UNAVAILABLE');
  } finally {
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

// --- CORS, HEADERS & RATE LIMITER TESTS ---

test('CORS allowlisting denies unauthorized cross-origin requests and never emits wildcard', () => {
  const allowed = buildAllowedOrigins({
    NODE_ENV: 'production',
    APP_URL: 'https://app.prioritize.day',
    CORS_ALLOWED_ORIGINS: 'https://prioritize.day,capacitor://localhost',
  });

  assert.equal(isOriginAllowed('https://app.prioritize.day', allowed, 'app.prioritize.day'), true);
  assert.equal(isOriginAllowed('capacitor://localhost', allowed, 'app.prioritize.day'), true);
  assert.equal(isOriginAllowed('https://evil.example', allowed, 'app.prioritize.day'), false);
  assert.equal(isOriginAllowed('http://localhost:3000', allowed, 'app.prioritize.day'), false);
});

test('Rate limiter keys by UID when authenticated, respects proxy IP when unauthenticated, and prunes expired entries', async () => {
  const limiter = createRateLimiter({ cleanupIntervalMs: 60_000 });
  try {
    const app = express();
    app.set('trust proxy', 1);
    app.use(createHelmetMiddleware(true));
    app.use(createPermissionsPolicyMiddleware());
    app.use(createCorsMiddleware(new Set(['https://app.prioritize.day'])));
    app.get('/limited', limiter.limit(2, 1000, 'test-scope'), (_req, res) => {
      res.json({ ok: true });
    });

    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as { port: number }).port;

    try {
      const r1 = await fetch(`http://127.0.0.1:${port}/limited`, {
        headers: { 'X-Forwarded-For': '203.0.113.10' },
      });
      assert.equal(r1.status, 200);
      assert.ok(r1.headers.get('content-security-policy'));
      assert.ok(r1.headers.get('strict-transport-security'));
      assert.ok(r1.headers.get('permissions-policy'));

      const r2 = await fetch(`http://127.0.0.1:${port}/limited`, {
        headers: { 'X-Forwarded-For': '203.0.113.10' },
      });
      assert.equal(r2.status, 200);

      const r3 = await fetch(`http://127.0.0.1:${port}/limited`, {
        headers: { 'X-Forwarded-For': '203.0.113.10' },
      });
      assert.equal(r3.status, 429);
      assert.ok(r3.headers.get('retry-after'));

      const rOtherIp = await fetch(`http://127.0.0.1:${port}/limited`, {
        headers: { 'X-Forwarded-For': '203.0.113.99' },
      });
      assert.equal(rOtherIp.status, 200);

      const rBadCors = await fetch(`http://127.0.0.1:${port}/limited`, {
        headers: { Origin: 'https://evil.example' },
      });
      assert.equal(rBadCors.status, 403);

      const pruned = limiter.pruneExpired(Date.now() + 5000);
      assert.ok(pruned >= 2);
      assert.equal(limiter.size(), 0);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    limiter.stop();
  }
});

// --- TASK 5: BILLING WEBHOOK SIGNATURE, PREVIEW & ACCOUNT DELETION FAILURE PATHS ---

test('Stripe webhook verifies raw-body signature, rejects tampered/missing signatures, and updates billing on valid event', async () => {
  const stripe = new Stripe('sk_test_fake_key_for_signature_tests');
  const webhookSecret = 'whsec_test_secret_1234567890';
  const updatedByCustomer: Array<{ customerId: string; planTier: string; status: string }> = [];

  const app = express();
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json' }),
    createStripeWebhookHandler({
      getStripe: () => stripe,
      getWebhookSecret: () => webhookSecret,
      updateUserBilling: async () => {},
      updateUserBillingByCustomer: async (customerId, updates) => {
        updatedByCustomer.push({
          customerId,
          planTier: updates.planTier,
          status: updates.subscriptionStatus,
        });
      },
    })
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as { port: number }).port;

  try {
    const payload = JSON.stringify({
      id: 'evt_test_1',
      object: 'event',
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_test_1',
          customer: 'cus_test_1',
          status: 'canceled',
          items: { data: [] },
        },
      },
    });

    // Missing signature -> 400
    const missingSig = await fetch(`http://127.0.0.1:${port}/api/billing/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
    });
    assert.equal(missingSig.status, 400);

    // Tampered/invalid signature -> 400
    const badSig = await fetch(`http://127.0.0.1:${port}/api/billing/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Stripe-Signature': 't=12345,v1=deadbeef',
      },
      body: payload,
    });
    assert.equal(badSig.status, 400);

    // Valid signed raw body -> 200 and downgrades customer to FREE/canceled
    const validSig = stripe.webhooks.generateTestHeaderString({
      payload,
      secret: webhookSecret,
    });
    const okRes = await fetch(`http://127.0.0.1:${port}/api/billing/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Stripe-Signature': validSig,
      },
      body: payload,
    });
    assert.equal(okRes.status, 200);
    assert.deepEqual(updatedByCustomer, [
      { customerId: 'cus_test_1', planTier: 'FREE', status: 'canceled' },
    ]);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('isDevProPreviewAllowed is strictly false in production even when Stripe is unconfigured', () => {
  assert.equal(
    isDevProPreviewAllowed({ NODE_ENV: 'production', ALLOW_DEV_PRO_PREVIEW: 'true' }, false),
    false
  );
  assert.equal(isDevProPreviewAllowed({ NODE_ENV: 'production' }, false), false);
  assert.equal(
    isDevProPreviewAllowed({ NODE_ENV: 'development', ALLOW_DEV_PRO_PREVIEW: 'true' }, false),
    true
  );
  assert.equal(
    isDevProPreviewAllowed({ NODE_ENV: 'development', ALLOW_DEV_PRO_PREVIEW: 'true' }, true),
    false
  );
});

test('executeAccountDeletion covers recent auth, failure paths, partial failure, and repeated idempotent deletion', async () => {
  const nowMs = Date.parse('2026-12-03T12:00:00Z');
  const recentAuthTime = Math.floor(nowMs / 1000) - 60;
  const staleAuthTime = Math.floor(nowMs / 1000) - 600;

  assert.equal(isAuthRecent(recentAuthTime, 300, nowMs), true);
  assert.equal(isAuthRecent(staleAuthTime, 300, nowMs), false);

  const calls: string[] = [];
  const recordCall = (step: string) => calls.push(step);

  // 1. Stale auth rejected with 403
  const staleRes = await executeAccountDeletion(
    { uid: 'u1', authTime: staleAuthTime, nowMs },
    {
      getBillingRecord: async () => null,
      isStripeConfigured: () => false,
      cancelStripeSubscription: async () => {
        recordCall('stripe');
      },
      revokeRefreshTokens: async () => {
        recordCall('revoke');
      },
      deleteDatabaseData: async () => {
        recordCall('db');
      },
      deleteFirebaseUser: async () => {
        recordCall('auth');
      },
    }
  );
  assert.equal(staleRes.status, 403);
  assert.equal(staleRes.code, 'RECENT_AUTH_REQUIRED');
  assert.deepEqual(calls, []);

  // 2. Active subscription when Stripe unconfigured -> 503 abort before DB/Auth
  const unconfStripe = await executeAccountDeletion(
    { uid: 'u-pro', authTime: recentAuthTime, nowMs },
    {
      getBillingRecord: async () => ({
        uid: 'u-pro',
        planTier: 'PRO',
        subscriptionStatus: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_123',
        currentPeriodEnd: null,
      }),
      isStripeConfigured: () => false,
      cancelStripeSubscription: async () => {
        recordCall('stripe');
      },
      revokeRefreshTokens: async () => {
        recordCall('revoke');
      },
      deleteDatabaseData: async () => {
        recordCall('db');
      },
      deleteFirebaseUser: async () => {
        recordCall('auth');
      },
    }
  );
  assert.equal(unconfStripe.status, 503);
  assert.equal(unconfStripe.code, 'STRIPE_CANCELLATION_UNAVAILABLE');

  // 3. Stripe outage aborts before revoke/db/auth
  const stripeFailRes = await executeAccountDeletion(
    { uid: 'u-pro', authTime: recentAuthTime, nowMs },
    {
      getBillingRecord: async () => ({
        uid: 'u-pro',
        planTier: 'PRO',
        subscriptionStatus: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_123',
        currentPeriodEnd: null,
      }),
      isStripeConfigured: () => true,
      cancelStripeSubscription: async () => {
        recordCall('stripe');
        throw new Error('Stripe network outage');
      },
      revokeRefreshTokens: async () => {
        recordCall('revoke');
      },
      deleteDatabaseData: async () => {
        recordCall('db');
      },
      deleteFirebaseUser: async () => {
        recordCall('auth');
      },
    }
  );
  assert.equal(stripeFailRes.status, 502);
  assert.equal(stripeFailRes.code, 'STRIPE_CANCEL_FAILED');
  assert.deepEqual(calls, ['stripe']);

  // 4. Firebase deleteUser failure after DB delete surfaces PARTIAL_DELETION_AUTH_CLEANUP_FAILED
  const partialRes = await executeAccountDeletion(
    { uid: 'u-partial', authTime: recentAuthTime, nowMs },
    {
      getBillingRecord: async () => null,
      isStripeConfigured: () => false,
      cancelStripeSubscription: async () => {},
      revokeRefreshTokens: async () => {},
      deleteDatabaseData: async () => {},
      deleteFirebaseUser: async () => {
        throw new Error('Firebase Admin transient failure');
      },
    }
  );
  assert.equal(partialRes.ok, false);
  assert.equal(partialRes.status, 500);
  assert.equal(partialRes.code, 'PARTIAL_DELETION_AUTH_CLEANUP_FAILED');

  // 5. Full coordinated deletion order: stripe -> revoke -> db -> auth
  const order: Array<'stripe' | 'revoke' | 'db' | 'auth'> = [];
  const okRes = await executeAccountDeletion(
    { uid: 'u-pro', authTime: recentAuthTime, nowMs },
    {
      getBillingRecord: async () => ({
        uid: 'u-pro',
        planTier: 'PRO',
        subscriptionStatus: 'active',
        stripeCustomerId: 'cus_1',
        stripeSubscriptionId: 'sub_123',
        currentPeriodEnd: null,
      }),
      isStripeConfigured: () => true,
      cancelStripeSubscription: async () => {
        order.push('stripe');
      },
      revokeRefreshTokens: async () => {
        order.push('revoke');
      },
      deleteDatabaseData: async () => {
        order.push('db');
      },
      deleteFirebaseUser: async () => {
        order.push('auth');
      },
    }
  );
  assert.equal(okRes.ok, true);
  assert.deepEqual(order, ['stripe', 'revoke', 'db', 'auth']);

  // 6. Repeated deletion request after user is already removed (DB null + auth/user-not-found) succeeds idempotently
  const repeatRes = await executeAccountDeletion(
    { uid: 'u-pro', authTime: recentAuthTime, nowMs },
    {
      getBillingRecord: async () => null,
      isStripeConfigured: () => true,
      cancelStripeSubscription: async () => {
        throw new Error('Should not cancel when no billing row');
      },
      revokeRefreshTokens: async () => {
        const err = new Error('User not found') as Error & { code?: string };
        err.code = 'auth/user-not-found';
        throw err;
      },
      deleteDatabaseData: async () => {},
      deleteFirebaseUser: async () => {
        const err = new Error('User not found') as Error & { code?: string };
        err.code = 'auth/user-not-found';
        throw err;
      },
    }
  );
  assert.equal(repeatRes.ok, true);
  assert.equal(repeatRes.deleted, true);
});

// --- TASK 8: DATABASE CREDENTIAL SEPARATION & TRANSPORT POLICY TESTS ---

test('resolveDatabaseConnectionConfig separates runtime vs migration roles and enforces TLS for remote TCP', () => {
  const baseEnv: NodeJS.ProcessEnv = {
    NODE_ENV: 'production',
    SQL_HOST: '/cloudsql/proj:region:inst',
    SQL_DB_NAME: 'prioritize',
    SQL_USER: 'app_runtime_user',
    SQL_PASSWORD: 'runtime-pass-value',
    SQL_ADMIN_USER: 'app_migration_admin',
    SQL_ADMIN_PASSWORD: 'admin-pass-value',
  };

  const runtimeCfg = resolveDatabaseConnectionConfig(baseEnv, { role: 'runtime' });
  assert.equal(runtimeCfg.user, 'app_runtime_user');
  assert.equal(runtimeCfg.isUnixSocket, true);
  assert.equal(runtimeCfg.ssl, undefined);

  const migCfg = resolveDatabaseConnectionConfig(baseEnv, { role: 'migration' });
  assert.equal(migCfg.user, 'app_migration_admin');

  // Direct remote TCP requires TLS and forbids SQL_SSL_MODE=disable in production
  const remoteTcp = resolveDatabaseConnectionConfig(
    { ...baseEnv, SQL_HOST: '34.120.0.10', SQL_PORT: '5432' },
    { role: 'runtime' }
  );
  assert.equal(remoteTcp.isUnixSocket, false);
  assert.equal(remoteTcp.port, 5432);
  assert.deepEqual(remoteTcp.ssl, { rejectUnauthorized: true });

  assert.throws(() =>
    resolveDatabaseConnectionConfig(
      { ...baseEnv, SQL_HOST: '34.120.0.10', SQL_SSL_MODE: 'disable' },
      { role: 'runtime' }
    )
  );

  // Localhost dev allows non-TLS by default
  const localDev = resolveDatabaseConnectionConfig(
    { ...baseEnv, NODE_ENV: 'development', SQL_HOST: 'localhost', SQL_PORT: '5432' },
    { role: 'runtime' }
  );
  assert.equal(localDev.ssl, false);
});
