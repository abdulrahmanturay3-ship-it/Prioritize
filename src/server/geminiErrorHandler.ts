export type GeminiErrorCode =
  | 'GEMINI_QUOTA_EXCEEDED'
  | 'GEMINI_RATE_LIMITED'
  | 'GEMINI_AUTH_ERROR'
  | 'GEMINI_MODEL_NOT_FOUND'
  | 'GEMINI_TEMPORARILY_UNAVAILABLE'
  | 'GEMINI_UPSTREAM_ERROR';

export interface ClassifiedGeminiError {
  httpStatus: number;
  code: GeminiErrorCode;
  userMessage: string;
  retryable: boolean;
  retryAfterSeconds?: number;
  upstreamStatus?: number;
}

function extractRawErrorDetails(error: unknown): {
  status?: number;
  statusText?: string;
  message: string;
} {
  if (!error) {
    return { message: '' };
  }

  let status: number | undefined;
  let statusText: string | undefined;
  let message = '';

  if (typeof error === 'object') {
    const obj = error as Record<string, unknown>;
    if (typeof obj.status === 'number') {
      status = obj.status;
    } else if (typeof obj.code === 'number') {
      status = obj.code;
    } else if (obj.error && typeof obj.error === 'object') {
      const inner = obj.error as Record<string, unknown>;
      if (typeof inner.code === 'number') status = inner.code;
      if (typeof inner.status === 'string') statusText = inner.status;
      if (typeof inner.message === 'string') message = inner.message;
    }

    if (typeof obj.message === 'string' && obj.message.length > message.length) {
      message = obj.message;
    }
  } else if (typeof error === 'string') {
    message = error;
  }

  // @google/genai often stringifies JSON error payloads inside error.message
  const trimmed = message.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; status?: string; message?: string };
        code?: number;
        status?: string;
        message?: string;
      };
      const payload = parsed.error ?? parsed;
      if (typeof payload.code === 'number') status = payload.code;
      if (typeof payload.status === 'string') statusText = payload.status;
      if (typeof payload.message === 'string') message = payload.message;
    } catch {
      // Keep raw message if not valid JSON
    }
  }

  return { status, statusText, message };
}

function parseRetryDelaySeconds(message: string): number | undefined {
  const match = message.match(/retry in\s+(\d+(?:\.\d+)?)\s*s/i);
  if (match) {
    const parsed = Math.ceil(Number.parseFloat(match[1]));
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 300) {
      return parsed;
    }
  }
  return undefined;
}

/**
 * Classifies upstream Gemini API errors into accurate HTTP statuses, retryability,
 * and plain-language Charlie Blue messages without leaking internal stack traces.
 */
export function classifyGeminiError(
  error: unknown,
  assistantLabel: string = 'Charlie Blue'
): ClassifiedGeminiError {
  const { status, statusText, message } = extractRawErrorDetails(error);
  const upperMsg = message.toUpperCase();
  const upperStatus = (statusText ?? '').toUpperCase();

  const isResourceExhausted =
    status === 429 ||
    upperStatus === 'RESOURCE_EXHAUSTED' ||
    upperMsg.includes('RESOURCE_EXHAUSTED') ||
    upperMsg.includes('QUOTA') ||
    upperMsg.includes('RATE LIMIT') ||
    upperMsg.includes('TOO MANY REQUESTS');

  if (isResourceExhausted) {
    const isHardQuotaExhausted =
      upperMsg.includes('CHECK YOUR PLAN AND BILLING') ||
      upperMsg.includes('EXCEEDED YOUR CURRENT QUOTA') ||
      upperMsg.includes('LIMIT: 0') ||
      upperMsg.includes('PERDAY');

    const retryAfterSeconds = parseRetryDelaySeconds(message) ?? (isHardQuotaExhausted ? 60 : 15);

    if (isHardQuotaExhausted) {
      return {
        httpStatus: 429,
        code: 'GEMINI_QUOTA_EXCEEDED',
        userMessage: `${assistantLabel}'s AI quota is currently exhausted. Wait for quota reset or attach a billing-enabled Gemini API key in Settings > Secrets for higher limits.`,
        retryable: false,
        retryAfterSeconds,
        upstreamStatus: status ?? 429,
      };
    }

    return {
      httpStatus: 429,
      code: 'GEMINI_RATE_LIMITED',
      userMessage: `${assistantLabel} is getting too many requests right now. Please wait a few seconds and try again.`,
      retryable: true,
      retryAfterSeconds,
      upstreamStatus: status ?? 429,
    };
  }

  const isAuthOrKeyError =
    status === 403 ||
    status === 401 ||
    upperStatus === 'PERMISSION_DENIED' ||
    upperStatus === 'UNAUTHENTICATED' ||
    upperMsg.includes('PERMISSION_DENIED') ||
    upperMsg.includes('API_KEY_INVALID') ||
    upperMsg.includes('API KEY NOT VALID') ||
    upperMsg.includes('INVALID API KEY');

  if (isAuthOrKeyError) {
    return {
      httpStatus: status === 400 ? 400 : 403,
      code: 'GEMINI_AUTH_ERROR',
      userMessage: `${assistantLabel} could not authenticate with the Gemini API. Please check your API key in Settings > Secrets.`,
      retryable: false,
      upstreamStatus: status ?? 403,
    };
  }

  const isNotFound =
    status === 404 ||
    upperStatus === 'NOT_FOUND' ||
    upperMsg.includes('NOT_FOUND') ||
    upperMsg.includes('IS NOT FOUND FOR API VERSION');

  if (isNotFound) {
    return {
      httpStatus: 502,
      code: 'GEMINI_MODEL_NOT_FOUND',
      userMessage: `${assistantLabel}'s AI model is temporarily unavailable. Please try again in a moment.`,
      retryable: false,
      upstreamStatus: 404,
    };
  }

  const isTransientServer =
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    upperStatus === 'UNAVAILABLE' ||
    upperStatus === 'INTERNAL' ||
    upperStatus === 'DEADLINE_EXCEEDED' ||
    upperMsg.includes('OVERLOADED') ||
    upperMsg.includes('ECONNRESET') ||
    upperMsg.includes('ETIMEDOUT') ||
    upperMsg.includes('FETCH FAILED');

  if (isTransientServer) {
    return {
      httpStatus: 503,
      code: 'GEMINI_TEMPORARILY_UNAVAILABLE',
      userMessage: `${assistantLabel} is momentarily busy. Please try again in a few seconds.`,
      retryable: true,
      retryAfterSeconds: 5,
      upstreamStatus: status ?? 503,
    };
  }

  return {
    httpStatus: 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    userMessage: `Could not reach ${assistantLabel} right now. Please try again in a moment.`,
    retryable: false,
    upstreamStatus: status,
  };
}

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Retries transient Gemini API errors (burst 429, 503, network resets) using
 * exponential backoff with small jitter, while immediately surfacing hard quota
 * or auth failures without wasting extra requests.
 */
export async function withGeminiRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxRetries = Math.max(0, options.maxRetries ?? 2);
  const baseDelayMs = Math.max(50, options.baseDelayMs ?? 600);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 3000);
  const sleep = options.sleep ?? defaultSleep;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const classified = classifyGeminiError(error);
      if (!classified.retryable || attempt >= maxRetries) {
        throw error;
      }
      const expDelay = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const jitter = Math.round(expDelay * 0.15 * Math.random());
      await sleep(expDelay + jitter);
    }
  }

  throw lastError;
}

/**
 * Canonical active non-paid text model failover chain for Charlie Blue & planning endpoints.
 * Primary: 'gemini-4-hydrogen' (Gemini 4 Flash)
 * Fallback: 'gemini-3.1-flash-lite' (fast, low-latency failover during upstream 503 spikes)
 */
export const GEMINI_TEXT_MODEL_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
] as const;

export interface ModelFallbackOptions extends RetryOptions {
  /** Retries per individual model before failing over to the next model. Defaults to 1. */
  retriesPerModel?: number;
  onFallback?: (
    fromModel: string,
    toModel: string,
    classified: ClassifiedGeminiError
  ) => void;
}

/**
 * Executes a Gemini API call across an ordered list of active models with per-model
 * exponential backoff. Automatically fails over on transient 503/429/404 errors while
 * failing fast on auth or hard billing quota errors. Never returns simulated output.
 */
export async function withGeminiModelFallback<T>(
  models: readonly string[],
  invoke: (model: string) => Promise<T>,
  options: ModelFallbackOptions = {}
): Promise<{ result: T; modelUsed: string }> {
  const candidateModels = models.length > 0 ? models : GEMINI_TEXT_MODEL_CHAIN;
  const retriesPerModel = Math.max(0, options.retriesPerModel ?? options.maxRetries ?? 1);
  const baseDelayMs = Math.max(50, options.baseDelayMs ?? 450);
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 2000);

  let lastError: unknown;
  for (let idx = 0; idx < candidateModels.length; idx += 1) {
    const model = candidateModels[idx];
    try {
      const result = await withGeminiRetry(() => invoke(model), {
        maxRetries: retriesPerModel,
        baseDelayMs,
        maxDelayMs,
        sleep: options.sleep,
      });
      return { result, modelUsed: model };
    } catch (error) {
      lastError = error;
      const classified = classifyGeminiError(error);
      const canFailOver =
        (classified.retryable || classified.code === 'GEMINI_MODEL_NOT_FOUND') &&
        idx + 1 < candidateModels.length;
      if (!canFailOver) {
        throw error;
      }
      options.onFallback?.(model, candidateModels[idx + 1], classified);
    }
  }

  throw lastError;
}
