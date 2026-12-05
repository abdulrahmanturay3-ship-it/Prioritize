import crypto from 'crypto';
import Stripe from 'stripe';
import type express from 'express';
import type { AuthRequest } from '../middleware/auth.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import {
  deleteUserAccountData,
  getUserBillingRecord,
  type UserBillingRecord,
} from '../db/repository.ts';

function hashUid(uid: string): string {
  return crypto.createHash('sha256').update(uid).digest('hex').slice(0, 12);
}

function logDeletionEvent(uid: string, outcome: string, code?: string) {
  console.log(
    JSON.stringify({
      event: 'account_deletion',
      uidHash: hashUid(uid),
      outcome,
      ...(code ? { code } : {}),
    })
  );
}

export interface AccountDeletionDeps {
  getBillingRecord: (uid: string) => Promise<UserBillingRecord | null>;
  cancelStripeSubscription: (subscriptionId: string) => Promise<void>;
  revokeRefreshTokens: (uid: string) => Promise<void>;
  deleteDatabaseData: (uid: string) => Promise<void>;
  deleteFirebaseUser: (uid: string) => Promise<void>;
  isStripeConfigured: () => boolean;
}

export interface AccountDeletionResult {
  ok: boolean;
  status: number;
  code?: string;
  error?: string;
  deleted?: boolean;
  stripeCanceled?: boolean;
  authDeleted?: boolean;
}

export function getMaxAuthAgeSeconds(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.ACCOUNT_DELETE_MAX_AUTH_AGE_SECONDS?.trim();
  if (!raw) return 300; // Default 5 minutes
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 30 ? parsed : 300;
}

/**
 * Checks Firebase ID token `auth_time` (seconds since epoch) to ensure recent sign-in
 * before executing irreversible account deletion.
 */
export function isAuthRecent(
  authTimeSeconds: number | undefined,
  maxAgeSeconds: number,
  nowMs: number = Date.now()
): boolean {
  if (typeof authTimeSeconds !== 'number' || !Number.isFinite(authTimeSeconds)) {
    return false;
  }
  const nowSeconds = Math.floor(nowMs / 1000);
  const ageSeconds = nowSeconds - authTimeSeconds;
  return ageSeconds >= -60 && ageSeconds <= maxAgeSeconds;
}

function isIgnorableStripeCancelError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const statusCode = (err as { statusCode?: number })?.statusCode;
  const message = (err instanceof Error ? err.message : '').toLowerCase();
  return (
    code === 'resource_missing' ||
    statusCode === 404 ||
    message.includes('already canceled') ||
    message.includes('no such subscription')
  );
}

function isFirebaseUserNotFound(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  return code === 'auth/user-not-found';
}

export function createDefaultAccountDeletionDeps(): AccountDeletionDeps {
  return {
    getBillingRecord: getUserBillingRecord,
    isStripeConfigured: () => Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    cancelStripeSubscription: async (subscriptionId: string) => {
      const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!secretKey) return;
      const stripe = new Stripe(secretKey);
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      if (sub.status === 'canceled') return;
      await stripe.subscriptions.cancel(subscriptionId);
    },
    revokeRefreshTokens: (uid: string) => adminAuth.revokeRefreshTokens(uid),
    deleteDatabaseData: (uid: string) => deleteUserAccountData(uid),
    deleteFirebaseUser: (uid: string) => adminAuth.deleteUser(uid),
  };
}

/**
 * Safe, ordered account-deletion coordinator:
 * 1. Enforce recent authentication (`auth_time`).
 * 2. Cancel any active Stripe subscription BEFORE removing local/auth records so
 *    a Stripe outage never leaves an orphaned user still being billed.
 * 3. Revoke Firebase refresh tokens so active sessions cannot mint fresh tokens.
 * 4. Delete all PostgreSQL user data (cascading across all user-owned tables).
 * 5. Delete the Firebase Authentication user account.
 */
export async function executeAccountDeletion(
  params: {
    uid: string;
    authTime?: number;
    maxAuthAgeSeconds?: number;
    nowMs?: number;
  },
  deps: AccountDeletionDeps = createDefaultAccountDeletionDeps()
): Promise<AccountDeletionResult> {
  const maxAge = params.maxAuthAgeSeconds ?? getMaxAuthAgeSeconds();
  if (!isAuthRecent(params.authTime, maxAge, params.nowMs)) {
    logDeletionEvent(params.uid, 'denied', 'RECENT_AUTH_REQUIRED');
    return {
      ok: false,
      status: 403,
      code: 'RECENT_AUTH_REQUIRED',
      error: 'For your security, please sign in again before permanently deleting your account.',
    };
  }

  let billingRecord: UserBillingRecord | null;
  try {
    billingRecord = await deps.getBillingRecord(params.uid);
  } catch (err) {
    console.error('Account deletion failed while reading billing state:', (err as Error).message);
    logDeletionEvent(params.uid, 'failed', 'BILLING_LOOKUP_FAILED');
    return {
      ok: false,
      status: 500,
      code: 'BILLING_LOOKUP_FAILED',
      error: 'Unable to verify subscription status before deleting your account. Please try again.',
    };
  }

  // Step 1: Cancel active Stripe subscription first
  let stripeCanceled = false;
  const subId = billingRecord?.stripeSubscriptionId?.trim();
  const hasPotentiallyActiveSub =
    Boolean(subId) &&
    billingRecord?.subscriptionStatus !== 'canceled' &&
    billingRecord?.subscriptionStatus !== 'inactive';

  if (subId && hasPotentiallyActiveSub) {
    if (!deps.isStripeConfigured()) {
      logDeletionEvent(params.uid, 'aborted', 'STRIPE_CANCELLATION_UNAVAILABLE');
      return {
        ok: false,
        status: 503,
        code: 'STRIPE_CANCELLATION_UNAVAILABLE',
        error:
          'Active subscription cancellation is temporarily unavailable. Account deletion aborted so you are not billed after deletion.',
      };
    }

    try {
      await deps.cancelStripeSubscription(subId);
      stripeCanceled = true;
    } catch (err) {
      if (isIgnorableStripeCancelError(err)) {
        stripeCanceled = true;
      } else {
        console.error('Stripe cancellation failed during account deletion:', (err as Error).message);
        logDeletionEvent(params.uid, 'aborted', 'STRIPE_CANCEL_FAILED');
        return {
          ok: false,
          status: 502,
          code: 'STRIPE_CANCEL_FAILED',
          error:
            'Could not cancel your active subscription right now. Account deletion was aborted to prevent continued billing.',
        };
      }
    }
  }

  // Step 2: Revoke Firebase refresh tokens
  try {
    await deps.revokeRefreshTokens(params.uid);
  } catch (err) {
    if (!isFirebaseUserNotFound(err)) {
      console.error('Token revocation failed during account deletion:', (err as Error).message);
      logDeletionEvent(params.uid, 'failed', 'AUTH_REVOKE_FAILED');
      return {
        ok: false,
        status: 502,
        code: 'AUTH_REVOKE_FAILED',
        error: 'Unable to revoke active login sessions right now. Please try again.',
      };
    }
  }

  // Step 3: Delete PostgreSQL user data (cascade removes all user-owned rows)
  try {
    await deps.deleteDatabaseData(params.uid);
  } catch (err) {
    console.error('Database deletion failed during account deletion:', (err as Error).message);
    logDeletionEvent(params.uid, 'failed', 'DB_DELETE_FAILED');
    return {
      ok: false,
      status: 500,
      code: 'DB_DELETE_FAILED',
      error: 'Could not remove account data right now. Please try again.',
    };
  }

  // Step 4: Delete Firebase Authentication account
  try {
    await deps.deleteFirebaseUser(params.uid);
  } catch (err) {
    if (!isFirebaseUserNotFound(err)) {
      console.error(
        'CRITICAL: PostgreSQL data deleted but Firebase Auth deleteUser failed:',
        (err as Error).message
      );
      logDeletionEvent(params.uid, 'partial_failure', 'PARTIAL_DELETION_AUTH_CLEANUP_FAILED');
      return {
        ok: false,
        status: 500,
        code: 'PARTIAL_DELETION_AUTH_CLEANUP_FAILED',
        error:
          'Your workspace data was removed, but final login account cleanup encountered an error. Please contact support or retry shortly.',
      };
    }
  }

  logDeletionEvent(params.uid, 'completed');
  return {
    ok: true,
    status: 200,
    deleted: true,
    stripeCanceled,
    authDeleted: true,
  };
}

export function createAccountDeletionHandler(
  deps: AccountDeletionDeps = createDefaultAccountDeletionDeps()
): express.RequestHandler {
  return async (req: AuthRequest, res) => {
    const uid = req.user?.uid;
    if (!uid) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const result = await executeAccountDeletion(
      {
        uid,
        authTime: req.user?.auth_time,
      },
      deps
    );

    if (!result.ok) {
      return res.status(result.status).json({
        error: result.error,
        code: result.code,
      });
    }

    return res.status(200).json({
      deleted: true,
      stripeCanceled: result.stripeCanceled ?? false,
      authDeleted: result.authDeleted ?? true,
    });
  };
}
