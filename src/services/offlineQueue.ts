export interface QueuedMutation {
  id: string;
  path: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  idempotencyKey?: string;
  createdAt: number;
  retries: number;
}

const STORAGE_KEY = 'prioritize_offline_queue_v1';
const MAX_QUEUE_LENGTH = 50;

export function readOfflineQueue(): QueuedMutation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueuedMutation =>
        Boolean(item && typeof item.id === 'string' && typeof item.path === 'string')
    );
  } catch {
    return [];
  }
}

export function writeOfflineQueue(queue: QueuedMutation[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (queue.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(queue.slice(-MAX_QUEUE_LENGTH)));
  } catch {
    // Ignore storage quota errors
  }
}

export function enqueueOfflineMutation(
  mutation: Omit<QueuedMutation, 'id' | 'createdAt' | 'retries'>
): QueuedMutation[] {
  const existing = readOfflineQueue();
  const next: QueuedMutation = {
    ...mutation,
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    retries: 0,
  };
  const updated = [...existing, next].slice(-MAX_QUEUE_LENGTH);
  writeOfflineQueue(updated);
  return updated;
}

export async function flushOfflineQueue(
  executor: (mutation: QueuedMutation) => Promise<void>
): Promise<{ flushed: number; remaining: number }> {
  const queue = readOfflineQueue();
  if (queue.length === 0) return { flushed: 0, remaining: 0 };

  const remaining: QueuedMutation[] = [];
  let flushed = 0;

  for (const item of queue) {
    try {
      await executor(item);
      flushed += 1;
    } catch (err) {
      const status = typeof (err as { status?: unknown })?.status === 'number'
        ? (err as { status: number }).status
        : 0;
      // Drop permanent 4xx errors (e.g. 404 stale IDs) so they never retry endlessly
      if (status >= 400 && status < 500) {
        continue;
      }
      if (item.retries < 3) {
        remaining.push({ ...item, retries: item.retries + 1 });
      }
    }
  }

  writeOfflineQueue(remaining);
  return { flushed, remaining: remaining.length };
}
