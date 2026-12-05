import type { WorkspaceState } from '../domain/types';

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    token: string;
    body?: unknown;
    idempotencyKey?: string;
    timeoutMs?: number;
  }
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const timeoutMs = options.timeoutMs ?? 15_000;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${options.token}`,
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.idempotencyKey) {
    headers['Idempotency-Key'] = options.idempotencyKey;
  }

  // Only retry idempotent GET/HEAD requests or mutations carrying an explicit Idempotency-Key
  const maxAttempts = method === 'GET' || method === 'HEAD' || Boolean(options.idempotencyKey) ? 2 : 1;

  let res: Response | null = null;
  let lastNetworkErr: unknown = null;
  let timedOut = false;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timerId = controller
      ? setTimeout(() => {
          controller.abort();
        }, timeoutMs)
      : null;

    try {
      res = await fetch(path, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller?.signal,
      });
      lastNetworkErr = null;
      timedOut = false;
      break;
    } catch (err) {
      lastNetworkErr = err;
      timedOut = err instanceof Error && err.name === 'AbortError';
      if (attempt < maxAttempts - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    } finally {
      if (timerId !== null) clearTimeout(timerId);
    }
  }

  if (lastNetworkErr || !res) {
    throw new ApiError(
      timedOut
        ? 'The request timed out. Please try again.'
        : 'Unable to reach the server right now. Check your connection and try again.',
      0,
      timedOut ? 'REQUEST_TIMEOUT' : 'NETWORK_ERROR'
    );
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data.error || `Request failed (${res.status})`,
      res.status,
      data.code,
      data
    );
  }
  return data as T;
}

export function fetchWorkspace(token: string, tz: string): Promise<WorkspaceState> {
  return apiRequest<WorkspaceState>(`/api/workspace?tz=${encodeURIComponent(tz)}`, { token });
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}
