import crypto from 'crypto';
import { and, eq, gt, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { db } from '../db/index.ts';
import * as schema from '../db/schema.ts';
import { aiLiveSessions, aiTokenReservations, aiUsageDaily } from '../db/schema.ts';

export type AiFeature = 'jarvis' | 'search' | 'live';

export interface AiQuotaConfig {
  dailyRequestLimits: Record<AiFeature, number>;
  dailyTokenLimit: number;
  maxConcurrentLiveSessions: number;
  liveSessionTtlMs: number;
  liveMaxSessionDurationMs: number;
  reservationTtlMs: number;
  maxOutputTokens: Record<'jarvis' | 'search', number>;
  liveInitialTokenReservation: number;
}

export interface AiQuotaCheckResult {
  allowed: boolean;
  reason?: 'DAILY_REQUEST_LIMIT' | 'DAILY_TOKEN_LIMIT';
  feature: AiFeature;
  usageDate: string;
  usedRequests: number;
  limitRequests: number;
  usedTokens: number;
  reservedTokens: number;
  limitTokens: number;
  reservationId?: string;
  retryAfterSeconds: number;
}

export interface AiTokenReconcileResult {
  reconciled: boolean;
  chargedTokens: number;
  releasedTokens: number;
}

export interface LiveSessionSlotResult {
  allowed: boolean;
  activeCount: number;
  maxConcurrent: number;
}

export interface AiQuotaStore {
  consumeAndReserveDailyRequest(params: {
    uid: string;
    usageDate: string;
    feature: AiFeature;
    estimatedTokens: number;
    reservationId: string;
    reservationTtlMs: number;
    nowMs: number;
    config: AiQuotaConfig;
  }): Promise<Omit<AiQuotaCheckResult, 'retryAfterSeconds'>>;
  reconcileTokenReservation(params: {
    uid: string;
    usageDate: string;
    feature: AiFeature;
    reservationId: string;
    status: 'completed' | 'failed';
    actualTokens?: number | null;
    conservativeFallbackTokens?: number;
  }): Promise<AiTokenReconcileResult>;
  addTokenUsage(uid: string, usageDate: string, feature: AiFeature, tokens: number): Promise<void>;
  acquireLiveSession(
    uid: string,
    sessionId: string,
    maxConcurrent: number,
    ttlMs: number,
    nowMs: number
  ): Promise<LiveSessionSlotResult>;
  refreshLiveSession(sessionId: string, ttlMs: number, nowMs: number): Promise<void>;
  releaseLiveSession(sessionId: string): Promise<void>;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadAiQuotaConfig(env: NodeJS.ProcessEnv = process.env): AiQuotaConfig {
  return {
    dailyRequestLimits: {
      jarvis: parsePositiveInt(env.AI_DAILY_REQUEST_LIMIT_JARVIS, 30),
      search: parsePositiveInt(env.AI_DAILY_REQUEST_LIMIT_SEARCH, 25),
      live: parsePositiveInt(env.AI_DAILY_REQUEST_LIMIT_LIVE, 6),
    },
    dailyTokenLimit: parsePositiveInt(env.AI_DAILY_TOKEN_LIMIT, 60_000),
    maxConcurrentLiveSessions: parsePositiveInt(env.AI_MAX_CONCURRENT_LIVE_SESSIONS, 1),
    liveSessionTtlMs: parsePositiveInt(env.AI_LIVE_SESSION_TTL_MS, 5 * 60 * 1000),
    liveMaxSessionDurationMs: parsePositiveInt(
      env.AI_LIVE_MAX_SESSION_DURATION_MS,
      8 * 60 * 1000
    ),
    reservationTtlMs: parsePositiveInt(env.AI_TOKEN_RESERVATION_TTL_MS, 5 * 60 * 1000),
    maxOutputTokens: {
      jarvis: parsePositiveInt(env.AI_MAX_OUTPUT_TOKENS_JARVIS, 1024),
      search: parsePositiveInt(env.AI_MAX_OUTPUT_TOKENS_SEARCH, 1536),
    },
    liveInitialTokenReservation: parsePositiveInt(env.AI_LIVE_INITIAL_TOKEN_RESERVATION, 2000),
  };
}

export function getUtcDateKey(nowMs: number = Date.now()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function secondsUntilNextUtcDay(nowMs: number = Date.now()): number {
  const now = new Date(nowMs);
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  return Math.max(60, Math.ceil((nextMidnight - nowMs) / 1000));
}

export function hashUidForTelemetry(uid: string): string {
  return crypto.createHash('sha256').update(uid).digest('hex').slice(0, 12);
}

/**
 * Derives two deterministic signed 32-bit integers from a locking domain string
 * for use with PostgreSQL `pg_advisory_xact_lock(int4, int4)`.
 * Provides 64-bit collision resistance across all PostgreSQL versions.
 */
export function deriveAdvisoryLockKeys(domain: string): [number, number] {
  const digest = crypto.createHash('sha256').update(domain).digest();
  return [digest.readInt32BE(0), digest.readInt32BE(4)];
}

/**
 * Conservatively estimates token requirement (prompt + system/tools overhead + max output)
 * before invoking Gemini so concurrent calls cannot overspend the daily token budget.
 */
export function estimateAiRequestTokens(params: {
  feature: AiFeature;
  promptChars?: number;
  maxOutputTokens?: number;
  config?: AiQuotaConfig;
}): number {
  const config = params.config ?? loadAiQuotaConfig();
  if (params.feature === 'live') {
    return Math.max(1, config.liveInitialTokenReservation);
  }
  const promptChars = Math.max(0, params.promptChars ?? 0);
  const inputEstimate = Math.ceil(promptChars / 3.5);
  const overhead = params.feature === 'jarvis' ? 500 : 350;
  const outputCap =
    params.maxOutputTokens ??
    (params.feature === 'jarvis' ? config.maxOutputTokens.jarvis : config.maxOutputTokens.search);
  return Math.max(1, inputEstimate + overhead + Math.max(64, outputCap));
}

/**
 * Privacy-safe AI usage log: records feature, token counts, and quota outcomes
 * without ever logging prompts, responses, or user content.
 */
export function logAiUsageEvent(params: {
  uid: string;
  feature: AiFeature;
  outcome:
    | 'allowed'
    | 'denied_request_limit'
    | 'denied_token_limit'
    | 'denied_concurrency'
    | 'reconciled'
    | 'released_on_error'
    | 'completed'
    | 'error';
  tokens?: number;
  reservedTokens?: number;
  usedRequests?: number;
  limitRequests?: number;
}) {
  console.log(
    JSON.stringify({
      event: 'ai_usage',
      uidHash: hashUidForTelemetry(params.uid),
      feature: params.feature,
      outcome: params.outcome,
      tokens: params.tokens ?? 0,
      reservedTokens: params.reservedTokens,
      usedRequests: params.usedRequests,
      limitRequests: params.limitRequests,
    })
  );
}

/**
 * Creates a PostgreSQL-backed AI quota store using transaction-level advisory locks
 * (`pg_advisory_xact_lock`) for strict cross-feature and cross-instance serialization.
 */
export function createPostgresAiQuotaStore(
  targetDb: NodePgDatabase<typeof schema> = db
): AiQuotaStore {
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
      const limitRequests = config.dailyRequestLimits[feature];
      const limitTokens = config.dailyTokenLimit;
      const safeReserve = Math.max(0, Math.round(estimatedTokens));
      const now = new Date(nowMs);
      const expiresAt = new Date(nowMs + reservationTtlMs);
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_quota:${uid}:${usageDate}`);

      return targetDb.transaction(async (tx) => {
        // Serialize ALL AI features for this (uid, usageDate) across all Cloud Run instances
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);

        // Purge any stale/abandoned reservations for this user+date whose TTL expired
        await tx
          .delete(aiTokenReservations)
          .where(
            and(
              eq(aiTokenReservations.ownerUid, uid),
              eq(aiTokenReservations.usageDate, usageDate),
              lte(aiTokenReservations.expiresAt, now)
            )
          );

        const dailyRows = await tx
          .select({
            feature: aiUsageDaily.feature,
            requestCount: aiUsageDaily.requestCount,
            tokenCount: aiUsageDaily.tokenCount,
          })
          .from(aiUsageDaily)
          .where(and(eq(aiUsageDaily.ownerUid, uid), eq(aiUsageDaily.usageDate, usageDate)));

        const activeReservations = await tx
          .select({
            reservedTokens: aiTokenReservations.reservedTokens,
          })
          .from(aiTokenReservations)
          .where(
            and(
              eq(aiTokenReservations.ownerUid, uid),
              eq(aiTokenReservations.usageDate, usageDate),
              gt(aiTokenReservations.expiresAt, now)
            )
          );

        const featureRow = dailyRows.find((r) => r.feature === feature);
        const currentFeatureRequests = featureRow?.requestCount ?? 0;
        const committedTokens = dailyRows.reduce((sum, r) => sum + (r.tokenCount ?? 0), 0);
        const activeReservedTokens = activeReservations.reduce(
          (sum, r) => sum + (r.reservedTokens ?? 0),
          0
        );
        const effectiveUsedTokens = committedTokens + activeReservedTokens;

        if (currentFeatureRequests >= limitRequests) {
          return {
            allowed: false,
            reason: 'DAILY_REQUEST_LIMIT' as const,
            feature,
            usageDate,
            usedRequests: currentFeatureRequests,
            limitRequests,
            usedTokens: effectiveUsedTokens,
            reservedTokens: 0,
            limitTokens,
          };
        }

        // Prevent reserving if budget is already exhausted OR this reservation exceeds remaining daily limit
        if (effectiveUsedTokens >= limitTokens || effectiveUsedTokens + safeReserve > limitTokens) {
          return {
            allowed: false,
            reason: 'DAILY_TOKEN_LIMIT' as const,
            feature,
            usageDate,
            usedRequests: currentFeatureRequests,
            limitRequests,
            usedTokens: effectiveUsedTokens,
            reservedTokens: 0,
            limitTokens,
          };
        }

        // Atomically upsert daily request counter
        await tx
          .insert(aiUsageDaily)
          .values({
            ownerUid: uid,
            usageDate,
            feature,
            requestCount: 1,
            tokenCount: 0,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [aiUsageDaily.ownerUid, aiUsageDaily.usageDate, aiUsageDaily.feature],
            set: {
              requestCount: sql`${aiUsageDaily.requestCount} + 1`,
              updatedAt: now,
            },
          });

        // Atomically record token budget reservation
        if (safeReserve > 0) {
          await tx.insert(aiTokenReservations).values({
            reservationId,
            ownerUid: uid,
            usageDate,
            feature,
            reservedTokens: safeReserve,
            createdAt: now,
            expiresAt,
          });
        }

        return {
          allowed: true,
          feature,
          usageDate,
          usedRequests: currentFeatureRequests + 1,
          limitRequests,
          usedTokens: effectiveUsedTokens + safeReserve,
          reservedTokens: safeReserve,
          limitTokens,
          reservationId: safeReserve > 0 ? reservationId : undefined,
        };
      });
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
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_quota:${uid}:${usageDate}`);

      return targetDb.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);

        const deleted = await tx
          .delete(aiTokenReservations)
          .where(
            and(
              eq(aiTokenReservations.reservationId, reservationId),
              eq(aiTokenReservations.ownerUid, uid)
            )
          )
          .returning({
            reservedTokens: aiTokenReservations.reservedTokens,
            usageDate: aiTokenReservations.usageDate,
            feature: aiTokenReservations.feature,
          });

        if (deleted.length === 0) {
          // Already reconciled or released — idempotent no-op preventing double accounting
          return { reconciled: false, chargedTokens: 0, releasedTokens: 0 };
        }

        const reserved = Math.max(0, deleted[0].reservedTokens);
        const targetDate = deleted[0].usageDate || usageDate;
        const targetFeature = (deleted[0].feature as AiFeature) || feature;

        const hasValidActual =
          typeof actualTokens === 'number' && Number.isFinite(actualTokens) && actualTokens > 0;

        let chargedTokens: number;
        if (status === 'failed') {
          // On failed request, release unused reservation; charge only explicit partial usage if reported
          chargedTokens = hasValidActual ? Math.round(actualTokens) : 0;
        } else if (hasValidActual) {
          chargedTokens = Math.round(actualTokens);
        } else {
          // Missing or incomplete provider usage metadata: charge conservatively so quota cannot be bypassed
          const fallback =
            typeof conservativeFallbackTokens === 'number' &&
            Number.isFinite(conservativeFallbackTokens) &&
            conservativeFallbackTokens > 0
              ? Math.round(conservativeFallbackTokens)
              : reserved;
          chargedTokens = Math.max(0, fallback);
        }

        if (chargedTokens > 0) {
          await tx
            .insert(aiUsageDaily)
            .values({
              ownerUid: uid,
              usageDate: targetDate,
              feature: targetFeature,
              requestCount: 0,
              tokenCount: chargedTokens,
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [aiUsageDaily.ownerUid, aiUsageDaily.usageDate, aiUsageDaily.feature],
              set: {
                tokenCount: sql`${aiUsageDaily.tokenCount} + ${chargedTokens}`,
                updatedAt: new Date(),
              },
            });
        }

        const releasedTokens = Math.max(0, reserved - chargedTokens);
        return { reconciled: true, chargedTokens, releasedTokens };
      });
    },

    async addTokenUsage(uid, usageDate, feature, tokens) {
      const safeTokens = Math.max(0, Math.round(tokens));
      if (safeTokens <= 0) return;
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_quota:${uid}:${usageDate}`);

      await targetDb.transaction(async (tx) => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);
        await tx
          .insert(aiUsageDaily)
          .values({
            ownerUid: uid,
            usageDate,
            feature,
            requestCount: 0,
            tokenCount: safeTokens,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: [aiUsageDaily.ownerUid, aiUsageDaily.usageDate, aiUsageDaily.feature],
            set: {
              tokenCount: sql`${aiUsageDaily.tokenCount} + ${safeTokens}`,
              updatedAt: new Date(),
            },
          });
      });
    },

    async acquireLiveSession(uid, sessionId, maxConcurrent, ttlMs, nowMs) {
      const now = new Date(nowMs);
      const expiresAt = new Date(nowMs + ttlMs);
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_live_session:${uid}`);

      return targetDb.transaction(async (tx) => {
        // Per-user transaction advisory lock serializes acquisition even when 0 rows currently exist
        await tx.execute(sql`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);

        await tx
          .delete(aiLiveSessions)
          .where(and(eq(aiLiveSessions.ownerUid, uid), lte(aiLiveSessions.expiresAt, now)));

        const active = await tx
          .select({ sessionId: aiLiveSessions.sessionId })
          .from(aiLiveSessions)
          .where(and(eq(aiLiveSessions.ownerUid, uid), gt(aiLiveSessions.expiresAt, now)));

        if (active.length >= maxConcurrent) {
          return {
            allowed: false,
            activeCount: active.length,
            maxConcurrent,
          };
        }

        await tx.insert(aiLiveSessions).values({
          sessionId,
          ownerUid: uid,
          startedAt: now,
          expiresAt,
        });

        return {
          allowed: true,
          activeCount: active.length + 1,
          maxConcurrent,
        };
      });
    },

    async refreshLiveSession(sessionId, ttlMs, nowMs) {
      const expiresAt = new Date(nowMs + ttlMs);
      await targetDb
        .update(aiLiveSessions)
        .set({ expiresAt })
        .where(eq(aiLiveSessions.sessionId, sessionId));
    },

    async releaseLiveSession(sessionId) {
      await targetDb.delete(aiLiveSessions).where(eq(aiLiveSessions.sessionId, sessionId));
    },
  };
}

export const postgresAiQuotaStore: AiQuotaStore = createPostgresAiQuotaStore(db);

/**
 * Atomically checks per-feature daily request limit and shared daily token limit,
 * reserves the estimated token budget before the AI call, and increments request count.
 * Database errors propagate (fail closed) so AI calls never bypass quota on DB outages.
 */
export async function consumeAndReserveAiQuota(
  uid: string,
  feature: AiFeature,
  options?: {
    estimatedTokens?: number;
    promptChars?: number;
    maxOutputTokens?: number;
    reservationTtlMs?: number;
    config?: AiQuotaConfig;
    store?: AiQuotaStore;
    nowMs?: number;
  }
): Promise<AiQuotaCheckResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const config = options?.config ?? loadAiQuotaConfig();
  const store = options?.store ?? postgresAiQuotaStore;
  const usageDate = getUtcDateKey(nowMs);
  const retryAfterSeconds = secondsUntilNextUtcDay(nowMs);
  const estimatedTokens =
    options?.estimatedTokens !== undefined
      ? Math.max(0, Math.round(options.estimatedTokens))
      : estimateAiRequestTokens({
          feature,
          promptChars: options?.promptChars,
          maxOutputTokens: options?.maxOutputTokens,
          config,
        });
  const reservationId = crypto.randomUUID();
  const reservationTtlMs =
    options?.reservationTtlMs ??
    (feature === 'live' ? Math.max(config.liveSessionTtlMs, config.reservationTtlMs) : config.reservationTtlMs);

  const result = await store.consumeAndReserveDailyRequest({
    uid,
    usageDate,
    feature,
    estimatedTokens,
    reservationId,
    reservationTtlMs,
    nowMs,
    config,
  });

  logAiUsageEvent({
    uid,
    feature,
    outcome: result.allowed
      ? 'allowed'
      : result.reason === 'DAILY_TOKEN_LIMIT'
        ? 'denied_token_limit'
        : 'denied_request_limit',
    usedRequests: result.usedRequests,
    limitRequests: result.limitRequests,
    tokens: result.usedTokens,
    reservedTokens: result.reservedTokens,
  });

  return {
    ...result,
    retryAfterSeconds,
  };
}

/**
 * Compatibility wrapper preserving existing call sites while enforcing reservation defaults.
 */
export async function consumeAiRequestQuota(
  uid: string,
  feature: AiFeature,
  options?: {
    estimatedTokens?: number;
    promptChars?: number;
    maxOutputTokens?: number;
    config?: AiQuotaConfig;
    store?: AiQuotaStore;
    nowMs?: number;
  }
): Promise<AiQuotaCheckResult> {
  return consumeAndReserveAiQuota(uid, feature, {
    ...options,
    estimatedTokens: options?.estimatedTokens ?? 0,
  });
}

/**
 * Reconciles a previously reserved token budget against actual provider usage (or releases
 * unused tokens cleanly on request failure). Idempotent per reservationId.
 */
export async function reconcileAiTokenReservation(
  uid: string,
  feature: AiFeature,
  reservationId: string | undefined,
  options: {
    usageDate: string;
    status: 'completed' | 'failed';
    actualTokens?: number | null;
    conservativeFallbackTokens?: number;
    store?: AiQuotaStore;
  }
): Promise<AiTokenReconcileResult> {
  if (!reservationId) {
    return { reconciled: false, chargedTokens: 0, releasedTokens: 0 };
  }
  const store = options.store ?? postgresAiQuotaStore;
  const result = await store.reconcileTokenReservation({
    uid,
    usageDate: options.usageDate,
    feature,
    reservationId,
    status: options.status,
    actualTokens: options.actualTokens,
    conservativeFallbackTokens: options.conservativeFallbackTokens,
  });

  if (result.reconciled) {
    logAiUsageEvent({
      uid,
      feature,
      outcome: options.status === 'failed' ? 'released_on_error' : 'reconciled',
      tokens: result.chargedTokens,
    });
  }

  return result;
}

export async function recordAiTokenUsage(
  uid: string,
  feature: AiFeature,
  totalTokens: number,
  options?: {
    store?: AiQuotaStore;
    nowMs?: number;
    usageDate?: string;
  }
): Promise<void> {
  const safeTokens = Number.isFinite(totalTokens) && totalTokens > 0 ? Math.round(totalTokens) : 0;
  const nowMs = options?.nowMs ?? Date.now();
  const store = options?.store ?? postgresAiQuotaStore;
  const usageDate = options?.usageDate ?? getUtcDateKey(nowMs);

  if (safeTokens > 0) {
    await store.addTokenUsage(uid, usageDate, feature, safeTokens);
  }
  logAiUsageEvent({
    uid,
    feature,
    outcome: 'completed',
    tokens: safeTokens,
  });
}

export async function acquireLiveSessionSlot(
  uid: string,
  sessionId: string,
  options?: {
    config?: AiQuotaConfig;
    store?: AiQuotaStore;
    nowMs?: number;
  }
): Promise<LiveSessionSlotResult> {
  const nowMs = options?.nowMs ?? Date.now();
  const config = options?.config ?? loadAiQuotaConfig();
  const store = options?.store ?? postgresAiQuotaStore;

  const result = await store.acquireLiveSession(
    uid,
    sessionId,
    config.maxConcurrentLiveSessions,
    config.liveSessionTtlMs,
    nowMs
  );
  if (!result.allowed) {
    logAiUsageEvent({
      uid,
      feature: 'live',
      outcome: 'denied_concurrency',
    });
  }
  return result;
}

export async function refreshLiveSessionSlot(
  sessionId: string,
  options?: {
    config?: AiQuotaConfig;
    store?: AiQuotaStore;
    nowMs?: number;
  }
): Promise<void> {
  const nowMs = options?.nowMs ?? Date.now();
  const config = options?.config ?? loadAiQuotaConfig();
  const store = options?.store ?? postgresAiQuotaStore;
  await store.refreshLiveSession(sessionId, config.liveSessionTtlMs, nowMs);
}

export async function releaseLiveSessionSlot(
  sessionId: string,
  options?: { store?: AiQuotaStore }
): Promise<void> {
  const store = options?.store ?? postgresAiQuotaStore;
  await store.releaseLiveSession(sessionId);
}
