import type express from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  requireAuth,
  sendSafeServerError,
  verifyFounderRequest,
  type AuthRequest,
  type RateLimitFn,
} from '../middleware/auth.ts';
import { checkDatabaseReadiness, db } from '../../src/db/index.ts';
import { users } from '../../src/db/schema.ts';
import {
  claimPushDispatchSlot,
  completeOnboardingInDb,
  createPublicEarlyAccessSignupInDb,
  deletePushSubscriptionById,
  exportUserAccountData,
  getAllAutopilotPushTargets,
  getUserPushSubscriptions,
  getWorkspaceState,
  saveOnboardingBlueprintInDb,
  savePushSubscription,
} from '../../src/db/repository.ts';
import {
  OnboardingBlueprintSchema,
  OnboardingCompleteSchema,
  PushSubscribeSchema,
  UpdateSettingsSchema,
} from '../../src/shared/schemas.ts';
import { createAccountDeletionHandler } from '../../src/server/accountDeletion.ts';
import {
  createAutopilotDispatcher,
  verifySchedulerRequest,
} from '../../src/server/pushScheduler.ts';
import { resolveCanonicalOrigin } from '../../src/server/webStandards.ts';

interface AuthRouteDeps {
  rateLimit: RateLimitFn;
  isProduction: boolean;
  appUrl: string | null;
  hasRuntimeSummary: boolean;
  isShuttingDown: () => boolean;
  vapidConfig: { configured: boolean; publicKey?: string | null };
  webpush: {
    sendNotification: (
      sub: { endpoint: string; keys: { p256dh: string; auth: string } },
      payload: string
    ) => Promise<unknown>;
  };
}

const PublicEarlyAccessSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  platform: z.enum(['android', 'ios', 'web']).default('android'),
});

export function registerAuthAndAccountRoutes(
  app: express.Express,
  deps: AuthRouteDeps
): { dispatchAutopilotPushes: () => Promise<{ sentCount: number }> } {
  const { rateLimit, isProduction, appUrl, hasRuntimeSummary, isShuttingDown, vapidConfig, webpush } =
    deps;

  app.get('/api/health', (_req, res) => {
    res.json({ ok: !isShuttingDown(), service: 'prioritize' });
  });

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

  app.post(
    '/api/public/early-access',
    rateLimit(6, 600_000, 'public-early-access'),
    async (req, res) => {
      const parsed = PublicEarlyAccessSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Please enter a valid email address.',
        });
      }
      try {
        await createPublicEarlyAccessSignupInDb(parsed.data.email, parsed.data.platform);
        return res.status(201).json({
          subscribed: true,
          platform: parsed.data.platform,
        });
      } catch (error) {
        return sendSafeServerError(
          res,
          'public.earlyAccess',
          error,
          'Could not save your request right now. Please try again.'
        );
      }
    }
  );

  app.get('/api/launch-status', async (req, res) => {
    try {
      const founderVerified = await verifyFounderRequest(req).catch(() => false);
      if (isProduction && !founderVerified) {
        return res.status(403).json({
          error: 'Founder sign-in required to view live launch diagnostics.',
        });
      }

      let dbReady = false;
      try {
        dbReady = Boolean(await checkDatabaseReadiness());
      } catch {
        dbReady = false;
      }
      const origin = resolveCanonicalOrigin(appUrl, req);
      return res.json({
        ok: !isShuttingDown() && dbReady,
        origin,
        isProduction,
        databaseReady: dbReady,
        firebaseConfigured: Boolean(process.env.FIREBASE_PROJECT_ID?.trim() || hasRuntimeSummary),
        webPushConfigured: Boolean(vapidConfig.configured && vapidConfig.publicKey),
        httpsEnforced: isProduction,
        promoPath: '/',
        founderVerified,
        checkedAt: new Date().toISOString(),
      });
    } catch (error) {
      return sendSafeServerError(res, 'launch.status', error, 'Unable to read launch status');
    }
  });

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
              title: 'Prioritize Reminder',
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

  const dispatchAutopilotPushes = createAutopilotDispatcher({
    getAllTargets: getAllAutopilotPushTargets,
    claimSlot: claimPushDispatchSlot,
    sendPush: (subscription, payload) => webpush.sendNotification(subscription, payload),
    deleteExpiredSubscription: deletePushSubscriptionById,
  });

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

  return { dispatchAutopilotPushes };
}
