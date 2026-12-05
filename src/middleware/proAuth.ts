import type { NextFunction, Response } from 'express';
import type { AuthRequest } from './auth.ts';
import { getUserBillingRecord, type UserBillingRecord } from '../db/repository.ts';
import { getPlanEntitlements, type PlanEntitlements } from '../domain/subscription.ts';
import type { PlanTier, SubscriptionStatus } from '../domain/types.ts';

export type BillingRecordLookup = (uid: string) => Promise<UserBillingRecord | null>;

export interface ProEntitlementResult {
  allowed: boolean;
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  entitlements: PlanEntitlements;
  reason?: string;
}

export interface ProAuthRequest extends AuthRequest {
  entitlements?: PlanEntitlements;
}

/**
 * Authoritative server-side Pro entitlement check derived strictly from PostgreSQL.
 * Never reads or trusts any client-supplied planTier value.
 * Preserves legitimate active and trialing subscriptions.
 */
export function evaluateProEntitlement(
  record: Pick<UserBillingRecord, 'planTier' | 'subscriptionStatus' | 'currentPeriodEnd'> | null,
  nowMs: number = Date.now()
): ProEntitlementResult {
  const planTier: PlanTier = record?.planTier === 'PRO' ? 'PRO' : 'FREE';
  const subscriptionStatus: SubscriptionStatus = record?.subscriptionStatus ?? 'inactive';
  const entitlements = getPlanEntitlements({ planTier, subscriptionStatus });

  if (!record || planTier !== 'PRO' || !entitlements.isPro) {
    return {
      allowed: false,
      planTier: 'FREE',
      subscriptionStatus,
      entitlements: getPlanEntitlements({ planTier: 'FREE', subscriptionStatus: 'inactive' }),
      reason: 'PRO_SUBSCRIPTION_REQUIRED',
    };
  }

  // Only active or trialing Pro subscriptions are entitled.
  if (subscriptionStatus !== 'active' && subscriptionStatus !== 'trialing') {
    return {
      allowed: false,
      planTier: 'FREE',
      subscriptionStatus,
      entitlements: getPlanEntitlements({ planTier: 'FREE', subscriptionStatus }),
      reason: 'SUBSCRIPTION_NOT_ACTIVE',
    };
  }

  // If a currentPeriodEnd timestamp is persisted and already well past grace window
  // while status was not refreshed, allow a 24h webhook grace window before denying.
  if (record.currentPeriodEnd) {
    const periodEndMs = Date.parse(record.currentPeriodEnd);
    const graceWindowMs = 24 * 60 * 60 * 1000;
    if (Number.isFinite(periodEndMs) && periodEndMs + graceWindowMs < nowMs) {
      return {
        allowed: false,
        planTier: 'FREE',
        subscriptionStatus: 'canceled',
        entitlements: getPlanEntitlements({ planTier: 'FREE', subscriptionStatus: 'canceled' }),
        reason: 'SUBSCRIPTION_PERIOD_EXPIRED',
      };
    }
  }

  return {
    allowed: true,
    planTier: 'PRO',
    subscriptionStatus,
    entitlements,
  };
}

export async function verifyProEntitlementForUid(
  uid: string,
  lookupBillingRecord: BillingRecordLookup = getUserBillingRecord,
  nowMs: number = Date.now()
): Promise<ProEntitlementResult> {
  if (!uid || !uid.trim()) {
    return evaluateProEntitlement(null, nowMs);
  }
  const record = await lookupBillingRecord(uid);
  return evaluateProEntitlement(record, nowMs);
}

/**
 * Reusable Express middleware enforcing server-side Pro subscription authorization.
 * Must be placed after `requireAuth`.
 */
export function createRequireProMiddleware(
  lookupBillingRecord: BillingRecordLookup = getUserBillingRecord
) {
  return async (req: ProAuthRequest, res: Response, next: NextFunction) => {
    const uid = req.user?.uid;
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized: Sign in required.' });
    }

    try {
      const result = await verifyProEntitlementForUid(uid, lookupBillingRecord);
      if (!result.allowed) {
        return res.status(403).json({
          error: 'Prioritize Pro subscription is required to use this feature.',
          code: 'PRO_REQUIRED',
          planTier: result.planTier,
          subscriptionStatus: result.subscriptionStatus,
        });
      }
      req.entitlements = result.entitlements;
      return next();
    } catch (error) {
      console.error('Pro entitlement verification error:', {
        code: (error as { code?: string })?.code ?? 'unknown',
      });
      return res.status(503).json({
        error: 'Unable to verify subscription status right now. Please try again shortly.',
      });
    }
  };
}

export const requirePro = createRequireProMiddleware();
