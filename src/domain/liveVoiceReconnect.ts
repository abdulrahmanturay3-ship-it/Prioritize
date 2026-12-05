export const NON_RETRYABLE_LIVE_CLOSE_CODES = new Set<number>([
  1000, // Normal user/server close
  1008, // Policy violation
  4001, // Unauthorized / auth timeout
  4403, // Pro subscription required
  4429, // Quota or concurrent session limit reached
]);

export const MAX_LIVE_RECONNECT_ATTEMPTS = 3;

/**
 * Determines whether a dropped Live Voice WebSocket (e.g. Cloud Run request timeout
 * or rolling deploy 1001/1006/1012) should automatically reconnect.
 */
export function shouldReconnectLiveVoice(params: {
  closeCode: number;
  userInitiatedClose: boolean;
  attempt: number;
  maxAttempts?: number;
}): boolean {
  const maxAttempts = params.maxAttempts ?? MAX_LIVE_RECONNECT_ATTEMPTS;
  if (params.userInitiatedClose) return false;
  if (params.attempt >= maxAttempts) return false;
  if (NON_RETRYABLE_LIVE_CLOSE_CODES.has(params.closeCode)) return false;
  return true;
}

/**
 * Bounded exponential backoff delay (ms) between automatic WebSocket reconnect attempts.
 */
export function getLiveReconnectDelayMs(attempt: number): number {
  const safeAttempt = Math.max(0, Math.min(attempt, 5));
  return Math.min(8_000, 1_000 * Math.pow(2, safeAttempt));
}
