import type express from 'express';
import {
  createStripeWebhookHandler,
  registerBillingAndFeedbackRoutes,
} from '../../src/server/billingRoutes.ts';
import type { RateLimitFn } from '../middleware/auth.ts';

export { createStripeWebhookHandler };

export function registerBillingRoutes(app: express.Express, rateLimit: RateLimitFn): void {
  registerBillingAndFeedbackRoutes(app, rateLimit);
}
