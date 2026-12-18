import 'dotenv/config';
import crypto from 'crypto';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import express from 'express';
import * as webpushModule from 'web-push';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { checkDatabaseReadiness, closeDatabasePool } from './src/db/index.ts';
import { validateRuntimeEnvironment } from './src/server/envConfig.ts';
import {
  createGracefulShutdownController,
  createHealthHandlers,
  logStructured,
} from './src/server/lifecycle.ts';
import {
  createCorsMiddleware,
  createHelmetMiddleware,
  createPermissionsPolicyMiddleware,
} from './src/server/security.ts';
import { initializeVapidConfigSafe, shouldRunInProcessScheduler } from './src/server/pushScheduler.ts';
import { registerStoreLegalPages } from './src/server/storeLegalPages.ts';
import {
  createHttpsAndCanonicalRedirectMiddleware,
  registerWebStandardRoutes,
} from './src/server/webStandards.ts';
import { createRateLimiter, sendSafeServerError } from './server/middleware/auth.ts';
import { registerAuthAndAccountRoutes } from './server/routes/auth.ts';
import { registerTaskAndWorkspaceRoutes } from './server/routes/tasks.ts';
import { registerRoutineAndHabitRoutes } from './server/routes/routinesAndHabits.ts';
import { attachLiveVoiceServer, registerAllAiRoutes } from './server/routes/ai.ts';
import { createStripeWebhookHandler, registerBillingRoutes } from './server/routes/billing.ts';
import { mountSpaServing } from './server/spaStatic.ts';

const webpush =
  (webpushModule as unknown as { default?: typeof webpushModule }).default ?? webpushModule;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rateLimiter = createRateLimiter();

async function startServer() {
  const runtimeConfig = validateRuntimeEnvironment(process.env, {
    fallbackFirebaseProjectId: firebaseConfig.projectId,
  });
  const vapidConfig = initializeVapidConfigSafe(process.env, webpush);
  const { isProduction, port: PORT, allowedOrigins } = runtimeConfig;

  let shuttingDown = false;
  const app = express();
  app.set('trust proxy', 1);

  const { healthz, readyz } = createHealthHandlers({
    checkDatabase: () => checkDatabaseReadiness(),
    isShuttingDown: () => shuttingDown,
  });
  app.get('/healthz', healthz);
  app.get('/readyz', readyz);

  app.use(
    createHttpsAndCanonicalRedirectMiddleware({
      isProduction,
      appUrl: runtimeConfig.appUrl,
      enforceHttps: runtimeConfig.enforceHttps,
      canonicalHostRedirect: runtimeConfig.canonicalHostRedirect,
    })
  );
  app.use(createHelmetMiddleware(isProduction));
  app.use(createPermissionsPolicyMiddleware());

  // Stripe webhook requires raw body bytes before JSON parsing
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    createStripeWebhookHandler()
  );

  app.use('/api', createCorsMiddleware(allowedOrigins));
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', (req, res, next) => {
    const correlationId = crypto.randomUUID().slice(0, 8);
    const start = Date.now();
    res.setHeader('X-Correlation-Id', correlationId);
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    res.on('finish', () => {
      const severity =
        res.statusCode >= 500 ? 'ERROR' : res.statusCode >= 400 ? 'WARNING' : 'INFO';
      logStructured(severity, 'http_request', {
        cid: correlationId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        latencyMs: Date.now() - start,
      });
    });
    next();
  });

  const { dispatchAutopilotPushes } = registerAuthAndAccountRoutes(app, {
    rateLimit: rateLimiter.limit,
    isProduction,
    appUrl: runtimeConfig.appUrl,
    hasRuntimeSummary: Boolean(runtimeConfig.summary),
    isShuttingDown: () => shuttingDown,
    vapidConfig,
    webpush,
  });
  registerTaskAndWorkspaceRoutes(app, rateLimiter.limit);
  registerRoutineAndHabitRoutes(app, rateLimiter.limit);
  registerAllAiRoutes(app, rateLimiter.limit);
  registerBillingRoutes(app, rateLimiter.limit);
  registerStoreLegalPages(app, { appUrl: runtimeConfig.appUrl });
  registerWebStandardRoutes(app, {
    appUrl: runtimeConfig.appUrl,
    securityContact: runtimeConfig.securityContact,
  });

  let devPushTimer: ReturnType<typeof setInterval> | null = null;
  if (shouldRunInProcessScheduler(process.env)) {
    devPushTimer = setInterval(() => void dispatchAutopilotPushes(), 60_000);
    devPushTimer.unref?.();
  }

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  await mountSpaServing(app, {
    isProduction: process.env.NODE_ENV === 'production',
    appUrl: runtimeConfig.appUrl,
    baseDir: __dirname,
  });

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err.type === 'entity.parse.failed' || err.status === 400) {
        return res.status(400).json({ error: 'Malformed JSON request body.' });
      }
      return sendSafeServerError(res, 'express.unhandled', err, 'Internal server error');
    }
  );

  const httpServer = http.createServer(app);
  const wss = attachLiveVoiceServer(httpServer, { allowedOrigins, requirePro: false });

  const rawShutdownTimeout = Number.parseInt(process.env.SHUTDOWN_TIMEOUT_MS || '', 10);
  const shutdownTimeoutMs =
    Number.isFinite(rawShutdownTimeout) && rawShutdownTimeout >= 1_000 && rawShutdownTimeout <= 9_500
      ? rawShutdownTimeout
      : 8_000;

  const shutdownController = createGracefulShutdownController({
    httpServer,
    wss,
    timeoutMs: shutdownTimeoutMs,
    stopTimers: () => {
      shuttingDown = true;
      if (devPushTimer) {
        clearInterval(devPushTimer);
        devPushTimer = null;
      }
      rateLimiter.stop();
    },
    closeDatabase: closeDatabasePool,
  });
  shutdownController.registerSignalHandlers();

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
    logStructured('INFO', 'server_started', {
      port: PORT,
      mode: isProduction ? 'production' : 'development',
      database: runtimeConfig.summary.database,
      integrations: runtimeConfig.summary.integrations,
      vapidConfigured: vapidConfig.configured,
    });
  });
}

startServer().catch((err) => {
  const message = err instanceof Error ? err.message : 'Unknown startup error';
  logStructured('ERROR', 'server_startup_failed', {
    name: err instanceof Error ? err.name : 'Error',
    message,
  });
  console.error(`Fatal startup error: ${message}`);
  process.exitCode = 1;
});
