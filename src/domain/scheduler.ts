import type {
  DayCapacitySummary,
  FixedEvent,
  InfeasibilityKind,
  Priority,
  ScheduleBlock,
  Task,
  TimeInterval,
  UserSettings,
} from './types';

const MS_PER_MIN = 60_000;

export function priorityWeight(priority: Priority): number {
  switch (priority) {
    case 'HIGH':
      return 4;
    case 'MEDIUM':
      return 2;
    case 'LOW':
      return 1;
  }
}

export function isValidIanaTimezone(tz: string | undefined | null): tz is string {
  if (!tz || typeof tz !== 'string' || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() }).format(0);
    return true;
  } catch {
    return false;
  }
}

export function formatLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateKeyInTimezone(ms: number, ianaTimezone?: string): string {
  if (!isValidIanaTimezone(ianaTimezone)) {
    return formatLocalDateKey(ms);
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ianaTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return y && m && d ? `${y}-${m}-${d}` : formatLocalDateKey(ms);
}

export function dateKeyToDayStartMs(dateKey: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

/**
 * Computes the exact UTC epoch millisecond corresponding to 00:00:00 wall-clock
 * on `dateKey` (`YYYY-MM-DD`) in `ianaTimezone`. Uses 2-pass convergence so DST
 * spring-forward/fall-back boundaries resolve accurately.
 */
export function zonedDateKeyToDayStartMs(dateKey: string, ianaTimezone?: string): number {
  if (!isValidIanaTimezone(ianaTimezone)) {
    return dateKeyToDayStartMs(dateKey);
  }
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    return dateKeyToDayStartMs(dateKey);
  }
  const desiredUtcWallMs = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: ianaTimezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const wallMsAt = (epochMs: number): number => {
    const parts = fmt.formatToParts(new Date(epochMs));
    const py = Number(parts.find((p) => p.type === 'year')?.value ?? y);
    const pm = Number(parts.find((p) => p.type === 'month')?.value ?? m);
    const pd = Number(parts.find((p) => p.type === 'day')?.value ?? d);
    const phRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    const ph = phRaw === 24 ? 0 : phRaw;
    const pmin = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
    const psec = Number(parts.find((p) => p.type === 'second')?.value ?? 0);
    return Date.UTC(py, pm - 1, pd, ph, pmin, psec, 0);
  };

  let candidate = desiredUtcWallMs;
  for (let i = 0; i < 3; i++) {
    const diff = wallMsAt(candidate) - desiredUtcWallMs;
    if (diff === 0) break;
    candidate -= diff;
  }
  return candidate;
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0, 0));
  const ny = next.getUTCFullYear();
  const nm = String(next.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(next.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function formatTimeShort(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  const h24 = d.getHours();
  const m = d.getMinutes();
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatTimeShortInTimezone(
  isoOrMs: string | number,
  ianaTimezone?: string
): string {
  if (!isValidIanaTimezone(ianaTimezone)) {
    return formatTimeShort(isoOrMs);
  }
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ianaTimezone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(isoOrMs));
  const h = parts.find((p) => p.type === 'hour')?.value ?? '12';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const period = (parts.find((p) => p.type === 'dayPeriod')?.value ?? 'AM').toUpperCase();
  return `${h}:${m} ${period}`;
}

export function formatMinutesAsClock(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDurationHuman(minutes: number): string {
  const rounded = Math.max(0, Math.round(minutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function roundUpTo5Min(ms: number): number {
  const step = 5 * MS_PER_MIN;
  return Math.ceil(ms / step) * step;
}

export function hasTimeOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number
): boolean {
  return aStart < bEnd && bStart < aEnd;
}

export function resolveWorkingWindow(
  dateKey: string,
  settings: Pick<UserSettings, 'workStartMinutes' | 'workEndMinutes'>,
  extendEndMinutes = 0,
  timezone?: string
): TimeInterval {
  const dayStart = zonedDateKeyToDayStartMs(dateKey, timezone);
  const startMs = dayStart + settings.workStartMinutes * MS_PER_MIN;
  const endMs = dayStart + (settings.workEndMinutes + extendEndMinutes) * MS_PER_MIN;
  return { startMs, endMs: Math.max(startMs, endMs) };
}

/**
 * Stage 1: Free-Window Subtraction
 * Subtracts occupied intervals (optionally padded by transition buffer) from sorted base windows
 * and returns sorted disjoint open intervals.
 */
export function subtractWindows(
  baseWindows: TimeInterval[],
  occupied: Array<TimeInterval & { padBuffer?: boolean }>,
  bufferMinutes: number
): TimeInterval[] {
  const padMs = Math.max(0, bufferMinutes) * MS_PER_MIN;
  const expanded = occupied
    .map((o) => ({
      startMs: o.padBuffer ? o.startMs - padMs : o.startMs,
      endMs: o.padBuffer ? o.endMs + padMs : o.endMs,
    }))
    .filter((o) => o.endMs > o.startMs)
    .sort((a, b) => a.startMs - b.startMs);

  // Merge overlapping occupied spans
  const merged: TimeInterval[] = [];
  for (const span of expanded) {
    const prev = merged[merged.length - 1];
    if (prev && span.startMs <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, span.endMs);
    } else {
      merged.push({ ...span });
    }
  }

  const open: TimeInterval[] = [];
  for (const win of baseWindows) {
    if (win.endMs <= win.startMs) continue;
    let cursor = win.startMs;
    for (const occ of merged) {
      if (occ.endMs <= cursor) continue;
      if (occ.startMs >= win.endMs) break;
      if (occ.startMs > cursor) {
        open.push({ startMs: cursor, endMs: Math.min(occ.startMs, win.endMs) });
      }
      cursor = Math.max(cursor, occ.endMs);
      if (cursor >= win.endMs) break;
    }
    if (cursor < win.endMs) {
      open.push({ startMs: cursor, endMs: win.endMs });
    }
  }

  return open.filter((w) => w.endMs - w.startMs >= 5 * MS_PER_MIN);
}

/**
 * Validates that no active schedule blocks or fixed events overlap each other.
 */
export function validateNonOverlapping(
  blocks: ScheduleBlock[],
  events: FixedEvent[]
): { valid: boolean; conflicts: Array<{ aId: string; bId: string; kind: string }> } {
  const items: Array<{ id: string; kind: string; startMs: number; endMs: number }> = [];
  for (const e of events) {
    items.push({
      id: e.id,
      kind: 'FIXED_EVENT',
      startMs: new Date(e.startAt).getTime(),
      endMs: new Date(e.endAt).getTime(),
    });
  }
  for (const b of blocks) {
    if (b.status === 'CANCELLED' || b.status === 'MISSED') continue;
    items.push({
      id: b.id,
      kind: 'TASK_BLOCK',
      startMs: new Date(b.startAt).getTime(),
      endMs: new Date(b.endAt).getTime(),
    });
  }
  items.sort((a, b) => a.startMs - b.startMs);

  const conflicts: Array<{ aId: string; bId: string; kind: string }> = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (items[j].startMs >= items[i].endMs) break;
      if (hasTimeOverlap(items[i].startMs, items[i].endMs, items[j].startMs, items[j].endMs)) {
        conflicts.push({
          aId: items[i].id,
          bId: items[j].id,
          kind: `${items[i].kind}_VS_${items[j].kind}`,
        });
      }
    }
  }
  return { valid: conflicts.length === 0, conflicts };
}

/**
 * Read-time divergence detection (UAT-07):
 * Blocks whose end time has passed without completion enter ELAPSED_UNCONFIRMED (Calm Check-In C1).
 */
export function detectElapsedUnconfirmed(
  blocks: ScheduleBlock[],
  nowMs: number
): ScheduleBlock[] {
  return blocks
    .filter((b) => {
      if (b.status !== 'SCHEDULED' && b.status !== 'IN_PROGRESS') return false;
      const endMs = new Date(b.endAt).getTime();
      return nowMs > endMs;
    })
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

/**
 * Compute truthful capacity summary for a given day (UAT-03).
 */
export function computeDayCapacity(
  dateKey: string,
  settings: Pick<UserSettings, 'workStartMinutes' | 'workEndMinutes' | 'bufferMinutes'>,
  events: FixedEvent[],
  blocks: ScheduleBlock[],
  unscheduledTodayTasks: Task[] = [],
  timezone?: string
): DayCapacitySummary {
  const win = resolveWorkingWindow(dateKey, settings, 0, timezone);
  const workWindowMinutes = Math.round((win.endMs - win.startMs) / MS_PER_MIN);

  const dayEvents = events.filter((e) => {
    const s = new Date(e.startAt).getTime();
    const end = new Date(e.endAt).getTime();
    return hasTimeOverlap(s, end, win.startMs, win.endMs);
  });

  const fixedEventMinutes = dayEvents.reduce((acc, e) => {
    const s = Math.max(win.startMs, new Date(e.startAt).getTime());
    const end = Math.min(win.endMs, new Date(e.endAt).getTime());
    return acc + Math.max(0, Math.round((end - s) / MS_PER_MIN));
  }, 0);

  const openAfterFixed = subtractWindows(
    [win],
    dayEvents.map((e) => ({
      startMs: new Date(e.startAt).getTime(),
      endMs: new Date(e.endAt).getTime(),
      padBuffer: true,
    })),
    settings.bufferMinutes
  );

  const openTaskCapacityMinutes = openAfterFixed.reduce(
    (acc, w) => acc + Math.round((w.endMs - w.startMs) / MS_PER_MIN),
    0
  );
  const bufferMinutesReserved = Math.max(
    0,
    workWindowMinutes - fixedEventMinutes - openTaskCapacityMinutes
  );

  const dayBlocks = blocks.filter((b) => {
    if (b.status === 'CANCELLED' || b.status === 'MISSED') return false;
    return formatDateKeyInTimezone(new Date(b.startAt).getTime(), timezone) === dateKey;
  });

  const plannedBlockMinutes = dayBlocks.reduce((acc, b) => {
    const dur = Math.round(
      (new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / MS_PER_MIN
    );
    return acc + Math.max(0, dur);
  }, 0);

  const extraDemand = unscheduledTodayTasks.reduce((acc, t) => acc + t.remainingMinutes, 0);
  const plannedTaskMinutes = plannedBlockMinutes + extraDemand;
  const overflowMinutes = Math.max(0, plannedTaskMinutes - openTaskCapacityMinutes);
  const remainingFreeMinutes = Math.max(0, openTaskCapacityMinutes - plannedTaskMinutes);

  return {
    dateKey,
    workWindowMinutes,
    fixedEventMinutes,
    bufferMinutesReserved,
    openTaskCapacityMinutes,
    plannedTaskMinutes,
    remainingFreeMinutes,
    overflowMinutes,
    isOverloaded: overflowMinutes > 0,
  };
}

export interface ScheduleTasksInput {
  dateKey: string;
  nowMs: number;
  settings: UserSettings;
  events: FixedEvent[];
  lockedBlocks: ScheduleBlock[];
  tasksToSchedule: Task[];
  allowSplitOverride?: boolean;
  extendEndMinutes?: number;
  waiveBuffer?: boolean;
  timezone?: string;
}

export interface ScheduleTasksResult {
  placedBlocks: ScheduleBlock[];
  unplacedTasks: Task[];
  infeasibilityKind: InfeasibilityKind;
  openWindowsBefore: TimeInterval[];
}

function getDeadlineMs(
  task: Task,
  dateKey: string,
  settings: UserSettings,
  timezone?: string
): number | null {
  if (task.deadlineKind === 'HARD_INSTANT' && task.dueAt) {
    return new Date(task.dueAt).getTime();
  }
  if (task.deadlineKind === 'LOCAL_DATE_EOD' && task.dueLocalDate) {
    return resolveWorkingWindow(task.dueLocalDate, settings, 0, timezone).endMs;
  }
  if (task.dueAt) {
    return new Date(task.dueAt).getTime();
  }
  if (task.dueLocalDate === dateKey) {
    return resolveWorkingWindow(dateKey, settings, 0, timezone).endMs;
  }
  return null;
}

/**
 * Stage 2: EDF-Ordered Placement + Bounded Depth-1 Swap
 */
export function scheduleTasksEDF(input: ScheduleTasksInput): ScheduleTasksResult {
  const {
    dateKey,
    nowMs,
    settings,
    events,
    lockedBlocks,
    tasksToSchedule,
    allowSplitOverride = false,
    extendEndMinutes = 0,
    waiveBuffer = false,
    timezone,
  } = input;

  const win = resolveWorkingWindow(dateKey, settings, extendEndMinutes, timezone);
  const effectiveStart =
    formatDateKeyInTimezone(nowMs, timezone) === dateKey
      ? Math.max(win.startMs, roundUpTo5Min(nowMs))
      : win.startMs;

  const baseWindows: TimeInterval[] =
    effectiveStart < win.endMs ? [{ startMs: effectiveStart, endMs: win.endMs }] : [];

  const buffer = waiveBuffer ? 0 : settings.bufferMinutes;

  const occupied: Array<TimeInterval & { padBuffer?: boolean }> = [
    ...events.map((e) => ({
      startMs: new Date(e.startAt).getTime(),
      endMs: new Date(e.endAt).getTime(),
      padBuffer: true,
    })),
    ...lockedBlocks
      .filter((b) => b.status !== 'CANCELLED' && b.status !== 'MISSED')
      .map((b) => ({
        startMs: new Date(b.startAt).getTime(),
        endMs: new Date(b.endAt).getTime(),
        padBuffer: true,
      })),
  ];

  const initialOpen = subtractWindows(baseWindows, occupied, buffer);
  const openSlots: TimeInterval[] = initialOpen.map((w) => ({ ...w }));

  const deadlineTasks: Array<{ task: Task; deadlineMs: number }> = [];
  const flexibleTasks: Task[] = [];

  for (const task of tasksToSchedule) {
    if (task.remainingMinutes <= 0 || task.status === 'COMPLETED' || task.status === 'ARCHIVED') {
      continue;
    }
    const dl = getDeadlineMs(task, dateKey, settings, timezone);
    if (dl !== null) {
      deadlineTasks.push({ task, deadlineMs: dl });
    } else {
      flexibleTasks.push(task);
    }
  }

  // Sort deadline tasks by EDF -> Priority desc -> Tightest slack asc
  deadlineTasks.sort((a, b) => {
    if (a.deadlineMs !== b.deadlineMs) return a.deadlineMs - b.deadlineMs;
    const pDiff = priorityWeight(b.task.priority) - priorityWeight(a.task.priority);
    if (pDiff !== 0) return pDiff;
    return b.task.remainingMinutes - a.task.remainingMinutes;
  });

  // Sort flexible tasks by Priority desc -> shorter tasks pack nicely if tied
  flexibleTasks.sort((a, b) => {
    const pDiff = priorityWeight(b.priority) - priorityWeight(a.priority);
    if (pDiff !== 0) return pDiff;
    return a.remainingMinutes - b.remainingMinutes;
  });

  const ordered: Array<{ task: Task; deadlineMs: number | null }> = [
    ...deadlineTasks,
    ...flexibleTasks.map((task) => ({ task, deadlineMs: null })),
  ];

  const placed: Array<{
    task: Task;
    deadlineMs: number | null;
    startMs: number;
    endMs: number;
    chunkIdx: number;
  }> = [];
  const unplaced: Task[] = [];

  const bufferMs = buffer * MS_PER_MIN;

  const tryPlaceContiguous = (
    durationMin: number,
    deadlineMs: number | null,
    slots: TimeInterval[]
  ): { slotIdx: number; startMs: number; endMs: number } | null => {
    const durMs = durationMin * MS_PER_MIN;
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const maxEnd = deadlineMs !== null ? Math.min(slot.endMs, deadlineMs) : slot.endMs;
      if (maxEnd - slot.startMs >= durMs) {
        return { slotIdx: i, startMs: slot.startMs, endMs: slot.startMs + durMs };
      }
    }
    return null;
  };

  const consumeFromSlots = (slots: TimeInterval[], startMs: number, endMs: number) => {
    const updated = subtractWindows(
      slots,
      [{ startMs, endMs: endMs + bufferMs, padBuffer: false }],
      0
    );
    slots.length = 0;
    slots.push(...updated);
  };

  for (const item of ordered) {
    const { task, deadlineMs } = item;
    const canSplit = task.splittable || allowSplitOverride;
    const minChunk = Math.max(15, Math.min(task.minChunkMinutes || 30, task.remainingMinutes));

    // Attempt 1: Contiguous fit
    const fit = tryPlaceContiguous(task.remainingMinutes, deadlineMs, openSlots);
    if (fit) {
      placed.push({
        task,
        deadlineMs,
        startMs: fit.startMs,
        endMs: fit.endMs,
        chunkIdx: 0,
      });
      consumeFromSlots(openSlots, fit.startMs, fit.endMs);
      continue;
    }

    // Attempt 2: Bounded depth-1 swap with an already-placed lower-urgency/later-deadline block
    let swapped = false;
    for (let pIdx = placed.length - 1; pIdx >= 0; pIdx--) {
      const existing = placed[pIdx];
      const existingLessUrgent =
        (deadlineMs !== null && (existing.deadlineMs === null || existing.deadlineMs > deadlineMs)) ||
        priorityWeight(task.priority) > priorityWeight(existing.task.priority);

      if (!existingLessUrgent) continue;

      // Reconstruct open slots without `existing`
      const otherOccupied: Array<TimeInterval & { padBuffer?: boolean }> = [
        ...occupied,
        ...placed
          .filter((_, idx) => idx !== pIdx)
          .map((p) => ({ startMs: p.startMs, endMs: p.endMs, padBuffer: false })),
      ];
      const testSlots = subtractWindows(baseWindows, otherOccupied, 0);
      // Re-apply fixed/locked buffer cleanly
      const cleanSlots = subtractWindows(
        initialOpen,
        placed
          .filter((_, idx) => idx !== pIdx)
          .map((p) => ({ startMs: p.startMs, endMs: p.endMs + bufferMs, padBuffer: false })),
        0
      );
      void testSlots;

      const newFit = tryPlaceContiguous(task.remainingMinutes, deadlineMs, cleanSlots);
      if (!newFit) continue;

      const slotsAfterNew = subtractWindows(
        cleanSlots,
        [{ startMs: newFit.startMs, endMs: newFit.endMs + bufferMs, padBuffer: false }],
        0
      );

      const existingDurMin = Math.round((existing.endMs - existing.startMs) / MS_PER_MIN);
      const relocatedFit = tryPlaceContiguous(
        existingDurMin,
        existing.deadlineMs,
        slotsAfterNew
      );

      if (relocatedFit) {
        // Commit bounded 1-swap!
        placed[pIdx] = {
          ...existing,
          startMs: relocatedFit.startMs,
          endMs: relocatedFit.endMs,
        };
        placed.push({
          task,
          deadlineMs,
          startMs: newFit.startMs,
          endMs: newFit.endMs,
          chunkIdx: 0,
        });
        const finalSlots = subtractWindows(
          slotsAfterNew,
          [{ startMs: relocatedFit.startMs, endMs: relocatedFit.endMs + bufferMs, padBuffer: false }],
          0
        );
        openSlots.length = 0;
        openSlots.push(...finalSlots);
        swapped = true;
        break;
      }
    }
    if (swapped) continue;

    // Attempt 3: Split & Pack if splittable
    if (canSplit) {
      let remMin = task.remainingMinutes;
      const chunks: Array<{ startMs: number; endMs: number }> = [];
      const tempSlots = openSlots.map((s) => ({ ...s }));

      for (const slot of tempSlots) {
        if (remMin <= 0) break;
        const maxEnd = deadlineMs !== null ? Math.min(slot.endMs, deadlineMs) : slot.endMs;
        const availMin = Math.floor((maxEnd - slot.startMs) / MS_PER_MIN);
        if (availMin < minChunk && availMin < remMin) continue;

        let takeMin = Math.min(remMin, availMin);
        // Avoid leaving a tiny unusable tail below minChunk
        if (remMin - takeMin > 0 && remMin - takeMin < minChunk) {
          const reduced = remMin - minChunk;
          if (reduced >= minChunk) {
            takeMin = reduced;
          } else {
            continue;
          }
        }

        if (takeMin >= minChunk || takeMin === remMin) {
          chunks.push({
            startMs: slot.startMs,
            endMs: slot.startMs + takeMin * MS_PER_MIN,
          });
          remMin -= takeMin;
        }
      }

      if (remMin === 0 && chunks.length > 0) {
        chunks.forEach((ch, idx) => {
          placed.push({
            task,
            deadlineMs,
            startMs: ch.startMs,
            endMs: ch.endMs,
            chunkIdx: idx,
          });
          consumeFromSlots(openSlots, ch.startMs, ch.endMs);
        });
        continue;
      }
    }

    unplaced.push(task);
  }

  // Honest infeasibility classification
  let infeasibilityKind: InfeasibilityKind = 'NONE';
  if (unplaced.length > 0) {
    const totalRawOpenMin = initialOpen.reduce(
      (acc, w) => acc + Math.floor((w.endMs - w.startMs) / MS_PER_MIN),
      0
    );
    const totalDemandMin = ordered.reduce((acc, o) => acc + o.task.remainingMinutes, 0);
    infeasibilityKind =
      totalDemandMin > totalRawOpenMin ? 'PROVEN_CAPACITY_INFEASIBLE' : 'HEURISTIC_UNSOLVED';
  }

  const placedBlocks: ScheduleBlock[] = placed
    .sort((a, b) => a.startMs - b.startMs)
    .map((p) => ({
      id: `blk-${p.task.id}-${p.chunkIdx}-${p.startMs}`,
      taskId: p.task.id,
      startAt: new Date(p.startMs).toISOString(),
      endAt: new Date(p.endMs).toISOString(),
      originIanaTz: settings.ianaTimezone,
      localWallStart: formatTimeShortInTimezone(p.startMs, timezone),
      status: 'SCHEDULED',
      isLocked: false,
      scheduleVersion: settings.scheduleVersion,
    }));

  return {
    placedBlocks,
    unplacedTasks: unplaced,
    infeasibilityKind,
    openWindowsBefore: initialOpen,
  };
}
