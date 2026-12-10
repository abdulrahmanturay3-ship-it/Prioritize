export interface Time12hParts {
  hour12: number;
  minute: number;
  meridiem: 'AM' | 'PM';
}

/**
 * Parses an internal "HH:MM" (00:00..23:59) string into 12-hour AM/PM parts.
 * Falls back cleanly to 9:00 AM if input is empty or malformed.
 */
export function parseHHMMTo12hParts(hhmm?: string | null): Time12hParts {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm.trim())) {
    return { hour12: 9, minute: 0, meridiem: 'AM' };
  }
  const [rawH, rawM] = hhmm.trim().split(':').map(Number);
  const h24 = Number.isFinite(rawH) ? ((rawH % 24) + 24) % 24 : 9;
  const minute = Number.isFinite(rawM) ? Math.max(0, Math.min(59, Math.floor(rawM))) : 0;
  const meridiem: 'AM' | 'PM' = h24 >= 12 ? 'PM' : 'AM';
  const hour12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { hour12, minute, meridiem };
}

/**
 * Converts 12-hour AM/PM parts back into canonical 2-digit "HH:MM" storage format.
 */
export function format12hPartsToHHMM(
  hour12: number,
  minute: number,
  meridiem: 'AM' | 'PM'
): string {
  const safeHour12 = Math.max(1, Math.min(12, Math.floor(hour12)));
  const safeMin = Math.max(0, Math.min(59, Math.floor(minute)));
  let h24 = safeHour12 % 12;
  if (meridiem === 'PM') {
    h24 += 12;
  }
  return `${String(h24).padStart(2, '0')}:${String(safeMin).padStart(2, '0')}`;
}

/**
 * Formats 12-hour parts as human-readable local time, e.g. "7:30 AM" or "4:00 PM".
 */
export function format12hPartsLabel(parts: Time12hParts): string {
  return `${parts.hour12}:${String(parts.minute).padStart(2, '0')} ${parts.meridiem}`;
}

/**
 * Returns the next upcoming 15-minute boundary in canonical "HH:MM" (00:00..23:45)
 * so picking a time late at night defaults to the evening instead of 10:00 AM.
 */
export function computeNextQuarterHourHHMM(now: Date = new Date()): string {
  const totalMinutes = now.getHours() * 60 + now.getMinutes();
  const nextQuarter = Math.min(23 * 60 + 45, Math.ceil((totalMinutes + 1) / 15) * 15);
  const h = Math.floor(nextQuarter / 60);
  const m = nextQuarter % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export interface AnchorLike {
  id: string;
  startTime: string;
  endTime: string;
}

export function isPinnedBoundaryAnchor(anchorId: string): boolean {
  const lower = anchorId.toLowerCase();
  return lower.includes('wake') || lower.includes('sleep') || lower.includes('wind');
}

/**
 * Splits anchors into pinned leading (wake), reorderable middle (meals/workout),
 * and pinned trailing (sleep/bedtime).
 */
export function partitionAnchors<T extends AnchorLike>(anchors: T[]): {
  leading: T[];
  middle: T[];
  trailing: T[];
} {
  const leading: T[] = [];
  const middle: T[] = [];
  const trailing: T[] = [];

  for (const item of anchors) {
    const lower = item.id.toLowerCase();
    if (lower.includes('wake')) {
      leading.push(item);
    } else if (lower.includes('sleep') || lower.includes('wind')) {
      trailing.push(item);
    } else {
      middle.push(item);
    }
  }
  return { leading, middle, trailing };
}

/**
 * Applies a new ordering of the middle anchors while keeping Wake pinned first
 * and Sleep/Bedtime pinned last. When two items swap slots via drag or arrows,
 * their scheduled time slots can optionally swap so the timeline reflects the
 * chosen order immediately while still letting the user fine-tune any time.
 */
export function applyMiddleAnchorsOrder<T extends AnchorLike>(
  anchors: T[],
  newMiddleOrder: T[],
  options?: { swapTimeSlots?: boolean }
): T[] {
  const { leading, middle, trailing } = partitionAnchors(anchors);
  if (newMiddleOrder.length !== middle.length) {
    return [...leading, ...newMiddleOrder, ...trailing];
  }

  if (!options?.swapTimeSlots) {
    return [...leading, ...newMiddleOrder, ...trailing];
  }

  // Keep existing chronological slot start/end times aligned to the new visual order
  // so dragging Workout before Breakfast gives Workout Breakfast's morning slot automatically.
  const originalSlots = middle.map((item) => ({
    startTime: item.startTime,
    endTime: item.endTime,
  }));

  const alignedMiddle = newMiddleOrder.map((item, idx) => {
    const targetSlot = originalSlots[idx];
    if (!targetSlot) return item;
    return {
      ...item,
      startTime: targetSlot.startTime,
      endTime: targetSlot.endTime,
    };
  });

  return [...leading, ...alignedMiddle, ...trailing];
}

/**
 * Moves a single middle anchor up or down by 1 position, swapping its time slot
 * with its neighbor so the chronological timeline order updates seamlessly.
 */
export function moveMiddleAnchorById<T extends AnchorLike>(
  anchors: T[],
  anchorId: string,
  direction: 'up' | 'down',
  options?: { swapTimeSlots?: boolean }
): T[] {
  const { middle } = partitionAnchors(anchors);
  const idx = middle.findIndex((a) => a.id === anchorId);
  if (idx === -1) return anchors;

  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= middle.length) return anchors;

  const nextMiddle = [...middle];
  const [moved] = nextMiddle.splice(idx, 1);
  nextMiddle.splice(targetIdx, 0, moved);

  return applyMiddleAnchorsOrder(anchors, nextMiddle, {
    swapTimeSlots: options?.swapTimeSlots ?? true,
  });
}

/**
 * Computes downward vertical progress percentage (0..100) through an individual
 * timeline task slot based on the current timestamp.
 */
export function computeTaskVerticalProgress(
  startMs: number,
  endMs: number,
  nowMs: number
): number {
  const duration = endMs - startMs;
  if (duration <= 0) return nowMs >= endMs ? 100 : 0;
  if (nowMs <= startMs) return 0;
  if (nowMs >= endMs) return 100;
  return Math.round(((nowMs - startMs) / duration) * 100);
}

export interface TimelineEntryLike {
  id: string;
  kind: 'BLOCK' | 'EVENT' | 'REPEAT' | 'ANCHOR' | 'HABIT';
  title: string;
  startMs: number;
  endMs: number;
  isCompleted: boolean;
}

const ENTRY_KIND_PRIORITY: Record<TimelineEntryLike['kind'], number> = {
  ANCHOR: 5,
  BLOCK: 4,
  HABIT: 3,
  EVENT: 2,
  REPEAT: 1,
};

function normalizeTimelineTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Removes redundant timeline entries on the same day when a Daily Essential (EVENT)
 * or Repeating Routine (REPEAT) has been promoted into an active/scheduled BLOCK,
 * while always preserving Day Boundary Anchors (ANCHOR) untouched.
 */
export function deduplicateTimelineEntries<T extends TimelineEntryLike>(entries: T[]): T[] {
  const blockTitles = new Set<string>();
  const eventKeyMap = new Map<string, T>();
  const seenBlockSignatures = new Set<string>();

  for (const entry of entries) {
    if (entry.kind === 'BLOCK') {
      blockTitles.add(normalizeTimelineTitle(entry.title));
    }
  }

  const kept: T[] = [];
  const sortedByPriority = [...entries].sort((a, b) => {
    const rankDiff = ENTRY_KIND_PRIORITY[b.kind] - ENTRY_KIND_PRIORITY[a.kind];
    if (rankDiff !== 0) return rankDiff;
    return a.startMs - b.startMs;
  });

  for (const entry of sortedByPriority) {
    if (entry.kind === 'ANCHOR' || entry.kind === 'HABIT') {
      kept.push(entry);
      continue;
    }

    const normTitle = normalizeTimelineTitle(entry.title);

    if (entry.kind === 'BLOCK') {
      const sig = `${normTitle}|${entry.startMs}|${entry.endMs}`;
      if (seenBlockSignatures.has(sig)) continue;
      seenBlockSignatures.add(sig);
      kept.push(entry);
      continue;
    }

    if (entry.kind === 'EVENT') {
      // If a real task block already represents this essential today, skip the duplicate event
      if (blockTitles.has(normTitle)) continue;
      const existingEvent = eventKeyMap.get(normTitle);
      if (existingEvent && Math.abs(existingEvent.startMs - entry.startMs) <= 15 * 60_000) {
        continue;
      }
      eventKeyMap.set(normTitle, entry);
      kept.push(entry);
      continue;
    }

    // REPEAT
    if (blockTitles.has(normTitle) || eventKeyMap.has(normTitle)) continue;
    kept.push(entry);
  }

  return kept.sort((a, b) => {
    if (a.startMs !== b.startMs) return a.startMs - b.startMs;
    if (a.endMs !== b.endMs) return a.endMs - b.endMs;
    return ENTRY_KIND_PRIORITY[b.kind] - ENTRY_KIND_PRIORITY[a.kind];
  });
}

/**
 * Computes where to render the standalone "Now" beam on the vertical timeline.
 * Returns -1 when not viewing today, when there are no entries, OR when a timed entry
 * is currently active (endMs > startMs && startMs <= nowMs < endMs).
 */
export function computeNowBeamInsertIndex(
  entries: ReadonlyArray<Pick<TimelineEntryLike, 'startMs' | 'endMs'>>,
  nowMs: number,
  isToday: boolean
): number {
  if (!isToday || entries.length === 0) return -1;

  const hasActiveWindow = entries.some(
    (e) => e.endMs > e.startMs && e.startMs <= nowMs && nowMs < e.endMs
  );
  if (hasActiveWindow) return -1;

  const nextIdx = entries.findIndex((e) => e.startMs > nowMs);
  return nextIdx === -1 ? entries.length : nextIdx;
}

