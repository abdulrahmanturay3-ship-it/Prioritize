import crypto from 'crypto';

export interface WebPushLike {
  generateVAPIDKeys(): { publicKey: string; privateKey: string };
  setVapidDetails(subject: string, publicKey: string, privateKey: string): void;
  sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string
  ): Promise<unknown>;
}

export interface VapidRuntimeConfig {
  configured: boolean;
  publicKey: string | null;
  subject: string;
  isEphemeralDevKey: boolean;
}

export class VapidConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VapidConfigurationError';
  }
}

export class SchedulerConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SchedulerConfigurationError';
  }
}

/**
 * Validates and initializes Web Push VAPID keys.
 * - Production (`NODE_ENV === 'production'`):
 *   - NEVER generates ephemeral replacement keys.
 *   - Throws `VapidConfigurationError` if only one key is set or if keys/subject are invalid.
 *   - When both keys are omitted, disables Web Push safely (`configured: false`, `publicKey: null`)
 *     so core Cloud Run deployment succeeds while push endpoints fail closed with 503.
 * - Development (`NODE_ENV !== 'production'`): uses configured pair if valid; falls back to
 *   temporary in-memory keys when omitted or malformed locally.
 * Never logs or includes key material in error messages.
 */
function normalizeVapidSubject(raw: string | undefined): string {
  const trimmed = raw?.trim() || '';
  if (!trimmed) return 'mailto:useprioritize@gmail.com';
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmed)) {
    return `mailto:${trimmed}`;
  }
  return trimmed;
}

export function initializeVapidConfig(
  env: NodeJS.ProcessEnv,
  webpushLib: WebPushLike
): VapidRuntimeConfig {
  const isProduction = env.NODE_ENV === 'production';
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() || '';
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() || '';
  const subject = normalizeVapidSubject(env.VAPID_SUBJECT);

  const hasPublic = Boolean(publicKey);
  const hasPrivate = Boolean(privateKey);

  if (isProduction) {
    if (hasPublic !== hasPrivate) {
      throw new VapidConfigurationError(
        'Incomplete Web Push VAPID configuration: both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be configured together.'
      );
    }
    if (!hasPublic && !hasPrivate) {
      console.warn(
        JSON.stringify({
          severity: 'WARNING',
          event: 'vapid_disabled_in_production',
          message:
            'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not set; Web Push endpoints will return 503 safely until configured.',
        })
      );
      return {
        configured: false,
        publicKey: null,
        subject,
        isEphemeralDevKey: false,
      };
    }
    try {
      webpushLib.setVapidDetails(subject, publicKey, privateKey);
    } catch {
      throw new VapidConfigurationError(
        'Invalid production Web Push VAPID configuration: verify VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT.'
      );
    }
    return {
      configured: true,
      publicKey,
      subject,
      isEphemeralDevKey: false,
    };
  }

  if (hasPublic && hasPrivate) {
    try {
      webpushLib.setVapidDetails(subject, publicKey, privateKey);
      return {
        configured: true,
        publicKey,
        subject,
        isEphemeralDevKey: false,
      };
    } catch {
      // Development fallback below: placeholder or malformed dev env values must not crash local dev server
    }
  }

  // Development-only fallback when keys are omitted, incomplete, or malformed in local dev env
  const fallbackSubject =
    subject.startsWith('mailto:') || subject.startsWith('https://')
      ? subject
      : 'mailto:useprioritize@gmail.com';
  const generated = webpushLib.generateVAPIDKeys();
  webpushLib.setVapidDetails(fallbackSubject, generated.publicKey, generated.privateKey);
  console.warn(
    JSON.stringify({
      level: 'warn',
      event: 'vapid_ephemeral_dev_keys_generated',
      reason: hasPublic || hasPrivate ? 'invalid_or_incomplete_dev_keys' : 'missing_dev_keys',
      message:
        'Using temporary in-memory VAPID keys in development. Set persistent VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY before deploying.',
    })
  );
  return {
    configured: true,
    publicKey: generated.publicKey,
    subject: fallbackSubject,
    isEphemeralDevKey: true,
  };
}

/**
 * Production-resilient wrapper around initializeVapidConfig for server boot.
 * Never generates ephemeral keys in production; if optional VAPID_* env vars are
 * partial or malformed in a deployment environment, logs a structured warning
 * (without leaking secret values) and disables Web Push safely so push routes
 * return 503 while the core Cloud Run web app starts and serves traffic.
 */
export function initializeVapidConfigSafe(
  env: NodeJS.ProcessEnv,
  webpushLib: WebPushLike
): VapidRuntimeConfig {
  try {
    return initializeVapidConfig(env, webpushLib);
  } catch (err) {
    if (err instanceof VapidConfigurationError) {
      console.warn(
        JSON.stringify({
          severity: 'WARNING',
          event: 'vapid_invalid_disabled_in_production',
          message: `${err.message} Disabling Web Push safely (push routes will return 503) so the core application can start.`,
        })
      );
      return {
        configured: false,
        publicKey: null,
        subject: 'mailto:useprioritize@gmail.com',
        isEphemeralDevKey: false,
      };
    }
    throw err;
  }
}

/**
 * In-process alarm scheduler policy:
 * - NEVER enabled in production (production MUST use an external scheduler such as Cloud Scheduler).
 * - In development, explicitly opt-in via `ENABLE_DEV_IN_PROCESS_SCHEDULER=true`.
 */
export function shouldRunInProcessScheduler(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV === 'production') {
    return false;
  }
  return env.ENABLE_DEV_IN_PROCESS_SCHEDULER?.trim().toLowerCase() === 'true';
}

export interface SchedulerAuthConfig {
  cronSecretConfigured: boolean;
  oidcConfigured: boolean;
}

/**
 * Validates production alarm scheduling authentication configuration.
 * - Rejects weak CRON_SECRET (<16 chars) or partial OIDC config in production.
 * - When neither CRON_SECRET nor OIDC is configured, returns both false so the web app
 *   can still start on Cloud Run while POST /api/internal/dispatch-alarms fails closed (503).
 */
export function validateProductionSchedulerConfig(
  env: NodeJS.ProcessEnv = process.env
): SchedulerAuthConfig {
  const cronSecret = env.CRON_SECRET?.trim() || '';
  const oidcAudience = env.SCHEDULER_OIDC_AUDIENCE?.trim() || '';
  const oidcEmail = env.SCHEDULER_SERVICE_ACCOUNT_EMAIL?.trim() || '';

  const cronSecretConfigured = cronSecret.length >= 16;
  const oidcConfigured = Boolean(oidcAudience && oidcEmail);

  if (env.NODE_ENV === 'production') {
    if (cronSecret && !cronSecretConfigured) {
      throw new SchedulerConfigurationError(
        'Production CRON_SECRET is too short; provide a high-entropy secret of at least 16 characters.'
      );
    }
    if (Boolean(oidcAudience) !== Boolean(oidcEmail)) {
      throw new SchedulerConfigurationError(
        'Incomplete production OIDC scheduler configuration: set both SCHEDULER_OIDC_AUDIENCE and SCHEDULER_SERVICE_ACCOUNT_EMAIL.'
      );
    }
  }

  return { cronSecretConfigured, oidcConfigured };
}

export interface SchedulerAuthVerificationResult {
  ok: boolean;
  status: number;
  method?: 'cron_secret' | 'oidc';
  error?: string;
}

export type OidcTokenVerifier = (
  token: string,
  expectedAudience: string
) => Promise<{ email?: string; email_verified?: boolean }>;

/**
 * Verifies an incoming internal alarm dispatch request from Cloud Scheduler.
 * Supports:
 * 1. Google Cloud Scheduler OIDC Bearer tokens (when SCHEDULER_OIDC_AUDIENCE + SCHEDULER_SERVICE_ACCOUNT_EMAIL are set).
 * 2. Timing-safe X-Cron-Secret header comparison (when CRON_SECRET is set).
 * Fails closed with 503 when neither auth mechanism is configured, or 401 when credentials are missing/invalid.
 */
export interface HeaderReader {
  header(name: string): string | string[] | undefined;
}

function readHeaderString(req: HeaderReader, name: string): string {
  const raw = req.header(name);
  if (Array.isArray(raw)) return raw[0]?.trim() || '';
  return raw?.trim() || '';
}

let cachedOAuthClient: {
  verifyIdToken: (opts: { idToken: string; audience: string }) => Promise<{
    getPayload: () => { email?: string; email_verified?: boolean } | undefined;
  }>;
} | null = null;

async function defaultVerifyGoogleOidcToken(
  token: string,
  expectedAudience: string
): Promise<{ email?: string; email_verified?: boolean }> {
  if (!cachedOAuthClient) {
    const { OAuth2Client } = await import('google-auth-library');
    cachedOAuthClient = new OAuth2Client();
  }
  const ticket = await cachedOAuthClient.verifyIdToken({
    idToken: token,
    audience: expectedAudience,
  });
  const payload = ticket.getPayload();
  return {
    email: payload?.email,
    email_verified: payload?.email_verified,
  };
}

export async function verifySchedulerRequest(
  req: HeaderReader,
  env: NodeJS.ProcessEnv = process.env,
  deps?: { verifyOidcToken?: OidcTokenVerifier }
): Promise<SchedulerAuthVerificationResult> {
  const expectedSecret = env.CRON_SECRET?.trim() || '';
  const oidcAudience = env.SCHEDULER_OIDC_AUDIENCE?.trim() || '';
  const oidcEmail = env.SCHEDULER_SERVICE_ACCOUNT_EMAIL?.trim().toLowerCase() || '';

  const hasSecret = expectedSecret.length > 0;
  const hasOidc = Boolean(oidcAudience && oidcEmail);

  if (!hasSecret && !hasOidc) {
    return {
      ok: false,
      status: 503,
      error: 'Alarm dispatch authentication is not configured on this server.',
    };
  }

  // Option A: Cloud Scheduler OIDC Bearer token
  const authHeader = readHeaderString(req, 'authorization');
  if (hasOidc && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    const verifier = deps?.verifyOidcToken ?? defaultVerifyGoogleOidcToken;
    if (token) {
      try {
        const claims = await verifier(token, oidcAudience);
        const tokenEmail = claims.email?.trim().toLowerCase();
        if (tokenEmail === oidcEmail && claims.email_verified !== false) {
          return { ok: true, status: 200, method: 'oidc' };
        }
      } catch {
        // Fall through to unauthorized
      }
    }
    return { ok: false, status: 401, error: 'Unauthorized dispatch trigger' };
  }

  // Option B: Timing-safe shared CRON_SECRET header
  if (hasSecret) {
    const provided = readHeaderString(req, 'x-cron-secret');
    if (!provided) {
      return { ok: false, status: 401, error: 'Unauthorized dispatch trigger' };
    }
    const a = Buffer.from(expectedSecret, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { ok: true, status: 200, method: 'cron_secret' };
    }
  }

  return { ok: false, status: 401, error: 'Unauthorized dispatch trigger' };
}

export interface AutopilotPushTarget {
  user: {
    uid: string;
    ianaTimezone: string;
  };
  subscriptions: Array<{
    id: string;
    endpoint: string;
    p256dh: string;
    auth: string;
  }>;
  routines: Array<{
    id: string;
    title: string;
    startMinutes: number;
    durationMinutes: number;
    daysOfWeek: number[];
  }>;
}

export interface DispatchAutopilotMetrics {
  evaluatedTargets: number;
  claimedSlots: number;
  sentCount: number;
  failedCount: number;
  prunedSubscriptions: number;
}

export interface AutopilotDispatcherDeps {
  getAllTargets: () => Promise<AutopilotPushTarget[]>;
  claimSlot: (ownerUid: string, slotKey: string, localDate: string) => Promise<boolean>;
  sendPush: (
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string
  ) => Promise<unknown>;
  deleteExpiredSubscription: (subscriptionId: string) => Promise<void>;
  nowProvider?: () => Date;
}

function getPushHttpStatusCode(err: unknown): number | undefined {
  if (err && typeof err === 'object' && 'statusCode' in err) {
    const statusCode = (err as { statusCode?: unknown }).statusCode;
    if (typeof statusCode === 'number') return statusCode;
  }
  return undefined;
}

/**
 * Exact-once, concurrency-safe autopilot alarm push dispatcher.
 * - Uses PostgreSQL primary-key conflict claiming (`claimSlot`) so concurrent Cloud Scheduler
 *   invocations never send duplicate notifications.
 * - Automatically prunes expired/gone (HTTP 404 / 410) push subscriptions.
 * - Logs structured privacy-safe counters without exposing user titles, notes, emails, or endpoints.
 */
export function createAutopilotDispatcher(deps: AutopilotDispatcherDeps) {
  return async (): Promise<DispatchAutopilotMetrics> => {
    const metrics: DispatchAutopilotMetrics = {
      evaluatedTargets: 0,
      claimedSlots: 0,
      sentCount: 0,
      failedCount: 0,
      prunedSubscriptions: 0,
    };

    try {
      const targets = await deps.getAllTargets();
      metrics.evaluatedTargets = targets.length;
      if (targets.length === 0) return metrics;

      const now = deps.nowProvider ? deps.nowProvider() : new Date();
      for (const target of targets) {
        const tz = target.user.ianaTimezone || 'UTC';
        let localMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
        let localDow = now.getUTCDay();
        let dateStamp = now.toISOString().slice(0, 10);

        try {
          const parts = new Intl.DateTimeFormat('en-US', {
            timeZone: tz,
            hour12: false,
            weekday: 'short',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }).formatToParts(now);
          const getPart = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
          const h = Number(getPart('hour')) % 24;
          const m = Number(getPart('minute'));
          if (Number.isFinite(h) && Number.isFinite(m)) {
            localMinutes = h * 60 + m;
          }
          const wdMap: Record<string, number> = {
            Sun: 0,
            Mon: 1,
            Tue: 2,
            Wed: 3,
            Thu: 4,
            Fri: 5,
            Sat: 6,
          };
          const wd = wdMap[getPart('weekday')];
          if (wd !== undefined) localDow = wd;
          dateStamp = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
        } catch {
          // Keep UTC fallback if timezone string is invalid
        }

        for (const r of target.routines) {
          if (!r.daysOfWeek.includes(localDow)) continue;
          if (r.startMinutes !== localMinutes) continue;

          const claimed = await deps.claimSlot(target.user.uid, `routine:${r.id}`, dateStamp);
          if (!claimed) continue;
          metrics.claimedSlots += 1;

          for (const sub of target.subscriptions) {
            try {
              await deps.sendPush(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                JSON.stringify({
                  title: `Time to start: ${r.title}`,
                  body: `Your ${r.durationMinutes}m timetable slot is live now. Tap to begin.`,
                })
              );
              metrics.sentCount += 1;
            } catch (pushErr) {
              metrics.failedCount += 1;
              const statusCode = getPushHttpStatusCode(pushErr);
              if (statusCode === 404 || statusCode === 410) {
                try {
                  await deps.deleteExpiredSubscription(sub.id);
                  metrics.prunedSubscriptions += 1;
                } catch {
                  // Ignore pruning failure; next dispatch will retry
                }
              }
              console.warn(
                JSON.stringify({
                  level: 'warn',
                  event: 'push_dispatch_delivery_failed',
                  statusCode: statusCode ?? 'unknown',
                  pruned: statusCode === 404 || statusCode === 410,
                })
              );
            }
          }
        }
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'push_dispatch_cycle_failed',
          code: (err as { code?: string })?.code ?? 'unknown',
          message: err instanceof Error ? err.message : 'Unknown error',
        })
      );
    }

    if (metrics.claimedSlots > 0 || metrics.failedCount > 0) {
      console.log(
        JSON.stringify({
          event: 'push_dispatch_summary',
          ...metrics,
        })
      );
    }

    return metrics;
  };
}
