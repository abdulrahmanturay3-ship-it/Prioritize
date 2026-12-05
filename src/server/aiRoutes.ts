import crypto from 'crypto';
import type { IncomingMessage, Server as HttpServer } from 'http';
import type express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
} from '@google/genai';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  requirePro,
  verifyProEntitlementForUid,
  type BillingRecordLookup,
} from '../middleware/proAuth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  createExecutionFeedbackInDb,
  createRoutineInDb,
  createTaskInDb,
  getUserBillingRecord,
  getWorkspaceState,
} from '../db/repository.ts';
import { AiSearchSchema, CreateExecutionFeedbackSchema } from '../shared/schemas.ts';
import {
  extractSafeGroundingSources,
  extractSuggestedStepsFromText,
} from '../domain/aiHelpers.ts';
import { formatMinutesTo12h, parseHHMMToMinutes } from '../domain/blueprint.ts';
import type { Priority, RoutineCategory } from '../domain/types.ts';
import {
  acquireLiveSessionSlot,
  consumeAndReserveAiQuota,
  loadAiQuotaConfig,
  reconcileAiTokenReservation,
  refreshLiveSessionSlot,
  releaseLiveSessionSlot,
  type AiQuotaConfig,
  type AiQuotaStore,
} from './aiQuota.ts';
import {
  buildAllowedOrigins,
  isAllowedWebSocketOrigin,
  sendSafeServerError,
} from './security.ts';
import { logStructured } from './lifecycle.ts';

function hashUidForLog(uid: string): string {
  return uid ? crypto.createHash('sha256').update(uid).digest('hex').slice(0, 12) : 'anonymous';
}

type RateLimiterFactory = (
  maxRequests: number,
  windowMs: number,
  scope?: string
) => (req: AuthRequest, res: express.Response, next: express.NextFunction) => unknown;

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
    },
  });
}

export function registerAiRoutes(app: express.Express, rateLimit: RateLimiterFactory) {
  // Verified Firebase Auth + Cloud SQL identity verification endpoint
  app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@prioritize.day`;
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const workspace = await getWorkspaceState(uid, email, name);
      res.json({
        uid: workspace.user.uid,
        email: workspace.user.email,
        displayName: workspace.user.displayName,
        hasCompletedOnboarding: workspace.user.hasCompletedOnboarding,
        planTier: workspace.user.planTier ?? 'FREE',
      });
    } catch (error) {
      return sendSafeServerError(res, 'auth.me', error, 'Failed to verify account');
    }
  });

  // Persist post-task execution check-in feedback into PostgreSQL
  app.post(
    '/api/execution-feedback',
    requireAuth,
    rateLimit(60, 60_000, 'execution-feedback'),
    async (req: AuthRequest, res) => {
      const parsed = CreateExecutionFeedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        return res
          .status(400)
          .json({ error: 'Invalid execution feedback payload', issues: parsed.error.issues });
      }
      try {
        const record = await createExecutionFeedbackInDb(req.user!.uid, parsed.data);
        res.status(201).json(record);
      } catch (error) {
        return sendSafeServerError(res, 'execution_feedback.create', error, 'Failed to save feedback');
      }
    }
  );

  // Real-time Google Search grounded research & task breakdown (Pro-only + PostgreSQL quota protected)
  app.post(
    '/api/ai/search',
    requireAuth,
    requirePro,
    rateLimit(10, 60_000, 'ai-search-burst'),
    async (req: AuthRequest, res) => {
      const parsed = AiSearchSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Please enter a topic or question to research.' });
      }

      const ai = createGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Google Search planning is unavailable right now because GEMINI_API_KEY is not configured.',
        });
      }

      const uid = req.user!.uid;
      const quotaConfig = loadAiQuotaConfig();
      const { query, todayKey } = parsed.data;
      let reservationId: string | undefined;
      let usageDate = '';
      let reservedTokens = 0;

      try {
        const email = req.user!.email || `${uid}@prioritize.day`;
        const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
        const workspace = await getWorkspaceState(uid, email, name);

        const userContext = [
          `Today: ${todayKey}`,
          `User: ${workspace.user.displayName}${workspace.user.careerTitle ? ` (${workspace.user.careerTitle})` : ''}`,
          workspace.user.hobbies?.length ? `Hobbies: ${workspace.user.hobbies.join(', ')}` : '',
        ]
          .filter(Boolean)
          .join('\n');

        const promptText = `${userContext}\n\nResearch and create a practical action plan for:\n${query}`;

        let quota;
        try {
          quota = await consumeAndReserveAiQuota(uid, 'search', {
            promptChars: promptText.length,
            maxOutputTokens: quotaConfig.maxOutputTokens.search,
            config: quotaConfig,
          });
        } catch (quotaErr) {
          console.error('AI quota check failed (fail-closed):', {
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
                : 'Daily AI research limit reached. Your allowance resets at 00:00 UTC.',
            code: 'AI_QUOTA_EXCEEDED',
            reason: quota.reason,
            retryAfterSeconds: quota.retryAfterSeconds,
          });
        }

        reservationId = quota.reservationId;
        usageDate = quota.usageDate;
        reservedTokens = quota.reservedTokens;

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptText,
          config: {
            maxOutputTokens: quotaConfig.maxOutputTokens.search,
            systemInstruction:
              'You are a concise, up-to-date research and task planning assistant inside Prioritize. Use Google Search to gather current, accurate facts, deadlines, or steps. Reply in plain everyday English with a short summary paragraph followed by 3 to 5 numbered actionable steps the user can turn directly into tasks (include realistic durations like 30m or 45m). Never use em-dashes.',
            tools: [{ googleSearch: {} }],
          },
        });

        const totalTokens = response.usageMetadata?.totalTokenCount;
        await reconcileAiTokenReservation(uid, 'search', reservationId, {
          usageDate,
          status: 'completed',
          actualTokens: typeof totalTokens === 'number' && totalTokens > 0 ? totalTokens : null,
          conservativeFallbackTokens: reservedTokens,
        }).catch(() => {});
        reservationId = undefined;

        const reply =
          (response.text ?? '').trim() ||
          'I could not find enough up-to-date details for that query. Try phrasing it slightly differently.';

        const groundingChunks =
          response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const sources = extractSafeGroundingSources(groundingChunks);
        const suggestedSteps = extractSuggestedStepsFromText(reply);

        res.json({
          reply,
          sources,
          suggestedSteps,
        });
      } catch (error) {
        if (reservationId && usageDate) {
          await reconcileAiTokenReservation(uid, 'search', reservationId, {
            usageDate,
            status: 'failed',
            actualTokens: 0,
          }).catch(() => {});
        }
        console.error('AI grounded search error:', (error as Error).message);
        res.status(502).json({
          error: 'Could not complete live web research right now. Please try again shortly.',
        });
      }
    }
  );
}

const liveVoiceTools: FunctionDeclaration[] = [
  {
    name: 'add_task',
    description:
      'Create and book a task onto the user timeline in the database. Always call this immediately when the user asks to add, book, or schedule any task or appointment.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Clear concise task title.' },
        estimateMinutes: {
          type: Type.INTEGER,
          description: 'Estimated duration in minutes (15 to 240). Defaults to 30.',
        },
        priority: {
          type: Type.STRING,
          description: 'One of LOW, MEDIUM, HIGH.',
        },
        startTime: {
          type: Type.STRING,
          description:
            'Optional requested start time in 24-hour HH:MM format (e.g. "15:00" for 3:00 PM or "09:30" for 9:30 AM). Omit to auto-place in the next open non-conflicting slot.',
        },
        dateKey: {
          type: Type.STRING,
          description: 'Optional target date in YYYY-MM-DD format. Defaults to today.',
        },
        scheduleNow: {
          type: Type.BOOLEAN,
          description: 'True to book onto the timeline immediately. Defaults to true.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'add_routine',
    description:
      'Add a repeating daily essential or routine (such as wake up, workout, breakfast, lunch, dinner, or study block) that repeats automatically without being overridden by other tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Routine name, e.g. Breakfast or Workout.' },
        startTime: {
          type: Type.STRING,
          description: 'Start time in 24-hour HH:MM format (e.g. "10:30" or "15:00").',
        },
        durationMinutes: {
          type: Type.INTEGER,
          description: 'Duration in minutes (15 to 240). Defaults to 30.',
        },
        category: {
          type: Type.STRING,
          description: 'One of WORKOUT, DEEP_WORK, BUSINESS, CREATIVE, MEAL, WIND_DOWN, MEETING, OTHER.',
        },
        daysOfWeek: {
          type: Type.ARRAY,
          items: { type: Type.INTEGER },
          description: 'Array of weekdays 0 (Sun) through 6 (Sat). Defaults to every day [0,1,2,3,4,5,6].',
        },
      },
      required: ['title', 'startTime'],
    },
  },
  {
    name: 'list_today_tasks',
    description: 'Read the user current open tasks and daily essentials so you can give an accurate spoken update and avoid conflicts.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
];

interface LiveClientAuthMsg {
  type: 'auth';
  token?: string;
  todayKey?: string;
}

interface LiveClientAudioMsg {
  type: 'audio';
  data?: string;
}

interface LiveClientTextMsg {
  type: 'text';
  text?: string;
}

type LiveClientMessage = LiveClientAuthMsg | LiveClientAudioMsg | LiveClientTextMsg;

export interface LiveVoiceServerDeps {
  allowedOrigins?: Set<string>;
  verifyIdToken?: (token: string) => Promise<{ uid: string; email?: string; name?: unknown }>;
  lookupBillingRecord?: BillingRecordLookup;
  quotaStore?: AiQuotaStore;
  quotaConfig?: AiQuotaConfig;
  createGemini?: () => GoogleGenAI | null;
}

export function attachLiveVoiceServer(httpServer: HttpServer, deps: LiveVoiceServerDeps = {}) {
  const allowedOrigins = deps.allowedOrigins ?? buildAllowedOrigins();
  const verifyToken =
    deps.verifyIdToken ?? ((token: string) => adminAuth.verifyIdToken(token));
  const lookupBilling = deps.lookupBillingRecord ?? getUserBillingRecord;
  const geminiFactory = deps.createGemini ?? createGeminiClient;

  const wss = new WebSocketServer({
    server: httpServer,
    path: '/api/live',
    maxPayload: 2 * 1024 * 1024,
    verifyClient: (info: { origin: string; req: IncomingMessage; secure: boolean }, done) => {
      if (!isAllowedWebSocketOrigin(info.req, allowedOrigins)) {
        done(false, 403, 'Origin not allowed');
        return;
      }
      done(true);
    },
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let isAuthenticated = false;
    let closed = false;
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let authedUid = '';
    let authedEmail = '';
    let authedName: string | undefined;
    let activeTodayKey = new Date().toISOString().slice(0, 10);
    const sessionId = crypto.randomUUID();
    let sessionSlotAcquired = false;
    let sessionHeartbeat: ReturnType<typeof setInterval> | null = null;
    let sessionDurationTimeout: ReturnType<typeof setTimeout> | null = null;
    let liveReservationId: string | undefined;
    let liveUsageDate = '';
    let liveReservedTokens = 0;
    let liveSessionConnected = false;
    let liveReportedTokens = 0;

    const safeSend = (payload: Record<string, unknown>) => {
      if (closed || clientWs.readyState !== WebSocket.OPEN) return;
      try {
        clientWs.send(JSON.stringify(payload));
      } catch {
        // Ignore broken pipe writes
      }
    };

    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (sessionHeartbeat) {
        clearInterval(sessionHeartbeat);
        sessionHeartbeat = null;
      }
      if (sessionDurationTimeout) {
        clearTimeout(sessionDurationTimeout);
        sessionDurationTimeout = null;
      }
      if (liveReservationId && authedUid && liveUsageDate) {
        const resId = liveReservationId;
        liveReservationId = undefined;
        void reconcileAiTokenReservation(authedUid, 'live', resId, {
          usageDate: liveUsageDate,
          status: liveSessionConnected ? 'completed' : 'failed',
          actualTokens: liveReportedTokens > 0 ? liveReportedTokens : null,
          conservativeFallbackTokens: liveSessionConnected ? liveReservedTokens : 0,
          store: deps.quotaStore,
        }).catch(() => {});
      }
      if (sessionSlotAcquired) {
        sessionSlotAcquired = false;
        void releaseLiveSessionSlot(sessionId, { store: deps.quotaStore }).catch(() => {});
      }
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    };

    const authTimeout = setTimeout(() => {
      if (!isAuthenticated && !closed) {
        safeSend({ type: 'error', code: 'AUTH_TIMEOUT', message: 'Authentication timed out.' });
        clientWs.close(4001, 'Auth timeout');
        cleanup();
      }
    }, 10_000);

    clientWs.on('close', (code) => {
      clearTimeout(authTimeout);
      if (isAuthenticated) {
        logStructured('INFO', 'live_voice_disconnected', {
          sessionId,
          uidHash: hashUidForLog(authedUid),
          closeCode: code,
          connectedToGemini: liveSessionConnected,
        });
      }
      cleanup();
    });

    clientWs.on('error', (err) => {
      clearTimeout(authTimeout);
      logStructured('WARNING', 'live_voice_socket_error', {
        sessionId,
        uidHash: hashUidForLog(authedUid),
        code: (err as NodeJS.ErrnoException)?.code ?? 'ws_error',
      });
      cleanup();
    });

    clientWs.on('message', async (raw) => {
      let msg: LiveClientMessage;
      try {
        msg = JSON.parse(raw.toString()) as LiveClientMessage;
      } catch {
        safeSend({ type: 'error', message: 'Invalid message format.' });
        return;
      }

      if (!isAuthenticated) {
        if (msg.type !== 'auth' || typeof msg.token !== 'string' || !msg.token.trim()) {
          safeSend({
            type: 'error',
            code: 'UNAUTHORIZED',
            message: 'Sign in with Google to start a live voice session.',
          });
          clientWs.close(4001, 'Unauthorized');
          cleanup();
          return;
        }

        try {
          const decoded = await verifyToken(msg.token.trim());
          authedUid = decoded.uid;
          authedEmail = decoded.email || `${decoded.uid}@prioritize.day`;
          authedName = typeof decoded.name === 'string' ? decoded.name : undefined;
          if (typeof msg.todayKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(msg.todayKey)) {
            activeTodayKey = msg.todayKey;
          }
          clearTimeout(authTimeout);

          // Server-side authoritative Pro entitlement verification
          const entitlement = await verifyProEntitlementForUid(authedUid, lookupBilling);
          if (!entitlement.allowed) {
            safeSend({
              type: 'error',
              code: 'PRO_REQUIRED',
              message: 'Prioritize Pro subscription is required for Live Voice.',
            });
            clientWs.close(4403, 'Pro subscription required');
            cleanup();
            return;
          }

          // PostgreSQL-backed concurrent WebSocket session limit
          const quotaConfig = deps.quotaConfig ?? loadAiQuotaConfig();
          const slot = await acquireLiveSessionSlot(authedUid, sessionId, {
            config: quotaConfig,
            store: deps.quotaStore,
          });
          if (!slot.allowed) {
            safeSend({
              type: 'error',
              code: 'CONCURRENT_SESSION_LIMIT',
              message: 'You already have an active Live Voice session open. Close it before starting another.',
            });
            clientWs.close(4429, 'Concurrent live session limit reached');
            cleanup();
            return;
          }
          sessionSlotAcquired = true;

          // PostgreSQL-backed daily AI usage & token budget reservation check
          const quota = await consumeAndReserveAiQuota(authedUid, 'live', {
            config: quotaConfig,
            store: deps.quotaStore,
          });
          if (!quota.allowed) {
            safeSend({
              type: 'error',
              code: 'AI_QUOTA_EXCEEDED',
              message: 'Daily Live Voice allowance reached. Your allowance resets at 00:00 UTC.',
            });
            clientWs.close(4429, 'Daily live voice limit reached');
            cleanup();
            return;
          }
          liveReservationId = quota.reservationId;
          liveUsageDate = quota.usageDate;
          liveReservedTokens = quota.reservedTokens;

          const ai = geminiFactory();
          if (!ai) {
            safeSend({
              type: 'error',
              code: 'GEMINI_UNAVAILABLE',
              message: 'Live voice is unavailable right now because GEMINI_API_KEY is not configured.',
            });
            clientWs.close(1011, 'Gemini unavailable');
            cleanup();
            return;
          }

          isAuthenticated = true;

          // Periodically refresh PostgreSQL session TTL while socket remains open
          const refreshMs = Math.max(30_000, Math.floor(quotaConfig.liveSessionTtlMs / 3));
          sessionHeartbeat = setInterval(() => {
            if (closed || !sessionSlotAcquired) return;
            void refreshLiveSessionSlot(sessionId, {
              config: quotaConfig,
              store: deps.quotaStore,
            }).catch(() => {});
          }, refreshMs);
          if (typeof sessionHeartbeat.unref === 'function') {
            sessionHeartbeat.unref();
          }

          // Hard maximum duration cap so forgotten tabs cannot stream audio indefinitely
          sessionDurationTimeout = setTimeout(() => {
            if (closed) return;
            logStructured('INFO', 'live_voice_max_duration_reached', {
              sessionId,
              uidHash: hashUidForLog(authedUid),
              maxDurationMs: quotaConfig.liveMaxSessionDurationMs,
            });
            safeSend({
              type: 'error',
              code: 'SESSION_DURATION_LIMIT',
              message:
                'Live voice session reached its maximum length to protect your allowance. Tap to start a fresh session anytime.',
            });
            clientWs.close(4408, 'Max live session duration reached');
            cleanup();
          }, quotaConfig.liveMaxSessionDurationMs);
          if (typeof sessionDurationTimeout.unref === 'function') {
            sessionDurationTimeout.unref();
          }

          const workspace = await getWorkspaceState(authedUid, authedEmail, authedName);
          const openTasks = workspace.tasks
            .filter((t) => t.status !== 'COMPLETED' && t.status !== 'ARCHIVED')
            .slice(0, 10)
            .map((t) => `${t.title} (${t.remainingMinutes}m, ${t.priority})`);
          const activeRoutineSummary = (workspace.routines ?? [])
            .filter((r) => r.isActive)
            .slice(0, 10)
            .map((r) => `${r.title} at ${formatMinutesTo12h(r.startMinutes)} (${r.durationMinutes}m)`);

          const systemInstruction = [
            `You are Prioritize Live, a calm, proactive real-time voice planning partner for ${workspace.user.displayName}.`,
            `Today is ${activeTodayKey}. Active hours: ${formatMinutesTo12h(workspace.user.workStartMinutes)} to ${formatMinutesTo12h(workspace.user.workEndMinutes)}.`,
            workspace.user.careerTitle ? `Role: ${workspace.user.careerTitle}.` : '',
            activeRoutineSummary.length
              ? `Protected daily essentials & routines (never double-book over these unless asked): ${activeRoutineSummary.join('; ')}.`
              : '',
            openTasks.length
              ? `Current open tasks: ${openTasks.join('; ')}.`
              : 'Current open tasks: none yet.',
            'Keep spoken answers concise, warm, and natural (1 to 3 sentences).',
            'When the user asks to add, book, or schedule a task, IMMEDIATELY call add_task (pass startTime in 24h HH:MM if they gave a time) and speak back the exact confirmed time from the tool result.',
            'When the user tells you their recurring daily rhythm (e.g. breakfast at 10:30 AM, workout at 8 AM, lunch at 3 PM), IMMEDIATELY call add_routine so it repeats automatically.',
          ]
            .filter(Boolean)
            .join(' ');

          liveSession = await ai.live.connect({
            model: 'gemini-3.8-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Zephyr' },
                },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
              tools: [{ functionDeclarations: liveVoiceTools }],
            },
            callbacks: {
              onopen: () => {
                liveSessionConnected = true;
                logStructured('INFO', 'live_voice_connected', {
                  sessionId,
                  uidHash: hashUidForLog(authedUid),
                });
                safeSend({ type: 'ready', displayName: workspace.user.displayName });
              },
              onmessage: async (serverMsg: LiveServerMessage) => {
                if (closed) return;

                const usageTokens = serverMsg.usageMetadata?.totalTokenCount;
                if (typeof usageTokens === 'number' && usageTokens > 0) {
                  // Track highest cumulative or aggregate reported token usage for reconciliation on close
                  liveReportedTokens = Math.max(liveReportedTokens, Math.round(usageTokens));
                  const remainingBudgetForCall = Math.max(
                    quotaConfig.liveInitialTokenReservation,
                    quotaConfig.dailyTokenLimit - quota.usedTokens
                  );
                  if (liveReportedTokens > remainingBudgetForCall) {
                    logStructured('WARNING', 'live_voice_mid_session_token_cap', {
                      sessionId,
                      uidHash: hashUidForLog(authedUid),
                      liveReportedTokens,
                      remainingBudgetForCall,
                    });
                    safeSend({
                      type: 'error',
                      code: 'AI_QUOTA_EXCEEDED',
                      message:
                        'Daily AI usage allowance reached during this voice session. Your allowance resets at 00:00 UTC.',
                    });
                    clientWs.close(4429, 'Daily AI token limit reached');
                    cleanup();
                    return;
                  }
                }

                if (serverMsg.serverContent?.interrupted) {
                  safeSend({ type: 'interrupted' });
                }

                const inputText = serverMsg.serverContent?.inputTranscription?.text;
                if (inputText) {
                  safeSend({ type: 'inputTranscript', text: inputText });
                }

                const outputText = serverMsg.serverContent?.outputTranscription?.text;
                if (outputText) {
                  safeSend({ type: 'outputTranscript', text: outputText });
                }

                const parts = serverMsg.serverContent?.modelTurn?.parts ?? [];
                for (const part of parts) {
                  if (part.inlineData?.data) {
                    safeSend({
                      type: 'audio',
                      data: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                    });
                  }
                }

                if (serverMsg.serverContent?.turnComplete) {
                  safeSend({ type: 'turnComplete' });
                }

                if (serverMsg.toolCall?.functionCalls?.length && liveSession) {
                  const responses: Array<{
                    id?: string;
                    name: string;
                    response: Record<string, unknown>;
                  }> = [];

                  for (const fc of serverMsg.toolCall.functionCalls) {
                    const args = (fc.args ?? {}) as Record<string, unknown>;
                    if (fc.name === 'add_task') {
                      const title =
                        typeof args.title === 'string' && args.title.trim()
                          ? args.title.trim().slice(0, 140)
                          : 'New Voice Task';
                      const estimateMinutes = Math.min(
                        240,
                        Math.max(15, Math.round(Number(args.estimateMinutes) || 30))
                      );
                      const validPriorities = new Set<Priority>(['LOW', 'MEDIUM', 'HIGH']);
                      const priority: Priority = validPriorities.has(args.priority as Priority)
                        ? (args.priority as Priority)
                        : 'MEDIUM';
                      const scheduleNow = args.scheduleNow !== false;
                      const rawDate =
                        typeof args.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.dateKey.trim())
                          ? args.dateKey.trim()
                          : activeTodayKey;
                      const rawStartTime =
                        typeof args.startTime === 'string' && /^\d{1,2}:\d{2}$/.test(args.startTime.trim())
                          ? args.startTime
                              .trim()
                              .split(':')
                              .map((p) => p.padStart(2, '0'))
                              .join(':')
                          : undefined;

                      try {
                        const created = await createTaskInDb(authedUid, {
                          title,
                          notes: 'Booked via Prioritize Live Voice',
                          priority,
                          estimateMinutes,
                          splittable: false,
                          minChunkMinutes: 30,
                          deadlineKind: 'LOCAL_DATE_EOD',
                          dueLocalDate: rawDate,
                          scheduleNow,
                          dateKey: rawDate,
                          scheduledDateKey: rawDate,
                          preferredStartTime: rawStartTime,
                        });
                        if ('error' in created) {
                          responses.push({
                            id: fc.id,
                            name: fc.name,
                            response: { ok: false, error: created.error },
                          });
                        } else {
                          const timeNote = created.data.scheduledStartLabel
                            ? ` at ${created.data.scheduledStartLabel}`
                            : '';
                          safeSend({
                            type: 'workspace_updated',
                            summary: `Booked "${title}" (${estimateMinutes}m)${timeNote}`,
                          });
                          responses.push({
                            id: fc.id,
                            name: fc.name,
                            response: {
                              ok: true,
                              title,
                              estimateMinutes,
                              placedOnTimeline: created.data.placed,
                              scheduledStart: created.data.scheduledStartLabel,
                              conflictNote: created.data.conflictNote,
                            },
                          });
                        }
                      } catch {
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: {
                            ok: false,
                            error: 'Could not save task right now',
                          },
                        });
                      }
                    } else if (fc.name === 'add_routine') {
                      const title =
                        typeof args.title === 'string' && args.title.trim()
                          ? args.title.trim().slice(0, 120)
                          : 'Daily Routine';
                      const rawStart =
                        typeof args.startTime === 'string' && /^\d{1,2}:\d{2}$/.test(args.startTime.trim())
                          ? args.startTime
                              .trim()
                              .split(':')
                              .map((p) => p.padStart(2, '0'))
                              .join(':')
                          : '09:00';
                      const startMinutes = parseHHMMToMinutes(rawStart);
                      const durationMinutes = Math.min(
                        240,
                        Math.max(15, Math.round(Number(args.durationMinutes) || 30))
                      );
                      const validCats = new Set<RoutineCategory>([
                        'WORKOUT',
                        'DEEP_WORK',
                        'BUSINESS',
                        'CREATIVE',
                        'MEAL',
                        'WIND_DOWN',
                        'MEETING',
                        'OTHER',
                      ]);
                      const category: RoutineCategory = validCats.has(args.category as RoutineCategory)
                        ? (args.category as RoutineCategory)
                        : 'OTHER';
                      const rawDays = Array.isArray(args.daysOfWeek)
                        ? args.daysOfWeek
                            .map((d) => Number(d))
                            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
                        : [0, 1, 2, 3, 4, 5, 6];
                      const daysOfWeek = rawDays.length > 0 ? rawDays : [0, 1, 2, 3, 4, 5, 6];

                      try {
                        const created = await createRoutineInDb(authedUid, {
                          title,
                          kind: category === 'MEAL' || category === 'WORKOUT' || category === 'WIND_DOWN' ? 'EVENT' : 'TASK',
                          category,
                          startMinutes,
                          durationMinutes,
                          daysOfWeek,
                          alarmEnabled: true,
                          warnBeforeMinutes: 5,
                          isActive: true,
                          sortOrder: 0,
                        });
                        const label = formatMinutesTo12h(created.startMinutes);
                        safeSend({
                          type: 'workspace_updated',
                          summary: `Saved daily routine "${created.title}" at ${label}`,
                        });
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: {
                            ok: true,
                            title: created.title,
                            startTime: label,
                            durationMinutes: created.durationMinutes,
                          },
                        });
                      } catch {
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: {
                            ok: false,
                            error: 'Could not save routine right now',
                          },
                        });
                      }
                    } else if (fc.name === 'list_today_tasks') {
                      try {
                        const fresh = await getWorkspaceState(authedUid, authedEmail, authedName);
                        const active = fresh.tasks
                          .filter((t) => t.status !== 'COMPLETED' && t.status !== 'ARCHIVED')
                          .slice(0, 12)
                          .map((t) => ({
                            title: t.title,
                            status: t.status,
                            remainingMinutes: t.remainingMinutes,
                            priority: t.priority,
                          }));
                        const routines = (fresh.routines ?? [])
                          .filter((r) => r.isActive)
                          .slice(0, 10)
                          .map((r) => ({
                            title: r.title,
                            startTime: formatMinutesTo12h(r.startMinutes),
                            durationMinutes: r.durationMinutes,
                          }));
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: { tasks: active, routines, count: active.length },
                        });
                      } catch {
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: { tasks: [], routines: [], count: 0 },
                        });
                      }
                    }
                  }

                  if (responses.length > 0) {
                    try {
                      liveSession.sendToolResponse({ functionResponses: responses });
                    } catch {
                      // Session already closed
                    }
                  }
                }
              },
              onerror: (err: unknown) => {
                const errMsg =
                  err && typeof err === 'object' && 'message' in err
                    ? String((err as { message?: unknown }).message)
                    : 'Live voice connection error.';
                logStructured('ERROR', 'live_voice_upstream_error', {
                  sessionId,
                  uidHash: hashUidForLog(authedUid),
                });
                safeSend({ type: 'error', message: errMsg });
              },
              onclose: () => {
                if (!closed) {
                  safeSend({ type: 'closed' });
                  clientWs.close();
                  cleanup();
                }
              },
            },
          });
        } catch (err) {
          clearTimeout(authTimeout);
          logStructured('WARNING', 'live_voice_auth_failed', {
            sessionId,
            uidHash: hashUidForLog(authedUid),
            code: (err as { code?: string })?.code ?? 'auth_or_connect_error',
          });
          safeSend({
            type: 'error',
            code: 'AUTH_FAILED',
            message: 'Could not start live voice session. Please verify you are signed in and try again.',
          });
          clientWs.close(4001, 'Auth or connect failed');
          cleanup();
        }
        return;
      }

      if (!liveSession) return;

      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } catch {
          // Ignore send errors on closing session
        }
      } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
        try {
          liveSession.sendRealtimeInput({
            text: msg.text.trim().slice(0, 800),
          });
        } catch {
          // Ignore send errors on closing session
        }
      }
    });
  });

  return wss;
}
