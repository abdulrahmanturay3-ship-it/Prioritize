import type { Server as HttpServer } from 'http';
import type express from 'express';
import type { WebSocketServer } from 'ws';

export type LogSeverity = 'INFO' | 'WARNING' | 'ERROR';

/**
 * Emits structured JSON logs compatible with Google Cloud Logging.
 * Callers must NEVER pass user task content, notes, prompts, AI replies, passwords, tokens, or secrets.
 */
export function logStructured(
  severity: LogSeverity,
  event: string,
  fields: Record<string, unknown> = {}
): void {
  const payload = JSON.stringify({
    severity,
    event,
    timestamp: new Date().toISOString(),
    ...fields,
  });
  if (severity === 'ERROR') {
    console.error(payload);
  } else if (severity === 'WARNING') {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}

export interface HealthHandlersDeps {
  checkDatabase: () => Promise<boolean>;
  isShuttingDown: () => boolean;
  startedAtMs?: number;
}

/**
 * Creates Cloud Run liveness (`GET /healthz`) and readiness (`GET /readyz`) handlers.
 * - `/healthz`: verifies process liveness without exposing internal configuration or credentials.
 * - `/readyz`: verifies shutdown state and PostgreSQL connectivity; optional integrations
 *   (Stripe, Gemini) never block core application readiness.
 */
export function createHealthHandlers(deps: HealthHandlersDeps) {
  const startedAtMs = deps.startedAtMs ?? Date.now();

  const healthz: express.RequestHandler = (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (deps.isShuttingDown()) {
      return res.status(503).json({ status: 'shutting_down', service: 'prioritize-2.0' });
    }
    return res.status(200).json({
      status: 'ok',
      service: 'prioritize-2.0',
      uptimeSeconds: Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)),
    });
  };

  const readyz: express.RequestHandler = async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (deps.isShuttingDown()) {
      return res.status(503).json({
        status: 'not_ready',
        reason: 'shutting_down',
        checks: { database: 'draining' },
      });
    }

    const dbReady = await deps.checkDatabase().catch(() => false);
    if (!dbReady) {
      return res.status(503).json({
        status: 'not_ready',
        checks: { database: 'unavailable' },
      });
    }

    return res.status(200).json({
      status: 'ready',
      checks: { database: 'ok' },
    });
  };

  return { healthz, readyz };
}

/**
 * Determines whether a request path refers to a missing static file asset (has a file extension
 * in its final segment) so the production server returns HTTP 404 instead of SPA `index.html`.
 */
export function isStaticAssetRequestPath(urlPath: string): boolean {
  const cleanPath = urlPath.split('?')[0] || '';
  if (cleanPath.startsWith('/assets/')) return true;
  const lastSegment = cleanPath.split('/').pop() || '';
  return /\.[a-zA-Z0-9]{1,10}$/.test(lastSegment);
}

export interface GracefulShutdownDeps {
  httpServer: Pick<HttpServer, 'close'>;
  wss?: Pick<WebSocketServer, 'clients' | 'close'> | null;
  stopTimers?: () => void;
  closeDatabase: () => Promise<void>;
  timeoutMs?: number;
  onExit?: (code: number) => void;
}

export interface GracefulShutdownController {
  isShuttingDown: () => boolean;
  shutdown: (signal: string) => Promise<void>;
  registerSignalHandlers: () => () => void;
}

/**
 * Coordinates Cloud Run-compatible graceful shutdown on SIGTERM / SIGINT:
 * 1. Marks readiness state as shutting down so load balancer drains traffic.
 * 2. Stops background / dev timers.
 * 3. Closes active WebSocket connections cleanly (code 1001) so PostgreSQL live-session slots release.
 * 4. Stops accepting new HTTP connections and waits for in-flight requests to drain within timeout.
 * 5. Closes PostgreSQL connection pool cleanly.
 * 6. Exits without hanging.
 */
export function createGracefulShutdownController(
  deps: GracefulShutdownDeps
): GracefulShutdownController {
  let shuttingDown = false;
  let shutdownPromise: Promise<void> | null = null;
  const timeoutMs = deps.timeoutMs ?? 8_000;

  const shutdown = (signal: string): Promise<void> => {
    if (shutdownPromise) return shutdownPromise;
    shuttingDown = true;

    logStructured('INFO', 'server_shutdown_started', { signal, timeoutMs });

    shutdownPromise = (async () => {
      let exitCode = 0;
      const forceTimer = setTimeout(() => {
        logStructured('ERROR', 'server_shutdown_timeout', { signal, timeoutMs });
        if (deps.onExit) {
          deps.onExit(1);
        } else {
          process.exit(1);
        }
      }, timeoutMs);
      if (typeof forceTimer.unref === 'function') {
        forceTimer.unref();
      }

      try {
        // 1. Stop timers
        if (deps.stopTimers) {
          try {
            deps.stopTimers();
          } catch {
            // Best effort
          }
        }

        // 2. Gracefully close active WebSockets (triggers client cleanup & PG slot release)
        if (deps.wss) {
          for (const client of deps.wss.clients) {
            try {
              client.close(1001, 'Server shutting down');
            } catch {
              // Ignore broken sockets
            }
          }
          await new Promise<void>((resolve) => {
            deps.wss!.close(() => resolve());
          });
        }

        // 3. Stop accepting new HTTP connections and allow in-flight requests to complete
        await new Promise<void>((resolve, reject) => {
          deps.httpServer.close((err) => {
            if (err && (err as NodeJS.ErrnoException).code !== 'ERR_SERVER_NOT_RUNNING') {
              reject(err);
              return;
            }
            resolve();
          });
        });

        // 4. Close PostgreSQL pool
        await deps.closeDatabase();

        logStructured('INFO', 'server_shutdown_complete', { signal });
      } catch (err) {
        exitCode = 1;
        logStructured('ERROR', 'server_shutdown_error', {
          signal,
          message: err instanceof Error ? err.message : 'Unknown error',
        });
      } finally {
        clearTimeout(forceTimer);
        if (deps.onExit) {
          deps.onExit(exitCode);
        } else {
          process.exit(exitCode);
        }
      }
    })();

    return shutdownPromise;
  };

  const registerSignalHandlers = () => {
    const onSigTerm = () => {
      void shutdown('SIGTERM');
    };
    const onSigInt = () => {
      void shutdown('SIGINT');
    };
    process.on('SIGTERM', onSigTerm);
    process.on('SIGINT', onSigInt);
    return () => {
      process.off('SIGTERM', onSigTerm);
      process.off('SIGINT', onSigInt);
    };
  };

  return {
    isShuttingDown: () => shuttingDown,
    shutdown,
    registerSignalHandlers,
  };
}
