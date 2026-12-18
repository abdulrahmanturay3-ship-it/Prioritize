import { resolveDatabaseConnectionConfig, type ResolvedDatabaseConfig } from '../db/index.ts';
import { loadAiQuotaConfig, type AiQuotaConfig } from './aiQuota.ts';
import { buildAllowedOrigins } from './security.ts';
import {
  validateProductionSchedulerConfig,
  type SchedulerAuthConfig,
} from './pushScheduler.ts';

export class EnvironmentConfigurationError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid runtime environment configuration: ${issues.join(' | ')}`);
    this.name = 'EnvironmentConfigurationError';
    this.issues = issues;
  }
}

export interface RuntimeConfigSummary {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  appUrl: string | null;
  enforceHttps: boolean;
  canonicalHostRedirect: boolean;
  allowedOriginsCount: number;
  database: {
    database: string;
    hostType: 'unix_socket' | 'tcp';
    tlsEnabled: boolean;
    poolMax: number;
    idleTimeoutMillis: number;
    connectionTimeoutMillis: number;
  };
  integrations: {
    geminiConfigured: boolean;
    stripeConfigured: boolean;
    stripeWebhooksConfigured: boolean;
    scheduler: SchedulerAuthConfig;
    firebaseProjectId: string | null;
  };
  aiQuota: AiQuotaConfig;
  warnings: string[];
}

export interface ValidatedRuntimeConfig {
  isProduction: boolean;
  port: number;
  appUrl: string | null;
  enforceHttps: boolean;
  canonicalHostRedirect: boolean;
  securityContact: string | null;
  allowedOrigins: Set<string>;
  dbConfig: ResolvedDatabaseConfig | null;
  aiQuota: AiQuotaConfig;
  summary: RuntimeConfigSummary;
}

/**
 * Validates required and optional server environment variables at startup.
 * - Fails safely (throws EnvironmentConfigurationError) when critical production config is invalid.
 * - Distinguishes required core settings (DB, PORT, production APP_URL, production VAPID/scheduler)
 *   from optional third-party integrations (Gemini AI, Stripe billing).
 * - Never includes secret values in error messages or the returned summary.
 */
export function validateRuntimeEnvironment(
  env: NodeJS.ProcessEnv = process.env,
  options?: { fallbackFirebaseProjectId?: string }
): ValidatedRuntimeConfig {
  const issues: string[] = [];
  const warnings: string[] = [];

  const nodeEnv = (env.NODE_ENV || 'development').trim();
  const isProduction = nodeEnv === 'production';

  // 1. Port validation (production honors dynamic Cloud Run PORT; development defaults to 3000
  //    to avoid colliding with an outer container reverse proxy that may expose PORT=8080)
  const rawPort = env.PORT?.trim();
  let parsedPort = 3000;
  if (rawPort) {
    const parsed = Number.parseInt(rawPort, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      issues.push('PORT must be an integer between 1 and 65535.');
    } else {
      parsedPort = parsed;
    }
  }
  const rawDevPort = env.DEV_PORT?.trim();
  let devPort = 3000;
  if (!isProduction && rawDevPort) {
    const parsedDev = Number.parseInt(rawDevPort, 10);
    if (!Number.isInteger(parsedDev) || parsedDev < 1 || parsedDev > 65535) {
      issues.push('DEV_PORT must be an integer between 1 and 65535.');
    } else {
      devPort = parsedDev;
    }
  }
  const port = isProduction ? parsedPort : devPort;

  // 2. APP_URL validation (required HTTPS origin in production)
  const rawAppUrl = env.APP_URL?.trim() || '';
  let normalizedAppUrl: string | null = null;
  if (rawAppUrl) {
    try {
      const parsed = new URL(rawAppUrl);
      if (isProduction && parsed.protocol !== 'https:') {
        issues.push('APP_URL must use https:// in production.');
      } else if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        issues.push('APP_URL must use http:// or https://.');
      } else {
        normalizedAppUrl = parsed.origin;
      }
    } catch {
      issues.push('APP_URL must be a valid absolute URL.');
    }
  } else if (isProduction) {
    warnings.push(
      'APP_URL is not set in production; same-host origin matching remains active while cross-origin allowlisting requires APP_URL or CORS_ALLOWED_ORIGINS.'
    );
  }

  // 3. CORS_ALLOWED_ORIGINS validation
  const rawCors = env.CORS_ALLOWED_ORIGINS?.trim() || '';
  if (rawCors) {
    for (const entry of rawCors.split(',')) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      if (trimmed === '*') {
        issues.push('CORS_ALLOWED_ORIGINS must not contain wildcard "*".');
        continue;
      }
      try {
        const parsed = new URL(trimmed);
        if (
          parsed.protocol !== 'https:' &&
          parsed.protocol !== 'http:' &&
          parsed.protocol !== 'capacitor:'
        ) {
          issues.push(`Unsupported origin protocol in CORS_ALLOWED_ORIGINS.`);
        }
      } catch {
        issues.push('CORS_ALLOWED_ORIGINS contains an invalid URL entry.');
      }
    }
  }

  // 4. PostgreSQL runtime configuration (strictly using SQL_USER/SQL_PASSWORD, never SQL_ADMIN_*)
  //    Production fails fast when DB credentials are missing; development allows startup with a
  //    warning so pre-warming and frontend preview still boot before DB env vars are attached.
  let dbConfig: ResolvedDatabaseConfig | null = null;
  try {
    dbConfig = resolveDatabaseConnectionConfig(env, { role: 'runtime' });
    if (
      isProduction &&
      env.SQL_ADMIN_USER?.trim() &&
      env.SQL_USER?.trim() &&
      env.SQL_ADMIN_USER.trim() === env.SQL_USER.trim()
    ) {
      warnings.push(
        'SQL_USER matches SQL_ADMIN_USER in production; use a separate least-privilege runtime role.'
      );
    }
  } catch (err) {
    const dbMessage =
      err instanceof Error ? err.message : 'Invalid PostgreSQL runtime configuration.';
    if (isProduction) {
      issues.push(dbMessage);
    } else {
      warnings.push(
        `${dbMessage} Database-backed API routes and /readyz will return 503 until SQL_* variables are set.`
      );
    }
  }

  // 5. Production scheduler authentication
  let scheduler: SchedulerAuthConfig = { cronSecretConfigured: false, oidcConfigured: false };
  try {
    scheduler = validateProductionSchedulerConfig(env);
    if (isProduction && !scheduler.cronSecretConfigured && !scheduler.oidcConfigured) {
      warnings.push(
        'CRON_SECRET / Cloud Scheduler OIDC auth is not configured; POST /api/internal/dispatch-alarms will return 503 safely.'
      );
    }
  } catch (err) {
    issues.push(err instanceof Error ? err.message : 'Invalid scheduler configuration.');
  }

  // 6. Optional integrations (never crash core app when omitted; warn on partial config)
  const geminiConfigured = Boolean(env.GEMINI_API_KEY?.trim());
  const stripeConfigured = Boolean(env.STRIPE_SECRET_KEY?.trim());
  const stripeWebhooksConfigured = Boolean(
    stripeConfigured && env.STRIPE_WEBHOOK_SECRET?.trim()
  );

  if (!geminiConfigured) {
    warnings.push('GEMINI_API_KEY is not set; AI endpoints will return 503 safely.');
  }
  if (stripeConfigured && !stripeWebhooksConfigured) {
    warnings.push(
      'STRIPE_SECRET_KEY is set without STRIPE_WEBHOOK_SECRET; Stripe webhook events will return 503.'
    );
  }
  if (!stripeConfigured) {
    warnings.push('STRIPE_SECRET_KEY is not set; paid checkout routes will return 503 safely.');
  }

  const firebaseProjectId =
    env.FIREBASE_PROJECT_ID?.trim() || options?.fallbackFirebaseProjectId || null;
  if (!firebaseProjectId) {
    issues.push('Firebase project ID is missing (set FIREBASE_PROJECT_ID or firebase-applet-config.json).');
  }

  if (issues.length > 0 || (isProduction && !dbConfig)) {
    throw new EnvironmentConfigurationError(issues);
  }

  const enforceHttps =
    isProduction && (env.ENFORCE_HTTPS?.trim().toLowerCase() ?? 'true') !== 'false';
  const canonicalHostRedirect =
    isProduction && env.CANONICAL_HOST_REDIRECT?.trim().toLowerCase() === 'true';

  if (canonicalHostRedirect && !normalizedAppUrl) {
    warnings.push(
      'CANONICAL_HOST_REDIRECT=true has no effect until APP_URL is configured with your canonical https:// domain.'
    );
  }

  const securityContact =
    env.SECURITY_CONTACT_EMAIL?.trim() || env.VAPID_SUBJECT?.trim() || null;

  const allowedOrigins = buildAllowedOrigins(env);
  const aiQuota = loadAiQuotaConfig(env);

  const summary: RuntimeConfigSummary = {
    nodeEnv,
    isProduction,
    port,
    appUrl: normalizedAppUrl,
    enforceHttps,
    canonicalHostRedirect,
    allowedOriginsCount: allowedOrigins.size,
    database: dbConfig
      ? {
          database: dbConfig.database,
          hostType: dbConfig.isUnixSocket ? 'unix_socket' : 'tcp',
          tlsEnabled: Boolean(dbConfig.ssl),
          poolMax: dbConfig.max,
          idleTimeoutMillis: dbConfig.idleTimeoutMillis,
          connectionTimeoutMillis: dbConfig.connectionTimeoutMillis,
        }
      : {
          database: env.SQL_DB_NAME?.trim() || 'unconfigured',
          hostType: 'tcp',
          tlsEnabled: false,
          poolMax: 5,
          idleTimeoutMillis: 15_000,
          connectionTimeoutMillis: 10_000,
        },
    integrations: {
      geminiConfigured,
      stripeConfigured,
      stripeWebhooksConfigured,
      scheduler,
      firebaseProjectId,
    },
    aiQuota,
    warnings,
  };

  return {
    isProduction,
    port,
    appUrl: normalizedAppUrl,
    enforceHttps,
    canonicalHostRedirect,
    securityContact,
    allowedOrigins,
    dbConfig,
    aiQuota,
    summary,
  };
}
