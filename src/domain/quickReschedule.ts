import {
  addDaysToDateKey,
  dateKeyToDayStartMs,
  formatLocalDateKey,
} from './scheduler';
import { formatMinutesToHHMM } from './blueprint';
import type { FixedEvent, ScheduleBlock } from './types';

export type QuickMovePreset = 'NEXT_OPEN' | 'PLUS_60M' | 'TOMORROW';

export interface QuickRescheduleTarget {
  scheduledDateKey: string;
  startHHMM: string;
  startMs: number;
  endMs: number;
  label: string;
}

interface BusyInterval {
  startMs: number;
  endMs: number;
}

function roundUpToQuarterHourMs(ms: number): number {
  const step = 15 * 60_000;
  return Math.ceil(ms / step) * step;
}

function overlapsAny(startMs: number, endMs: number, busy: readonly BusyInterval[]): boolean {
  return busy.some((b) => startMs < b.endMs && endMs > b.startMs);
}

function buildBusyIntervals(params: {
  blocks: readonly ScheduleBlock[];
  events: readonly FixedEvent[];
  excludeBlockId?: string | null;
}): BusyInterval[] {
  const out: BusyInterval[] = [];
  for (const blk of params.blocks) {
    if (blk.id === params.excludeBlockId) continue;
    if (blk.status === 'CANCELLED' || blk.status === 'MISSED' || blk.status === 'COMPLETED') {
      continue;
    }
    const startMs = new Date(blk.startAt).getTime();
    const endMs = new Date(blk.endAt).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      out.push({ startMs, endMs });
    }
  }
  for (const ev of params.events) {
    const startMs = new Date(ev.startAt).getTime();
    const endMs = new Date(ev.endAt).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      out.push({ startMs, endMs });
    }
  }
  return out.sort((a, b) => a.startMs - b.startMs);
}

function toTarget(startMs: number, durationMinutes: number, label: string): QuickRescheduleTarget {
  const startDate = new Date(startMs);
  const scheduledDateKey = formatLocalDateKey(startMs);
  const startHHMM = formatMinutesToHHMM(startDate.getHours() * 60 + startDate.getMinutes());
  return {
    scheduledDateKey,
    startHHMM,
    startMs,
    endMs: startMs + durationMinutes * 60_000,
    label,
  };
}

/**
 * Pure 1-tap executive reschedule calculator:
 * - `NEXT_OPEN`: finds the earliest conflict-free slot from `nowMs` (or wake time) before sleep today;
 *   if today is full, rolls cleanly into tomorrow's first open slot after wake time.
 * - `PLUS_60M`: shifts the current block forward by +60m (or +60m from now if block is in the past).
 * - `TOMORROW`: moves to tomorrow at the block's original clock time (or wake + 30m if unscheduled).
 */
export function computeQuickRescheduleSlot(params: {
  preset: QuickMovePreset;
  nowMs: number;
  durationMinutes: number;
  wakeMinutes: number;
  sleepMinutes: number;
  currentBlock?: Pick<ScheduleBlock, 'id' | 'startAt' | 'endAt'> | null;
  blocks: readonly ScheduleBlock[];
  events: readonly FixedEvent[];
}): QuickRescheduleTarget {
  const duration = Math.max(5, Math.min(480, Math.round(params.durationMinutes || 30)));
  const durationMs = duration * 60_000;
  const wakeMin = Math.max(0, Math.min(1380, params.wakeMinutes));
  const sleepMin = Math.max(wakeMin + 60, Math.min(1435, params.sleepMinutes));
  const todayKey = formatLocalDateKey(params.nowMs);
  const tomorrowKey = addDaysToDateKey(todayKey, 1);

  if (params.preset === 'PLUS_60M') {
    const baseMs = params.currentBlock
      ? Math.max(new Date(params.currentBlock.startAt).getTime(), params.nowMs)
      : params.nowMs;
    const shiftedStart = roundUpToQuarterHourMs(baseMs + 60 * 60_000);
    return toTarget(shiftedStart, duration, '+1 hour');
  }

  if (params.preset === 'TOMORROW') {
    const tomorrowStart = dateKeyToDayStartMs(tomorrowKey);
    let targetMinutes = Math.min(sleepMin - duration, wakeMin + 30);
    if (params.currentBlock) {
      const prevDate = new Date(params.currentBlock.startAt);
      const prevMinutes = prevDate.getHours() * 60 + prevDate.getMinutes();
      if (prevMinutes >= wakeMin && prevMinutes + duration <= sleepMin) {
        targetMinutes = prevMinutes;
      }
    }
    const startMs = tomorrowStart + Math.max(wakeMin, targetMinutes) * 60_000;
    return toTarget(startMs, duration, 'Tomorrow');
  }

  // NEXT_OPEN: scan today in 15-minute increments between max(now, wake) and sleep - duration
  const busy = buildBusyIntervals({
    blocks: params.blocks,
    events: params.events,
    excludeBlockId: params.currentBlock?.id,
  });

  const scanDay = (dateKey: string, earliestMs: number): number | null => {
    const dayStart = dateKeyToDayStartMs(dateKey);
    const windowStart = Math.max(dayStart + wakeMin * 60_000, roundUpToQuarterHourMs(earliestMs));
    const windowEnd = dayStart + sleepMin * 60_000;

    for (let cursor = windowStart; cursor + durationMs <= windowEnd; cursor += 15 * 60_000) {
      if (!overlapsAny(cursor, cursor + durationMs, busy)) {
        return cursor;
      }
    }
    return null;
  };

  const todaySlot = scanDay(todayKey, params.nowMs);
  if (todaySlot !== null) {
    return toTarget(todaySlot, duration, 'Next open slot');
  }

  const tomorrowStart = dateKeyToDayStartMs(tomorrowKey);
  const tomorrowSlot =
    scanDay(tomorrowKey, tomorrowStart + wakeMin * 60_000) ??
    tomorrowStart + wakeMin * 60_000;
  return toTarget(tomorrowSlot, duration, 'First open slot tomorrow');
}

/**
 * Pure helper to apply an edited FixedEvent back into an event list sorted by start time.
 */
export function applyEventEditToList(
  events: readonly FixedEvent[],
  updated: FixedEvent
): FixedEvent[] {
  return events
    .map((ev) => (ev.id === updated.id ? updated : ev))
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}
