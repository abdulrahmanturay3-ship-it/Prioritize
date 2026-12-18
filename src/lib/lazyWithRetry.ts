import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'prioritize_chunk_reload_at_v1';
export const CHUNK_RELOAD_COOLDOWN_MS = 20_000;

const DYNAMIC_IMPORT_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i,
  /importing a module script failed/i,
  /error loading dynamically imported module/i,
  /loading chunk [\w-]+ failed/i,
  /chunkloaderror/i,
  /unable to preload css/i,
];

export function isDynamicImportError(error: unknown): boolean {
  if (!error) return false;
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? String((error as { name?: unknown }).name ?? '')
      : '';
  const message =
    typeof error === 'string'
      ? error
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message?: unknown }).message ?? '')
        : '';
  const combined = `${name} ${message}`.trim();
  if (!combined) return false;
  return DYNAMIC_IMPORT_ERROR_PATTERNS.some((pattern) => pattern.test(combined));
}

export function shouldAllowChunkReload(
  lastReloadAtMs: number | null,
  nowMs: number,
  cooldownMs: number = CHUNK_RELOAD_COOLDOWN_MS
): boolean {
  if (lastReloadAtMs === null || !Number.isFinite(lastReloadAtMs)) return true;
  return nowMs - lastReloadAtMs >= cooldownMs;
}

export async function clearBrowserCachesSafe(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    if ('caches' in window && typeof window.caches?.keys === 'function') {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false)));
    }
  } catch {
    // Ignore restricted cache storage environments
  }
}

export function attemptChunkReloadOnce(nowMs: number = Date.now()): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY);
    const lastReloadAt = raw ? Number(raw) : null;
    if (!shouldAllowChunkReload(lastReloadAt, nowMs)) {
      return false;
    }
    window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(nowMs));
  } catch {
    // sessionStorage unavailable (private mode/restricted iframe) — allow single reload
  }
  void clearBrowserCachesSafe().finally(() => {
    window.location.reload();
  });
  return true;
}

export interface LoadWithRetryOptions {
  retries?: number;
  baseDelayMs?: number;
  wait?: (ms: number) => Promise<void>;
  onExhaustedChunkError?: () => boolean;
}

const defaultWait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

export async function loadWithRetry<T>(
  importer: () => Promise<T>,
  options: LoadWithRetryOptions = {}
): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 350;
  const wait = options.wait ?? defaultWait;
  const onExhaustedChunkError = options.onExhaustedChunkError ?? attemptChunkReloadOnce;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await importer();
    } catch (error) {
      lastError = error;
      if (!isDynamicImportError(error)) {
        throw error;
      }
      if (attempt < retries) {
        await wait(baseDelayMs * (attempt + 1));
      }
    }
  }

  // All retries exhausted on a dynamic import / stale chunk error.
  // Trigger a single cooldown-guarded reload so users recover seamlessly after a deploy or restart.
  const reloaded = onExhaustedChunkError();
  if (reloaded) {
    // Keep Suspense pending while the browser navigates to the fresh build so the ErrorBoundary never flashes.
    return new Promise<T>(() => {});
  }
  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(() => loadWithRetry(importer));
}
