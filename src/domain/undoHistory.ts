export interface HistoryEntry<T> {
  id: string;
  label: string;
  before: T;
  after: T;
  timestamp: number;
}

export interface HistoryStack<T> {
  past: HistoryEntry<T>[];
  future: HistoryEntry<T>[];
  maxSize: number;
}

export function createEmptyHistory<T>(maxSize = 30): HistoryStack<T> {
  return {
    past: [],
    future: [],
    maxSize: Math.max(1, maxSize),
  };
}

/**
 * Records a new reversible action. Clears any redo branch (standard editor semantics)
 * and trims oldest history entries beyond maxSize.
 */
export function pushHistoryEntry<T>(
  stack: HistoryStack<T>,
  entry: Omit<HistoryEntry<T>, 'id' | 'timestamp'> & { id?: string; timestamp?: number }
): HistoryStack<T> {
  const fullEntry: HistoryEntry<T> = {
    id: entry.id ?? `hist-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    label: entry.label,
    before: entry.before,
    after: entry.after,
    timestamp: entry.timestamp ?? Date.now(),
  };
  const nextPast = [...stack.past, fullEntry];
  const trimmedPast =
    nextPast.length > stack.maxSize
      ? nextPast.slice(nextPast.length - stack.maxSize)
      : nextPast;

  return {
    ...stack,
    past: trimmedPast,
    future: [],
  };
}

/**
 * Pops the most recent action from `past` and moves it onto `future`.
 * Callers should restore `entry.before`.
 */
export function stepUndo<T>(
  stack: HistoryStack<T>
): { nextStack: HistoryStack<T>; entry: HistoryEntry<T> } | null {
  if (stack.past.length === 0) return null;
  const entry = stack.past[stack.past.length - 1];
  return {
    entry,
    nextStack: {
      ...stack,
      past: stack.past.slice(0, -1),
      future: [entry, ...stack.future].slice(0, stack.maxSize),
    },
  };
}

/**
 * Pops the earliest undone action from `future` and restores it onto `past`.
 * Callers should re-apply `entry.after`.
 */
export function stepRedo<T>(
  stack: HistoryStack<T>
): { nextStack: HistoryStack<T>; entry: HistoryEntry<T> } | null {
  if (stack.future.length === 0) return null;
  const entry = stack.future[0];
  return {
    entry,
    nextStack: {
      ...stack,
      past: [...stack.past, entry].slice(-stack.maxSize),
      future: stack.future.slice(1),
    },
  };
}

export function canUndo<T>(stack: HistoryStack<T>): boolean {
  return stack.past.length > 0;
}

export function canRedo<T>(stack: HistoryStack<T>): boolean {
  return stack.future.length > 0;
}

export function peekUndoLabel<T>(stack: HistoryStack<T>): string | null {
  return stack.past.length > 0 ? stack.past[stack.past.length - 1].label : null;
}

export function peekRedoLabel<T>(stack: HistoryStack<T>): string | null {
  return stack.future.length > 0 ? stack.future[0].label : null;
}
