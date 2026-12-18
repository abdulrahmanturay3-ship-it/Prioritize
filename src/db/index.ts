import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';

export type DatabaseCredentialRole = 'runtime' | 'migration';

export interface ResolvedDatabaseConfig {
  host: string;
  port?: number;
  user: string;
  password: string;
  database: string;
  isUnixSocket: boolean;
  isLocalhost: boolean;
  ssl: PoolConfig['ssl'];
  max: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
}

function parseOptionalPositiveInt(raw: string | undefined, fallback: number, min = 1, max = 100000): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}

function isLocalHostname(host: string): boolean {
  const lower = host.trim().toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
}

/**
 * Resolves PostgreSQL connection settings while strictly preserving separation between
 * runtime credentials (SQL_USER/SQL_PASSWORD) and migration credentials (SQL_ADMIN_USER/SQL_ADMIN_PASSWORD).
 *
 * Transport encryption policy:
 * - Unix socket paths (e.g. Cloud SQL Auth Proxy `/cloudsql/PROJECT:REGION:INSTANCE`):
 *   encrypted by the Cloud SQL socket transport (`ssl: undefined`).
 * - Localhost TCP in non-production: `ssl: false` unless SQL_SSL_MODE enables TLS.
 * - Remote TCP (or production TCP): TLS required by default (`rejectUnauthorized` defaults to true,
 *   overridable via `SQL_SSL_REJECT_UNAUTHORIZED=false` only when explicitly configured).
 */
export function resolveDatabaseConnectionConfig(
  env: NodeJS.ProcessEnv = process.env,
  options?: { role?: DatabaseCredentialRole }
): ResolvedDatabaseConfig {
  const role: DatabaseCredentialRole = options?.role ?? 'runtime';
  const host = env.SQL_HOST?.trim() || '';
  const database = env.SQL_DB_NAME?.trim() || '';
  const user =
    role === 'migration' ? env.SQL_ADMIN_USER?.trim() || '' : env.SQL_USER?.trim() || '';
  const password =
    role === 'migration' ? env.SQL_ADMIN_PASSWORD ?? '' : env.SQL_PASSWORD ?? '';

  if (!host) {
    throw new Error('SQL_HOST must be set in environment variables.');
  }
  if (!database) {
    throw new Error('SQL_DB_NAME must be set in environment variables.');
  }
  if (!user) {
    throw new Error(
      role === 'migration'
        ? 'SQL_ADMIN_USER must be set for database migrations.'
        : 'SQL_USER must be set for runtime database connectivity.'
    );
  }
  if (!password) {
    throw new Error(
      role === 'migration'
        ? 'SQL_ADMIN_PASSWORD must be set for database migrations.'
        : 'SQL_PASSWORD must be set for runtime database connectivity.'
    );
  }

  const isUnixSocket = host.startsWith('/');
  const isLocalhost = !isUnixSocket && isLocalHostname(host);
  const rawPort = env.SQL_PORT?.trim();
  const port = !isUnixSocket && rawPort ? parseOptionalPositiveInt(rawPort, 5432, 1, 65535) : undefined;

  const sslMode = (env.SQL_SSL_MODE || '').trim().toLowerCase();
  const rejectUnauthorized = env.SQL_SSL_REJECT_UNAUTHORIZED !== 'false';
  const isProduction = env.NODE_ENV === 'production';

  let ssl: PoolConfig['ssl'];
  if (isUnixSocket) {
    ssl = undefined;
  } else if (sslMode === 'disable') {
    if (isProduction && !isLocalhost) {
      throw new Error(
        'SQL_SSL_MODE=disable is not permitted for remote TCP PostgreSQL connections in production.'
      );
    }
    ssl = false;
  } else if (sslMode === 'require' || sslMode === 'verify-full' || sslMode === 'verify-ca') {
    ssl = { rejectUnauthorized };
  } else if (isLocalhost && !isProduction) {
    ssl = false;
  } else {
    // Require TLS by default for direct TCP connections
    ssl = { rejectUnauthorized };
  }

  const defaultMax = isProduction ? 5 : 10;
  const max = parseOptionalPositiveInt(env.SQL_POOL_MAX, defaultMax, 1, 50);
  // Keep idle timeout short enough to recycle sockets gracefully before scale-to-zero
  // Cloud SQL or NAT/proxy gateways terminate idle TCP connections abruptly.
  const idleTimeoutMillis = parseOptionalPositiveInt(env.SQL_POOL_IDLE_TIMEOUT_MS, 15_000, 1000, 300_000);
  const connectionTimeoutMillis = parseOptionalPositiveInt(
    env.SQL_CONNECT_TIMEOUT_MS,
    10_000,
    1000,
    60_000
  );

  return {
    host,
    port,
    user,
    password,
    database,
    isUnixSocket,
    isLocalhost,
    ssl,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis,
  };
}

const TRANSIENT_IDLE_DISCONNECT_CODES = new Set([
  '57P01', // admin_shutdown (e.g., Cloud SQL scale-to-zero / maintenance)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08006', // connection_failure
  '08003', // connection_does_not_exist
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
  'ECONNABORTED',
]);

const TRANSIENT_IDLE_DISCONNECT_MESSAGES = [
  'connection terminated unexpectedly',
  'connection terminated',
  'server closed the connection unexpectedly',
  'socket hang up',
  'client has encountered a connection error and is not queryable',
  'read econnreset',
];

/**
 * Identifies benign idle-socket terminations emitted by pg.Pool when Cloud SQL
 * (such as Developer edition scale-to-zero) or an intermediary proxy closes an
 * inactive backend connection. pg.Pool automatically evicts the dead client and
 * establishes a fresh connection on the next query.
 */
export function isTransientIdleDisconnectError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: unknown; message?: unknown };
  const code = typeof candidate.code === 'string' ? candidate.code.trim().toUpperCase() : '';
  if (code && TRANSIENT_IDLE_DISCONNECT_CODES.has(code)) {
    return true;
  }
  const message = typeof candidate.message === 'string' ? candidate.message.toLowerCase() : '';
  return TRANSIENT_IDLE_DISCONNECT_MESSAGES.some((pattern) => message.includes(pattern));
}

export function attachPoolErrorHandler(
  pgPool: Pick<Pool, 'on'>,
  logger: Pick<Console, 'info' | 'error'> = console
): void {
  pgPool.on('error', (err) => {
    const code = (err as { code?: string })?.code ?? 'unknown';
    const message = err instanceof Error ? err.message : String(err);

    if (isTransientIdleDisconnectError(err)) {
      logger.info(
        JSON.stringify({
          level: 'info',
          event: 'db_pool_idle_client_recycled',
          recoverable: true,
          code,
          message,
        })
      );
      return;
    }

    logger.error(
      JSON.stringify({
        level: 'error',
        event: 'db_pool_idle_client_error',
        code,
        message,
      })
    );
  });
}

declare global {
  var _postgresPool: Pool | undefined;
}

export function createPoolFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  role: DatabaseCredentialRole = 'runtime'
): Pool {
  const cfg = resolveDatabaseConnectionConfig(env, { role });
  const pgPool = new Pool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    ssl: cfg.ssl,
    max: cfg.max,
    idleTimeoutMillis: cfg.idleTimeoutMillis,
    connectionTimeoutMillis: cfg.connectionTimeoutMillis,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10_000,
  });

  attachPoolErrorHandler(pgPool);

  return pgPool;
}

export const createPool = () => {
  if (!global._postgresPool) {
    // Allow unit test modules that import repository/db types without DB env vars to load cleanly;
    // actual runtime startup validates DB env eagerly.
    if (process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_DB_NAME) {
      global._postgresPool = createPoolFromEnv(process.env, 'runtime');
    } else {
      global._postgresPool = new Pool({
        host: process.env.SQL_HOST,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        max: 5,
        idleTimeoutMillis: 15_000,
        connectionTimeoutMillis: 10_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 10_000,
      });
      attachPoolErrorHandler(global._postgresPool);
    }
  }
  return global._postgresPool;
};

export async function closeDatabasePool(): Promise<void> {
  if (global._postgresPool) {
    const active = global._postgresPool;
    global._postgresPool = undefined;
    await active.end();
  }
}

export async function checkDatabaseReadiness(
  targetPool: Pool = pool,
  timeoutMs: number = 6500
): Promise<boolean> {
  const deadline = Date.now() + Math.max(500, timeoutMs);

  const attemptProbe = async (remainingMs: number): Promise<boolean> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const queryPromise = targetPool.query('SELECT 1');
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('DB readiness probe timed out')), remainingMs);
        if (typeof timer.unref === 'function') timer.unref();
      });
      await Promise.race([queryPromise, timeoutPromise]);
      return true;
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  if (await attemptProbe(Math.max(250, deadline - Date.now()))) {
    return true;
  }

  // Allow one quick retry for Cloud SQL scale-to-zero cold starts when budget remains
  const remainingAfterFirst = deadline - Date.now();
  if (remainingAfterFirst > 600) {
    await new Promise((resolve) => setTimeout(resolve, 250));
    return attemptProbe(Math.max(250, deadline - Date.now()));
  }
  return false;
}

export const pool = createPool();
export const db = drizzle(pool, { schema });
