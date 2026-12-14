import { dateKeyToDayStartMs, formatDurationHuman, formatLocalDateKey, formatTimeShort } from './scheduler';
import { parseHHMMToMinutes } from './blueprint';
import { classifyTimelineItemType, shouldTrackMissedOrCheckIn } from './timelineCategories';
import type { ScheduleBlock, Task } from './types';

export type TimelineItemPhase =
  | 'COMPLETED'
  | 'MISSED'
  | 'PAST_UNCONFIRMED'
  | 'ACTIVE'
  | 'UPCOMING';

export interface TimeWindowEntry {
  id: string;
  startMs: number;
  endMs: number;
  isCompleted: boolean;
  isMissed?: boolean;
  blockId?: string;
  createdAtMs?: number | null;
}

export const MISSED_CHECKIN_REASONS = [
  { id: 'SLEPT_LATE', label: 'Slept late' },
  { id: 'SOMETHING_CAME_UP', label: 'Something came up' },
  { id: 'LOW_ENERGY', label: 'Low energy' },
  { id: 'RAN_OUT_OF_TIME', label: 'Ran out of time' },
  { id: 'SKIPPED', label: 'Skipped today' },
] as const;

export type MissedCheckInReasonId = (typeof MISSED_CHECKIN_REASONS)[number]['id'];

/**
 * Classifies a scheduled timeline item strictly against the live wall clock (`nowMs`).
 * - Future items (`nowMs < startMs`) are ALWAYS `UPCOMING` and never active.
 * - Items inside `[startMs, endMs)` are automatically `ACTIVE` without manual start.
 * - Elapsed items (`nowMs >= endMs`) that were never confirmed remain `PAST_UNCONFIRMED`
 *   (never auto-completed) so they enter the conversational check-in queue.
 */
export function getTimelineItemPhase(
  item: Pick<TimeWindowEntry, 'startMs' | 'endMs' | 'isCompleted' | 'isMissed'>,
  nowMs: number
): TimelineItemPhase {
  if (item.isCompleted) return 'COMPLETED';
  if (item.isMissed) return 'MISSED';
  if (nowMs < item.startMs) return 'UPCOMING';
  if (nowMs < item.endMs || item.endMs <= item.startMs) return 'ACTIVE';
  return 'PAST_UNCONFIRMED';
}

/**
 * Strict time-gating rule: a scheduled task/event/routine can ONLY be actively
 * started or opened in Focus mode while its scheduled time window is live
 * (`nowMs >= startMs && nowMs < endMs`). Future tasks cannot be started early,
 * and past tasks must be checked in or moved to a new time.
 */
export function canStartTimelineItem(
  item: Pick<TimeWindowEntry, 'startMs' | 'endMs' | 'isCompleted' | 'isMissed'>,
  nowMs: number
): boolean {
  return getTimelineItemPhase(item, nowMs) === 'ACTIVE';
}

/**
 * Selects which timeline item deserves the active live purple card.
 * Returns ONLY an item whose scheduled window is actively running right now.
 * Returns `null` during free gaps (e.g., at 6:20 PM waiting for a 6:40 PM task)
 * so upcoming items never falsely look "started".
 */
export function selectActiveTimelineEntryId<T extends TimeWindowEntry>(
  entries: readonly T[],
  nowMs: number,
  activeFocusBlockId?: string | null
): string | null {
  if (activeFocusBlockId) {
    const focused = entries.find(
      (e) =>
        e.blockId === activeFocusBlockId && getTimelineItemPhase(e, nowMs) === 'ACTIVE'
    );
    if (focused) return focused.id;
  }

  const running = entries.find((e) => getTimelineItemPhase(e, nowMs) === 'ACTIVE');
  return running?.id ?? null;
}

/**
 * Collects all elapsed, unconfirmed items for today in chronological order
 * so check-in asks "Did you finish X?" ONLY after an item's scheduled end time
 * has actually passed WHILE the workspace & item were active — never retroactively
 * for hours before onboarding completed or before the item was created.
 */
export function buildPendingCheckInQueue<T extends TimeWindowEntry>(
  entries: readonly T[],
  nowMs: number,
  options?: { activeSinceMs?: number | null }
): T[] {
  const activeSinceMs =
    typeof options?.activeSinceMs === 'number' && Number.isFinite(options.activeSinceMs)
      ? options.activeSinceMs
      : null;

  return entries
    .filter((e) => {
      if (!(e.endMs > e.startMs) || nowMs < e.endMs) return false;
      if (getTimelineItemPhase(e, nowMs) !== 'PAST_UNCONFIRMED') return false;
      if (activeSinceMs !== null && e.endMs <= activeSinceMs) return false;
      if (
        typeof e.createdAtMs === 'number' &&
        Number.isFinite(e.createdAtMs) &&
        e.endMs <= e.createdAtMs
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => a.startMs - b.startMs);
}

/**
 * Filters elapsed unconfirmed schedule blocks so Day Boundary Anchors (Wake Up / Sleep)
 * and Lifestyle Routines (Breakfast, Workout, etc.) NEVER enter the "Did you do X?" check-in queue.
 * Optionally restricts results to `todayKey` so yesterday's stale blocks never hijack today's check-in.
 */
export function filterCheckInEligibleBlocks(
  blocks: readonly ScheduleBlock[],
  taskById: ReadonlyMap<string, Pick<Task, 'id' | 'title' | 'status'>>,
  todayKey?: string
): ScheduleBlock[] {
  return blocks.filter((blk) => {
    const task = taskById.get(blk.taskId);
    if (!task) return false;
    if (task.status === 'COMPLETED') return false;
    if (todayKey && formatLocalDateKey(new Date(blk.startAt).getTime()) !== todayKey) {
      return false;
    }
    const itemType = classifyTimelineItemType({ title: task.title, kind: 'BLOCK' });
    return shouldTrackMissedOrCheckIn(itemType);
  });
}

export interface ApplyTaskEditToBlocksInput {
  blocks: readonly ScheduleBlock[];
  taskId: string;
  targetBlockId?: string | null;
  isTaskCompleted: boolean;
  estimateMinutes: number;
  scheduledDateKey?: string;
  startHHMM?: string;
  fallbackDateKey: string;
  createNewBlock?: (spec: {
    startAt: string;
    endAt: string;
    localWallStart: string;
  }) => ScheduleBlock;
}

export interface ApplyTaskEditToBlocksResult {
  nextBlocks: ScheduleBlock[];
  updatedBlock: ScheduleBlock | null;
  createdBlock: ScheduleBlock | null;
  reactivatedFromMissed: boolean;
}

/**
 * Applies a task time/duration edit to schedule blocks:
 * - Updates start/end timestamps & localWallStart.
 * - Immediately reactivates `MISSED` or `CANCELLED` blocks back to `SCHEDULED` when rescheduled
 *   so moving a missed morning task to a live or upcoming slot puts it back on the active timeline right away.
 * - Creates a new `SCHEDULED` block if the task had no existing block and `startHHMM` was provided.
 * - Keeps blocks sorted chronologically by `startAt`.
 */
export function applyTaskEditToBlocks(
  input: ApplyTaskEditToBlocksInput
): ApplyTaskEditToBlocksResult {
  const {
    blocks,
    taskId,
    isTaskCompleted,
    estimateMinutes,
    scheduledDateKey,
    startHHMM,
    fallbackDateKey,
    createNewBlock,
  } = input;

  const resolvedBlockId =
    input.targetBlockId ??
    blocks.find((blk) => blk.taskId === taskId && blk.status !== 'CANCELLED')?.id ??
    null;

  let updatedBlock: ScheduleBlock | null = null;
  let createdBlock: ScheduleBlock | null = null;
  let reactivatedFromMissed = false;

  const mapped = blocks.map((b) => {
    if (!resolvedBlockId || b.id !== resolvedBlockId) return b;
    const prevDateKey = formatLocalDateKey(new Date(b.startAt).getTime());
    const dateKey = scheduledDateKey || prevDateKey;
    const prevStartDate = new Date(b.startAt);
    const prevHHMM = `${String(prevStartDate.getHours()).padStart(2, '0')}:${String(
      prevStartDate.getMinutes()
    ).padStart(2, '0')}`;
    const effectiveHHMM = startHHMM || prevHHMM;
    const startMin = parseHHMMToMinutes(effectiveHHMM);
    const startMs = dateKeyToDayStartMs(dateKey) + startMin * 60_000;
    const endMs = startMs + estimateMinutes * 60_000;
    const startAt = new Date(startMs).toISOString();
    const endAt = new Date(endMs).toISOString();
    const localWallStart = `${dateKey}T${effectiveHHMM}`;

    const timeChanged =
      startAt !== b.startAt ||
      endAt !== b.endAt ||
      Boolean(startHHMM && effectiveHHMM !== prevHHMM) ||
      Boolean(scheduledDateKey && scheduledDateKey !== prevDateKey);

    let nextStatus = b.status;
    if (!isTaskCompleted && (b.status === 'MISSED' || b.status === 'CANCELLED')) {
      nextStatus = 'SCHEDULED';
      reactivatedFromMissed = true;
    } else if (!isTaskCompleted && b.status === 'IN_PROGRESS' && timeChanged) {
      nextStatus = 'SCHEDULED';
    }

    updatedBlock = {
      ...b,
      startAt,
      endAt,
      localWallStart,
      status: nextStatus,
    };
    return updatedBlock;
  });

  if (!updatedBlock && startHHMM && !isTaskCompleted && createNewBlock) {
    const dateKey = scheduledDateKey || fallbackDateKey;
    const startMin = parseHHMMToMinutes(startHHMM);
    const startMs = dateKeyToDayStartMs(dateKey) + startMin * 60_000;
    const endMs = startMs + estimateMinutes * 60_000;
    createdBlock = createNewBlock({
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      localWallStart: `${dateKey}T${startHHMM}`,
    });
    mapped.push(createdBlock);
  }

  const nextBlocks = mapped.sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
  );

  return {
    nextBlocks,
    updatedBlock,
    createdBlock,
    reactivatedFromMissed,
  };
}

/**
 * Describes the calm waiting state shown in the top strip when no task is
 * currently running (e.g., 6:20 PM waiting for 6:40 PM Workout).
 */
export function describeUpcomingAlarmState(
  nextEntry: { title: string; startMs: number; durationMinutes: number; alarmEnabled: boolean } | null,
  nowMs: number,
  autopilotEnabled: boolean
): {
  statusLabel: string;
  detailLabel: string;
  alarmArmed: boolean;
  minutesUntilStart: number | null;
} {
  if (!nextEntry) {
    return {
      statusLabel: 'All quiet · No upcoming alarms',
      detailLabel: 'Your remaining day is open',
      alarmArmed: false,
      minutesUntilStart: null,
    };
  }

  const minutesUntilStart = Math.max(1, Math.ceil((nextEntry.startMs - nowMs) / 60_000));
  const alarmArmed = autopilotEnabled && nextEntry.alarmEnabled;
  const startLabel = formatTimeShort(nextEntry.startMs);
  const durLabel = formatDurationHuman(nextEntry.durationMinutes);

  return {
    statusLabel: alarmArmed
      ? `Alarm armed · Starts in ${formatDurationHuman(minutesUntilStart)}`
      : `Scheduled · Starts in ${formatDurationHuman(minutesUntilStart)}`,
    detailLabel: alarmArmed
      ? `Auto-starts at ${startLabel} · ${durLabel}`
      : `Starts at ${startLabel} · ${durLabel} (alarm muted)`,
    alarmArmed,
    minutesUntilStart,
  };
}

/**
 * Formats a concise, human-readable memory fact recording why a scheduled item
 * was missed so Prioritize and Charlie Blue remember the user's real day context.
 */
export function formatMissedReasonMemoryText(
  title: string,
  startMs: number,
  reasonLabel: string,
  customNote?: string
): string {
  const cleanTitle = title.trim() || 'Scheduled task';
  const cleanReason = reasonLabel.trim();
  const cleanNote = (customNote ?? '').trim();
  const timeLabel = formatTimeShort(startMs);

  if (cleanReason && cleanNote && cleanNote.toLowerCase() !== cleanReason.toLowerCase()) {
    return `Missed "${cleanTitle}" (${timeLabel}): ${cleanReason} — ${cleanNote}`;
  }
  if (cleanNote) {
    return `Missed "${cleanTitle}" (${timeLabel}): ${cleanNote}`;
  }
  if (cleanReason) {
    return `Missed "${cleanTitle}" (${timeLabel}): ${cleanReason}`;
  }
  return `Missed "${cleanTitle}" (${timeLabel}) and set it aside for today.`;
}
