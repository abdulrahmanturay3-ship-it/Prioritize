import cors from 'cors';
import helmet from 'helmet';
import type express from 'express';
import type { IncomingMessage } from 'http';
import type { AuthRequest } from '../middleware/auth.ts';

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'capacitor:'
    ) {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}

export function buildAllowedOrigins(env: NodeJS.ProcessEnv = process.env): Set<string> {
  const allowed = new Set<string>();

  const appUrl = env.APP_URL ? normalizeOrigin(env.APP_URL) : null;
  if (appUrl) {
    allowed.add(appUrl);
  }

  if (env.CORS_ALLOWED_ORIGINS) {
    for (const part of env.CORS_ALLOWED_ORIGINS.split(',')) {
      const normalized = normalizeOrigin(part);
      if (normalized) {
        allowed.add(normalized);
      }
    }
  }

  // Allow local development origins only outside production
  if (env.NODE_ENV !== 'production') {
    const port = Number(env.PORT) || 3000;
    allowed.add(`http://localhost:${port}`);
    allowed.add(`http://127.0.0.1:${port}`);
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
  }

  return allowed;
}

export function isSameHostOrigin(origin: string, hostHeader?: string | string[]): boolean {
  if (!hostHeader || Array.isArray(hostHeader)) return false;
  const trimmedHost = hostHeader.split(',')[0]?.trim().toLowerCase();
  if (!trimmedHost) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === trimmedHost;
  } catch {
    return false;
  }
}

export function isOriginAllowed(
  origin: string | undefined,
  allowedOrigins: Set<string>,
  hostHeader?: string | string[]
): boolean {
  if (!origin) return true; // Non-browser / same-origin requests without Origin header
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (allowedOrigins.has(normalized)) return true;
  // Permit exact same-host origin (e.g. Cloud Run reverse-proxied requests to its own custom domain)
  return isSameHostOrigin(normalized, hostHeader);
}

export function isAllowedWebSocketOrigin(
  req: IncomingMessage,
  allowedOrigins: Set<string>
): boolean {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  const hostHeader =
    (typeof req.headers['x-forwarded-host'] === 'string'
      ? req.headers['x-forwarded-host']
      : undefined) || req.headers.host;

  // In production browsers always send Origin on WebSocket upgrades; reject missing origin only if explicitly invalid,
  // but validate every provided Origin strictly against allowlist or exact Host match.
  if (!origin) {
    return process.env.NODE_ENV !== 'production';
  }
  return isOriginAllowed(origin, allowedOrigins, hostHeader);
}

/**
 * Explicit CORS allowlisting middleware (never wildcard '*' on authenticated endpoints).
 */
export function createCorsMiddleware(allowedOrigins: Set<string>): express.RequestHandler {
  return (req, res, next) => {
    const origin = req.header('origin');
    const hostHeader = req.header('x-forwarded-host') || req.header('host');
    const permitted = isOriginAllowed(origin, allowedOrigins, hostHeader);

    if (origin && !permitted) {
      if (req.method === 'OPTIONS') {
        return res.status(403).json({ error: 'Origin not allowed.' });
      }
      return res.status(403).json({ error: 'Origin not allowed.' });
    }

    return cors({
      origin: origin && permitted ? origin : false,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Idempotency-Key', 'X-Cron-Secret'],
      exposedHeaders: ['X-Correlation-Id', 'Retry-After', 'RateLimit-Limit', 'RateLimit-Remaining'],
      maxAge: 600,
    })(req, res, next);
  };
}

/**
 * Helmet security headers tailored for Prioritize (Firebase Auth popups, Google Fonts, Stripe, WSS).
 */
export function createHelmetMiddleware(isProduction: boolean): express.RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'", // Required for Vite/PWA registerSW and Google auth helper scripts
          'https://apis.google.com',
          'https://js.stripe.com',
          'https://www.gstatic.com',
          'https://www.google.com',
          'https://*.firebaseapp.com',
        ],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.googleusercontent.com'],
        connectSrc: [
          "'self'",
          'wss:',
          ...(isProduction ? [] : ['ws:']),
          'https://identitytoolkit.googleapis.com',
          'https://securetoken.googleapis.com',
          'https://*.googleapis.com',
          'https://*.firebaseio.com',
          'https://*.firebaseapp.com',
          'https://api.stripe.com',
          'https://fonts.googleapis.com',
          'https://fonts.gstatic.com',
        ],
        frameSrc: [
          "'self'",
          'https://*.firebaseapp.com',
          'https://accounts.google.com',
          'https://www.google.com',
          'https://checkout.stripe.com',
          'https://billing.stripe.com',
        ],
        workerSrc: ["'self'", 'blob:'],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors:
          isProduction && process.env.APP_URL && !process.env.APP_URL.includes('.run.app')
            ? ["'none'"]
            : [
                "'self'",
                'https://aistudio.google.com',
                'https://*.aistudio.google.com',
                'https://*.googleusercontent.com',
                'https://*.usercontent.goog',
              ],
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
    strictTransportSecurity: isProduction
      ? {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: false,
        }
      : false,
    // Keep same-origin-allow-popups so Firebase Google Sign-In popup continues to work
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    xFrameOptions:
      isProduction && process.env.APP_URL && !process.env.APP_URL.includes('.run.app')
        ? { action: 'deny' }
        : false,
  });
}

export function createPermissionsPolicyMiddleware(): express.RequestHandler {
  return (_req, res, next) => {
    res.setHeader(
      'Permissions-Policy',
      'camera=(), geolocation=(), payment=(self), usb=(), interest-cohort=(), microphone=(self)'
    );
    next();
  };
}

export interface RateLimiterOptions {
  cleanupIntervalMs?: number;
  maxBuckets?: number;
}

export function resolveClientIp(req: express.Request): string {
  // With `app.set('trust proxy', 1)`, Express populates req.ip from X-Forwarded-For safely.
  if (req.ip && req.ip.trim()) {
    return req.ip.trim();
  }
  const forwarded = req.header('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || 'unknown';
}

export interface RateLimiterInstance {
  limit: (maxRequests: number, windowMs: number, scope?: string) => express.RequestHandler;
  pruneExpired: (nowMs?: number) => number;
  size: () => number;
  stop: () => void;
}

/**
 * Hardened sliding-window rate limiter:
 * - Keys authenticated users by verified Firebase UID.
 * - Keys unauthenticated callers by proxy-aware client IP.
 * - Periodically prunes expired buckets and enforces a max bucket cap to prevent memory leaks.
 */
export function createRateLimiter(options: RateLimiterOptions = {}): RateLimiterInstance {
  const cleanupIntervalMs = options.cleanupIntervalMs ?? 60_000;
  const maxBuckets = options.maxBuckets ?? 25_000;

  const buckets = new Map<string, { hits: number[]; windowMs: number; lastSeen: number }>();

  const pruneExpired = (nowMs: number = Date.now()): number => {
    let removed = 0;
    for (const [key, entry] of buckets.entries()) {
      const fresh = entry.hits.filter((ts) => nowMs - ts < entry.windowMs);
      if (fresh.length === 0) {
        buckets.delete(key);
        removed += 1;
      } else {
        entry.hits = fresh;
      }
    }
    return removed;
  };

  const timer = setInterval(() => {
    pruneExpired();
  }, cleanupIntervalMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  const limit = (maxRequests: number, windowMs: number, scope?: string): express.RequestHandler => {
    return (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
      const now = Date.now();
      const identity = req.user?.uid ? `uid:${req.user.uid}` : `ip:${resolveClientIp(req)}`;
      const bucketKey = `${identity}:${scope ?? req.path}`;

      const existing = buckets.get(bucketKey);
      const freshHits = (existing?.hits ?? []).filter((ts) => now - ts < windowMs);

      if (freshHits.length >= maxRequests) {
        const oldestHit = freshHits[0] ?? now;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldestHit + windowMs - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSeconds));
        res.setHeader('RateLimit-Limit', String(maxRequests));
        res.setHeader('RateLimit-Remaining', '0');
        return res.status(429).json({
          error: 'Too many requests. Please pause briefly and try again.',
          code: 'RATE_LIMITED',
          retryAfterSeconds,
        });
      }

      if (!existing && buckets.size >= maxBuckets) {
        pruneExpired(now);
        if (buckets.size >= maxBuckets) {
          // Evict oldest seen bucket to keep memory strictly bounded
          const oldestKey = buckets.keys().next().value;
          if (oldestKey) buckets.delete(oldestKey);
        }
      }

      freshHits.push(now);
      buckets.set(bucketKey, { hits: freshHits, windowMs, lastSeen: now });
      res.setHeader('RateLimit-Limit', String(maxRequests));
      res.setHeader('RateLimit-Remaining', String(Math.max(0, maxRequests - freshHits.length)));
      return next();
    };
  };

  return {
    limit,
    pruneExpired,
    size: () => buckets.size,
    stop: () => clearInterval(timer),
  };
}

/**
 * Logs full error internally (with correlation ID) and returns a sanitized 500 JSON payload.
 */
export function sendSafeServerError(
  res: express.Response,
  context: string,
  error: unknown,
  fallbackMessage: string
) {
  const correlationId = String(res.getHeader('X-Correlation-Id') || '');
  console.error(
    JSON.stringify({
      level: 'error',
      context,
      cid: correlationId || undefined,
      message: error instanceof Error ? error.message : 'Unknown error',
      code: (error as { code?: string })?.code,
    })
  );
  return res.status(500).json({
    error: fallbackMessage,
    ...(correlationId ? { correlationId } : {}),
  });
}
