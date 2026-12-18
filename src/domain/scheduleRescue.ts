import { generateRecoveryOptions } from './recovery';
import {
  formatDurationHuman,
  formatLocalDateKey,
  formatTimeShort,
  priorityWeight,
  resolveWorkingWindow,
} from './scheduler';
import { classifyTimelineItemType } from './timelineCategories';
import type {
  DayCapacitySummary,
  FixedEvent,
  RecoveryOption,
  ScheduleBlock,
  Task,
  TriggerType,
  UserSettings,
} from './types';

const MS_PER_MIN = 60_000;

export type RescueSignalKind =
  | 'BEHIND_SCHEDULE'
  | 'OVERLOADED'
  | 'BACK_TO_BACK_CRUNCH'
  | 'MANUAL_CHECK';

export interface RescueActionPlan {
  id: string;
  label: string;
  headline: string;
  ctaLabel: string;
  impactChips: string[];
  option: RecoveryOption;
}

export interface QuietRescueAssessment {
  shouldSurface: boolean;
  isManual: boolean;
  signal: RescueSignalKind | null;
  severity: 'calm' | 'gentle' | 'urgent';
  signature: string;
  eyebrow: string;
  headline: string;
  subline: string;
  protectedNeedleMoverTitle: string | null;
  triggerType: TriggerType;
  triggerReason: string;
  primaryPlan: RescueActionPlan | null;
  alternativePlans: RescueActionPlan[];
  allOptions: RecoveryOption[];
}

export interface EvaluateQuietRescueInput {
  dateKey: string;
  nowMs: number;
  settings: UserSettings;
  events: FixedEvent[];
  tasks: Task[];
  blocks: ScheduleBlock[];
  capacity: DayCapacitySummary;
  elapsedUnconfirmed: ScheduleBlock[];
  forceManual?: boolean;
  manualShiftMinutes?: number;
}

/**
 * Picks the founder's #1 needle-mover task on today's active timeline
 * (deadlines first, then HIGH priority, then earliest scheduled).
 */
export function identifyNeedleMoverTask(
  dateKey: string,
  blocks: ScheduleBlock[],
  tasks: Task[]
): Task | null {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const candidates: Array<{ task: Task; startMs: number }> = [];

  for (const blk of blocks) {
    if (blk.status === 'COMPLETED' || blk.status === 'CANCELLED') continue;
    const startMs = new Date(blk.startAt).getTime();
    if (formatLocalDateKey(startMs) !== dateKey) continue;
    const task = taskMap.get(blk.taskId);
    if (!task || task.status === 'COMPLETED' || task.status === 'ARCHIVED') continue;
    if (classifyTimelineItemType({ title: task.title, kind: 'BLOCK' }) !== 'task') continue;
    candidates.push({ task, startMs });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => {
    const aDl = a.task.deadlineKind !== 'NONE' ? 1 : 0;
    const bDl = b.task.deadlineKind !== 'NONE' ? 1 : 0;
    if (aDl !== bDl) return bDl - aDl;

    const pDiff = priorityWeight(b.task.priority) - priorityWeight(a.task.priority);
    if (pDiff !== 0) return pDiff;

    return a.startMs - b.startMs;
  });

  return candidates[0].task;
}

/**
 * Counts how many remaining active blocks today are stacked back-to-back
 * with less than 5 minutes of breathing room between them.
 */
function countBackToBackRun(dateKey: string, nowMs: number, blocks: ScheduleBlock[], tasks: Task[]): number {
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const remaining = blocks
    .filter((b) => {
      if (b.status === 'COMPLETED' || b.status === 'CANCELLED' || b.status === 'MISSED') return false;
      const startMs = new Date(b.startAt).getTime();
      const endMs = new Date(b.endAt).getTime();
      if (formatLocalDateKey(startMs) !== dateKey) return false;
      if (endMs <= nowMs) return false;
      const task = taskMap.get(b.taskId);
      if (!task || task.status === 'COMPLETED') return false;
      return classifyTimelineItemType({ title: task.title, kind: 'BLOCK' }) === 'task';
    })
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  if (remaining.length < 3) return 0;

  let maxChain = 1;
  let chain = 1;
  for (let i = 1; i < remaining.length; i += 1) {
    const prevEnd = new Date(remaining[i - 1].endAt).getTime();
    const curStart = new Date(remaining[i].startAt).getTime();
    const gapMin = (curStart - prevEnd) / MS_PER_MIN;
    if (gapMin < 5) {
      chain += 1;
      if (chain > maxChain) maxChain = chain;
    } else {
      chain = 1;
    }
  }
  return maxChain;
}

function summarizePlan(
  option: RecoveryOption,
  needleMover: Task | null
): RescueActionPlan {
  const shifted = option.changes.filter((c) => c.action === 'SHIFT');
  const deferred = option.changes.filter((c) => c.action === 'DEFER_TOMORROW');
  const needleMoverDeferred = needleMover
    ? deferred.some((c) => c.taskId === needleMover.id)
    : false;

  const chips: string[] = [];

  if (needleMover && !needleMoverDeferred) {
    chips.push(`Keeps "${needleMover.title}" safe`);
  }

  if (deferred.length > 0) {
    const first = deferred[0];
    chips.push(
      deferred.length === 1
        ? `Moves ${first.taskTitle} to Tomorrow ${formatTimeShort(first.nextStartAt)}`
        : `Moves ${deferred.length} smaller tasks to Tomorrow`
    );
  }

  if (shifted.length > 0) {
    chips.push(
      shifted.length === 1
        ? `Moves 1 task to ${formatTimeShort(shifted[0].nextStartAt)}`
        : `Moves ${shifted.length} tasks to open times`
    );
  }

  if (chips.length < 3 && option.protectedEventIds.length > 0) {
    chips.push('Meetings stay put');
  }

  if (chips.length === 0) {
    chips.push('Nothing overlaps today');
  }

  let label = 'Fix my day';
  let ctaLabel = 'Fix my day';
  let headline = option.title;

  if (option.strategy === 'PROTECT_DEADLINES_DEFER') {
    label = deferred.length === 1 ? 'Keep top task · Move 1' : `Keep top task · Move ${deferred.length}`;
    ctaLabel = deferred.length === 1 ? 'Move 1 to tomorrow' : `Move ${deferred.length} to tomorrow`;
    headline =
      deferred.length === 1
        ? `Move "${deferred[0].taskTitle}" to Tomorrow at ${formatTimeShort(deferred[0].nextStartAt)}`
        : `Move ${deferred.length} smaller tasks to Tomorrow so today feels lighter`;
  } else if (option.strategy === 'LOCAL_RIGHT_SHIFT') {
    label = 'Move later today';
    ctaLabel = 'Move tasks later';
    headline =
      shifted.length > 0
        ? `Move ${shifted.length} ${shifted.length === 1 ? 'task' : 'tasks'} to open times later today`
        : 'Place your remaining tasks in open times today';
  } else if (option.strategy === 'SPLIT_AND_PACK') {
    label = 'Split around meetings';
    ctaLabel = 'Split & fit today';
    headline = 'Break long tasks into shorter parts around your meetings';
  } else if (option.strategy === 'BOUNDARY_TRADEOFF') {
    label = 'Finish later tonight';
    ctaLabel = 'Use extra time tonight';
    headline = option.title;
  }

  return {
    id: option.id,
    label,
    headline,
    ctaLabel,
    impactChips: chips.slice(0, 3),
    option,
  };
}

function hasActionableChange(opt: RecoveryOption): boolean {
  return opt.changes.some((c) => c.action !== 'KEEP');
}

function rankFounderOptions(options: RecoveryOption[], needleMover: Task | null): RecoveryOption[] {
  return [...options].sort((a, b) => {
    // 1. Always prefer hard-valid over advisory boundary override
    if (a.isAdvisoryOnly !== b.isAdvisoryOnly) return a.isAdvisoryOnly ? 1 : -1;

    // 2. Always prefer options that actually change/rescue the schedule when rescuing
    const aAct = hasActionableChange(a) ? 0 : 1;
    const bAct = hasActionableChange(b) ? 0 : 1;
    if (aAct !== bAct) return aAct - bAct;

    // 3. Protect the founder's #1 needle-mover on Today whenever possible
    if (needleMover) {
      const aDefersTop = a.changes.some(
        (c) => c.action === 'DEFER_TOMORROW' && c.taskId === needleMover.id
      );
      const bDefersTop = b.changes.some(
        (c) => c.action === 'DEFER_TOMORROW' && c.taskId === needleMover.id
      );
      if (aDefersTop !== bDefersTop) return aDefersTop ? 1 : -1;
    }

    // 4. Preserve engine recommended order
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return a.disruptionVector.sameDayBlocksMoved - b.disruptionVector.sameDayBlocksMoved;
  });
}

/**
 * Evaluates today's live timeline and decides whether Charlie Blue should calmly
 * surface a one-tap schedule rescue suggestion — or stays completely quiet.
 */
export function evaluateQuietRescue(input: EvaluateQuietRescueInput): QuietRescueAssessment {
  const {
    dateKey,
    nowMs,
    settings,
    events,
    tasks,
    blocks,
    capacity,
    elapsedUnconfirmed,
    forceManual = false,
    manualShiftMinutes = 30,
  } = input;

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const activeTodayBlocks = blocks.filter((b) => {
    if (b.status === 'COMPLETED' || b.status === 'CANCELLED') return false;
    if (formatLocalDateKey(new Date(b.startAt).getTime()) !== dateKey) return false;
    const task = taskMap.get(b.taskId);
    if (!task || task.status === 'COMPLETED' || task.status === 'ARCHIVED') return false;
    return classifyTimelineItemType({ title: task.title, kind: 'BLOCK' }) === 'task';
  });

  if (activeTodayBlocks.length === 0) {
    return {
      shouldSurface: false,
      isManual: forceManual,
      signal: null,
      severity: 'calm',
      signature: 'empty',
      eyebrow: 'Charlie · On track',
      headline: 'Your day is wide open.',
      subline: 'Nothing needs fixing right now.',
      protectedNeedleMoverTitle: null,
      triggerType: 'MANUAL_REPLAN',
      triggerReason: 'No remaining tasks to move.',
      primaryPlan: null,
      alternativePlans: [],
      allOptions: [],
    };
  }

  const needleMover = identifyNeedleMoverTask(dateKey, blocks, tasks);

  // Signal 1: Genuinely behind schedule (past unconfirmed focus blocks)
  const slippedBlocks = elapsedUnconfirmed.filter((b) => {
    const task = taskMap.get(b.taskId);
    return task && task.status !== 'COMPLETED' && classifyTimelineItemType({ title: task.title, kind: 'BLOCK' }) === 'task';
  });

  const slippedMinutes = slippedBlocks.reduce((sum, b) => {
    const dur = Math.max(15, Math.round((new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / MS_PER_MIN));
    return sum + dur;
  }, 0);

  // Signal 2: Day overbooked or remaining planned work exceeds remaining open window before wind-down
  const workWindow = resolveWorkingWindow(dateKey, settings);
  const remainingMinutesLeftInDay = Math.max(0, Math.floor((workWindow.endMs - nowMs) / MS_PER_MIN));
  const remainingPlannedMinutes = activeTodayBlocks.reduce((sum, b) => {
    const startMs = new Date(b.startAt).getTime();
    const endMs = new Date(b.endAt).getTime();
    const effectiveDur =
      endMs <= nowMs
        ? Math.round((endMs - startMs) / MS_PER_MIN)
        : Math.round((endMs - Math.max(nowMs, startMs)) / MS_PER_MIN);
    return sum + Math.max(15, effectiveDur);
  }, 0);

  const safeCapacityOverflow = Number.isFinite(capacity.overflowMinutes)
    ? Math.max(0, capacity.overflowMinutes)
    : 0;
  const lateDayOverflowMin = Math.max(
    safeCapacityOverflow,
    nowMs >= workWindow.startMs && remainingPlannedMinutes > remainingMinutesLeftInDay + 15
      ? remainingPlannedMinutes - remainingMinutesLeftInDay
      : 0
  );

  // Signal 3: Back-to-back crunch (3+ consecutive zero-buffer blocks ahead)
  const backToBackChain = countBackToBackRun(dateKey, nowMs, blocks, tasks);

  let signal: RescueSignalKind | null = null;
  let severity: QuietRescueAssessment['severity'] = 'calm';
  let triggerType: TriggerType = 'MANUAL_REPLAN';
  let triggerReason = 'Make the rest of today feel calmer.';
  let eyebrow = 'Charlie · Easy Fix';
  let headline = 'Want me to fix the rest of today?';
  let subline = 'I can move smaller tasks around your top task without touching meetings.';

  if (slippedBlocks.length > 0) {
    signal = 'BEHIND_SCHEDULE';
    severity = slippedBlocks.length >= 2 || slippedMinutes >= 45 ? 'urgent' : 'gentle';
    triggerType = 'MISSED_CHECKIN';
    triggerReason =
      slippedBlocks.length === 1
        ? `1 earlier task (${formatDurationHuman(slippedMinutes)}) ran past its time.`
        : `${slippedBlocks.length} earlier tasks (${formatDurationHuman(slippedMinutes)}) ran past their times.`;
    eyebrow = `Behind by ${formatDurationHuman(slippedMinutes)}`;
    headline = needleMover
      ? `Running behind — keep "${needleMover.title}" safe?`
      : 'Running behind — want a fresh start for today?';
    subline =
      'No stress. I found a clean plan where nothing overlaps and your meetings stay put.';
  } else if (capacity.isOverloaded || lateDayOverflowMin >= 20) {
    signal = 'OVERLOADED';
    severity = lateDayOverflowMin >= 45 ? 'urgent' : 'gentle';
    triggerType = 'OVERLOAD_REPAIR';
    triggerReason = `Today has ${formatDurationHuman(lateDayOverflowMin)} more tasks than free time.`;
    eyebrow = `Too full by ${formatDurationHuman(lateDayOverflowMin)}`;
    headline = needleMover
      ? `Today is full — keep "${needleMover.title}" & lighten the rest?`
      : 'Today is a bit full — want me to make room?';
    subline =
      'Moving smaller tasks to Tomorrow keeps your main work safe and your evening free.';
  } else if (backToBackChain >= 3) {
    signal = 'BACK_TO_BACK_CRUNCH';
    severity = 'gentle';
    triggerType = 'MANUAL_REPLAN';
    triggerReason = `${backToBackChain} tasks are stacked right next to each other with no break.`;
    eyebrow = 'No breaks ahead';
    headline = 'Your next few tasks have no breaks between them.';
    subline = 'One tap adds breathing room or moves a smaller task to Tomorrow.';
  } else if (forceManual) {
    signal = 'MANUAL_CHECK';
    severity = 'gentle';
    triggerType = 'MANUAL_REPLAN';
    triggerReason = `Making ${manualShiftMinutes}m of breathing room around your tasks.`;
    eyebrow = 'Charlie · Fix My Day';
    headline = needleMover
      ? `Need breathing room? I'll keep "${needleMover.title}" safe.`
      : 'Need a quick reset? Pick a calmer plan.';
    subline = 'One tap to apply, and you can undo it right away.';
  }

  if (!signal) {
    return {
      shouldSurface: false,
      isManual: false,
      signal: null,
      severity: 'calm',
      signature: 'calm',
      eyebrow: 'Charlie · On track',
      headline: 'Your day looks balanced.',
      subline: 'Everything fits nicely right now.',
      protectedNeedleMoverTitle: needleMover?.title ?? null,
      triggerType: 'MANUAL_REPLAN',
      triggerReason: 'Everything fits nicely.',
      primaryPlan: null,
      alternativePlans: [],
      allOptions: [],
    };
  }

  // Generate real, validated recovery plans using the deterministic scheduler
  const effectiveNowMs =
    signal === 'MANUAL_CHECK' ? nowMs + Math.max(15, manualShiftMinutes) * MS_PER_MIN : nowMs;

  let rawOptions = generateRecoveryOptions({
    triggerType,
    triggerReason,
    dateKey,
    nowMs: effectiveNowMs,
    settings,
    events,
    tasks,
    currentBlocks: blocks,
    focusTaskId: needleMover?.id,
  });

  // If the first pass produced no actionable diff during manual trigger, retry with +30m buffer
  if (forceManual && !rawOptions.some(hasActionableChange)) {
    rawOptions = generateRecoveryOptions({
      triggerType,
      triggerReason: 'Making breathing room by moving smaller tasks to later or Tomorrow.',
      dateKey,
      nowMs: nowMs + 45 * MS_PER_MIN,
      settings,
      events,
      tasks,
      currentBlocks: blocks,
      focusTaskId: needleMover?.id,
    });
  }

  const ranked = rankFounderOptions(rawOptions, needleMover);
  const actionableHardValid = ranked.filter(
    (opt) => !opt.isAdvisoryOnly && (hasActionableChange(opt) || forceManual)
  );
  const quickCandidates =
    actionableHardValid.length > 0
      ? actionableHardValid
      : ranked.filter((opt) => hasActionableChange(opt) || forceManual);
  const actionablePlans = quickCandidates.map((opt) => summarizePlan(opt, needleMover));

  const primaryPlan = actionablePlans[0] ?? null;
  const alternativePlans = actionablePlans.slice(1, 3);

  // If automatic signal produced no actionable plan at all, stay quietly out of the way
  const shouldSurface = forceManual ? primaryPlan !== null : primaryPlan !== null && hasActionableChange(primaryPlan.option);

  const signature = [
    signal,
    slippedBlocks.map((b) => b.id).sort().join(','),
    lateDayOverflowMin,
    activeTodayBlocks.length,
    primaryPlan?.id ?? 'none',
  ].join('|');

  return {
    shouldSurface,
    isManual: forceManual,
    signal,
    severity,
    signature,
    eyebrow,
    headline,
    subline,
    protectedNeedleMoverTitle: needleMover?.title ?? null,
    triggerType,
    triggerReason,
    primaryPlan,
    alternativePlans,
    allOptions: ranked,
  };
}
