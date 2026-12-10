import type express from 'express';
import { type FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { requireAuth, type AuthRequest, type RateLimitFn } from '../middleware/auth.ts';
import { getWorkspaceState } from '../../src/db/repository.ts';
import { JarvisCommandSchema } from '../../src/shared/schemas.ts';
import { formatDurationHuman } from '../../src/domain/scheduler.ts';
import { formatMinutesTo12h } from '../../src/domain/blueprint.ts';
import type { JarvisProposedAction } from '../../src/domain/jarvisEngine.ts';
import type { HabitCategory, Priority, RoutineCategory } from '../../src/domain/types.ts';
import { extractSafeGroundingSources } from '../../src/domain/aiHelpers.ts';
import {
  consumeAndReserveAiQuota,
  loadAiQuotaConfig,
  reconcileAiTokenReservation,
} from '../../src/server/aiQuota.ts';
import {
  GEMINI_TEXT_MODEL_CHAIN,
  classifyGeminiError,
  withGeminiModelFallback,
} from '../../src/server/geminiErrorHandler.ts';
import { logStructured } from '../../src/server/lifecycle.ts';
import { attachLiveVoiceServer, registerAiRoutes } from '../../src/server/aiRoutes.ts';

export { attachLiveVoiceServer };

const JARVIS_TOOLS: FunctionDeclaration[] = [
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
    description: 'Propose a repeating timetable slot with focus pings (workout, deep work, meal, music, wind down).',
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
        alarmEnabled: { type: Type.BOOLEAN, description: 'True to trigger focus ping.' },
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
    description: 'Propose opening the calm schedule rebalance tool when the user is running behind or overloaded.',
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

export function registerAllAiRoutes(app: express.Express, rateLimit: RateLimitFn): void {
  app.post(
    '/api/jarvis/command',
    requireAuth,
    rateLimit(10, 60_000, 'jarvis-burst'),
    async (req: AuthRequest, res) => {
      const parsed = JarvisCommandSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Please type a clear command first.' });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: 'Charlie Blue AI is unavailable right now because GEMINI_API_KEY is not configured.',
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
          .map((h) => `${h.role === 'user' ? 'User' : 'Charlie Blue'}: ${h.text}`)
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
                : 'Daily Charlie Blue request limit reached. Your allowance resets at 00:00 UTC.',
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
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });

        const { result: response } = await withGeminiModelFallback(
          GEMINI_TEXT_MODEL_CHAIN,
          (model) =>
            ai.models.generateContent({
              model,
              contents: prompt,
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
                systemInstruction:
                  'You are Charlie Blue inside Prioritize, a warm, upbeat, and direct personal AI companion who behaves like a helpful personal assistant. Keep replies concise in simple, everyday English (2 to 3 crisp sentences). Never use em-dashes or productivity jargon. Whenever the user asks to add a task, routine, habit, personal rule, or adjust a late/overloaded schedule, call the appropriate tool so the user gets a 1-tap Apply card.',
                tools: [{ functionDeclarations: JARVIS_TOOLS }],
              },
            }),
          {
            retriesPerModel: 1,
            baseDelayMs: 450,
            onFallback: (fromModel, toModel, classified) => {
              logStructured('WARNING', 'charlie_blue_model_fallback', {
                fromModel,
                toModel,
                code: classified.code,
                upstreamStatus: classified.upstreamStatus ?? null,
              });
            },
          }
        );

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
              /^\d{1,2}:\d{2}$/.test(args.preferredStartTime.trim())
                ? args.preferredStartTime
                    .trim()
                    .split(':')
                    .map((p) => p.padStart(2, '0'))
                    .join(':')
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
          } else if (fc.name === 'add_routine' && typeof args.title === 'string' && args.title.trim()) {
            const title = args.title.trim().slice(0, 140);
            const startMinutes = Math.min(1435, Math.max(0, Math.round(Number(args.startMinutes) || 480)));
            const durationMinutes = Math.min(
              480,
              Math.max(10, Math.round(Number(args.durationMinutes) || 45))
            );
            const category = validRoutineCats.has(args.category as RoutineCategory)
              ? (args.category as RoutineCategory)
              : 'DEEP_WORK';
            const isLifestyleCategory =
              category === 'MEAL' || category === 'WORKOUT' || category === 'WIND_DOWN';
            const kind = isLifestyleCategory || args.kind === 'EVENT' ? 'EVENT' : 'TASK';
            const daysOfWeek =
              Array.isArray(args.daysOfWeek) && args.daysOfWeek.length > 0
                ? args.daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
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
                alarmEnabled: isLifestyleCategory ? false : args.alarmEnabled !== false,
              },
            });
          } else if (fc.name === 'add_habit' && typeof args.title === 'string' && args.title.trim()) {
            const title = args.title.trim().slice(0, 120);
            const category = validHabitCats.has(args.category as HabitCategory)
              ? (args.category as HabitCategory)
              : 'HEALTH';
            const daysOfWeek =
              Array.isArray(args.daysOfWeek) && args.daysOfWeek.length > 0
                ? args.daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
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
          } else if (fc.name === 'save_rule' && typeof args.text === 'string' && args.text.trim()) {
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
            const extraMinutes = Math.min(180, Math.max(15, Math.round(Number(args.extraMinutes) || 30)));
            actions.push({
              type: 'TRIGGER_RECOVERY',
              summary: `Rebalance today's schedule (+${extraMinutes}m room)`,
              payload: { reason, extraMinutes },
            });
          }
        }

        const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const sources = extractSafeGroundingSources(groundingChunks);

        let rawReplyText = '';
        try {
          rawReplyText = typeof response.text === 'string' ? response.text.trim() : '';
        } catch {
          rawReplyText = '';
        }
        if (!rawReplyText) {
          const textParts = (response.candidates?.[0]?.content?.parts ?? [])
            .map((p) => (typeof p.text === 'string' ? p.text.trim() : ''))
            .filter(Boolean);
          rawReplyText = textParts.join(' ').trim();
        }

        const replyText =
          rawReplyText ||
          (actions.length > 0
            ? `I prepared ${actions.length === 1 ? 'this change' : `${actions.length} updates`} for your day. Tap Apply Now whenever you are ready.`
            : 'Tell me what task, event, reminder, or routine you want to plan and I will set it up.');

        res.json({ reply: replyText, actions, sources });
      } catch (error) {
        if (reservationId && usageDate) {
          await reconcileAiTokenReservation(uid, 'jarvis', reservationId, {
            usageDate,
            status: 'failed',
            actualTokens: 0,
          }).catch(() => {});
        }
        const classified = classifyGeminiError(error, 'Charlie Blue');
        logStructured(classified.httpStatus >= 500 ? 'ERROR' : 'WARNING', 'charlie_blue_command_error', {
          code: classified.code,
          httpStatus: classified.httpStatus,
          upstreamStatus: classified.upstreamStatus ?? null,
        });
        if (classified.retryAfterSeconds) {
          res.setHeader('Retry-After', String(classified.retryAfterSeconds));
        }
        res.status(classified.httpStatus).json({
          error: classified.userMessage,
          code: classified.code,
          ...(classified.retryAfterSeconds ? { retryAfterSeconds: classified.retryAfterSeconds } : {}),
        });
      }
    }
  );

  registerAiRoutes(app, rateLimit);
}
