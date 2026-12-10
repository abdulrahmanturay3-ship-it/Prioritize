import express from 'express';
import Stripe from 'stripe';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  createFeedbackReportInDb,
  getUserBillingRecord,
  updateUserBillingInDb,
  updateUserBillingByStripeCustomerId,
} from '../db/repository.ts';
import { CreateCheckoutSchema, CreateFeedbackSchema } from '../shared/schemas.ts';
import { getPlanEntitlements, mapStripeStatusToPlan } from '../domain/subscription.ts';
import { sendSafeServerError } from './security.ts';

export function isDevProPreviewAllowed(
  env: NodeJS.ProcessEnv = process.env,
  stripeConfigured: boolean = Boolean(env.STRIPE_SECRET_KEY?.trim())
): boolean {
  if (env.NODE_ENV === 'production') {
    return false;
  }
  if (env.ALLOW_DEV_PRO_PREVIEW === 'false') {
    return false;
  }
  return !stripeConfigured && env.ALLOW_DEV_PRO_PREVIEW === 'true';
}

const VerifySessionSchema = z.object({
  sessionId: z.string().trim().min(6).max(200),
});

function getStripeClient(): Stripe | null {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return new Stripe(secretKey);
}

function getPriceIdForPlan(plan: 'monthly' | 'annual'): string | null {
  const raw =
    plan === 'annual'
      ? process.env.STRIPE_PRO_ANNUAL_PRICE_ID?.trim()
      : process.env.STRIPE_PRO_MONTHLY_PRICE_ID?.trim();
  return raw || null;
}

/**
 * Builds either a preconfigured Stripe Price ID line item or an inline recurring
 * price_data item so live Checkout works immediately once STRIPE_SECRET_KEY is set.
 */
function buildLineItemForPlan(
  plan: 'monthly' | 'annual'
): Stripe.Checkout.SessionCreateParams.LineItem {
  const configuredPriceId = getPriceIdForPlan(plan);
  if (configuredPriceId) {
    return { price: configuredPriceId, quantity: 1 };
  }
  if (plan === 'annual') {
    return {
      quantity: 1,
      price_data: {
        currency: 'usd',
        unit_amount: 4999,
        recurring: { interval: 'year' },
        product_data: {
          name: 'Prioritize Pro (Annual)',
          description:
            'Unlock Charlie Blue AI Planner, Live Voice, Daily Habits & Streaks, Repeating Routines, and 30-Day Insights.',
        },
      },
    };
  }
  return {
    quantity: 1,
    price_data: {
      currency: 'usd',
      unit_amount: 699,
      recurring: { interval: 'month' },
      product_data: {
        name: 'Prioritize Pro (Monthly)',
        description:
          'Unlock Charlie Blue AI Planner, Live Voice, Daily Habits & Streaks, Repeating Routines, and 30-Day Insights.',
      },
    },
  };
}

function resolveSafeAppOrigin(req: express.Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to request host
    }
  }
  const protoHeader = (req.header('x-forwarded-proto') || req.protocol || 'http')
    .split(',')[0]
    .trim();
  const safeProto = protoHeader === 'https' ? 'https' : 'http';
  const host = (req.header('x-forwarded-host') || req.header('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  const cleanHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host) ? host : 'localhost:3000';
  return `${safeProto}://${cleanHost}`;
}

export interface StripeWebhookDeps {
  getStripe?: () => Stripe | null;
  getWebhookSecret?: () => string | undefined;
  updateUserBilling?: typeof updateUserBillingInDb;
  updateUserBillingByCustomer?: typeof updateUserBillingByStripeCustomerId;
}

export function createStripeWebhookHandler(deps: StripeWebhookDeps = {}): express.RequestHandler {
  const resolveStripe = deps.getStripe ?? getStripeClient;
  const resolveWebhookSecret = deps.getWebhookSecret ?? (() => process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const updateBillingByUid = deps.updateUserBilling ?? updateUserBillingInDb;
  const updateBillingByCustomer =
    deps.updateUserBillingByCustomer ?? updateUserBillingByStripeCustomerId;

  return async (req, res) => {
    const stripe = resolveStripe();
    const webhookSecret = resolveWebhookSecret();
    if (!stripe || !webhookSecret) {
      return res.status(503).json({ error: 'Stripe webhooks are not configured.' });
    }

    const sig = req.header('stripe-signature');
    if (!sig) {
      return res.status(400).json({ error: 'Missing Stripe signature header.' });
    }

    if (!Buffer.isBuffer(req.body) && typeof req.body !== 'string') {
      return res.status(400).json({ error: 'Webhook requires raw request body.' });
    }

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(req.body as Buffer, sig, webhookSecret);
    } catch (err) {
      console.warn('Stripe webhook signature verification failed:', (err as Error).message);
      return res.status(400).json({ error: 'Invalid webhook signature.' });
    }

    try {
      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;
        const uid = session.metadata?.uid || session.client_reference_id || null;
        const customerId =
          typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : session.subscription?.id ?? null;

        if (uid) {
          let periodEnd: Date | null = null;
          let mapped = mapStripeStatusToPlan('active');
          if (subscriptionId) {
            try {
              const sub = await stripe.subscriptions.retrieve(subscriptionId);
              mapped = mapStripeStatusToPlan(sub.status);
              const itemEnd = sub.items?.data?.[0]?.current_period_end;
              if (typeof itemEnd === 'number') {
                periodEnd = new Date(itemEnd * 1000);
              }
            } catch {
              // Keep active default from completed checkout
            }
          }
          await updateBillingByUid(uid, {
            planTier: mapped.planTier,
            subscriptionStatus: mapped.subscriptionStatus,
            stripeCustomerId: customerId ?? undefined,
            stripeSubscriptionId: subscriptionId ?? undefined,
            currentPeriodEnd: periodEnd,
          });
        }
      } else if (
        event.type === 'customer.subscription.updated' ||
        event.type === 'customer.subscription.deleted'
      ) {
        const sub = event.data.object as Stripe.Subscription;
        const customerId = typeof sub.customer === 'string' ? sub.customer : sub.customer.id;
        const mapped = mapStripeStatusToPlan(sub.status);
        const itemEnd = sub.items?.data?.[0]?.current_period_end;
        const periodEnd = typeof itemEnd === 'number' ? new Date(itemEnd * 1000) : null;

        await updateBillingByCustomer(customerId, {
          planTier: mapped.planTier,
          subscriptionStatus: mapped.subscriptionStatus,
          stripeSubscriptionId: sub.id,
          currentPeriodEnd: periodEnd,
        });
      }

      return res.json({ received: true });
    } catch (err) {
      return sendSafeServerError(res, 'billing.webhook', err, 'Webhook handler failed.');
    }
  };
}

export function registerBillingAndFeedbackRoutes(
  app: express.Express,
  rateLimit: (maxRequests: number, windowMs: number) => express.RequestHandler
): void {
  app.get('/api/billing/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const record = await getUserBillingRecord(req.user!.uid);
      const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
      const entitlements = getPlanEntitlements(record);
      res.json({
        stripeConfigured,
        allowProPreview: isDevProPreviewAllowed(process.env, stripeConfigured),
        planTier: record?.planTier ?? 'FREE',
        subscriptionStatus: record?.subscriptionStatus ?? 'inactive',
        currentPeriodEnd: record?.currentPeriodEnd ?? null,
        hasBillingPortal: Boolean(record?.stripeCustomerId && stripeConfigured),
        entitlements,
      });
    } catch (error) {
      return sendSafeServerError(res, 'billing.status', error, 'Failed to load billing status');
    }
  });

  app.post(
    '/api/billing/checkout',
    requireAuth,
    rateLimit(10, 60_000),
    async (req: AuthRequest, res) => {
      const parsed = CreateCheckoutSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid subscription plan selected.' });
      }

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(503).json({
          code: 'STRIPE_NOT_CONFIGURED',
          error:
            'Add STRIPE_SECRET_KEY in your server environment settings to enable live Stripe checkout.',
        });
      }

      try {
        const uid = req.user!.uid;
        const email = req.user!.email || `${uid}@prioritize.day`;
        const billing = await getUserBillingRecord(uid);
        let customerId = billing?.stripeCustomerId ?? null;

        if (!customerId) {
          const customer = await stripe.customers.create({
            email,
            metadata: { uid },
          });
          customerId = customer.id;
          await updateUserBillingInDb(uid, { stripeCustomerId: customerId });
        }

        const origin = resolveSafeAppOrigin(req);
        const lineItem = buildLineItemForPlan(parsed.data.plan);
        const session = await stripe.checkout.sessions.create({
          mode: 'subscription',
          customer: customerId,
          client_reference_id: uid,
          metadata: { uid, plan: parsed.data.plan },
          line_items: [lineItem],
          allow_promotion_codes: true,
          subscription_data:
            parsed.data.plan === 'annual'
              ? { trial_period_days: 7, metadata: { uid, plan: parsed.data.plan } }
              : { metadata: { uid, plan: parsed.data.plan } },
          success_url: `${origin}/?tab=dashboard&billing=success&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/?tab=dashboard&billing=cancelled`,
        });

        res.json({ url: session.url, sessionId: session.id });
      } catch (error) {
        return sendSafeServerError(
          res,
          'billing.checkout',
          error,
          'Unable to start checkout right now. Please try again.'
        );
      }
    }
  );

  /**
   * Post-checkout server-side session verification so Pro activates immediately
   * upon returning from Stripe Checkout (in addition to async webhooks).
   */
  app.post(
    '/api/billing/verify-session',
    requireAuth,
    rateLimit(15, 60_000),
    async (req: AuthRequest, res) => {
      const parsed = VerifySessionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Missing or invalid checkout session ID.' });
      }

      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(503).json({ error: 'Stripe is not configured on this server.' });
      }

      try {
        const uid = req.user!.uid;
        const session = await stripe.checkout.sessions.retrieve(parsed.data.sessionId, {
          expand: ['subscription'],
        });

        const ownerUid = session.metadata?.uid || session.client_reference_id || null;
        if (!ownerUid || ownerUid !== uid) {
          return res.status(403).json({ error: 'Checkout session does not belong to this account.' });
        }

        const subObj =
          session.subscription && typeof session.subscription !== 'string'
            ? session.subscription
            : null;
        const subscriptionId =
          typeof session.subscription === 'string'
            ? session.subscription
            : subObj?.id ?? null;
        const customerId =
          typeof session.customer === 'string' ? session.customer : session.customer?.id ?? null;

        const isPaidOrTrial =
          session.payment_status === 'paid' ||
          session.payment_status === 'no_payment_required' ||
          subObj?.status === 'active' ||
          subObj?.status === 'trialing';

        if (!isPaidOrTrial) {
          return res.status(409).json({
            error: 'Checkout has not been completed yet.',
            paymentStatus: session.payment_status,
          });
        }

        const mapped = mapStripeStatusToPlan(subObj?.status ?? 'active');
        const itemEnd = subObj?.items?.data?.[0]?.current_period_end;
        const periodEnd = typeof itemEnd === 'number' ? new Date(itemEnd * 1000) : null;

        await updateUserBillingInDb(uid, {
          planTier: mapped.planTier,
          subscriptionStatus: mapped.subscriptionStatus,
          stripeCustomerId: customerId ?? undefined,
          stripeSubscriptionId: subscriptionId ?? undefined,
          currentPeriodEnd: periodEnd,
        });

        res.json({
          verified: true,
          activated: mapped.planTier === 'PRO',
          planTier: mapped.planTier,
          subscriptionStatus: mapped.subscriptionStatus,
          currentPeriodEnd: periodEnd ? periodEnd.toISOString() : null,
        });
      } catch (error) {
        return sendSafeServerError(
          res,
          'billing.verify_session',
          error,
          'Unable to verify checkout session right now.'
        );
      }
    }
  );

  app.post(
    '/api/billing/portal',
    requireAuth,
    rateLimit(10, 60_000),
    async (req: AuthRequest, res) => {
      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(503).json({ error: 'Stripe billing portal is not configured yet.' });
      }

      try {
        const billing = await getUserBillingRecord(req.user!.uid);
        if (!billing?.stripeCustomerId) {
          return res.status(404).json({ error: 'No active billing profile found for your account.' });
        }
        const origin = resolveSafeAppOrigin(req);
        const portal = await stripe.billingPortal.sessions.create({
          customer: billing.stripeCustomerId,
          return_url: `${origin}/?tab=dashboard`,
        });
        res.json({ url: portal.url });
      } catch (error) {
        return sendSafeServerError(
          res,
          'billing.portal',
          error,
          'Unable to open billing portal right now.'
        );
      }
    }
  );

  app.post(
    '/api/feedback',
    requireAuth,
    rateLimit(8, 300_000),
    async (req: AuthRequest, res) => {
      const parsed = CreateFeedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Please enter a short message.',
        });
      }
      try {
        const report = await createFeedbackReportInDb(
          req.user!.uid,
          parsed.data.category,
          parsed.data.message,
          parsed.data.screen
        );
        res.status(201).json({ id: report.id, submitted: true });
      } catch (error) {
        return sendSafeServerError(res, 'feedback.create', error, 'Unable to save feedback');
      }
    }
  );
}
