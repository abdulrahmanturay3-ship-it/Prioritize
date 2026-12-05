import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import * as webpushModule from 'web-push';
import { type FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import { and, eq } from 'drizzle-orm';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { requirePro } from './src/middleware/proAuth.ts';
import {
  checkDatabaseReadiness,
  closeDatabasePool,
  db,
} from './src/db/index.ts';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  events,
  projects,
  routineTemplates,
  scheduleBlocks,
  subtasks,
  tasks,
  timeAllocations,
  users,
} from './src/db/schema.ts';
import {
  applyRecoveryPlanInDb,
  claimPushDispatchSlot,
  completeOnboardingInDb,
  createEventInDb,
  createHabitInDb,
  createMemoryFactInDb,
  createProjectInDb,
  createRoutineInDb,
  createTaskInDb,
  deleteHabitInDb,
  deleteMemoryFactInDb,
  deleteProjectInDb,
  deletePushSubscriptionById,
  deleteRoutineInDb,
  exportUserAccountData,
  getAllAutopilotPushTargets,
  getUserPushSubscriptions,
  getWorkspaceState,
  listRoutinesInDb,
  lookupIdempotency,
  recordFocusSessionInDb,
  replaceRoutinesInDb,
  saveIdempotency,
  saveOnboardingBlueprintInDb,
  savePushSubscription,
  seedSampleWorkdayInDb,
  toggleHabitLogInDb,
  undoDecisionInDb,
  updateHabitInDb,
  updateRoutineInDb,
} from './src/db/repository.ts';
import {
  ApplyRecoverySchema,
  CheckInActionSchema,
  CreateEventSchema,
  CreateHabitSchema,
  CreateMemoryFactSchema,
  CreateProjectSchema,
  CreateRoutineSchema,
  CreateSubtaskSchema,
  CreateTaskSchema,
  JarvisCommandSchema,
  OnboardingBlueprintSchema,
  OnboardingCompleteSchema,
  PushSubscribeSchema,
  RecordFocusSessionSchema,
  ReplaceRoutinesSchema,
  ScheduleTaskNowSchema,
  ToggleHabitLogSchema,
  ToggleSubtaskSchema,
  UpdateHabitSchema,
  UpdateRoutineSchema,
  UpdateSettingsSchema,
  UpdateTaskSchema,
} from './src/shared/schemas.ts';
import {
  formatDurationHuman,
  formatTimeShort,
  hasTimeOverlap,
  scheduleTasksEDF,
} from './src/domain/scheduler.ts';
import { formatMinutesTo12h } from './src/domain/blueprint.ts';
import {
  buildProtectedBusyEventsForDate,
  findConflictingRoutineOrEvent,
} from './src/domain/routineEngine.ts';
import type { JarvisProposedAction } from './src/domain/jarvisEngine.ts';
import type { FixedEvent, HabitCategory, Priority, RoutineCategory, RoutineSlot, ScheduleBlock } from './src/domain/types.ts';
import {
  createStripeWebhookHandler,
  registerBillingAndFeedbackRoutes,
} from './src/server/billingRoutes.ts';
import { registerStoreLegalPages } from './src/server/storeLegalPages.ts';
import { attachLiveVoiceServer, registerAiRoutes } from './src/server/aiRoutes.ts';
import { extractSafeGroundingSources, isUuidString } from './src/domain/aiHelpers.ts';
import {
  consumeAndReserveAiQuota,
  loadAiQuotaConfig,
  reconcileAiTokenReservation,
} from './src/server/aiQuota.ts';
import { createAccountDeletionHandler } from './src/server/accountDeletion.ts';
import {
  createAutopilotDispatcher,
  initializeVapidConfig,
  shouldRunInProcessScheduler,
  verifySchedulerRequest,
} from './src/server/pushScheduler.ts';
import { validateRuntimeEnvironment } from './src/server/envConfig.ts';
import {
  createGracefulShutdownController,
  createHealthHandlers,
  isStaticAssetRequestPath,
  logStructured,
} from './src/server/lifecycle.ts';
import {
  createCorsMiddleware,
  createHelmetMiddleware,
  createPermissionsPolicyMiddleware,
  createRateLimiter,
  sendSafeServerError,
} from './src/server/security.ts';
import {
  createHttpsAndCanonicalRedirectMiddleware,
  injectCanonicalHtmlMetadata,
  registerWebStandardRoutes,
  resolveCanonicalOrigin,
} from './src/server/webStandards.ts';

const webpush =
  (webpushModule as unknown as { default?: typeof webpushModule }).default ?? webpushModule;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Sliding-window rate limiter with UID-first keying, proxy-aware IP fallback, and periodic pruning
const rateLimiter = createRateLimiter();
const rateLimit = rateLimiter.limit;

function resolveProductionDistPath(): string {
  const candidates = [
    path.resolve(__dirname, '../dist'),
    path.resolve(__dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'index.html'))) {
      return candidate;
    }
  }
  return path.resolve(process.cwd(), 'dist');
}

async function startServer() {
  // 1. Validate runtime environment configuration & persistent production VAPID keys before binding port
  const runtimeConfig = validateRuntimeEnvironment(process.env, {
    fallbackFirebaseProjectId: firebaseConfig.projectId,
  });
  const vapidConfig = initializeVapidConfig(process.env, webpush);

  const isProduction = runtimeConfig.isProduction;
  const PORT = runtimeConfig.port;
  const allowedOrigins = runtimeConfig.allowedOrigins;

  let shuttingDown = false;
  const app = express();

  // Trust single Cloud Run / reverse-proxy hop for accurate req.ip and req.protocol
  app.set('trust proxy', 1);

  // Cloud Run liveness & readiness probes (registered before CORS/auth/rate-limit)
  const { healthz, readyz } = createHealthHandlers({
    checkDatabase: () => checkDatabaseReadiness(),
    isShuttingDown: () => shuttingDown,
  });
  app.get('/healthz', healthz);
  app.get('/readyz', readyz);

  // Enforce HTTPS & optional canonical custom-domain redirects in production (bypasses probes & webhooks)
  app.use(
    createHttpsAndCanonicalRedirectMiddleware({
      isProduction,
      appUrl: runtimeConfig.appUrl,
      enforceHttps: runtimeConfig.enforceHttps,
      canonicalHostRedirect: runtimeConfig.canonicalHostRedirect,
    })
  );

  // Security headers (Helmet: CSP, HSTS in production, COOP allow-popups, Referrer-Policy, nosniff)
  app.use(createHelmetMiddleware(isProduction));
  app.use(createPermissionsPolicyMiddleware());

  // Mount Stripe webhook BEFORE express.json() so signature verification gets raw bytes
  app.post(
    '/api/billing/webhook',
    express.raw({ type: 'application/json', limit: '256kb' }),
    createStripeWebhookHandler()
  );

  // Explicit CORS allowlisting for API endpoints (no wildcard '*' on authenticated endpoints)
  app.use('/api', createCorsMiddleware(allowedOrigins));

  app.use(express.json({ limit: '64kb' }));

  // Prevent CDN, proxy, or service worker caching of user-specific API responses + structured JSON logs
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

  app.get('/api/health', (_req, res) => {
    res.json({ ok: !shuttingDown, service: 'prioritize-2.0' });
  });

  // Public VAPID key for Web Push subscription registration
  app.get('/api/push/vapid-public-key', (_req, res) => {
    if (!vapidConfig.configured || !vapidConfig.publicKey) {
      return res.status(503).json({
        configured: false,
        publicKey: null,
        error: 'Web Push notifications are not configured on this server.',
      });
    }
    res.json({ configured: true, publicKey: vapidConfig.publicKey });
  });

  // --- JARVIS EXECUTION ASSISTANT (AUTHENTICATED SERVER-SIDE GEMINI FUNCTION CALLING) ---
  const jarvisTools: FunctionDeclaration[] = [
    {
      name: 'create_task',
      description: 'Propose scheduling a one-off task on the user timeline.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Clear short task title.' },
          estimateMinutes: { type: Type.INTEGER, description: 'Duration in minutes (10 to 480).' },
          priority: { type: Type.STRING, description: 'One of LOW, MEDIUM, HIGH.' },
          dateKey: { type: Type.STRING, description: 'Target local date YYYY-MM-DD.' },
          preferredStartTime: { type: Type.STRING, description: 'Optional 24h HH:MM start time.' },
          scheduleNow: { type: Type.BOOLEAN, description: 'True to place on timeline immediately.' },
        },
        required: ['title', 'estimateMinutes'],
      },
    },
    {
      name: 'add_routine',
      description: 'Propose a repeating timetable slot with alarms (workout, deep work, meal, music, wind down).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Routine title.' },
          kind: { type: Type.STRING, description: 'TASK or EVENT.' },
          category: {
            type: Type.STRING,
            description: 'One of WORKOUT, DEEP_WORK, BUSINESS, CREATIVE, MEAL, WIND_DOWN, MEETING, OTHER.',
          },
          startMinutes: { type: Type.INTEGER, description: 'Minutes from midnight (0 to 1435).' },
          durationMinutes: { type: Type.INTEGER, description: 'Duration in minutes (10 to 480).' },
          daysOfWeek: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: 'Days of week 0 (Sun) through 6 (Sat).',
          },
          alarmEnabled: { type: Type.BOOLEAN, description: 'True to ring start alarm.' },
        },
        required: ['title', 'startMinutes', 'durationMinutes'],
      },
    },
    {
      name: 'add_habit',
      description: 'Propose a lightweight daily habit to track streaks.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Short habit name.' },
          category: {
            type: Type.STRING,
            description: 'One of HEALTH, FITNESS, FOCUS, CREATIVE, MINDFUL, OTHER.',
          },
          daysOfWeek: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
            description: 'Days of week 0 (Sun) through 6 (Sat).',
          },
          targetPerDay: { type: Type.INTEGER, description: 'Usually 1.' },
        },
        required: ['title'],
      },
    },
    {
      name: 'save_rule',
      description: 'Save a personal scheduling rule or preference so Prioritize remembers it.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING, description: 'Plain-English rule.' },
          category: { type: Type.STRING, description: 'One of RHYTHM, BOUNDARY, FOCUS, GOAL.' },
        },
        required: ['text'],
      },
    },
    {
      name: 'trigger_recovery',
      description: 'Propose opening the calm schedule recovery tool when the user is running behind or overloaded.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          reason: { type: Type.STRING, description: 'Short reason for adjusting today.' },
          extraMinutes: { type: Type.INTEGER, description: 'Extra minutes needed (15 to 180).' },
        },
        required: ['reason'],
      },
    },
  ];

  app.post(
    '/api/jarvis/command',
    requireAuth,
    requirePro,
    rateLimit(10, 60_000, 'jarvis-burst'),
    async (req: AuthRequest, res) => {
      const parsed = JarvisCommandSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Please type a clear command first.' });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: 'Jarvis AI is unavailable right now because GEMINI_API_KEY is not configured.',
        });
      }

      const uid = req.user!.uid;
      const quotaConfig = loadAiQuotaConfig();
      let reservationId: string | undefined;
      let usageDate = '';
      let reservedTokens = 0;

      try {
        const email = req.user!.email || `${uid}@prioritize.day`;
        const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
        const workspace = await getWorkspaceState(uid, email, name);

        const { message, todayKey, history = [] } = parsed.data;

        const openTasks = workspace.tasks
          .filter((t) => t.status !== 'COMPLETED' && t.status !== 'ARCHIVED')
          .slice(0, 12)
          .map((t) => `${t.title} (${t.remainingMinutes}m, ${t.priority})`);

        const activeRoutines = (workspace.routines ?? [])
          .filter((r) => r.isActive)
          .slice(0, 12)
          .map((r) => `${r.title} at ${formatMinutesTo12h(r.startMinutes)} (${r.durationMinutes}m)`);

        const activeHabits = (workspace.habits ?? [])
          .filter((h) => h.isActive)
          .slice(0, 10)
          .map((h) => h.title);

        const savedRules = (workspace.memoryFacts ?? []).slice(0, 15).map((f) => f.text);

        const recentSessions = (workspace.focusSessions ?? [])
          .slice(0, 8)
          .map(
            (s) =>
              `${s.title}: planned ${s.plannedMinutes}m, actual ${s.actualMinutes}m (${s.outcome}, ${s.energyAfter})`
          );

        const contextSummary = [
          `Today's local date: ${todayKey}`,
          `User: ${workspace.user.displayName}${workspace.user.careerTitle ? ` (${workspace.user.careerTitle})` : ''}`,
          `Wake/Sleep: ${formatMinutesTo12h(workspace.user.wakeMinutes ?? 450)} to ${formatMinutesTo12h(workspace.user.sleepMinutes ?? 1380)}`,
          `Active hours: ${formatMinutesTo12h(workspace.user.workStartMinutes)} to ${formatMinutesTo12h(workspace.user.workEndMinutes)}`,
          openTasks.length ? `Open tasks:\n- ${openTasks.join('\n- ')}` : 'Open tasks: none',
          activeRoutines.length ? `Repeating timetable:\n- ${activeRoutines.join('\n- ')}` : '',
          activeHabits.length ? `Daily habits: ${activeHabits.join(', ')}` : '',
          savedRules.length ? `Personal rules:\n- ${savedRules.join('\n- ')}` : '',
          recentSessions.length ? `Recent focus sessions:\n- ${recentSessions.join('\n- ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const historyBlock = history
          .map((h) => `${h.role === 'user' ? 'User' : 'Jarvis'}: ${h.text}`)
          .join('\n');

        const prompt = [
          `Live Workspace:\n${contextSummary}`,
          historyBlock ? `Recent Conversation:\n${historyBlock}` : '',
          `User Command: ${message}`,
        ]
          .filter(Boolean)
          .join('\n\n');

        let quota;
        try {
          quota = await consumeAndReserveAiQuota(uid, 'jarvis', {
            promptChars: prompt.length,
            maxOutputTokens: quotaConfig.maxOutputTokens.jarvis,
            config: quotaConfig,
          });
        } catch (quotaErr) {
          console.error('Jarvis AI quota check failed (fail-closed):', {
            code: (quotaErr as { code?: string })?.code ?? 'unknown',
          });
          return res.status(503).json({
            error: 'AI usage verification is temporarily unavailable. Please try again shortly.',
            code: 'AI_QUOTA_UNAVAILABLE',
          });
        }

        if (!quota.allowed) {
          res.setHeader('Retry-After', String(quota.retryAfterSeconds));
          return res.status(429).json({
            error:
              quota.reason === 'DAILY_TOKEN_LIMIT'
                ? 'Daily AI usage allowance reached. Your allowance resets at 00:00 UTC.'
                : 'Daily Jarvis request limit reached. Your allowance resets at 00:00 UTC.',
            code: 'AI_QUOTA_EXCEEDED',
            reason: quota.reason,
            retryAfterSeconds: quota.retryAfterSeconds,
          });
        }

        reservationId = quota.reservationId;
        usageDate = quota.usageDate;
        reservedTokens = quota.reservedTokens;

        const ai = new GoogleGenAI({
          apiKey,
          httpOptions: {
            headers: { 'User-Agent': 'aistudio-build' },
          },
        });

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
          config: {
            maxOutputTokens: quotaConfig.maxOutputTokens.jarvis,
            systemInstruction:
              'You are Jarvis inside Prioritize, a warm and direct personal execution assistant. Speak in simple, everyday English (2 to 3 crisp sentences). Never use em-dashes or productivity jargon. Use Google Search when the user asks for current facts, research, or best practices. Whenever the user asks to add a task, routine, habit, personal rule, or adjust a late/overloaded schedule, call the appropriate tool so the user gets a 1-tap Apply card.',
            tools: [{ googleSearch: {} }, { functionDeclarations: jarvisTools }],
            toolConfig: { includeServerSideToolInvocations: true },
          },
        });

        const totalTokens = response.usageMetadata?.totalTokenCount;
        await reconcileAiTokenReservation(uid, 'jarvis', reservationId, {
          usageDate,
          status: 'completed',
          actualTokens: typeof totalTokens === 'number' && totalTokens > 0 ? totalTokens : null,
          conservativeFallbackTokens: reservedTokens,
        }).catch(() => {});
        reservationId = undefined;

        const actions: JarvisProposedAction[] = [];
        const validPriorities = new Set<Priority>(['LOW', 'MEDIUM', 'HIGH']);
        const validRoutineCats = new Set<RoutineCategory>([
          'WORKOUT',
          'DEEP_WORK',
          'BUSINESS',
          'CREATIVE',
          'MEAL',
          'WIND_DOWN',
          'MEETING',
          'OTHER',
        ]);
        const validHabitCats = new Set<HabitCategory>([
          'HEALTH',
          'FITNESS',
          'FOCUS',
          'CREATIVE',
          'MINDFUL',
          'OTHER',
        ]);

        for (const fc of response.functionCalls ?? []) {
          const args = (fc.args ?? {}) as Record<string, unknown>;
          if (fc.name === 'create_task' && typeof args.title === 'string' && args.title.trim()) {
            const title = args.title.trim().slice(0, 140);
            const estimateMinutes = Math.min(
              480,
              Math.max(10, Math.round(Number(args.estimateMinutes) || 45))
            );
            const priority = validPriorities.has(args.priority as Priority)
              ? (args.priority as Priority)
              : 'MEDIUM';
            const dateKey =
              typeof args.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.dateKey)
                ? args.dateKey
                : todayKey;
            const preferredStartTime =
              typeof args.preferredStartTime === 'string' &&
              /^\d{2}:\d{2}$/.test(args.preferredStartTime)
                ? args.preferredStartTime
                : undefined;
            actions.push({
              type: 'CREATE_TASK',
              summary: `Schedule "${title}" (${formatDurationHuman(estimateMinutes)})`,
              payload: {
                title,
                estimateMinutes,
                priority,
                dateKey,
                preferredStartTime,
                scheduleNow: args.scheduleNow !== false,
              },
            });
          } else if (
            fc.name === 'add_routine' &&
            typeof args.title === 'string' &&
            args.title.trim()
          ) {
            const title = args.title.trim().slice(0, 140);
            const startMinutes = Math.min(
              1435,
              Math.max(0, Math.round(Number(args.startMinutes) || 480))
            );
            const durationMinutes = Math.min(
              480,
              Math.max(10, Math.round(Number(args.durationMinutes) || 45))
            );
            const category = validRoutineCats.has(args.category as RoutineCategory)
              ? (args.category as RoutineCategory)
              : 'DEEP_WORK';
            const kind = args.kind === 'EVENT' ? 'EVENT' : 'TASK';
            const daysOfWeek =
              Array.isArray(args.daysOfWeek) && args.daysOfWeek.length > 0
                ? args.daysOfWeek
                    .map(Number)
                    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
                : [0, 1, 2, 3, 4, 5, 6];
            actions.push({
              type: 'ADD_ROUTINE',
              summary: `Add routine: ${title} at ${formatMinutesTo12h(startMinutes)} (${formatDurationHuman(durationMinutes)})`,
              payload: {
                title,
                kind,
                category,
                startMinutes,
                durationMinutes,
                daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
                alarmEnabled: args.alarmEnabled !== false,
              },
            });
          } else if (
            fc.name === 'add_habit' &&
            typeof args.title === 'string' &&
            args.title.trim()
          ) {
            const title = args.title.trim().slice(0, 120);
            const category = validHabitCats.has(args.category as HabitCategory)
              ? (args.category as HabitCategory)
              : 'HEALTH';
            const daysOfWeek =
              Array.isArray(args.daysOfWeek) && args.daysOfWeek.length > 0
                ? args.daysOfWeek
                    .map(Number)
                    .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
                : [0, 1, 2, 3, 4, 5, 6];
            actions.push({
              type: 'ADD_HABIT',
              summary: `Add daily habit: ${title}`,
              payload: {
                title,
                category,
                daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
                targetPerDay: Math.min(20, Math.max(1, Math.round(Number(args.targetPerDay) || 1))),
              },
            });
          } else if (
            fc.name === 'save_rule' &&
            typeof args.text === 'string' &&
            args.text.trim()
          ) {
            const text = args.text.trim().slice(0, 240);
            const cat = ['RHYTHM', 'BOUNDARY', 'FOCUS', 'GOAL'].includes(String(args.category))
              ? (args.category as 'RHYTHM' | 'BOUNDARY' | 'FOCUS' | 'GOAL')
              : 'FOCUS';
            actions.push({
              type: 'SAVE_RULE',
              summary: `Save personal rule: "${text}"`,
              payload: { text, category: cat },
            });
          } else if (fc.name === 'trigger_recovery') {
            const reason =
              typeof args.reason === 'string' && args.reason.trim()
                ? args.reason.trim().slice(0, 180)
                : 'Schedule adjustment requested';
            const extraMinutes = Math.min(
              180,
              Math.max(15, Math.round(Number(args.extraMinutes) || 30))
            );
            actions.push({
              type: 'TRIGGER_RECOVERY',
              summary: `Adjust today's schedule (+${extraMinutes}m room)`,
              payload: { reason, extraMinutes },
            });
          }
        }

        const groundingChunks =
          response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const sources = extractSafeGroundingSources(groundingChunks);

        const replyText =
          (response.text ?? '').trim() ||
          (actions.length > 0
            ? `I prepared ${actions.length === 1 ? 'this change' : `${actions.length} updates`} for your day. Tap Apply Now whenever you are ready.`
            : 'Tell me what task, habit, or routine you want to change and I will set it up.');

        res.json({ reply: replyText, actions, sources });
      } catch (error) {
        if (reservationId && usageDate) {
          await reconcileAiTokenReservation(uid, 'jarvis', reservationId, {
            usageDate,
            status: 'failed',
            actualTokens: 0,
          }).catch(() => {});
        }
        console.error('Jarvis command error:', (error as Error).message);
        res.status(502).json({
          error: 'Could not reach Jarvis AI right now. Please try again in a moment.',
        });
      }
    }
  );

  // --- AUTHENTICATED WORKSPACE ROUTES ---

  app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@prioritize.day`;
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const tz = typeof req.query.tz === 'string' ? req.query.tz.slice(0, 100) : 'UTC';
      const workspace = await getWorkspaceState(uid, email, name, tz);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, 'workspace.get', error, 'Failed to load workspace');
    }
  });

  app.post('/api/onboarding/complete', requireAuth, async (req: AuthRequest, res) => {
    const parsed = OnboardingCompleteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid onboarding payload', issues: parsed.error.issues });
    }
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@prioritize.day`;
      await completeOnboardingInDb(uid, parsed.data);
      const workspace = await getWorkspaceState(uid, email);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, 'onboarding.complete', error, 'Failed to complete onboarding');
    }
  });

  app.post(
    '/api/onboarding/blueprint',
    requireAuth,
    rateLimit(15, 60_000),
    async (req: AuthRequest, res) => {
      const parsed = OnboardingBlueprintSchema.safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: 'Invalid onboarding blueprint payload', issues: parsed.error.issues });
      }
      try {
        const uid = req.user!.uid;
        const email = req.user!.email || `${uid}@prioritize.day`;
        await saveOnboardingBlueprintInDb(uid, email, parsed.data);
        const workspace = await getWorkspaceState(
          uid,
          email,
          parsed.data.displayName,
          parsed.data.ianaTimezone
        );
        res.status(201).json(workspace);
      } catch (error) {
        return sendSafeServerError(res, 'onboarding.blueprint', error, 'Failed to save Day Blueprint');
      }
    }
  );

  app.post('/api/workspace/seed-sample', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@prioritize.day`;
      const name = typeof req.user!.name === 'string' ? req.user!.name : 'Friend';
      const tz = typeof req.body?.ianaTimezone === 'string' ? req.body.ianaTimezone.slice(0, 100) : 'UTC';
      await seedSampleWorkdayInDb(uid, email, name, tz);
      const workspace = await getWorkspaceState(uid, email, name, tz);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, 'workspace.seed', error, 'Failed to load sample workday');
    }
  });

  app.post('/api/projects', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid project data', issues: parsed.error.issues });
    }
    try {
      const project = await createProjectInDb(req.user!.uid, parsed.data.name, parsed.data.colorToken);
      res.status(201).json(project);
    } catch (error) {
      return sendSafeServerError(res, 'projects.create', error, 'Failed to create project');
    }
  });

  app.delete('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const deleted = await deleteProjectInDb(req.user!.uid, String(req.params.id));
      if (!deleted) {
        return res.status(404).json({ error: 'Folder not found or cannot be deleted.' });
      }
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'projects.delete', error, 'Failed to delete folder');
    }
  });

  app.post('/api/tasks', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid task data', issues: parsed.error.issues });
    }
    try {
      const uid = req.user!.uid;
      const idempKey = req.header('Idempotency-Key')?.trim();
      if (idempKey) {
        const cached = await lookupIdempotency(uid, idempKey);
        if (cached) {
          return res.status(cached.responseStatus).json(cached.responseBody);
        }
      }

      const result = await createTaskInDb(uid, parsed.data);
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }
      if (idempKey) {
        await saveIdempotency(uid, idempKey, result.status, result.data);
      }
      res.status(result.status).json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'tasks.create', error, 'Failed to create task');
    }
  });

  app.patch('/api/tasks/:id', requireAuth, rateLimit(90, 60_000), async (req: AuthRequest, res) => {
    const parsed = UpdateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid task update', issues: parsed.error.issues });
    }
    try {
      const uid = req.user!.uid;
      const taskId = req.params.id;
      if (!isUuidString(taskId)) {
        return res.status(404).json({ error: 'Task not found' });
      }
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      const d = parsed.data;
      if (d.title !== undefined) updates.title = d.title;
      if (d.notes !== undefined) updates.notes = d.notes;
      if (d.projectId !== undefined) {
        const [ownedProject] = await db
          .select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.id, d.projectId), eq(projects.ownerUid, uid)));
        if (!ownedProject) {
          return res.status(404).json({ error: 'Project not found' });
        }
        updates.projectId = d.projectId;
      }
      if (d.status !== undefined) updates.status = d.status;
      if (d.priority !== undefined) updates.priority = d.priority;
      if (d.estimateMinutes !== undefined) updates.estimateMinutes = d.estimateMinutes;
      if (d.remainingMinutes !== undefined) updates.remainingMinutes = d.remainingMinutes;
      if (d.splittable !== undefined) updates.splittable = d.splittable;
      if (d.minChunkMinutes !== undefined) updates.minChunkMinutes = d.minChunkMinutes;
      if (d.deadlineKind !== undefined) updates.deadlineKind = d.deadlineKind;
      if (d.dueAt !== undefined) updates.dueAt = d.dueAt ? new Date(d.dueAt) : null;
      if (d.dueLocalDate !== undefined) updates.dueLocalDate = d.dueLocalDate;

      const [updated] = await db
        .update(tasks)
        .set(updates)
        .where(and(eq(tasks.id, taskId), eq(tasks.ownerUid, uid)))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Task not found' });
      }

      if (d.status === 'COMPLETED') {
        await db
          .update(scheduleBlocks)
          .set({ status: 'COMPLETED' })
          .where(and(eq(scheduleBlocks.taskId, taskId), eq(scheduleBlocks.ownerUid, uid)));
      }

      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'tasks.update', error, 'Failed to update task');
    }
  });

  app.delete('/api/tasks/:id', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(404).json({ error: 'Task not found' });
      }
      const [deleted] = await db
        .delete(tasks)
        .where(and(eq(tasks.id, req.params.id), eq(tasks.ownerUid, uid)))
        .returning();
      if (!deleted) return res.status(404).json({ error: 'Task not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'tasks.delete', error, 'Failed to delete task');
    }
  });

  app.post('/api/tasks/:id/subtasks', requireAuth, rateLimit(80, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateSubtaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid subtask title' });
    }
    try {
      const uid = req.user!.uid;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(404).json({ error: 'Task not found' });
      }
      const [task] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, req.params.id), eq(tasks.ownerUid, uid)));
      if (!task) return res.status(404).json({ error: 'Task not found' });

      const existing = await db
        .select()
        .from(subtasks)
        .where(and(eq(subtasks.taskId, task.id), eq(subtasks.ownerUid, uid)));

      const [sub] = await db
        .insert(subtasks)
        .values({
          ownerUid: uid,
          taskId: task.id,
          title: parsed.data.title,
          isCompleted: false,
          sortOrder: existing.length,
        })
        .returning();

      res.status(201).json(sub);
    } catch (error) {
      return sendSafeServerError(res, 'subtasks.create', error, 'Failed to create subtask');
    }
  });

  app.patch('/api/subtasks/:id', requireAuth, rateLimit(120, 60_000), async (req: AuthRequest, res) => {
    const parsed = ToggleSubtaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid subtask update' });
    }
    try {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(404).json({ error: 'Subtask not found' });
      }
      const [updated] = await db
        .update(subtasks)
        .set({ isCompleted: parsed.data.isCompleted })
        .where(and(eq(subtasks.id, req.params.id), eq(subtasks.ownerUid, req.user!.uid)))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Subtask not found' });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'subtasks.toggle', error, 'Failed to update subtask');
    }
  });

  app.post('/api/events', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid event data', issues: parsed.error.issues });
    }
    try {
      const uid = req.user!.uid;
      const idempKey = req.header('Idempotency-Key')?.trim();
      if (idempKey) {
        const cached = await lookupIdempotency(uid, idempKey);
        if (cached) return res.status(cached.responseStatus).json(cached.responseBody);
      }

      const result = await createEventInDb(uid, parsed.data);
      if ('error' in result) {
        return res.status(result.status).json(result);
      }
      if (idempKey) {
        await saveIdempotency(uid, idempKey, result.status, result.data);
      }
      res.status(result.status).json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'events.create', error, 'Failed to create event');
    }
  });

  app.delete('/api/events/:id', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Event not found' });
      }
      const [deleted] = await db
        .delete(events)
        .where(and(eq(events.id, req.params.id), eq(events.ownerUid, req.user!.uid)))
        .returning();
      if (!deleted) return res.status(404).json({ error: 'Event not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'events.delete', error, 'Failed to delete event');
    }
  });

  app.post('/api/blocks/schedule', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = ScheduleTaskNowSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid schedule request' });
    }
    try {
      const uid = req.user!.uid;
      const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
      const [taskRow] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.ownerUid, uid)));

      if (!taskRow || !userRow) {
        return res.status(404).json({ error: 'Task not found' });
      }

      const [evRows, blkRows, routineRows] = await Promise.all([
        db.select().from(events).where(eq(events.ownerUid, uid)),
        db.select().from(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid)),
        db.select().from(routineTemplates).where(eq(routineTemplates.ownerUid, uid)),
      ]);

      const mappedEvents: FixedEvent[] = evRows.map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category as FixedEvent['category'],
        startAt: e.startAt.toISOString(),
        endAt: e.endAt.toISOString(),
        originIanaTz: e.originIanaTz,
        localWallStart: e.localWallStart,
        isLocked: e.isLocked,
      }));
      const mappedRoutines: RoutineSlot[] = routineRows.map((r) => ({
        id: r.id,
        title: r.title,
        kind: r.kind as RoutineSlot['kind'],
        category: r.category as RoutineCategory,
        startMinutes: r.startMinutes,
        durationMinutes: r.durationMinutes,
        daysOfWeek: Array.isArray(r.daysOfWeek) ? r.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
        alarmEnabled: r.alarmEnabled,
        warnBeforeMinutes: r.warnBeforeMinutes,
        isActive: r.isActive,
        sortOrder: r.sortOrder,
      }));
      const protectedBusyEvents = buildProtectedBusyEventsForDate(
        mappedEvents,
        mappedRoutines,
        parsed.data.dateKey,
        userRow.ianaTimezone
      );

      let startMs: number;
      let endMs: number;

      if (parsed.data.startAt && parsed.data.endAt) {
        startMs = new Date(parsed.data.startAt).getTime();
        endMs = new Date(parsed.data.endAt).getTime();
        const conflict = findConflictingRoutineOrEvent(
          startMs,
          endMs,
          mappedEvents,
          mappedRoutines,
          parsed.data.dateKey
        );
        if (conflict) {
          return res.status(409).json({
            error: `Overlaps protected daily routine or event "${conflict.title}"`,
          });
        }
      } else {
        const edf = scheduleTasksEDF({
          dateKey: parsed.data.dateKey,
          nowMs: parsed.data.nowMs ?? Date.now(),
          settings: {
            uid: userRow.uid,
            email: userRow.email,
            displayName: userRow.displayName,
            ianaTimezone: userRow.ianaTimezone,
            bufferMinutes: userRow.bufferMinutes,
            workStartMinutes: userRow.workStartMinutes,
            workEndMinutes: Math.max(userRow.workEndMinutes, userRow.sleepMinutes ?? 1380),
            workDays: Array.isArray(userRow.workDays) ? userRow.workDays : [1, 2, 3, 4, 5],
            hasCompletedOnboarding: userRow.hasCompletedOnboarding,
            scheduleVersion: userRow.scheduleVersion,
          },
          events: protectedBusyEvents,
          lockedBlocks: blkRows
            .filter((b) => b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS')
            .map((b) => ({
              id: b.id,
              taskId: b.taskId,
              startAt: b.startAt.toISOString(),
              endAt: b.endAt.toISOString(),
              originIanaTz: b.originIanaTz,
              localWallStart: b.localWallStart,
              status: b.status as ScheduleBlock['status'],
              isLocked: true,
              scheduleVersion: b.scheduleVersion,
            })),
          tasksToSchedule: [
            {
              id: taskRow.id,
              projectId: taskRow.projectId,
              title: taskRow.title,
              notes: taskRow.notes,
              status: 'READY',
              priority: taskRow.priority as 'LOW' | 'MEDIUM' | 'HIGH',
              estimateMinutes: taskRow.estimateMinutes,
              remainingMinutes: taskRow.remainingMinutes,
              splittable: taskRow.splittable,
              minChunkMinutes: taskRow.minChunkMinutes,
              deadlineKind: taskRow.deadlineKind as 'NONE' | 'HARD_INSTANT' | 'LOCAL_DATE_EOD',
              dueAt: taskRow.dueAt ? taskRow.dueAt.toISOString() : null,
              dueLocalDate: taskRow.dueLocalDate ?? null,
              version: taskRow.version,
              subtasks: [],
            },
          ],
        });

        if (!edf.placedBlocks[0]) {
          return res.status(409).json({
            error: 'Not enough open capacity today to fit this task without conflict.',
            infeasibilityKind: edf.infeasibilityKind,
          });
        }
        startMs = new Date(edf.placedBlocks[0].startAt).getTime();
        endMs = new Date(edf.placedBlocks[0].endAt).getTime();
      }

      const [block] = await db.transaction(async (tx) => {
        const [blk] = await tx
          .insert(scheduleBlocks)
          .values({
            ownerUid: uid,
            taskId: taskRow.id,
            startAt: new Date(startMs),
            endAt: new Date(endMs),
            originIanaTz: userRow.ianaTimezone,
            localWallStart: formatTimeShort(startMs),
            status: 'SCHEDULED',
            isLocked: parsed.data.isLocked,
            scheduleVersion: userRow.scheduleVersion,
          })
          .returning();

        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(startMs),
          endAt: new Date(endMs),
          kind: 'TASK_BLOCK',
          scheduleBlockId: blk.id,
          isActive: true,
        });

        await tx
          .update(tasks)
          .set({ status: 'SCHEDULED', updatedAt: new Date() })
          .where(and(eq(tasks.id, taskRow.id), eq(tasks.ownerUid, uid)));

        return [blk];
      });

      res.status(201).json(block);
    } catch (error) {
      return sendSafeServerError(res, 'blocks.schedule', error, 'Failed to schedule task');
    }
  });

  app.post('/api/checkin', requireAuth, rateLimit(80, 60_000), async (req: AuthRequest, res) => {
    const parsed = CheckInActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid check-in action' });
    }
    try {
      const uid = req.user!.uid;
      const [blk] = await db
        .select()
        .from(scheduleBlocks)
        .where(and(eq(scheduleBlocks.id, parsed.data.blockId), eq(scheduleBlocks.ownerUid, uid)));

      if (!blk) {
        if (parsed.data.taskId) {
          const [fallbackTask] = await db
            .select()
            .from(tasks)
            .where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.ownerUid, uid)));
          if (fallbackTask) {
            if (parsed.data.action === 'COMPLETED') {
              await db.transaction(async (tx) => {
                await tx
                  .update(scheduleBlocks)
                  .set({ status: 'COMPLETED' })
                  .where(and(eq(scheduleBlocks.taskId, fallbackTask.id), eq(scheduleBlocks.ownerUid, uid)));
                await tx
                  .update(tasks)
                  .set({ status: 'COMPLETED', remainingMinutes: 0, updatedAt: new Date() })
                  .where(and(eq(tasks.id, fallbackTask.id), eq(tasks.ownerUid, uid)));
              });
            } else if (parsed.data.action === 'PARTWAY') {
              const rem = parsed.data.remainingMinutes ?? 30;
              await db
                .update(tasks)
                .set({ remainingMinutes: rem, updatedAt: new Date() })
                .where(and(eq(tasks.id, fallbackTask.id), eq(tasks.ownerUid, uid)));
            } else {
              await db
                .update(scheduleBlocks)
                .set({ status: 'MISSED' })
                .where(and(eq(scheduleBlocks.taskId, fallbackTask.id), eq(scheduleBlocks.ownerUid, uid)));
            }
            return res.json({ ok: true, reconciledByTask: true });
          }
        }
        return res.status(404).json({ error: 'Block not found' });
      }

      if (parsed.data.action === 'COMPLETED') {
        await db.transaction(async (tx) => {
          await tx
            .update(scheduleBlocks)
            .set({ status: 'COMPLETED' })
            .where(and(eq(scheduleBlocks.id, blk.id), eq(scheduleBlocks.ownerUid, uid)));
          await tx
            .update(tasks)
            .set({ status: 'COMPLETED', remainingMinutes: 0, updatedAt: new Date() })
            .where(and(eq(tasks.id, blk.taskId), eq(tasks.ownerUid, uid)));
        });
      } else if (parsed.data.action === 'PARTWAY') {
        const rem = parsed.data.remainingMinutes ?? 30;
        await db
          .update(tasks)
          .set({ remainingMinutes: rem, updatedAt: new Date() })
          .where(and(eq(tasks.id, blk.taskId), eq(tasks.ownerUid, uid)));
      } else {
        await db
          .update(scheduleBlocks)
          .set({ status: 'MISSED' })
          .where(and(eq(scheduleBlocks.id, blk.id), eq(scheduleBlocks.ownerUid, uid)));
      }

      res.json({ ok: true });
    } catch (error) {
      return sendSafeServerError(res, 'checkin.process', error, 'Failed to process check-in');
    }
  });

  app.post('/api/recovery/apply', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    const parsed = ApplyRecoverySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid recovery plan', issues: parsed.error.issues });
    }
    try {
      const result = await applyRecoveryPlanInDb(req.user!.uid, parsed.data);
      if ('error' in result) {
        return res.status(result.status).json(result);
      }
      res.json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'recovery.apply', error, 'Failed to apply recovery plan');
    }
  });

  app.post('/api/decisions/:id/undo', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Decision record not found' });
      }
      const result = await undoDecisionInDb(req.user!.uid, req.params.id);
      if ('error' in result) {
        return res.status(result.status).json(result);
      }
      res.json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'decisions.undo', error, 'Failed to undo decision');
    }
  });

  app.patch('/api/settings', requireAuth, rateLimit(40, 60_000), async (req: AuthRequest, res) => {
    const parsed = UpdateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid settings update', issues: parsed.error.issues });
    }
    try {
      const d = parsed.data;
      if (
        d.workStartMinutes !== undefined &&
        d.workEndMinutes !== undefined &&
        d.workEndMinutes <= d.workStartMinutes + 60
      ) {
        return res.status(400).json({ error: 'Working window must be at least 1 hour.' });
      }
      const [updated] = await db
        .update(users)
        .set({ ...d, updatedAt: new Date() })
        .where(eq(users.uid, req.user!.uid))
        .returning();
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'settings.update', error, 'Failed to update settings');
    }
  });

  // --- REPEATING LIFE TIMETABLE ROUTINE ROUTES (PRO-ONLY) ---
  app.get('/api/routines', requireAuth, requirePro, async (req: AuthRequest, res) => {
    try {
      const items = await listRoutinesInDb(req.user!.uid);
      res.json({ routines: items });
    } catch (error) {
      return sendSafeServerError(res, 'routines.list', error, 'Failed to load routines');
    }
  });

  app.post('/api/routines', requireAuth, requirePro, rateLimit(40, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine slot', issues: parsed.error.issues });
    }
    try {
      const created = await createRoutineInDb(req.user!.uid, {
        ...parsed.data,
        sortOrder: parsed.data.sortOrder ?? 0,
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'routines.create', error, 'Failed to save routine');
    }
  });

  app.put('/api/routines', requireAuth, requirePro, rateLimit(20, 60_000), async (req: AuthRequest, res) => {
    const parsed = ReplaceRoutinesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine preset', issues: parsed.error.issues });
    }
    try {
      const replaced = await replaceRoutinesInDb(
        req.user!.uid,
        parsed.data.routines.map((r, idx) => ({ ...r, sortOrder: r.sortOrder ?? idx }))
      );
      res.json({ routines: replaced });
    } catch (error) {
      return sendSafeServerError(res, 'routines.replace', error, 'Failed to save routine preset');
    }
  });

  app.patch('/api/routines/:id', requireAuth, requirePro, async (req: AuthRequest, res) => {
    const parsed = UpdateRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine update', issues: parsed.error.issues });
    }
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Routine slot not found' });
      }
      const updated = await updateRoutineInDb(req.user!.uid, req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Routine slot not found' });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'routines.update', error, 'Failed to update routine');
    }
  });

  app.delete('/api/routines/:id', requireAuth, requirePro, async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Routine slot not found' });
      }
      const removed = await deleteRoutineInDb(req.user!.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: 'Routine slot not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'routines.delete', error, 'Failed to delete routine');
    }
  });

  // --- DAILY HABITS (PRO-ONLY), COMPLETION LOGS, FOCUS SESSIONS & SYNCED RULES ---
  app.post('/api/habits', requireAuth, requirePro, rateLimit(40, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateHabitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid habit data', issues: parsed.error.issues });
    }
    try {
      const created = await createHabitInDb(req.user!.uid, {
        ...parsed.data,
        reminderMinutes: parsed.data.reminderMinutes ?? null,
        sortOrder: parsed.data.sortOrder ?? 0,
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'habits.create', error, 'Failed to create habit');
    }
  });

  app.patch('/api/habits/:id', requireAuth, requirePro, async (req: AuthRequest, res) => {
    const parsed = UpdateHabitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid habit update', issues: parsed.error.issues });
    }
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Habit not found' });
      }
      const updated = await updateHabitInDb(req.user!.uid, req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Habit not found' });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'habits.update', error, 'Failed to update habit');
    }
  });

  app.delete('/api/habits/:id', requireAuth, requirePro, async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Habit not found' });
      }
      const removed = await deleteHabitInDb(req.user!.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: 'Habit not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'habits.delete', error, 'Failed to delete habit');
    }
  });

  app.post('/api/habits/log', requireAuth, requirePro, rateLimit(120, 60_000), async (req: AuthRequest, res) => {
    const parsed = ToggleHabitLogSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid habit log request', issues: parsed.error.issues });
    }
    try {
      const result = await toggleHabitLogInDb(req.user!.uid, parsed.data);
      res.json(result);
    } catch (error) {
      return sendSafeServerError(res, 'habits.log', error, 'Failed to update habit log');
    }
  });

  app.post('/api/focus-sessions', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = RecordFocusSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid focus session data', issues: parsed.error.issues });
    }
    try {
      const created = await recordFocusSessionInDb(req.user!.uid, {
        ...parsed.data,
        taskId: parsed.data.taskId ?? null,
        routineId: parsed.data.routineId ?? null,
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'focus_sessions.create', error, 'Failed to save focus session');
    }
  });

  app.post('/api/memory-facts', requireAuth, rateLimit(40, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateMemoryFactSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid rule text', issues: parsed.error.issues });
    }
    try {
      const created = await createMemoryFactInDb(
        req.user!.uid,
        parsed.data.category,
        parsed.data.text
      );
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'memory_facts.create', error, 'Failed to save rule');
    }
  });

  app.delete('/api/memory-facts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Rule not found' });
      }
      const removed = await deleteMemoryFactInDb(req.user!.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: 'Rule not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'memory_facts.delete', error, 'Failed to delete rule');
    }
  });

  app.post('/api/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
    if (!vapidConfig.configured) {
      return res.status(503).json({ error: 'Web Push notifications are not configured on this server.' });
    }
    const parsed = PushSubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid push subscription' });
    }
    try {
      await savePushSubscription(
        req.user!.uid,
        parsed.data.endpoint,
        parsed.data.keys.p256dh,
        parsed.data.keys.auth,
        req.header('user-agent') || ''
      );
      res.status(201).json({ subscribed: true });
    } catch (error) {
      return sendSafeServerError(res, 'push.subscribe', error, 'Failed to store push subscription');
    }
  });

  app.post('/api/push/test', requireAuth, rateLimit(10, 60_000), async (req: AuthRequest, res) => {
    if (!vapidConfig.configured) {
      return res.status(503).json({ error: 'Web Push notifications are not configured on this server.' });
    }
    try {
      const subs = await getUserPushSubscriptions(req.user!.uid);
      if (subs.length === 0) {
        return res.status(404).json({ error: 'No active push subscription registered for this device.' });
      }
      let sent = 0;
      for (const s of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({
              title: 'Prioritize 2.0 Reminder',
              body: 'Your upcoming focus block is ready when you are.',
            })
          );
          sent += 1;
        } catch (pushErr) {
          console.warn('Web Push dispatch error:', (pushErr as { statusCode?: number }).statusCode);
        }
      }
      res.json({ sent });
    } catch (error) {
      return sendSafeServerError(res, 'push.test', error, 'Failed to send test push');
    }
  });

  app.get('/api/account/export', requireAuth, rateLimit(5, 3600_000), async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@prioritize.day`;
      const data = await exportUserAccountData(uid, email);
      res.setHeader('Content-Disposition', 'attachment; filename="prioritize-export.json"');
      res.json(data);
    } catch (error) {
      return sendSafeServerError(res, 'account.export', error, 'Failed to export data');
    }
  });

  app.delete(
    '/api/account',
    requireAuth,
    rateLimit(5, 3600_000, 'account-delete'),
    createAccountDeletionHandler()
  );

  // Authenticated Auth-Verify, Execution Feedback & Gemini Search Grounding routes
  registerAiRoutes(app, rateLimit);

  // Stripe Billing & In-App Feedback routes
  registerBillingAndFeedbackRoutes(app, rateLimit);

  // Public Store-Compliant Legal & Account Deletion pages (/privacy, /terms, /delete-account)
  registerStoreLegalPages(app, { appUrl: runtimeConfig.appUrl });

  // Standalone Web Standard endpoints (/robots.txt, /sitemap.xml, /.well-known/security.txt)
  registerWebStandardRoutes(app, {
    appUrl: runtimeConfig.appUrl,
    securityContact: runtimeConfig.securityContact,
  });

  // Exact-once Autopilot Web Push dispatcher (idempotent via PostgreSQL push_dispatch_logs)
  const dispatchAutopilotPushes = createAutopilotDispatcher({
    getAllTargets: getAllAutopilotPushTargets,
    claimSlot: claimPushDispatchSlot,
    sendPush: (subscription, payload) => webpush.sendNotification(subscription, payload),
    deleteExpiredSubscription: deletePushSubscriptionById,
  });

  // Authenticated Cloud Scheduler endpoint for exact-once alarm push dispatch
  app.post('/api/internal/dispatch-alarms', async (req, res) => {
    const authResult = await verifySchedulerRequest(req, process.env);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!vapidConfig.configured) {
      return res.status(503).json({ error: 'Web Push notifications are not configured on this server.' });
    }
    const metrics = await dispatchAutopilotPushes();
    res.json({
      ok: true,
      dispatched: metrics.sentCount,
      metrics,
    });
  });

  // In-process scheduler NEVER runs in production; strictly opt-in in development
  let devPushTimer: ReturnType<typeof setInterval> | null = null;
  if (shouldRunInProcessScheduler(process.env)) {
    devPushTimer = setInterval(() => {
      void dispatchAutopilotPushes();
    }, 60_000);
    if (typeof devPushTimer.unref === 'function') {
      devPushTimer.unref();
    }
  }

  // --- VITE / STATIC SPA SERVING ---
  if (process.env.NODE_ENV !== 'production') {
    // HMR is disabled behind the Cloud Run proxy; serve a lightweight /@vite/client shim
    // that provides CSS style injection and no-op hot-context APIs without opening a WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configLoader: 'native',
      cacheDir: path.join(os.tmpdir(), `prioritize-vite-cache-${process.getuid?.() ?? 'dev'}`),
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // Unknown API paths return clean JSON 404 rather than SPA HTML
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'API route not found' });
    });

    const distPath = resolveProductionDistPath();
    const indexHtmlPath = path.join(distPath, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf-8')
      : null;

    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            // Vite emits content-hashed filenames under /assets/
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            normalized.endsWith('/index.html') ||
            normalized.endsWith('/sw.js') ||
            normalized.endsWith('/registerSW.js') ||
            normalized.endsWith('/manifest.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else {
            res.setHeader('Cache-Control', 'public, max-age=3600');
          }
        },
      })
    );

    app.get('*', (req, res) => {
      // Missing static asset files (e.g. /assets/missing.js, /missing.png) must return 404, not SPA HTML
      if (isStaticAssetRequestPath(req.path)) {
        return res.status(404).json({ error: 'Asset not found' });
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      if (cachedIndexHtml) {
        const origin = resolveCanonicalOrigin(runtimeConfig.appUrl, req);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.send(injectCanonicalHtmlMetadata(cachedIndexHtml, origin, req.path));
      }
      return res.sendFile(indexHtmlPath);
    });
  }

  // Fallback Express error handler for unexpected middleware errors (e.g. malformed JSON)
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
  const wss = attachLiveVoiceServer(httpServer, { allowedOrigins });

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
    logStructured('INFO', 'server_started', {
      port: PORT,
      mode: isProduction ? 'production' : 'development',
      database: runtimeConfig.summary.database,
      integrations: runtimeConfig.summary.integrations,
      vapidConfigured: vapidConfig.configured,
      vapidEphemeralDevKey: vapidConfig.isEphemeralDevKey,
      warnings: runtimeConfig.summary.warnings,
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
