import type express from 'express';
import { requireAuth, type AuthRequest } from '../../src/middleware/auth.ts';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
import { isFounderEmail, parseFounderEmailsEnv } from '../../src/domain/appRoutes.ts';
import { createRateLimiter, sendSafeServerError } from '../../src/server/security.ts';

export { requireAuth, type AuthRequest, createRateLimiter, sendSafeServerError };

export type RateLimitFn = ReturnType<typeof createRateLimiter>['limit'];

export async function verifyFounderRequest(req: express.Request): Promise<boolean> {
  const founderEmails = parseFounderEmailsEnv(process.env.FOUNDER_EMAILS);
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return false;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return false;
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    return isFounderEmail(decoded.email, founderEmails);
  } catch {
    return false;
  }
}
