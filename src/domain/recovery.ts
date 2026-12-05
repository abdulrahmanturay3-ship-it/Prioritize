import {
  addDaysToDateKey,
  formatLocalDateKey,
  formatMinutesAsClock,
  formatTimeShort,
  hasTimeOverlap,
  priorityWeight,
  resolveWorkingWindow,
  scheduleTasksEDF,
  subtractWindows,
  validateNonOverlapping,
} from './scheduler';
import type {
  DecisionExplanation,
  DisruptionVector,
  FixedEvent,
  ProposedBlockChange,
  RecoveryOption,
  RecoveryStrategyId,
  ScheduleBlock,
  Task,
  TriggerType,
  UserSettings,
} from './types';

const MS_PER_MIN = 60_000;

export interface GenerateRecoveryInput {
  triggerType: TriggerType;
  triggerReason: string;
  dateKey: string;
  nowMs: number;
  settings: UserSettings;
  events: FixedEvent[];
  tasks: Task[];
  currentBlocks: ScheduleBlock[];
  focusTaskId?: string;
  extraMinutesNeeded?: number;
}

function compareDisruptionVectors(a: DisruptionVector, b: DisruptionVector): number {
  if (a.sameDayBlocksMoved !== b.sameDayBlocksMoved) {
    return a.sameDayBlocksMoved - b.sameDayBlocksMoved;
  }
  if (a.sameDayMinutesShifted !== b.sameDayMinutesShifted) {
    return a.sameDayMinutesShifted - b.sameDayMinutesShifted;
  }
  if (a.cascadeDepth !== b.cascadeDepth) {
    return a.cascadeDepth - b.cascadeDepth;
  }
  if (a.tasksDeferredToNextDay !== b.tasksDeferredToNextDay) {
    return a.tasksDeferredToNextDay - b.tasksDeferredToNextDay;
  }
  return a.deferredPriorityImpact - b.deferredPriorityImpact;
}

function computeDisruption(
  dateKey: string,
  originalBlocks: ScheduleBlock[],
  proposedBlocks: ScheduleBlock[],
  taskMap: Map<string, Task>
): { vector: DisruptionVector; changes: ProposedBlockChange[] } {
  const origByTask = new Map<string, ScheduleBlock>();
  for (const b of originalBlocks) {
    if (b.status === 'CANCELLED' || b.status === 'MISSED') continue;
    if (!origByTask.has(b.taskId)) origByTask.set(b.taskId, b);
  }

  let sameDayBlocksMoved = 0;
  let sameDayMinutesShifted = 0;
  let tasksDeferredToNextDay = 0;
  let deferredPriorityImpact = 0;
  const movedTaskIds = new Set<string>();
  const deferredTaskIds = new Set<string>();
  const changes: ProposedBlockChange[] = [];

  for (const prop of proposedBlocks) {
    const task = taskMap.get(prop.taskId);
    const taskTitle = task?.title ?? 'Task';
    const orig = origByTask.get(prop.taskId);
    const propDate = formatLocalDateKey(new Date(prop.startAt).getTime());

    if (!orig) {
      changes.push({
        blockId: prop.id,
        taskId: prop.taskId,
        taskTitle,
        previousStartAt: null,
        previousEndAt: null,
        nextStartAt: prop.startAt,
        nextEndAt: prop.endAt,
        action: propDate !== dateKey ? 'DEFER_TOMORROW' : 'CREATE',
      });
      if (propDate !== dateKey && !deferredTaskIds.has(prop.taskId)) {
        deferredTaskIds.add(prop.taskId);
        tasksDeferredToNextDay += 1;
        deferredPriorityImpact += task ? priorityWeight(task.priority) : 2;
      }
      continue;
    }

    const origStart = new Date(orig.startAt).getTime();
    const propStart = new Date(prop.startAt).getTime();
    const origDate = formatLocalDateKey(origStart);

    if (origDate === dateKey && propDate !== dateKey) {
      if (!deferredTaskIds.has(prop.taskId)) {
        deferredTaskIds.add(prop.taskId);
        tasksDeferredToNextDay += 1;
        deferredPriorityImpact += task ? priorityWeight(task.priority) : 2;
      }
      changes.push({
        blockId: prop.id,
        taskId: prop.taskId,
        taskTitle,
        previousStartAt: orig.startAt,
        previousEndAt: orig.endAt,
        nextStartAt: prop.startAt,
        nextEndAt: prop.endAt,
        action: 'DEFER_TOMORROW',
      });
    } else if (Math.abs(propStart - origStart) >= 5 * MS_PER_MIN) {
      sameDayBlocksMoved += 1;
      sameDayMinutesShifted += Math.round(Math.abs(propStart - origStart) / MS_PER_MIN);
      movedTaskIds.add(prop.taskId);
      changes.push({
        blockId: prop.id,
        taskId: prop.taskId,
        taskTitle,
        previousStartAt: orig.startAt,
        previousEndAt: orig.endAt,
        nextStartAt: prop.startAt,
        nextEndAt: prop.endAt,
        action: 'SHIFT',
      });
    } else {
      changes.push({
        blockId: prop.id,
        taskId: prop.taskId,
        taskTitle,
        previousStartAt: orig.startAt,
        previousEndAt: orig.endAt,
        nextStartAt: prop.startAt,
        nextEndAt: prop.endAt,
        action: 'KEEP',
      });
    }
  }

  return {
    vector: {
      sameDayBlocksMoved,
      sameDayMinutesShifted,
      cascadeDepth: movedTaskIds.size,
      tasksDeferredToNextDay,
      deferredPriorityImpact,
    },
    changes,
  };
}

export function buildDecisionExplanation(params: {
  changes: ProposedBlockChange[];
  triggerReason: string;
  protectedNames: string[];
  strategy: RecoveryStrategyId;
  extendedCutoffLabel?: string;
}): DecisionExplanation {
  const { changes, triggerReason, protectedNames, strategy, extendedCutoffLabel } = params;
  const meaningful = changes.filter((c) => c.action !== 'KEEP');

  let whatChanged: string;
  if (meaningful.length === 0) {
    whatChanged = 'No blocks moved; existing schedule remains intact.';
  } else {
    whatChanged = meaningful
      .slice(0, 2)
      .map((c) => {
        const dur = Math.round(
          (new Date(c.nextEndAt).getTime() - new Date(c.nextStartAt).getTime()) / MS_PER_MIN
        );
        if (c.action === 'DEFER_TOMORROW') {
          return `${c.taskTitle} (${dur}m) → Tomorrow ${formatTimeShort(c.nextStartAt)}`;
        }
        return `${c.taskTitle} (${dur}m) → Today ${formatTimeShort(c.nextStartAt)}`;
      })
      .join(' · ');
    if (meaningful.length > 2) {
      whatChanged += ` (+${meaningful.length - 2} more)`;
    }
  }

  if (strategy === 'BOUNDARY_TRADEOFF' && extendedCutoffLabel) {
    whatChanged = `Extend today's cutoff to ${extendedCutoffLabel} so all blocks stay today`;
  }

  const whatWasProtected =
    protectedNames.length > 0
      ? protectedNames.slice(0, 3).join(', ')
      : 'Working hours & existing completed blocks';

  const whatCanIDo =
    strategy === 'BOUNDARY_TRADEOFF'
      ? 'Apply with explicit cutoff override, choose another option, or keep original.'
      : 'Apply this recovery plan (with 1-tap Undo) or keep your original schedule.';

  return {
    whatChanged,
    why: triggerReason,
    whatWasProtected,
    whatCanIDo,
  };
}

/**
 * Generates up to 4 named recovery strategies, filters by Stage 1 Hard Validity Gate,
 * and ranks valid options via Stage 2 Lexicographic Disruption Vector.
 */
export function generateRecoveryOptions(input: GenerateRecoveryInput): RecoveryOption[] {
  const {
    triggerReason,
    dateKey,
    nowMs,
    settings,
    events,
    tasks,
    currentBlocks,
    focusTaskId,
    extraMinutesNeeded = 0,
  } = input;

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const tomorrowKey = addDaysToDateKey(dateKey, 1);

  const dayEvents = events.filter(
    (e) => formatLocalDateKey(new Date(e.startAt).getTime()) === dateKey
  );
  const protectedEventIds = dayEvents.map((e) => e.id);
  const protectedNames = dayEvents.map((e) => e.title);

  // Separate locked/completed blocks vs movable today blocks
  const preservedBlocks = currentBlocks.filter((b) => {
    const bDate = formatLocalDateKey(new Date(b.startAt).getTime());
    if (bDate !== dateKey) return true;
    return b.status === 'COMPLETED' || b.isLocked;
  });

  const activeTodayBlocks = currentBlocks.filter((b) => {
    const bDate = formatLocalDateKey(new Date(b.startAt).getTime());
    return (
      bDate === dateKey &&
      (b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS' || b.status === 'MISSED') &&
      !b.isLocked
    );
  });

  // Build candidate tasks needing placement (adjusted for focusTaskId extraMinutesNeeded)
  const activeTaskIds = new Set(activeTodayBlocks.map((b) => b.taskId));
  if (focusTaskId) activeTaskIds.add(focusTaskId);

  const candidateTasks: Task[] = [];
  for (const tid of activeTaskIds) {
    const t = taskMap.get(tid);
    if (!t || t.status === 'COMPLETED' || t.status === 'ARCHIVED') continue;
    const extra = tid === focusTaskId ? extraMinutesNeeded : 0;
    const adjustedRemaining = Math.max(15, t.remainingMinutes + extra);
    candidateTasks.push({
      ...t,
      remainingMinutes: adjustedRemaining,
    });
  }

  // Add protected deadline task names for transparency
  for (const t of candidateTasks) {
    if (t.deadlineKind !== 'NONE' && !protectedNames.includes(t.title)) {
      protectedNames.push(`${t.title} (deadline)`);
    }
  }

  const options: RecoveryOption[] = [];

  // Helper to place deferred tasks onto tomorrow's earliest open window
  const placeOnTomorrow = (deferred: Task[]): ScheduleBlock[] => {
    if (deferred.length === 0) return [];
    const tomorrowEvents = events.filter(
      (e) => formatLocalDateKey(new Date(e.startAt).getTime()) === tomorrowKey
    );
    const tomorrowLocked = preservedBlocks.filter(
      (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === tomorrowKey
    );
    const res = scheduleTasksEDF({
      dateKey: tomorrowKey,
      nowMs: resolveWorkingWindow(tomorrowKey, settings).startMs,
      settings,
      events: tomorrowEvents,
      lockedBlocks: tomorrowLocked,
      tasksToSchedule: deferred,
      allowSplitOverride: false,
    });
    return res.placedBlocks;
  };

  // --- STRATEGY 1: Local Right-Shift (Minimal same-day ripple) ---
  {
    const edf = scheduleTasksEDF({
      dateKey,
      nowMs,
      settings,
      events: dayEvents,
      lockedBlocks: preservedBlocks.filter(
        (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey
      ),
      tasksToSchedule: candidateTasks,
      allowSplitOverride: false,
    });

    if (edf.unplacedTasks.length === 0) {
      const merged = [...preservedBlocks, ...edf.placedBlocks];
      const check = validateNonOverlapping(merged, events);
      if (check.valid) {
        const { vector, changes } = computeDisruption(dateKey, currentBlocks, merged, taskMap);
        const explanation = buildDecisionExplanation({
          changes,
          triggerReason,
          protectedNames,
          strategy: 'LOCAL_RIGHT_SHIFT',
        });
        options.push({
          id: 'opt-local-right-shift',
          strategy: 'LOCAL_RIGHT_SHIFT',
          title: 'Shift affected blocks into later gaps today',
          subtitle: `${vector.sameDayBlocksMoved} block${vector.sameDayBlocksMoved === 1 ? '' : 's'} adjusted · Zero deferral`,
          recommended: false,
          isAdvisoryOnly: false,
          hardValid: true,
          infeasibilityKind: 'NONE',
          disruptionVector: vector,
          reasonCodes: ['LOCAL_RIGHT_SHIFT', 'ZERO_DEFERRAL', 'COMMITMENTS_PROTECTED'],
          explanation,
          proposedBlocks: merged,
          changes,
          protectedEventIds,
          protectedSummary: protectedNames,
        });
      }
    }
  }

  // --- STRATEGY 2: Split & Pack (Split splittable work across today's gaps) ---
  {
    const hasSplittable = candidateTasks.some((t) => t.splittable || t.remainingMinutes >= 60);
    if (hasSplittable) {
      const splitRes = scheduleTasksEDF({
        dateKey,
        nowMs,
        settings,
        events: dayEvents,
        lockedBlocks: preservedBlocks.filter(
          (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey
        ),
        tasksToSchedule: candidateTasks.map((t) => ({
          ...t,
          splittable: t.splittable || t.remainingMinutes >= 60,
          minChunkMinutes: Math.max(30, t.minChunkMinutes || 30),
        })),
        allowSplitOverride: true,
      });

      const tomorrowPlaced = placeOnTomorrow(splitRes.unplacedTasks);
      const merged = [...preservedBlocks, ...splitRes.placedBlocks, ...tomorrowPlaced];
      const check = validateNonOverlapping(merged, events);
      const actuallySplit = splitRes.placedBlocks.length > candidateTasks.length - splitRes.unplacedTasks.length;

      if (check.valid && (actuallySplit || splitRes.unplacedTasks.length === 0)) {
        const { vector, changes } = computeDisruption(dateKey, currentBlocks, merged, taskMap);
        const explanation = buildDecisionExplanation({
          changes,
          triggerReason,
          protectedNames,
          strategy: 'SPLIT_AND_PACK',
        });
        options.push({
          id: 'opt-split-pack',
          strategy: 'SPLIT_AND_PACK',
          title: 'Split focus blocks around fixed commitments',
          subtitle: 'Keeps work today using 30m+ focus chunks',
          recommended: false,
          isAdvisoryOnly: false,
          hardValid: true,
          infeasibilityKind: splitRes.infeasibilityKind,
          disruptionVector: vector,
          reasonCodes: ['SPLIT_AND_PACK', 'MIN_CHUNK_PRESERVED', 'COMMITMENTS_PROTECTED'],
          explanation,
          proposedBlocks: merged,
          changes,
          protectedEventIds,
          protectedSummary: protectedNames,
        });
      }
    }
  }

  // --- STRATEGY 3: Protect Deadlines / Clean Deferral to Tomorrow ---
  {
    // Choose lowest-urgency flexible task(s) to cleanly defer to tomorrow 09:00 so today stays calm
    const sortedDeferOrder = [...candidateTasks].sort((a, b) => {
      const aHasDl = a.deadlineKind !== 'NONE' ? 1 : 0;
      const bHasDl = b.deadlineKind !== 'NONE' ? 1 : 0;
      if (aHasDl !== bHasDl) return aHasDl - bHasDl;
      const pDiff = priorityWeight(a.priority) - priorityWeight(b.priority);
      if (pDiff !== 0) return pDiff;
      return b.remainingMinutes - a.remainingMinutes;
    });

    const todayKeep = [...candidateTasks];
    const deferred: Task[] = [];

    // First try EDF directly; if anything doesn't fit or if we want a clean deferral candidate:
    let todayFit = scheduleTasksEDF({
      dateKey,
      nowMs,
      settings,
      events: dayEvents,
      lockedBlocks: preservedBlocks.filter(
        (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey
      ),
      tasksToSchedule: todayKeep,
    });

    if (todayFit.unplacedTasks.length > 0) {
      // Remove unplaced or lowest-priority flexible tasks until today is 100% conflict-free
      for (const cand of sortedDeferOrder) {
        if (todayFit.unplacedTasks.length === 0) break;
        const idx = todayKeep.findIndex((t) => t.id === cand.id);
        if (idx === -1) continue;
        // Never defer focus task if other tasks exist
        if (cand.id === focusTaskId && todayKeep.length > 1) continue;
        todayKeep.splice(idx, 1);
        deferred.push(cand);
        todayFit = scheduleTasksEDF({
          dateKey,
          nowMs,
          settings,
          events: dayEvents,
          lockedBlocks: preservedBlocks.filter(
            (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey
          ),
          tasksToSchedule: todayKeep,
        });
      }
      // Any remaining unplaced go to tomorrow
      for (const u of todayFit.unplacedTasks) {
        if (!deferred.some((d) => d.id === u.id)) deferred.push(u);
      }
    } else if (sortedDeferOrder.length > 1) {
      // Even if today technically fits with churn, offer clean deferral of lowest-priority item to minimize same-day churn (UAT-13)
      const deferTarget =
        sortedDeferOrder.find((t) => t.id !== focusTaskId && t.deadlineKind === 'NONE') ??
        sortedDeferOrder[0];
      if (deferTarget) {
        const idx = todayKeep.findIndex((t) => t.id === deferTarget.id);
        if (idx !== -1) {
          todayKeep.splice(idx, 1);
          deferred.push(deferTarget);
          todayFit = scheduleTasksEDF({
            dateKey,
            nowMs,
            settings,
            events: dayEvents,
            lockedBlocks: preservedBlocks.filter(
              (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey
            ),
            tasksToSchedule: todayKeep,
          });
        }
      }
    }

    if (deferred.length > 0) {
      const tomorrowPlaced = placeOnTomorrow(deferred);
      const merged = [...preservedBlocks, ...todayFit.placedBlocks, ...tomorrowPlaced];
      const check = validateNonOverlapping(merged, events);
      if (check.valid) {
        const { vector, changes } = computeDisruption(dateKey, currentBlocks, merged, taskMap);
        const firstDeferred = deferred[0];
        const tomStart = tomorrowPlaced[0]
          ? formatTimeShort(tomorrowPlaced[0].startAt)
          : formatMinutesAsClock(settings.workStartMinutes);
        const explanation = buildDecisionExplanation({
          changes,
          triggerReason,
          protectedNames,
          strategy: 'PROTECT_DEADLINES_DEFER',
        });
        options.push({
          id: 'opt-protect-defer',
          strategy: 'PROTECT_DEADLINES_DEFER',
          title: `Move ${firstDeferred.title} to Tomorrow ${tomStart}`,
          subtitle:
            vector.sameDayBlocksMoved === 0
              ? 'Zero same-day churn · Protects fixed events'
              : `Protects deadlines · Defers ${deferred.length} task${deferred.length > 1 ? 's' : ''}`,
          recommended: false,
          isAdvisoryOnly: false,
          hardValid: true,
          infeasibilityKind: 'NONE',
          disruptionVector: vector,
          reasonCodes: ['PROTECT_DEADLINES', 'CLEAN_NEXT_DAY_DEFERRAL', 'MINIMAL_CHURN'],
          explanation,
          proposedBlocks: merged,
          changes,
          protectedEventIds,
          protectedSummary: protectedNames,
        });
      }
    }
  }

  // --- STRATEGY 4: Boundary Tradeoff (Advisory Only — extend cutoff) ---
  {
    const totalDemand = candidateTasks.reduce((acc, t) => acc + t.remainingMinutes, 0);
    const todayLocked = preservedBlocks.filter(
      (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey
    );
    const openNow = subtractWindows(
      [resolveWorkingWindow(dateKey, settings)],
      [
        ...dayEvents.map((e) => ({
          startMs: new Date(e.startAt).getTime(),
          endMs: new Date(e.endAt).getTime(),
          padBuffer: true,
        })),
        ...todayLocked.map((b) => ({
          startMs: new Date(b.startAt).getTime(),
          endMs: new Date(b.endAt).getTime(),
          padBuffer: true,
        })),
      ],
      settings.bufferMinutes
    );
    const availMin = openNow.reduce(
      (acc, w) => acc + Math.floor((w.endMs - w.startMs) / MS_PER_MIN),
      0
    );
    const neededExtension = Math.max(45, Math.min(180, Math.ceil((totalDemand - availMin + 30) / 10) * 10));
    const extRes = scheduleTasksEDF({
      dateKey,
      nowMs,
      settings,
      events: dayEvents,
      lockedBlocks: todayLocked,
      tasksToSchedule: candidateTasks,
      extendEndMinutes: neededExtension,
      waiveBuffer: false,
    });

    const newCutoffMin = settings.workEndMinutes + neededExtension;
    const cutoffLabel = formatMinutesAsClock(newCutoffMin);
    const tomorrowPlaced = placeOnTomorrow(extRes.unplacedTasks);
    const merged = [...preservedBlocks, ...extRes.placedBlocks, ...tomorrowPlaced];
    const check = validateNonOverlapping(merged, events);
    if (check.valid) {
      const { vector, changes } = computeDisruption(dateKey, currentBlocks, merged, taskMap);
      const explanation = buildDecisionExplanation({
        changes,
        triggerReason,
        protectedNames,
        strategy: 'BOUNDARY_TRADEOFF',
        extendedCutoffLabel: cutoffLabel,
      });
      options.push({
        id: 'opt-boundary-tradeoff',
        strategy: 'BOUNDARY_TRADEOFF',
        title: `Extend today cutoff to ${cutoffLabel}`,
        subtitle: 'Advisory override · Keeps tasks today past normal hours',
        recommended: false,
        isAdvisoryOnly: true,
        hardValid: false, // Requires explicit user boundary override
        infeasibilityKind: extRes.infeasibilityKind,
        disruptionVector: vector,
        reasonCodes: ['ADVISORY_REQUIRES_OVERRIDE', 'EXTEND_WORKING_WINDOW'],
        explanation,
        proposedBlocks: merged,
        changes,
        protectedEventIds,
        protectedSummary: protectedNames,
      });
    }
  }

  // Deduplicate identical schedules (except always preserve distinct advisory option)
  const unique: RecoveryOption[] = [];
  const seenKeys = new Set<string>();
  for (const opt of options) {
    const sig =
      opt.strategy === 'BOUNDARY_TRADEOFF'
        ? 'BOUNDARY'
        : opt.proposedBlocks
            .map((b) => `${b.taskId}:${b.startAt}:${b.endAt}`)
            .sort()
            .join('|');
    if (seenKeys.has(sig)) continue;
    seenKeys.add(sig);
    unique.push(opt);
  }

  // Stage 2 Ranking: Hard-valid options first, ordered lexicographically by DisruptionVector;
  // Advisory-only options placed strictly after hard-valid options.
  unique.sort((a, b) => {
    if (a.isAdvisoryOnly !== b.isAdvisoryOnly) return a.isAdvisoryOnly ? 1 : -1;
    return compareDisruptionVectors(a.disruptionVector, b.disruptionVector);
  });

  if (unique.length > 0 && !unique[0].isAdvisoryOnly) {
    unique[0].recommended = true;
  }

  return unique;
}

/**
 * Checks if adding a new Fixed Event conflicts with any active task block.
 */
export function findConflictingTaskBlocks(
  eventStartMs: number,
  eventEndMs: number,
  blocks: ScheduleBlock[]
): ScheduleBlock[] {
  return blocks.filter((b) => {
    if (b.status === 'CANCELLED' || b.status === 'MISSED' || b.status === 'COMPLETED') {
      return false;
    }
    return hasTimeOverlap(
      eventStartMs,
      eventEndMs,
      new Date(b.startAt).getTime(),
      new Date(b.endAt).getTime()
    );
  });
}
