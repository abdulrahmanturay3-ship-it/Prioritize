import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Inbox,
  Mic,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  RotateCw,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  DayCapacitySummary,
  EventCategory,
  FixedEvent,
  Habit,
  HabitLog,
  Project,
  RoutineCategory,
  RoutineSlot,
  ScheduleBlock,
  Task,
  TimelineItemType,
  UserSettings,
} from '../../domain/types';
import {
  formatHabitDurationLabel,
  splitTodayHabitsForTimeline,
  type TimedHabitTimelineItem,
} from '../../domain/habitEngine';
import {
  formatRepeatDaysLabel,
  getActiveRoutinesForDate,
} from '../../domain/routineEngine';
import {
  addDaysToDateKey,
  dateKeyToDayStartMs,
  formatDurationHuman,
  formatLocalDateKey,
  formatTimeShort,
} from '../../domain/scheduler';
import {
  computeNowBeamInsertIndex,
  computeTaskVerticalProgress,
  deduplicateTimelineEntries,
} from '../../domain/timelineHelpers';
import {
  buildDayBoundaryAnchors,
  classifyTimelineItemType,
  getRoutineFlavor,
  getRoutineFlavorLabel,
  shouldAllowFocusTimer,
  shouldCountTowardDailyTasks,
  shouldTrackMissedOrCheckIn,
} from '../../domain/timelineCategories';
import {
  buildPendingCheckInQueue,
  canStartTimelineItem,
  describeUpcomingAlarmState,
  filterCheckInEligibleBlocks,
  getTimelineItemPhase,
  selectActiveTimelineEntryId,
} from '../../domain/timelineExecution';
import {
  formatCountdownClock,
  type FocusSessionState,
} from '../../domain/focusTimer';
import { getTaskMeta, type RichTaskMeta } from '../../domain/taskMeta';
import {
  DayAnchorMarker,
  LifestyleRoutineCard,
} from '../../features/timeline/TimelineItemCards';
import { DayBoundsSheet } from '../../features/timeline/DayBoundsSheet';
import { RoutineTimelineQuickEditor } from '../../features/timeline/RoutineTimelineQuickEditor';
import {
  detectAdaptiveRoutineSuggestion,
  loadDismissedAdaptiveRoutineIds,
  markAdaptiveRoutineHandled,
} from '../../domain/adaptiveRhythm';
import {
  buildImmediateRhythmProposal,
  loadRhythmObservations,
  saveRhythmObservation,
  type AdaptiveRhythmProposal,
} from '../../domain/rhythmCheckIn';
import { CharlieBlue } from '../CharlieBlue';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';
import { TodayEmptyTimelineIllustration } from '../artwork/BrandIllustrations';
import {
  ConversationalCheckInCard,
  type CheckInQueueItem,
} from '../ConversationalCheckInCard';
import type { QuickMovePreset } from '../../domain/quickReschedule';
import type { TaskEditPayload } from './TaskDetailSheet';
import { formatMinutesToHHMM } from '../../domain/blueprint';
import { BottomSheet } from '../primitives/BottomSheet';
import {
  SPRING_BOUNCE,
  SPRING_SNAPPY,
  evaluateSwipeIntent,
  triggerHaptic,
} from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';

interface ScheduleViewProps {
  nowMs: number;
  todayKey: string;
  user: UserSettings;
  avatarUrl?: string;
  capacity: DayCapacitySummary;
  projects: Project[];
  tasks: Task[];
  events: FixedEvent[];
  blocks: ScheduleBlock[];
  routines: RoutineSlot[];
  habits?: Habit[];
  habitLogs?: HabitLog[];
  onToggleHabitToday?: (habitId: string, nextDone: boolean, dateKey?: string) => Promise<void> | void;
  completedRoutineKeys: ReadonlySet<string>;
  completedEventIds?: ReadonlySet<string>;
  missedRoutineKeys?: ReadonlySet<string>;
  missedEventIds?: ReadonlySet<string>;
  autopilotEnabled: boolean;
  elapsedUnconfirmed: ScheduleBlock[];
  taskMetaMap: Record<string, RichTaskMeta>;
  focusSession: FocusSessionState | null;
  focusSecondsLeft: number;
  isOnline?: boolean;
  isDesktopShell?: boolean;
  isPro?: boolean;
  onStartFocus: (blockId: string) => void;
  onStartRoutineSlot: (slot: RoutineSlot, dateKey: string) => void;
  onCompleteRoutineSlot: (routineKey: string) => void;
  onMarkMissedRoutine?: (routineKey: string, title?: string) => void;
  onCompleteEvent?: (eventId: string, title: string, durationMinutes: number) => void;
  onMarkMissedEvent?: (eventId: string, title?: string) => void;
  onMarkMissedBlock?: (blockId: string) => void;
  onRecordMissedReason?: (payload: {
    title: string;
    startMs: number;
    durationMinutes: number;
    reason: string;
    customNote: string;
    taskId?: string;
    blockId?: string;
  }) => void;
  onDeleteEvent?: (eventId: string) => void;
  onOpenEventEdit?: (eventId: string) => void;
  onToggleAutopilot: () => void;
  onToggleFocusPause: () => void;
  onCompleteBlock: (blockId: string, taskId: string) => void;
  onOpenTaskDetail: (taskId: string, blockId?: string) => void;
  onOpenCapture: (dateKey?: string) => void;
  onOpenResolveOverload: () => void;
  onCheckInComplete: (blockId: string) => void;
  onCheckInRecover: (blockId: string) => void;
  onQuickRescheduleTask?: (
    taskId: string,
    preset: QuickMovePreset,
    blockId?: string
  ) => Promise<void> | void;
  onEditTask?: (taskId: string, payload: TaskEditPayload) => Promise<void> | void;
  onOpenSettings: () => void;
  onUpdateDayBounds?: (next: { wakeMinutes: number; sleepMinutes: number }) => Promise<void> | void;
  onOpenLiveVoice?: () => void;
  onPlanTaskToday?: (taskId: string) => void;
  onOpenRoutines?: () => void;
  onUpdateRoutine?: (id: string, updates: Partial<Omit<RoutineSlot, 'id'>>) => Promise<void> | void;
  onDeleteRoutine?: (id: string) => Promise<void> | void;
  onOpenHabits?: () => void;
  isGuest?: boolean;
  onPromptSaveAccount?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  undoLabel?: string | null;
  redoLabel?: string | null;
  onUndo?: () => void;
  onRedo?: () => void;
}

interface TimelineEntry {
  id: string;
  kind: 'BLOCK' | 'REPEAT' | 'EVENT' | 'ANCHOR' | 'HABIT';
  itemType: TimelineItemType;
  anchorRole?: 'wake' | 'sleep';
  isNextDay?: boolean;
  routineCategory?: RoutineCategory;
  eventCategory?: EventCategory;
  startMs: number;
  endMs: number;
  title: string;
  subtitle: string;
  isActive: boolean;
  isCompleted: boolean;
  isMissed: boolean;
  durationMinutes: number;
  blockId?: string;
  taskId?: string;
  routineSlot?: RoutineSlot;
  routineKey?: string;
  habitItem?: TimedHabitTimelineItem;
  alarmEnabled: boolean;
  priority?: Task['priority'];
  subtaskCount?: number;
  subtaskDone?: number;
  createdAtMs?: number | null;
}

function getGreeting(nowMs: number): string {
  const hour = new Date(nowMs).getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const SPARK_ANGLES = [0, 60, 120, 180, 240, 300] as const;

const CompletionSparkBurst: React.FC = () => (
  <span
    aria-hidden="true"
    className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible z-20"
  >
    {SPARK_ANGLES.map((deg, i) => {
      const rad = (deg * Math.PI) / 180;
      const dx = Math.cos(rad) * 18;
      const dy = Math.sin(rad) * 18;
      return (
        <motion.span
          key={deg}
          initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
          animate={{ x: dx, y: dy, scale: [0.3, 1.15, 0], opacity: [1, 1, 0] }}
          transition={{ duration: 0.44, ease: [0.22, 1, 0.36, 1] }}
          className={`absolute w-1.5 h-1.5 rounded-full ${
            i % 2 === 0 ? 'bg-[#FBC94A]' : 'bg-[#1E7A4F]'
          }`}
        />
      );
    })}
  </span>
);

interface SwipeableTimelineSlotProps {
  disabled?: boolean;
  canComplete: boolean;
  canFocus: boolean;
  roundedClass?: string;
  onSwipeComplete: () => void;
  onSwipeFocus: () => void;
  children: (wasDragging: () => boolean) => React.ReactNode;
}

const SwipeableTimelineSlot: React.FC<SwipeableTimelineSlotProps> = ({
  disabled = false,
  canComplete,
  canFocus,
  roundedClass = 'rounded-2xl',
  onSwipeComplete,
  onSwipeFocus,
  children,
}) => {
  const x = useMotionValue<number>(0);
  const rightBgOpacity = useTransform(x, (raw: number | string) => {
    const v = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
    if (!Number.isFinite(v) || v <= 12) return 0;
    return Math.min(1, (v - 12) / 56);
  });
  const leftBgOpacity = useTransform(x, (raw: number | string) => {
    const v = typeof raw === 'number' ? raw : Number.parseFloat(String(raw));
    if (!Number.isFinite(v) || v >= -12) return 0;
    return Math.min(1, (-12 - v) / 56);
  });
  const draggedUntilRef = useRef(0);

  if (disabled) {
    return <div className="flex-1 min-w-0">{children(() => false)}</div>;
  }

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 10) {
      draggedUntilRef.current = Date.now() + 260;
    }
    const intent = evaluateSwipeIntent(info.offset.x, info.velocity.x, {
      canComplete,
      canFocus,
    });
    if (intent === 'COMPLETE') {
      triggerHaptic('success');
      playSfx('swipe');
      onSwipeComplete();
    } else if (intent === 'FOCUS') {
      triggerHaptic('swipe');
      playSfx('swipe');
      onSwipeFocus();
    }
  };

  return (
    <div className={`relative flex-1 min-w-0 overflow-hidden ${roundedClass}`}>
      {/* Right-swipe emerald Done reveal */}
      {canComplete && (
        <motion.div
          aria-hidden="true"
          style={{ opacity: rightBgOpacity }}
          className={`pointer-events-none absolute inset-0 ${roundedClass} bg-[#E6F6EE] border border-[#BFE6D2] px-4 flex items-center justify-start gap-1.5 text-[#1E7A4F]`}
        >
          <span className="w-6 h-6 rounded-full bg-[#1E7A4F] text-white flex items-center justify-center">
            <Check className="w-3.5 h-3.5" strokeWidth={3} />
          </span>
          <span className="text-xs font-extrabold">Done</span>
        </motion.div>
      )}

      {/* Left-swipe golden Focus reveal */}
      {canFocus && (
        <motion.div
          aria-hidden="true"
          style={{ opacity: leftBgOpacity }}
          className={`pointer-events-none absolute inset-0 ${roundedClass} bg-[#FFF5D9] border border-[#F3D88B] px-4 flex items-center justify-end gap-1.5 text-[#9E5B08]`}
        >
          <span className="text-xs font-extrabold">Focus</span>
          <span className="w-6 h-6 rounded-full bg-[#FBC94A] text-[#1A1B2E] flex items-center justify-center">
            <Play className="w-3 h-3 fill-current ml-0.5" />
          </span>
        </motion.div>
      )}

      <motion.div
        drag="x"
        dragDirectionLock
        dragConstraints={{ left: canFocus ? -102 : 0, right: canComplete ? 102 : 0 }}
        dragElastic={0.16}
        dragSnapToOrigin
        style={{ x, touchAction: 'pan-y' }}
        onDragEnd={handleDragEnd}
        className="relative z-10 min-w-0"
      >
        {children(() => Date.now() < draggedUntilRef.current)}
      </motion.div>
    </div>
  );
};

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  nowMs,
  todayKey,
  user,
  avatarUrl,
  capacity,
  projects,
  tasks,
  events,
  blocks,
  routines,
  habits = [],
  habitLogs = [],
  onToggleHabitToday,
  completedRoutineKeys,
  completedEventIds,
  missedRoutineKeys,
  missedEventIds,
  autopilotEnabled,
  elapsedUnconfirmed,
  taskMetaMap,
  focusSession,
  focusSecondsLeft,
  isOnline = true,
  isDesktopShell = true,
  onStartFocus,
  onStartRoutineSlot,
  onCompleteRoutineSlot,
  onMarkMissedRoutine,
  onCompleteEvent,
  onMarkMissedEvent,
  onMarkMissedBlock,
  onRecordMissedReason,
  onDeleteEvent,
  onOpenEventEdit,
  onToggleAutopilot,
  onToggleFocusPause,
  onCompleteBlock,
  onOpenTaskDetail,
  onOpenCapture,
  onOpenResolveOverload,
  onCheckInComplete,
  onCheckInRecover,
  onQuickRescheduleTask,
  onEditTask,
  onOpenSettings,
  onUpdateDayBounds,
  onOpenLiveVoice,
  onPlanTaskToday,
  onOpenRoutines,
  onUpdateRoutine,
  onDeleteRoutine,
  onOpenHabits,
  isGuest = false,
  onPromptSaveAccount,
  canUndo = false,
  canRedo = false,
  undoLabel,
  redoLabel,
  onUndo,
  onRedo,
}) => {
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [inspectedEntry, setInspectedEntry] = useState<TimelineEntry | null>(null);
  const [celebratedEntryId, setCelebratedEntryId] = useState<string | null>(null);
  const [untimedHabitsExpanded, setUntimedHabitsExpanded] = useState(true);
  const [rhythmShiftProposal, setRhythmShiftProposal] = useState<AdaptiveRhythmProposal | null>(
    null
  );
  const [dayBoundsModal, setDayBoundsModal] = useState<{
    open: boolean;
    focus?: 'wake' | 'sleep';
  }>({ open: false });

  useEffect(() => {
    if (!celebratedEntryId) return;
    const timer = window.setTimeout(() => setCelebratedEntryId(null), 540);
    return () => window.clearTimeout(timer);
  }, [celebratedEntryId]);

  useEffect(() => {
    setSelectedDateKey((prev) => {
      const validKeys = new Set(
        [-1, 0, 1, 2, 3, 4, 5].map((offset) => addDaysToDateKey(todayKey, offset))
      );
      return validKeys.has(prev) ? prev : todayKey;
    });
  }, [todayKey]);

  const firstName = user.displayName.trim().split(/\s+/)[0] || 'Friend';
  const initials =
    user.displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .join('') || 'FR';

  const datesWithTasks = useMemo(() => {
    const set = new Set<string>();
    for (const ev of events) {
      set.add(formatLocalDateKey(new Date(ev.startAt).getTime()));
    }
    for (const blk of blocks) {
      if (blk.status !== 'CANCELLED') {
        set.add(formatLocalDateKey(new Date(blk.startAt).getTime()));
      }
    }
    return set;
  }, [events, blocks]);

  const dayCapsules = useMemo(() => {
    return [-1, 0, 1, 2, 3, 4, 5].map((offset) => {
      const key = addDaysToDateKey(todayKey, offset);
      const d = new Date(dateKeyToDayStartMs(key));
      const hasRepeating = getActiveRoutinesForDate(routines, key).length > 0;
      return {
        key,
        weekday: d.toLocaleDateString(undefined, { weekday: 'short' }),
        dayNum: d.getDate(),
        isToday: key === todayKey,
        hasActivity: datesWithTasks.has(key) || hasRepeating,
      };
    });
  }, [todayKey, datesWithTasks, routines]);

  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const unscheduledInbox = useMemo(() => {
    const scheduledTaskIds = new Set(
      blocks.filter((b) => b.status !== 'CANCELLED').map((b) => b.taskId)
    );
    return tasks.filter((t) => t.status !== 'COMPLETED' && !scheduledTaskIds.has(t.id));
  }, [tasks, blocks]);

  const activeRoutineCount = useMemo(
    () => getActiveRoutinesForDate(routines, selectedDateKey).length,
    [routines, selectedDateKey]
  );

  const todayHabitsSplit = useMemo(
    () => splitTodayHabitsForTimeline(habits, habitLogs, selectedDateKey),
    [habits, habitLogs, selectedDateKey]
  );

  const entries = useMemo(() => {
    const list: TimelineEntry[] = [];

    for (const blk of blocks) {
      if (blk.status === 'CANCELLED') continue;
      if (formatLocalDateKey(new Date(blk.startAt).getTime()) !== selectedDateKey) continue;
      const task = taskMap.get(blk.taskId);
      if (!task) continue;
      const inferredType = classifyTimelineItemType({ title: task.title, kind: 'BLOCK' });
      // Wake Up & Sleep render strictly as sleek Day Boundary Anchors (never as duration blocks or check-ins)
      if (inferredType === 'anchor') continue;

      const startMs = new Date(blk.startAt).getTime();
      const endMs = new Date(blk.endAt).getTime();
      const proj = projectMap.get(task.projectId);
      const meta = getTaskMeta(taskMetaMap, task.id, task.title);

      const isCompleted = blk.status === 'COMPLETED' || task.status === 'COMPLETED';
      const isMissed = inferredType === 'task' ? blk.status === 'MISSED' && !isCompleted : false;
      list.push({
        id: blk.id,
        kind: 'BLOCK',
        itemType: inferredType,
        startMs,
        endMs,
        title: task.title,
        subtitle:
          proj && !proj.isInbox
            ? task.notes
              ? `${proj.name} · ${task.notes}`
              : proj.name
            : task.notes || '',
        isActive:
          inferredType === 'task' &&
          selectedDateKey === todayKey &&
          nowMs >= startMs &&
          nowMs < endMs &&
          !isCompleted &&
          !isMissed,
        isCompleted,
        isMissed,
        durationMinutes: Math.max(5, Math.round((endMs - startMs) / 60_000)),
        blockId: blk.id,
        taskId: task.id,
        alarmEnabled: inferredType === 'task' ? meta.alertEnabled !== false : false,
        priority: task.priority,
        subtaskCount: task.subtasks.length,
        subtaskDone: task.subtasks.filter((s) => s.isCompleted).length,
        createdAtMs: blk.createdAt
          ? new Date(blk.createdAt).getTime()
          : task.createdAt
            ? new Date(task.createdAt).getTime()
            : null,
      });
    }

    for (const ev of events) {
      if (formatLocalDateKey(new Date(ev.startAt).getTime()) !== selectedDateKey) continue;
      const itemType = classifyTimelineItemType({
        title: ev.title,
        kind: 'EVENT',
        category: ev.category,
        explicitType: ev.itemType,
      });
      // Wake Up & Sleep render strictly as sleek Day Boundary Anchors (no duration blocks)
      if (itemType === 'anchor') continue;

      const startMs = new Date(ev.startAt).getTime();
      const endMs = new Date(ev.endAt).getTime();
      const manuallyDone = completedEventIds?.has(ev.id) ?? false;
      const isMissed = itemType === 'task' ? (missedEventIds?.has(ev.id) ?? false) && !manuallyDone : false;
      list.push({
        id: ev.id,
        kind: 'EVENT',
        itemType,
        eventCategory: ev.category,
        startMs,
        endMs,
        title: ev.title,
        subtitle: itemType === 'routine' ? 'Daily' : 'Scheduled event',
        isActive:
          itemType === 'task' &&
          selectedDateKey === todayKey &&
          nowMs >= startMs &&
          nowMs < endMs &&
          !manuallyDone &&
          !isMissed,
        isCompleted: manuallyDone,
        isMissed,
        durationMinutes: Math.max(5, Math.round((endMs - startMs) / 60_000)),
        alarmEnabled: itemType === 'task',
        createdAtMs: ev.createdAt ? new Date(ev.createdAt).getTime() : null,
      });
    }

    const dayStartMs = dateKeyToDayStartMs(selectedDateKey);
    const activeRepeating = getActiveRoutinesForDate(routines, selectedDateKey);
    for (const slot of activeRepeating) {
      const itemType = classifyTimelineItemType({
        title: slot.title,
        kind: slot.kind,
        category: slot.category,
        explicitType: slot.itemType,
      });
      if (itemType === 'anchor') continue;

      const startMs = dayStartMs + slot.startMinutes * 60_000;
      const endMs = startMs + slot.durationMinutes * 60_000;
      const routineKey = `${slot.id}:${selectedDateKey}`;
      const isCompleted = completedRoutineKeys.has(routineKey);
      const isMissed =
        itemType === 'task' ? (missedRoutineKeys?.has(routineKey) ?? false) && !isCompleted : false;
      list.push({
        id: `repeat:${routineKey}`,
        kind: 'REPEAT',
        itemType,
        routineCategory: slot.category,
        startMs,
        endMs,
        title: slot.title,
        subtitle: formatRepeatDaysLabel(slot.daysOfWeek),
        isActive:
          itemType === 'task' &&
          selectedDateKey === todayKey &&
          nowMs >= startMs &&
          nowMs < endMs &&
          !isCompleted &&
          !isMissed,
        isCompleted,
        isMissed,
        durationMinutes: slot.durationMinutes,
        routineSlot: slot,
        routineKey,
        alarmEnabled: itemType === 'task' ? slot.alarmEnabled : false,
        subtaskCount: itemType === 'task' ? (slot.prepSteps?.length ?? 0) : 0,
        subtaskDone: 0,
      });
    }

    // Timed Habits appear distinctly on the timeline without inflating tasks or triggering overdue guilt
    for (const item of todayHabitsSplit.timedHabits) {
      const startMs = dayStartMs + item.startMinutes * 60_000;
      const endMs = startMs + item.durationMinutes * 60_000;
      list.push({
        id: `habit:${item.habit.id}:${selectedDateKey}`,
        kind: 'HABIT',
        itemType: 'routine',
        startMs,
        endMs,
        title: item.habit.title,
        subtitle: item.goalProgress.goalDays
          ? `Day ${item.goalProgress.dayNumber}/${item.goalProgress.goalDays}`
          : item.stats.currentStreak > 0
            ? `${item.stats.currentStreak}d streak`
            : 'Daily habit',
        isActive: false,
        isCompleted: item.stats.completedToday,
        isMissed: false,
        durationMinutes: item.durationMinutes,
        habitItem: item,
        alarmEnabled: false,
      });
    }

    // Frame active timelines with sleek single-timestamp Wake Up & Wind Down & Sleep boundary markers
    if (list.length > 0) {
      const boundaryAnchors = buildDayBoundaryAnchors(user, selectedDateKey);
      for (const anchor of boundaryAnchors) {
        list.push({
          id: anchor.id,
          kind: 'ANCHOR',
          itemType: 'anchor',
          anchorRole: anchor.anchorRole,
          isNextDay: anchor.isNextDay,
          startMs: anchor.timeMs,
          endMs: anchor.timeMs,
          title: anchor.title,
          subtitle: anchor.anchorRole === 'wake' ? 'Day start' : anchor.isNextDay ? 'Next day' : 'Day end',
          isActive: false,
          isCompleted: false,
          isMissed: false,
          durationMinutes: 0,
          alarmEnabled: true,
        });
      }
    }

    return deduplicateTimelineEntries(list);
  }, [
    blocks,
    events,
    routines,
    todayHabitsSplit.timedHabits,
    user,
    selectedDateKey,
    todayKey,
    nowMs,
    taskMap,
    projectMap,
    taskMetaMap,
    completedRoutineKeys,
    completedEventIds,
    missedRoutineKeys,
    missedEventIds,
  ]);

  // Metrics & Focus Engine strictly track Focus Tasks (anchors and lifestyle routines never inflate or penalize task counts)
  const taskEntries = useMemo(
    () => entries.filter((e) => shouldCountTowardDailyTasks(e.itemType)),
    [entries]
  );
  const routineEntriesCount = useMemo(
    () => entries.filter((e) => e.itemType === 'routine' && e.kind !== 'HABIT').length,
    [entries]
  );
  const habitEntriesCount = useMemo(
    () => entries.filter((e) => e.kind === 'HABIT').length,
    [entries]
  );
  const totalCount = taskEntries.length;
  const doneCount = taskEntries.filter((e) => e.isCompleted).length;
  const progressPct = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  const currentEntry = useMemo(
    () => taskEntries.find((e) => !e.isCompleted && !e.isMissed && e.isActive) ?? null,
    [taskEntries]
  );
  const nextEntry = useMemo(
    () =>
      taskEntries.find(
        (e) => !e.isCompleted && !e.isMissed && e.startMs > nowMs && e.id !== currentEntry?.id
      ) ?? null,
    [taskEntries, nowMs, currentEntry?.id]
  );
  const minutesUntilNext = nextEntry
    ? Math.max(1, Math.ceil((nextEntry.startMs - nowMs) / 60_000))
    : null;
  const currentEntryLiveSecondsLeft = currentEntry
    ? Math.max(0, Math.floor((currentEntry.endMs - nowMs) / 1000))
    : 0;

  // Ordered queue of elapsed unconfirmed Focus Tasks & Events ONLY whose window ended
  // AFTER the user finished setup AND after the item was created (zero retroactive or meal spam).
  const activeSinceMs = useMemo(() => {
    if (!user.onboardingCompletedAt) return null;
    const parsed = new Date(user.onboardingCompletedAt).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, [user.onboardingCompletedAt]);

  const pendingCheckInQueue = useMemo<CheckInQueueItem[]>(() => {
    if (selectedDateKey !== todayKey) return [];
    const checkInEligible = entries.filter((e) => shouldTrackMissedOrCheckIn(e.itemType));
    const fromEntries = buildPendingCheckInQueue(checkInEligible, nowMs, {
      activeSinceMs,
    }).map<CheckInQueueItem>((e) => ({
      id: e.id,
      kind: e.kind === 'ANCHOR' || e.kind === 'HABIT' ? 'REPEAT' : e.kind,
      title: e.title,
      startMs: e.startMs,
      endMs: e.endMs,
      durationMinutes: e.durationMinutes,
      blockId: e.blockId,
      taskId: e.taskId,
      routineKey: e.routineKey,
      routineId: e.routineSlot?.id,
      isRecharge: false,
    }));
    const seenBlockIds = new Set(fromEntries.map((i) => i.blockId).filter(Boolean));
    const eligibleElapsed = filterCheckInEligibleBlocks(elapsedUnconfirmed, taskMap, todayKey);
    for (const blk of eligibleElapsed) {
      if (seenBlockIds.has(blk.id)) continue;
      const task = taskMap.get(blk.taskId);
      if (!task) continue;
      const startMs = new Date(blk.startAt).getTime();
      const endMs = new Date(blk.endAt).getTime();
      if (!(endMs > startMs) || nowMs < endMs) continue;
      if (activeSinceMs !== null && endMs <= activeSinceMs) continue;
      const createdAtIso = blk.createdAt ?? task.createdAt;
      if (createdAtIso) {
        const createdMs = new Date(createdAtIso).getTime();
        if (Number.isFinite(createdMs) && endMs <= createdMs) continue;
      }
      fromEntries.push({
        id: blk.id,
        kind: 'BLOCK',
        title: task.title,
        startMs,
        endMs,
        durationMinutes: Math.max(5, Math.round((endMs - startMs) / 60_000)),
        blockId: blk.id,
        taskId: task.id,
      });
    }
    return fromEntries.sort((a, b) => a.startMs - b.startMs);
  }, [entries, elapsedUnconfirmed, taskMap, selectedDateKey, todayKey, nowMs, activeSinceMs]);

  const upcomingAlarmMeta = useMemo(
    () =>
      describeUpcomingAlarmState(
        nextEntry
          ? {
              title: nextEntry.title,
              startMs: nextEntry.startMs,
              durationMinutes: nextEntry.durationMinutes,
              alarmEnabled: nextEntry.alarmEnabled,
            }
          : null,
        nowMs,
        autopilotEnabled
      ),
    [nextEntry, nowMs, autopilotEnabled]
  );

  // Live downward-moving timeline progress % from the user's real Wake Up start down to Wind Down & Sleep end
  const timelineFlow = useMemo(() => {
    const dayStart = dateKeyToDayStartMs(selectedDateKey);
    const defaultWakeMs = dayStart + (user.wakeMinutes ?? 420) * 60_000;
    const rawSleepMin = user.sleepMinutes ?? 1380;
    const rawWakeMin = user.wakeMinutes ?? 420;
    const defaultSleepMs =
      dayStart + (rawSleepMin <= rawWakeMin ? rawSleepMin + 1440 : rawSleepMin) * 60_000;
    const firstStartMs = entries.length > 0 ? entries[0].startMs : defaultWakeMs;
    const lastEndMs =
      entries.length > 0
        ? Math.max(firstStartMs + 60 * 60_000, entries[entries.length - 1].endMs)
        : defaultSleepMs;
    const span = Math.max(60 * 60_000, lastEndMs - firstStartMs);
    const progressRatio =
      selectedDateKey === todayKey
        ? Math.max(0.03, Math.min(1, (nowMs - firstStartMs) / span))
        : selectedDateKey < todayKey
          ? 1
          : 0;
    const nowInsertIndex = computeNowBeamInsertIndex(
      entries,
      nowMs,
      selectedDateKey === todayKey
    );
    return {
      progressPct: Math.round(progressRatio * 100),
      nowInsertIndex,
    };
  }, [entries, selectedDateKey, todayKey, nowMs, user.wakeMinutes, user.sleepMinutes]);

  const nextRoutineEntry = useMemo(
    () =>
      !currentEntry && !nextEntry && selectedDateKey === todayKey
        ? entries.find(
            (e) => e.itemType === 'routine' && !e.isCompleted && e.startMs > nowMs
          ) ?? null
        : null,
    [entries, currentEntry, nextEntry, selectedDateKey, todayKey, nowMs]
  );

  // Pixel-accurate purple rail fill anchored to the live Now dot (or active slider)
  const timelineRailContainerRef = useRef<HTMLDivElement | null>(null);
  const nowBeamDotRef = useRef<HTMLSpanElement | null>(null);
  const activeSliderRef = useRef<HTMLDivElement | null>(null);
  const [railFillPx, setRailFillPx] = useState<number | null>(null);

  useEffect(() => {
    const measureRailFill = () => {
      if (selectedDateKey !== todayKey) {
        setRailFillPx(null);
        return;
      }
      const container = timelineRailContainerRef.current;
      if (!container) return;
      const containerRect = container.getBoundingClientRect();
      const railTopOffset = 16; // matches top-4
      const railMaxHeight = Math.max(0, containerRect.height - 32); // matches top-4 bottom-4
      const targetEl = nowBeamDotRef.current ?? activeSliderRef.current;
      if (!targetEl) {
        setRailFillPx(null);
        return;
      }
      const targetRect = targetEl.getBoundingClientRect();
      const targetY = targetRect.top + targetRect.height / 2 - containerRect.top - railTopOffset;
      setRailFillPx(Math.max(8, Math.min(railMaxHeight, Math.round(targetY))));
    };

    measureRailFill();
    const rafId = window.requestAnimationFrame(measureRailFill);
    const container = timelineRailContainerRef.current;
    let observer: ResizeObserver | null = null;
    if (container && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measureRailFill);
      observer.observe(container);
    }
    window.addEventListener('resize', measureRailFill);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', measureRailFill);
    };
  }, [entries.length, timelineFlow.nowInsertIndex, currentEntry?.id, selectedDateKey, todayKey]);

  const selectedLabel = new Date(dateKeyToDayStartMs(selectedDateKey)).toLocaleDateString(
    undefined,
    { weekday: 'long', month: 'short', day: 'numeric' }
  );

  const ringR = 18;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - progressPct / 100);

  const startTimelineEntry = (target: TimelineEntry) => {
    // Only Focus Tasks can launch the Focus Timer; strictly time-gated to active window
    if (
      !shouldAllowFocusTimer(target.itemType) ||
      selectedDateKey !== todayKey ||
      !canStartTimelineItem(target, nowMs)
    ) {
      return;
    }
    const isRunningTarget = Boolean(
      target.blockId && focusSession?.blockId === target.blockId && focusSession.isRunning
    );
    const isPausedTarget = Boolean(
      target.blockId && focusSession?.blockId === target.blockId && !focusSession.isRunning
    );
    if (isRunningTarget || isPausedTarget) {
      onToggleFocusPause();
      return;
    }
    if (target.blockId) {
      onStartFocus(target.blockId);
      return;
    }
    if (target.routineSlot) {
      onStartRoutineSlot(target.routineSlot, selectedDateKey);
      return;
    }
    const startDate = new Date(target.startMs);
    onStartRoutineSlot(
      {
        id: target.id,
        title: target.title,
        kind: 'EVENT',
        category: 'OTHER',
        startMinutes: startDate.getHours() * 60 + startDate.getMinutes(),
        durationMinutes: target.durationMinutes,
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        alarmEnabled: target.alarmEnabled,
        warnBeforeMinutes: 5,
        isActive: true,
        sortOrder: 0,
      },
      selectedDateKey
    );
  };

  const [dismissedRoutineIds, setDismissedRoutineIds] = useState<Set<string>>(() =>
    loadDismissedAdaptiveRoutineIds()
  );

  const adaptiveRoutineSuggestion = useMemo(
    () =>
      selectedDateKey === todayKey
        ? detectAdaptiveRoutineSuggestion({
            user,
            events,
            routines,
            dismissedIds: dismissedRoutineIds,
          })
        : null,
    [selectedDateKey, todayKey, user, events, routines, dismissedRoutineIds]
  );

  const handleDismissAdaptiveSuggestion = (id: string) => {
    markAdaptiveRoutineHandled(id);
    setDismissedRoutineIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* 1. Calm Tiimo-Style Daily Header */}
      <section
        aria-label="Daily overview"
        className={`prioritize-hero-grad relative -mx-4 -mt-3 px-4 pt-5 pb-5 rounded-b-[32px] bg-linear-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] text-white shadow-lg shadow-[#5B4BE7]/22 overflow-hidden ${
          isDesktopShell ? 'lg:mx-0 lg:mt-0 lg:rounded-[28px] lg:px-6 lg:py-5' : ''
        }`}
      >
        <TopographicContourOverlay variant="hero" />

        <div className="relative z-10 space-y-3.5">
          {/* Top bar: Synchronized Date · Time on left, Alarms toggle + Profile initials on right */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex items-center gap-1.5 text-[11px] font-bold text-white/90 truncate">
              <span className="truncate">{selectedLabel}</span>
              <span aria-hidden="true" className="text-white/45">·</span>
              <span
                data-testid="live-header-clock"
                className="text-white font-extrabold tabular-nums whitespace-nowrap shrink-0"
              >
                {formatTimeShort(nowMs)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <AnimatePresence>
                {(canUndo || canRedo) && onUndo && onRedo && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={SPRING_SNAPPY}
                    data-testid="hero-undo-redo"
                    className="flex items-center gap-1"
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      disabled={!canUndo}
                      onClick={() => {
                        triggerHaptic('tap');
                        onUndo();
                      }}
                      aria-label={undoLabel ? `Undo ${undoLabel}` : 'Undo last change'}
                      title={undoLabel ? `Undo: ${undoLabel} (Ctrl+Z)` : 'Undo (Ctrl+Z)'}
                      className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 border border-white/25 text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.9 }}
                      disabled={!canRedo}
                      onClick={() => {
                        triggerHaptic('tap');
                        onRedo();
                      }}
                      aria-label={redoLabel ? `Redo ${redoLabel}` : 'Redo last undone change'}
                      title={redoLabel ? `Redo: ${redoLabel} (Ctrl+Shift+Z)` : 'Redo (Ctrl+Shift+Z)'}
                      className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 border border-white/25 text-white flex items-center justify-center transition cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </motion.button>
                  </motion.div>
                )}
              </AnimatePresence>

              {onOpenLiveVoice && (
                <button
                  type="button"
                  onClick={onOpenLiveVoice}
                  aria-label="Start Live Voice conversation"
                  title="Live Voice Planner"
                  className="relative w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={onToggleAutopilot}
                aria-label={autopilotEnabled ? 'Mute task alarms' : 'Turn on task alarms'}
                className={`min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1 border transition cursor-pointer whitespace-nowrap ${
                  autopilotEnabled
                    ? 'bg-white/22 border-white/40 text-white'
                    : 'bg-white/10 border-white/20 text-white/75'
                }`}
              >
                {autopilotEnabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{autopilotEnabled ? 'Reminders' : 'Muted'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Open settings"
                className="w-8 h-8 rounded-full bg-white/18 hover:bg-white/28 border border-white/30 text-white font-extrabold text-[11px] flex items-center justify-center transition cursor-pointer lg:hidden overflow-hidden"
              >
                {avatarUrl || user.avatarUrl ? (
                  <img
                    src={avatarUrl || user.avatarUrl}
                    alt={user.displayName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </button>
            </div>
          </div>

          {/* Greeting + Progress Ring */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="text-[24px] font-extrabold tracking-tight leading-tight text-balance">
                {getGreeting(nowMs)}, {firstName}
              </h1>
              <p className="text-xs text-white/90 font-semibold mt-1 leading-snug tabular-nums">
                {totalCount === 0
                  ? selectedDateKey === todayKey
                    ? 'Open day ahead · add your first task'
                    : 'Nothing scheduled for this day yet'
                  : `${doneCount} of ${totalCount} ${totalCount === 1 ? 'task' : 'tasks'} done`}
              </p>
            </div>

            <motion.div
              key={`ring-${doneCount}`}
              initial={doneCount > 0 ? { scale: 1.12 } : false}
              animate={{ scale: 1 }}
              transition={SPRING_BOUNCE}
              className="relative w-12 h-12 flex items-center justify-center shrink-0"
              aria-label={`Daily progress ${progressPct} percent`}
            >
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
                <circle
                  cx="22"
                  cy="22"
                  r={ringR}
                  stroke="rgba(255,255,255,0.22)"
                  strokeWidth="4"
                  fill="none"
                />
                {progressPct > 0 ? (
                  <circle
                    cx="22"
                    cy="22"
                    r={ringR}
                    stroke="#FBC94A"
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-500"
                  />
                ) : (
                  <circle cx="40" cy="22" r="2.2" fill="#FBC94A" />
                )}
              </svg>
              <span className="absolute text-[10px] font-extrabold text-[#FFF4D6] tabular-nums">
                {progressPct}%
              </span>
            </motion.div>
          </div>

          {/* Live Now (Auto-Running) vs Upcoming (Alarm Armed — No Premature Start) */}
          {selectedDateKey === todayKey && (currentEntry || nextEntry) && (
            <div
              data-testid="hero-now-next-strip"
              className="rounded-2xl bg-white/14 backdrop-blur-md border border-[#FBC94A]/30 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-extrabold text-[#FFE49B] tabular-nums flex items-center gap-1.5">
                  {currentEntry ? (
                    <>
                      <span className="w-1.5 h-1.5 rounded-full bg-[#FBC94A] animate-pulse shrink-0" />
                      <span className="truncate">
                        {focusSession && currentEntry.blockId === focusSession.blockId
                          ? `Focus view · ${formatCountdownClock(focusSecondsLeft)} left`
                          : `Running now · ${formatCountdownClock(currentEntryLiveSecondsLeft)} left`}
                      </span>
                    </>
                  ) : (
                    <>
                      {upcomingAlarmMeta.alarmArmed ? (
                        <Bell className="w-3 h-3 text-[#FFE49B] shrink-0" />
                      ) : (
                        <BellOff className="w-3 h-3 text-white/70 shrink-0" />
                      )}
                      <span className="truncate">{upcomingAlarmMeta.statusLabel}</span>
                    </>
                  )}
                </div>
                <div className="text-[13px] font-extrabold text-white truncate mt-0.5">
                  {currentEntry ? currentEntry.title : nextEntry?.title}
                </div>
                <div className="text-[11px] text-white/85 font-semibold tabular-nums truncate">
                  {currentEntry
                    ? `${formatTimeShort(currentEntry.startMs)} - ${formatTimeShort(currentEntry.endMs)}`
                    : upcomingAlarmMeta.detailLabel}
                </div>
                {currentEntry && (
                  <div className="mt-1.5 h-1 w-full rounded-full bg-white/18 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#FBC94A] transition-[width] duration-700"
                      style={{
                        width: `${Math.max(
                          4,
                          computeTaskVerticalProgress(currentEntry.startMs, currentEntry.endMs, nowMs)
                        )}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {currentEntry ? (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentEntry.blockId && focusSession?.blockId === currentEntry.blockId) {
                        onStartFocus(currentEntry.blockId);
                      } else {
                        startTimelineEntry(currentEntry);
                      }
                    }}
                    className="min-h-[34px] px-3 rounded-xl bg-white/18 hover:bg-white/28 active:scale-[0.96] text-white border border-white/30 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>
                      {currentEntry.blockId && focusSession?.blockId === currentEntry.blockId
                        ? 'Open'
                        : 'Focus'}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Mark ${currentEntry.title} done`}
                    onClick={() => {
                      triggerHaptic('success');
                      setCelebratedEntryId(currentEntry.id);
                      if (currentEntry.blockId && currentEntry.taskId) {
                        onCompleteBlock(currentEntry.blockId, currentEntry.taskId);
                      } else if (currentEntry.routineKey) {
                        onCompleteRoutineSlot(currentEntry.routineKey);
                      } else if (currentEntry.kind === 'EVENT' && onCompleteEvent) {
                        onCompleteEvent(
                          currentEntry.id,
                          currentEntry.title,
                          currentEntry.durationMinutes
                        );
                      }
                    }}
                    className="w-8 h-8 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] flex items-center justify-center transition cursor-pointer shrink-0"
                  >
                    <Check className="w-4 h-4" strokeWidth={3} />
                  </button>
                </div>
              ) : nextEntry ? (
                <div
                  data-testid="hero-upcoming-alarm-badge"
                  className="px-2.5 py-1.5 rounded-xl bg-white/12 border border-white/20 text-right shrink-0"
                >
                  <div className="text-[10px] font-bold text-white/75 leading-none">
                    {upcomingAlarmMeta.alarmArmed ? 'Focus ping' : 'Due'}
                  </div>
                  <div className="text-xs font-extrabold text-[#FFE49B] tabular-nums mt-0.5 leading-none">
                    {formatTimeShort(nextEntry.startMs)}
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {/* 2. Clean 7-Day Date Strip with Spring Shared-Element Capsule */}
      <div className="grid grid-cols-7 gap-1" role="tablist" aria-label="Select day">
        {dayCapsules.map((day) => {
          const active = day.key === selectedDateKey;
          return (
            <motion.button
              key={day.key}
              type="button"
              role="tab"
              aria-selected={active}
              whileTap={{ scale: 0.94 }}
              transition={SPRING_SNAPPY}
              onClick={() => {
                triggerHaptic('select');
                setSelectedDateKey(day.key);
              }}
              className={`relative min-h-[56px] rounded-full py-1.5 px-0.5 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                active
                  ? 'text-white'
                  : 'bg-white border border-[#E8E6F5] text-[#1A1B2E] hover:border-[#C7C4F0]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="schedule-day-active"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-full bg-linear-to-b from-[#4734CE] to-[#6B57F3] shadow-md shadow-[#5B4BE7]/25"
                />
              )}
              <span
                className={`relative z-10 text-[10px] font-semibold ${
                  active ? 'text-white/85' : 'text-[#767894]'
                }`}
              >
                {day.weekday}
              </span>
              <span className="relative z-10 text-xs font-extrabold tabular-nums mt-0.5">
                {day.dayNum}
              </span>
              <span
                aria-hidden="true"
                className={`relative z-10 w-1.5 h-1.5 rounded-full mt-1 ${
                  active ? 'bg-[#FBC94A]' : day.hasActivity ? 'bg-[#C4BCFA]' : 'bg-transparent'
                }`}
              />
            </motion.button>
          );
        })}
      </div>

      {/* 3. Overload Warning Banner (Warm Golden Accent Surface) */}
      {selectedDateKey === todayKey && capacity.isOverloaded && (
        <div className="rounded-2xl bg-[#FFF8E4] dark:bg-[#2A2315] border border-[#F3D88B] dark:border-[#5C481E] p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-[#B86E14] dark:text-[#FBC94A] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#1A1B2E] dark:text-white">
                Today is overbooked by {formatDurationHuman(capacity.overflowMinutes)}
              </div>
              <p className="text-[11px] text-[#52546E] dark:text-[#C5CBE3] mt-0.5">
                Tap Rebalance to move overflow tasks calmly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenResolveOverload}
            data-testid="schedule-rebalance-day-btn"
            className="min-h-[34px] px-3 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold shrink-0 whitespace-nowrap cursor-pointer transition"
          >
            Rebalance Day
          </button>
        </div>
      )}

      {/* 4. Compact Non-Intrusive Check-In Strip (only for genuinely elapsed Focus Tasks after setup) */}
      {selectedDateKey === todayKey && pendingCheckInQueue.length > 0 && (
        <ConversationalCheckInCard
          queue={pendingCheckInQueue}
          onConfirmDone={(item) => {
            if (item.blockId && item.taskId) {
              onCompleteBlock(item.blockId, item.taskId);
            } else if (item.routineKey) {
              onCompleteRoutineSlot(item.routineKey);
            } else if (item.kind === 'EVENT' && onCompleteEvent) {
              onCompleteEvent(item.id, item.title, item.durationMinutes);
            } else if (item.blockId) {
              onCheckInComplete(item.blockId);
            }
          }}
          onConfirmDoneAtTime={(item, actualMinutes) => {
            // 1. Mark the item done cleanly
            if (item.blockId && item.taskId) {
              onCompleteBlock(item.blockId, item.taskId);
            } else if (item.routineKey) {
              onCompleteRoutineSlot(item.routineKey);
            } else if (item.kind === 'EVENT' && onCompleteEvent) {
              onCompleteEvent(item.id, item.title, item.durationMinutes);
            } else if (item.blockId) {
              onCheckInComplete(item.blockId);
            }

            // 2. Record real rhythm observation & propose shifting daily rhythm if it moved >= 30m
            const startDate = new Date(item.startMs);
            const scheduledMinutes = startDate.getHours() * 60 + startDate.getMinutes();
            const prior = loadRhythmObservations();
            saveRhythmObservation({
              id: `obs-${Date.now()}`,
              itemTitle: item.title,
              routineId: item.routineId,
              isRecharge: Boolean(item.isRecharge),
              scheduledMinutes,
              actualMinutes,
              dateKey: todayKey,
              recordedAt: new Date().toISOString(),
            });
            const proposal = buildImmediateRhythmProposal({
              itemTitle: item.title,
              routineId: item.routineId,
              scheduledMinutes,
              actualMinutes,
              priorObservations: prior,
            });
            if (proposal && item.routineId) {
              setRhythmShiftProposal(proposal);
            }
          }}
          onQuickMove={(item, preset) => {
            if (item.taskId && onQuickRescheduleTask) {
              void onQuickRescheduleTask(item.taskId, preset, item.blockId);
              return;
            }
            if (item.blockId) {
              onCheckInRecover(item.blockId);
            }
          }}
          onEditEvent={onOpenEventEdit}
          onOpenFullEditor={(item) => {
            if (item.taskId) {
              onOpenTaskDetail(item.taskId, item.blockId);
            } else if (item.kind === 'EVENT' && onOpenEventEdit) {
              onOpenEventEdit(item.id);
            }
          }}
          onEditItem={async (item, updates) => {
            if (item.routineId && onUpdateRoutine) {
              await onUpdateRoutine(item.routineId, {
                title: updates.title,
                startMinutes: updates.startMinutes,
              });
              return;
            }
            if (item.taskId && onEditTask) {
              const existingTask = taskMap.get(item.taskId);
              if (existingTask) {
                await onEditTask(item.taskId, {
                  title: updates.title,
                  priority: existingTask.priority,
                  estimateMinutes: item.durationMinutes,
                  notes: existingTask.notes,
                  scheduledDateKey: todayKey,
                  startHHMM: formatMinutesToHHMM(updates.startMinutes),
                  blockId: item.blockId,
                });
                return;
              }
            }
            if (item.kind === 'EVENT' && onOpenEventEdit) {
              onOpenEventEdit(item.id);
            }
          }}
          onConfirmMissed={(item, reason, customNote, action) => {
            if (reason || customNote) {
              onRecordMissedReason?.({
                title: item.title,
                startMs: item.startMs,
                durationMinutes: item.durationMinutes,
                reason,
                customNote,
                taskId: item.taskId,
                blockId: item.blockId,
              });
            }

            if (action === 'RESCHEDULE' && item.blockId) {
              onCheckInRecover(item.blockId);
              return;
            }

            if (item.blockId && onMarkMissedBlock) {
              onMarkMissedBlock(item.blockId);
            } else if (item.routineKey && onMarkMissedRoutine) {
              onMarkMissedRoutine(item.routineKey, item.title);
            } else if (item.kind === 'EVENT' && onMarkMissedEvent) {
              onMarkMissedEvent(item.id, item.title);
            } else if (item.blockId) {
              onCheckInRecover(item.blockId);
            }
          }}
        />
      )}

      {/* 1-Tap Adaptive Rhythm Shift Proposal after honest check-in */}
      {rhythmShiftProposal && rhythmShiftProposal.routineId && onUpdateRoutine && (
        <motion.section
          data-testid="adaptive-rhythm-shift-card"
          aria-label="Adaptive rhythm update suggestion"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[20px] bg-white dark:bg-[#171929] border border-[#DED8FF] dark:border-[#2C2F48] px-4 py-3.5 shadow-2xs flex items-start gap-3"
        >
          <div className="shrink-0 mt-0.5">
            <CharlieBlue size={38} mood="thinking" interactive={false} />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="text-[11px] font-extrabold text-[#5B4BE7] dark:text-[#A9A2FF]">
              Daily rhythm update
            </div>
            <h3 className="text-xs sm:text-sm font-extrabold text-[#1A1B2E] dark:text-white leading-snug">
              {rhythmShiftProposal.headline}
            </h3>
            <p className="text-[11.5px] text-[#52546E] dark:text-[#B9C0DA] leading-relaxed">
              {rhythmShiftProposal.body}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                data-testid="adaptive-rhythm-apply-btn"
                onClick={() => {
                  triggerHaptic('success');
                  playSfx('complete');
                  void onUpdateRoutine(rhythmShiftProposal.routineId!, {
                    startMinutes: rhythmShiftProposal.suggestedMinutes,
                  });
                  setRhythmShiftProposal(null);
                }}
                className="min-h-[34px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold cursor-pointer transition whitespace-nowrap"
              >
                Update daily rhythm
              </button>
              <button
                type="button"
                onClick={() => setRhythmShiftProposal(null)}
                className="min-h-[34px] px-3 rounded-xl bg-[#F4F3FB] dark:bg-[#23263B] text-[#52546E] dark:text-[#C5CBE3] text-xs font-bold cursor-pointer transition whitespace-nowrap"
              >
                Just today
              </button>
            </div>
          </div>
        </motion.section>
      )}

      {/* Adaptive Daily Routine Card — never stacks on top of Check-In so Today's timeline stays above the fold */}
      {adaptiveRoutineSuggestion && !(selectedDateKey === todayKey && pendingCheckInQueue.length > 0) && (
        <motion.section
          data-testid="adaptive-routine-card"
          aria-label="Daily routine suggestion"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[22px] bg-white dark:bg-[#171929] border border-[#E2DCFB] dark:border-[#2C2F48] px-4 py-3.5 shadow-2xs flex items-start gap-3"
        >
          <div className="shrink-0 mt-0.5">
            <CharlieBlue size={40} mood="pondering" interactive={false} />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-[#5B4BE7] dark:text-[#A9A2FF]">
                  Routine timing suggestion
                </div>
                <h3 className="text-xs sm:text-sm font-extrabold text-[#1A1B2E] dark:text-white leading-snug mt-0.5">
                  {adaptiveRoutineSuggestion.headline}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Dismiss routine suggestion"
                onClick={() => handleDismissAdaptiveSuggestion(adaptiveRoutineSuggestion.id)}
                className="w-7 h-7 rounded-xl text-[#767894] dark:text-[#9CA3C4] hover:text-[#1A1B2E] dark:hover:text-white hover:bg-[#F3F1FC] dark:hover:bg-[#23263B] flex items-center justify-center shrink-0 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] sm:text-xs text-[#52546E] dark:text-[#B9C0DA] leading-relaxed">
              {adaptiveRoutineSuggestion.body}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('success');
                  playSfx('create');
                  handleDismissAdaptiveSuggestion(adaptiveRoutineSuggestion.id);
                  onOpenRoutines?.();
                }}
                className="min-h-[34px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-[11px] font-extrabold transition cursor-pointer"
              >
                Lock Routine
              </button>
              <button
                type="button"
                onClick={() => handleDismissAdaptiveSuggestion(adaptiveRoutineSuggestion.id)}
                className="min-h-[34px] px-3 rounded-xl bg-[#F3F1FC] dark:bg-[#23263B] hover:bg-[#E7E3FA] dark:hover:bg-[#2D314B] text-[#52546E] dark:text-[#D5D9EE] text-[11px] font-bold transition cursor-pointer"
              >
                Not now
              </button>
            </div>
          </div>
        </motion.section>
      )}

      {/* 5. Desktop 2-Column Workspace (Timeline + Sticky Inbox/Capacity Rail) / Mobile Single-Column Timeline */}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_336px] xl:gap-5 xl:items-start space-y-4 xl:space-y-0">
      <div className="min-w-0 space-y-3">
      {/* Compact Collapsible Untimed Daily Habits Check-In Strip */}
      {todayHabitsSplit.untimedHabits.length > 0 && (
        <section
          data-testid="today-untimed-habits-strip"
          aria-label="Today's daily habits"
          className="rounded-[22px] bg-[#FFFBF2] dark:bg-[#1E1A14] border border-[#F5DFAD] dark:border-[#493A1D] px-3.5 py-3 shadow-2xs space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setUntimedHabitsExpanded((prev) => !prev)}
              className="flex items-center gap-2 min-w-0 text-left cursor-pointer"
            >
              <span className="w-7 h-7 rounded-xl bg-[#FEF0C7] dark:bg-[#3A2D15] text-[#B86E14] dark:text-[#FBC94A] flex items-center justify-center shrink-0">
                <Flame className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1A1B2E] dark:text-white flex items-center gap-1.5">
                  <span>Today&apos;s Habits</span>
                  <span className="text-[11px] font-extrabold text-[#B86E14] dark:text-[#FBC94A] tabular-nums">
                    {todayHabitsSplit.untimedHabits.filter((h) => h.stats.completedToday).length}/
                    {todayHabitsSplit.untimedHabits.length}
                  </span>
                </div>
                <div className="text-[11px] text-[#6B6457] dark:text-[#C5B99E]">
                  Anytime practice · tap to check off
                </div>
              </div>
            </button>
            {onOpenHabits && (
              <button
                type="button"
                onClick={onOpenHabits}
                className="min-h-[30px] px-2.5 rounded-xl bg-white dark:bg-[#2A241A] border border-[#F0D69A] dark:border-[#4F3F20] text-[11px] font-extrabold text-[#9A5B0B] dark:text-[#FBC94A] hover:bg-[#FEF6E0] transition cursor-pointer shrink-0"
              >
                Manage
              </button>
            )}
          </div>

          {untimedHabitsExpanded && (
            <div className="flex flex-wrap gap-1.5">
              {todayHabitsSplit.untimedHabits.map((item) => (
                <button
                  key={item.habit.id}
                  type="button"
                  disabled={!isOnline || !onToggleHabitToday}
                  data-testid={`untimed-habit-pill-${item.habit.id}`}
                  onClick={() => {
                    triggerHaptic(item.stats.completedToday ? 'tap' : 'success');
                    void onToggleHabitToday?.(item.habit.id, !item.stats.completedToday, selectedDateKey);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                    item.stats.completedToday
                      ? 'bg-[#E6F6EE] border-[#A7DEC1] text-[#1E7A4F]'
                      : 'bg-white dark:bg-[#272219] border-[#F0DCAD] dark:border-[#4B3D22] text-[#1A1B2E] dark:text-white hover:border-[#D99B26]'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      item.stats.completedToday
                        ? 'bg-[#1E7A4F] text-white'
                        : 'border border-[#D7BC82] text-transparent'
                    }`}
                  >
                    <Check className="w-2.5 h-2.5" strokeWidth={3} />
                  </span>
                  <span>{item.habit.title}</span>
                  {item.goalProgress.goalDays ? (
                    <span className="text-[10px] font-bold opacity-75 tabular-nums">
                      · {item.goalProgress.completedInWindow}/{item.goalProgress.goalDays}d
                    </span>
                  ) : item.stats.currentStreak > 0 ? (
                    <span className="text-[10px] font-bold text-[#B86E14] tabular-nums">
                      · {item.stats.currentStreak}d
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </section>
      )}
      {entries.length === 0 ? (
        <section
          aria-label="Empty daily timeline"
          data-testid="today-empty-state"
          className="rounded-[26px] bg-white border border-[#ECE9F8] px-6 py-8 text-center shadow-2xs space-y-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <TodayEmptyTimelineIllustration />
          </motion.div>

          <div className="space-y-1.5 max-w-xs mx-auto">
            <h2 className="text-lg font-extrabold tracking-tight text-[#1A1B2E] text-balance">
              {selectedDateKey === todayKey ? 'Your day is wide open' : 'Nothing planned yet'}
            </h2>
            <p className="text-xs text-[#5E607A] leading-relaxed">
              {selectedDateKey === todayKey
                ? 'Add your first task with a start time and Prioritize will flow your schedule calmly from 8:00 AM.'
                : `Schedule a timed task or reminder for ${selectedLabel} to build your day.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => onOpenCapture(selectedDateKey)}
              className="min-h-[46px] px-6 rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] disabled:opacity-50 text-[#1A1B2E] border-b-[3px] border-[#D49D1F] text-xs font-extrabold inline-flex items-center gap-2 shadow-sm transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" strokeWidth={2.7} />
              <span>Add your first task</span>
            </button>

            {selectedDateKey !== todayKey && (
              <button
                type="button"
                onClick={() => setSelectedDateKey(todayKey)}
                className="min-h-[46px] px-4 rounded-2xl bg-[#F2F0FC] hover:bg-[#E7E3FA] text-[#4332C8] text-xs font-extrabold transition cursor-pointer whitespace-nowrap"
              >
                Back to Today
              </button>
            )}
          </div>
        </section>
      ) : (
        <div
          key={selectedDateKey}
          className="rounded-[26px] bg-white border border-[#ECE9F8] px-3.5 py-4 sm:px-5 sm:py-5 shadow-2xs space-y-3"
          data-testid="vertical-daily-timeline"
        >
          {/* Clean Timeline Header */}
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F2F0FA]">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-sm font-extrabold text-[#1A1B2E] truncate">
                {selectedDateKey === todayKey
                  ? "Today's timeline"
                  : selectedDateKey === addDaysToDateKey(todayKey, 1)
                    ? "Tomorrow's timeline"
                    : selectedLabel}
              </h2>
              {selectedDateKey !== todayKey && (
                <button
                  type="button"
                  onClick={() => setSelectedDateKey(todayKey)}
                  className="text-[11px] font-extrabold text-[#5B4BE7] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>
            <span className="text-[11px] font-bold text-[#5B4BE7] tabular-nums whitespace-nowrap shrink-0">
              {totalCount} {totalCount === 1 ? 'task' : 'tasks'}
              {habitEntriesCount > 0 ? (
                <span className="text-[#B86E14] font-bold">
                  {' '}
                  · {habitEntriesCount} {habitEntriesCount === 1 ? 'habit' : 'habits'}
                </span>
              ) : null}
              {routineEntriesCount > 0 ? (
                <span className="text-[#8587A3] font-semibold">
                  {' '}
                  · {routineEntriesCount} daily
                </span>
              ) : null}
            </span>
          </div>

          <div ref={timelineRailContainerRef} className="relative">
            {/* Continuous Vertical Rail Dead-Centered Through Every Node (60px time + 12px gap + 10px half-node = 82px) */}
            <motion.div
              aria-hidden="true"
              data-testid="timeline-animated-yellow-rail"
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: 'top' }}
              className="pointer-events-none absolute left-[82px] -translate-x-1/2 top-4 bottom-4 w-[3px] rounded-full bg-[#ECE8FA] dark:bg-[#27294A] overflow-hidden"
            >
              <motion.div
                initial={{ height: '0%' }}
                animate={{
                  height:
                    railFillPx !== null ? `${railFillPx}px` : `${timelineFlow.progressPct}%`,
                }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full rounded-full bg-linear-to-b from-[#4734CE] via-[#5E4CE8] to-[#7F70FA] overflow-hidden"
              >
                <span className="absolute inset-x-0 top-0 h-14 bg-linear-to-b from-transparent via-white/85 to-transparent animate-rail-flow" />
              </motion.div>
            </motion.div>

            {(() => {
              // Strictly highlight ONLY an actively running Focus Task right now (never anchors, routines, or future tasks)
              const featuredEntryId =
                selectedDateKey === todayKey
                  ? selectActiveTimelineEntryId(taskEntries, nowMs, focusSession?.blockId ?? null)
                  : null;

              return (
                <div className="space-y-2">
                  {entries.map((entry, idx) => {
                    const prevEntry = idx > 0 ? entries[idx - 1] : null;
                    const hour = new Date(entry.startMs).getHours();
                    const prevHour = prevEntry ? new Date(prevEntry.startMs).getHours() : -1;
                    const periodKey = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
                    const prevPeriodKey =
                      prevHour < 0
                        ? ''
                        : prevHour < 12
                          ? 'morning'
                          : prevHour < 17
                            ? 'afternoon'
                            : 'evening';
                    const showPeriodHeader = periodKey !== prevPeriodKey && idx > 0;
                    const PeriodIcon =
                      periodKey === 'morning' ? Sun : periodKey === 'afternoon' ? Clock : Moon;
                    const periodLabel =
                      periodKey === 'morning'
                        ? 'Morning'
                        : periodKey === 'afternoon'
                          ? 'Afternoon'
                          : 'Evening';

                    const showNowBeamBefore =
                      selectedDateKey === todayKey &&
                      timelineFlow.nowInsertIndex >= 0 &&
                      idx === timelineFlow.nowInsertIndex;

                    const itemPhase =
                      selectedDateKey === todayKey
                        ? getTimelineItemPhase(entry, nowMs)
                        : selectedDateKey < todayKey
                          ? entry.isCompleted
                            ? 'COMPLETED'
                            : entry.isMissed
                              ? 'MISSED'
                              : 'PAST_UNCONFIRMED'
                          : 'UPCOMING';
                    const canStartNow =
                      selectedDateKey === todayKey && canStartTimelineItem(entry, nowMs);

                    const isRunningThis = Boolean(
                      canStartNow &&
                        entry.blockId &&
                        focusSession?.blockId === entry.blockId &&
                        focusSession.isRunning
                    );
                    const isPausedThis = Boolean(
                      canStartNow &&
                        entry.blockId &&
                        focusSession?.blockId === entry.blockId &&
                        !focusSession.isRunning
                    );
                    const isActiveFeatured =
                      entry.id === featuredEntryId && canStartNow && !entry.isCompleted && !entry.isMissed;
                    const isPastSlot = itemPhase === 'PAST_UNCONFIRMED';
                    const isNextUpcomingRow = Boolean(
                      !currentEntry && nextEntry && entry.id === nextEntry.id
                    );
                    const isUpNextFeatured = Boolean(
                      !featuredEntryId && isNextUpcomingRow && !entry.isCompleted && !entry.isMissed
                    );
                    const isFeatured = isActiveFeatured || isUpNextFeatured;
                    const entryLiveSecondsLeft = entry.isActive
                      ? Math.max(0, Math.floor((entry.endMs - nowMs) / 1000))
                      : 0;

                    const taskSlotProgress =
                      selectedDateKey === todayKey
                        ? computeTaskVerticalProgress(entry.startMs, entry.endMs, nowMs)
                        : selectedDateKey < todayKey
                          ? 100
                          : 0;

                    // Strictly show the downward vertical progress slider ONLY when this item is actively happening right now
                    const showDownwardSlider = isActiveFeatured && entry.isActive;
                    const sliderFillPct = Math.max(12, Math.min(94, taskSlotProgress || 12));

                    const handleOpenEntry = () => {
                      if (entry.taskId) {
                        onOpenTaskDetail(entry.taskId, entry.blockId);
                      } else if (entry.kind === 'EVENT' && entry.itemType !== 'routine' && onOpenEventEdit) {
                        onOpenEventEdit(entry.id);
                      } else {
                        setInspectedEntry(entry);
                      }
                    };

                    const handleStartOrToggle = () => {
                      triggerHaptic('tap');
                      startTimelineEntry(entry);
                    };

                    const handleMarkDone = () => {
                      triggerHaptic('success');
                      setCelebratedEntryId(entry.id);
                      if (entry.blockId && entry.taskId) {
                        onCompleteBlock(entry.blockId, entry.taskId);
                      } else if (entry.routineKey) {
                        onCompleteRoutineSlot(entry.routineKey);
                      } else if (entry.kind === 'EVENT' && onCompleteEvent) {
                        onCompleteEvent(entry.id, entry.title, entry.durationMinutes);
                      }
                    };

                    return (
                      <React.Fragment key={entry.id}>
                        {/* Animated Purple & White Live Current Time Beam (Shown In Open Gaps Between Tasks) */}
                        {showNowBeamBefore && (
                          <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.35, ease: 'easeOut' }}
                            data-testid="timeline-now-beam"
                            className="flex items-center gap-3 py-2"
                          >
                            <span className="w-[60px] text-right text-[11px] font-extrabold text-[#4734CE] dark:text-[#B4AAFF] tabular-nums shrink-0">
                              {formatTimeShort(nowMs)}
                            </span>
                            <span className="relative flex items-center justify-center w-5 shrink-0">
                              <motion.span
                                animate={{ scale: [1, 1.65, 1], opacity: [0.55, 0.14, 0.55] }}
                                transition={{ repeat: Infinity, duration: 2.1, ease: 'easeInOut' }}
                                className="absolute w-4 h-4 rounded-full bg-[#6C58F4]/45"
                              />
                              <span
                                ref={nowBeamDotRef}
                                className="relative z-10 w-3 h-3 rounded-full bg-[#5B4BE7] ring-[3px] ring-white dark:ring-[#181A30] shadow-xs"
                              />
                            </span>
                            <div className="relative h-[2px] flex-1 bg-linear-to-r from-[#5B4BE7] via-[#8E82FA]/65 to-transparent rounded-full overflow-hidden">
                              <span className="absolute inset-y-0 left-0 w-24 bg-linear-to-r from-transparent via-white/95 to-transparent animate-beam-shimmer" />
                            </div>
                            <span className="text-[11px] font-extrabold text-[#4734CE] dark:text-[#B4AAFF] shrink-0">
                              Now
                            </span>
                          </motion.div>
                        )}

                        {/* Quiet Period Divider (Afternoon / Evening — skip directly before Sleep boundary) */}
                        {showPeriodHeader && entry.itemType !== 'anchor' && (
                          <motion.div
                            initial={{ opacity: 0, y: -10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.28, delay: Math.min(idx * 0.045, 0.32) }}
                            className="flex items-center gap-3 pt-2.5 pb-1"
                          >
                            <span className="w-[60px] shrink-0" aria-hidden="true" />
                            <span className="w-5 flex items-center justify-center shrink-0">
                              <span className="relative z-10 w-1.5 h-1.5 rounded-full bg-[#CFC8F7] ring-2 ring-white" />
                            </span>
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#8587A3]">
                              <PeriodIcon className="w-3 h-3" />
                              <span>{periodLabel}</span>
                            </div>
                          </motion.div>
                        )}

                        {/* Category 1: Day Boundary Anchor (Wake Up / Wind Down & Sleep) */}
                        {entry.itemType === 'anchor' ? (
                          <DayAnchorMarker
                            role={entry.anchorRole ?? 'wake'}
                            title={entry.title}
                            timeMs={entry.startMs}
                            isNextDay={entry.isNextDay}
                            autopilotEnabled={autopilotEnabled}
                            onConfigureDayBounds={(role) => {
                              if (onUpdateDayBounds) {
                                setDayBoundsModal({ open: true, focus: role });
                              } else {
                                onOpenSettings();
                              }
                            }}
                          />
                        ) : entry.kind === 'HABIT' && entry.habitItem ? (
                          /* Category 2B: Timed Daily Habit (Craft / Skill Practice — Distinct Amber/Emerald Card, Zero Overdue Guilt) */
                          <motion.div
                            initial={{ opacity: 0, y: -12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              type: 'spring',
                              stiffness: 260,
                              damping: 26,
                              delay: Math.min(0.03 + idx * 0.04, 0.35),
                            }}
                            data-testid="timeline-habit-card"
                            className="flex items-stretch gap-3"
                          >
                            <div
                              data-testid="timeline-left-time"
                              className="w-[60px] shrink-0 text-right select-none pt-3"
                            >
                              <span className="text-[11px] font-extrabold text-[#B86E14] dark:text-[#FBC94A] tabular-nums">
                                {formatTimeShort(entry.startMs)}
                              </span>
                            </div>

                            <div className="w-5 shrink-0 flex flex-col items-center pt-3.5 relative z-10">
                              <span
                                className={`w-3.5 h-3.5 rounded-full ring-[3px] ring-white dark:ring-[#181A30] flex items-center justify-center ${
                                  entry.isCompleted ? 'bg-[#1E7A4F]' : 'bg-[#F59E0B]'
                                }`}
                              />
                            </div>

                            <div
                              className={`flex-1 min-w-0 rounded-2xl border p-3 transition space-y-2 ${
                                entry.isCompleted
                                  ? 'bg-[#EEFBF4] dark:bg-[#13261E] border-[#B6E6CD] dark:border-[#244E3B]'
                                  : 'bg-[#FFFBF0] dark:bg-[#231D12] border-[#F4D99B] dark:border-[#4D3D1E]'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                    entry.isCompleted
                                      ? 'bg-[#D7F3E4] text-[#1E7A4F]'
                                      : 'bg-[#FDECC4] text-[#9A5B0B]'
                                  }`}
                                >
                                  <Flame className="w-2.5 h-2.5" />
                                  <span>Habit</span>
                                </span>
                                <span className="text-[11px] font-bold text-[#7A6336] dark:text-[#D8C399] tabular-nums">
                                  {formatHabitDurationLabel(entry.durationMinutes)}
                                </span>
                                {entry.habitItem.goalProgress.goalDays && (
                                  <span className="text-[11px] font-extrabold text-[#9A5B0B] dark:text-[#FBC94A] tabular-nums">
                                    · Day {entry.habitItem.goalProgress.dayNumber}/
                                    {entry.habitItem.goalProgress.goalDays}
                                  </span>
                                )}
                                {entry.habitItem.stats.currentStreak > 0 && (
                                  <span className="text-[11px] font-extrabold text-[#D97706] tabular-nums">
                                    · {entry.habitItem.stats.currentStreak}d streak
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2.5">
                                <div
                                  className={`text-sm font-extrabold leading-snug min-w-0 ${
                                    entry.isCompleted
                                      ? 'text-[#16593A] dark:text-[#9BE8C0] line-through decoration-[#1E7A4F]/60'
                                      : 'text-[#1A1B2E] dark:text-white'
                                  }`}
                                >
                                  {entry.title}
                                </div>

                                <button
                                  type="button"
                                  disabled={!isOnline || !onToggleHabitToday}
                                  data-testid={`timeline-habit-toggle-${entry.habitItem.habit.id}`}
                                  onClick={() => {
                                    triggerHaptic(entry.isCompleted ? 'tap' : 'success');
                                    void onToggleHabitToday?.(
                                      entry.habitItem!.habit.id,
                                      !entry.isCompleted,
                                      selectedDateKey
                                    );
                                  }}
                                  className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer whitespace-nowrap ${
                                    entry.isCompleted
                                      ? 'bg-[#1E7A4F] text-white hover:bg-[#176340]'
                                      : 'bg-[#FBC94A] hover:bg-[#F4BE34] text-[#1A1B2E] border-b-2 border-[#D49D1F]'
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" strokeWidth={2.7} />
                                  <span>{entry.isCompleted ? 'Practiced' : 'Practice'}</span>
                                </button>
                              </div>
                            </div>
                          </motion.div>
                        ) : entry.itemType === 'routine' ? (
                          /* Category 2: Daily Routine / Life Perk (Breakfast, Lunch, Supper, Workout, Entertainment) */
                          <LifestyleRoutineCard
                            id={entry.id}
                            title={entry.title}
                            startMs={entry.startMs}
                            repeatLabel={entry.subtitle || 'Daily'}
                            flavor={getRoutineFlavor(
                              entry.title,
                              entry.routineCategory ?? entry.eventCategory
                            )}
                            isEnjoyed={entry.isCompleted}
                            isUpNext={nextRoutineEntry?.id === entry.id}
                            startsInLabel={
                              nextRoutineEntry?.id === entry.id
                                ? formatDurationHuman(
                                    Math.max(1, Math.ceil((entry.startMs - nowMs) / 60_000))
                                  )
                                : undefined
                            }
                            onToggleEnjoyed={() => {
                              if (entry.routineKey) {
                                onCompleteRoutineSlot(entry.routineKey);
                              } else if (entry.blockId && entry.taskId) {
                                onCompleteBlock(entry.blockId, entry.taskId);
                              } else if (entry.kind === 'EVENT' && onCompleteEvent) {
                                onCompleteEvent(entry.id, entry.title, entry.durationMinutes);
                              }
                            }}
                            onInspect={handleOpenEntry}
                          />
                        ) : (
                        /* Category 3: Focus Task (Work, School, Business, Personal Goals) */
                        <motion.div
                          initial={{ opacity: 0, y: -20 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            type: 'spring',
                            stiffness: 260,
                            damping: 26,
                            delay: Math.min(0.04 + idx * 0.05, 0.4),
                          }}
                          className={`flex items-stretch gap-3 ${isFeatured ? 'my-1.5' : ''}`}
                        >
                          {/* LEFT-HAND COMPACT 12-HOUR TIMESTAMPS */}
                          <div
                            data-testid="timeline-left-time"
                            className={`w-[60px] shrink-0 text-right select-none flex flex-col ${
                              isFeatured ? 'pt-3.5' : 'pt-2.5'
                            }`}
                          >
                            <span
                              className={`text-[11px] font-extrabold tabular-nums leading-tight whitespace-nowrap ${
                                isFeatured
                                  ? 'text-[#4734CE]'
                                  : entry.isCompleted
                                    ? 'text-[#9FA1B8]'
                                    : 'text-[#1A1B2E]'
                              }`}
                            >
                              {formatTimeShort(entry.startMs)}
                            </span>
                            <span className="text-[10px] font-medium text-[#9597B0] tabular-nums leading-tight mt-0.5 whitespace-nowrap">
                              {formatTimeShort(entry.endMs)}
                            </span>
                          </div>

                          {/* MIDDLE RAIL NODE (Downward Slider ONLY while active now; Crisp White Start Dot with Purple Ring on all other slots) */}
                          <div
                            className={`relative w-5 shrink-0 flex flex-col items-center ${
                              isFeatured && showDownwardSlider
                                ? 'pt-3.5 pb-2'
                                : isFeatured
                                  ? 'pt-4'
                                  : 'pt-3'
                            }`}
                          >
                            {entry.isCompleted ? (
                              <span className="relative z-10 w-4 h-4 rounded-full bg-[#1E7A4F] text-white flex items-center justify-center ring-[3px] ring-white">
                                <Check className="w-2.5 h-2.5" strokeWidth={3.5} />
                              </span>
                            ) : entry.isMissed ? (
                              <span
                                aria-label="Set aside for today"
                                className="relative z-10 w-2.5 h-2.5 rounded-full bg-[#D8D6EB] ring-[3px] ring-white"
                              />
                            ) : showDownwardSlider ? (
                              <div
                                ref={activeSliderRef}
                                data-testid="timeline-downward-slider"
                                className="relative z-10 w-2 flex-1 min-h-[54px] rounded-full bg-[#ECE9FF] dark:bg-[#2A2654] border border-[#D8D2FA]/70 dark:border-[#49428F] overflow-visible"
                              >
                                <motion.div
                                  initial={{ height: '0%' }}
                                  animate={{ height: `${sliderFillPct}%` }}
                                  transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
                                  className="relative w-full rounded-full bg-linear-to-b from-[#4734CE] via-[#6C58F4] to-[#9B8EFF]"
                                >
                                  <span className="absolute inset-0 rounded-full overflow-hidden">
                                    <span className="block w-full h-8 bg-linear-to-b from-transparent via-white/85 to-transparent animate-rail-flow" />
                                  </span>
                                  <motion.span
                                    animate={{ scale: [1, 1.28, 1] }}
                                    transition={{ repeat: Infinity, duration: 2.1, ease: 'easeInOut' }}
                                    className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#5B4BE7] border-2 border-white shadow-sm shadow-[#5B4BE7]/45"
                                  />
                                </motion.div>
                              </div>
                            ) : (
                              <span
                                data-testid="timeline-start-dot"
                                className={`relative z-10 rounded-full bg-white dark:bg-[#141522] border-2 ring-[3px] ring-white dark:ring-[#181A30] ${
                                  isFeatured
                                    ? 'w-3 h-3 border-[#4734CE] dark:border-[#9B90FF] shadow-2xs'
                                    : isPastSlot
                                      ? 'w-2.5 h-2.5 border-[#8A7EF5]'
                                      : 'w-2.5 h-2.5 border-[#5B4BE7] dark:border-[#8E82FA]'
                                }`}
                              />
                            )}
                          </div>

                          {/* RIGHT CONTENT: Swipeable Highlight Card for Featured Item, Crisp Swipeable Row for All Others */}
                          {isFeatured ? (
                            <SwipeableTimelineSlot
                              canComplete={!entry.isCompleted}
                              canFocus={isActiveFeatured && !entry.isCompleted}
                              roundedClass="rounded-[20px]"
                              onSwipeComplete={handleMarkDone}
                              onSwipeFocus={handleStartOrToggle}
                            >
                              {(wasDragging) => (
                                <div
                                  data-testid={
                                    isActiveFeatured
                                      ? 'timeline-featured-card'
                                      : 'timeline-upnext-featured-card'
                                  }
                                  data-featured-mode={isActiveFeatured ? 'active' : 'upnext'}
                                  className="relative overflow-hidden rounded-[20px] bg-linear-to-br from-[#4734CE] via-[#5847E4] to-[#6C58F4] text-white px-4 py-3.5 shadow-md shadow-[#5B4BE7]/22 border border-[#FBC94A]/30"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-linear-to-r from-transparent via-white/20 to-transparent animate-card-sheen"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!wasDragging()) handleOpenEntry();
                                    }}
                                    aria-label={`Open details for ${entry.title}`}
                                    className="relative z-10 w-full text-left cursor-pointer group"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="flex items-start gap-1.5 min-w-0">
                                        {entry.priority === 'HIGH' && (
                                          <span
                                            className="w-2 h-2 mt-1.5 rounded-full bg-[#FBC94A] shrink-0"
                                            aria-label="High priority"
                                          />
                                        )}
                                        <span className="text-[15px] font-extrabold leading-snug text-white line-clamp-2">
                                          {entry.title}
                                        </span>
                                      </div>
                                      <ChevronRight className="w-4 h-4 shrink-0 mt-0.5 text-[#FFE49B] transition-transform group-hover:translate-x-0.5" />
                                    </div>

                                    <div className="mt-1 flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-semibold text-white/85">
                                      <span className="tabular-nums whitespace-nowrap">
                                        {formatDurationHuman(entry.durationMinutes)}
                                      </span>
                                      {entry.subtitle && (
                                        <span className="truncate max-w-[165px] text-white/80">
                                          · {entry.subtitle}
                                        </span>
                                      )}
                                      {typeof entry.subtaskCount === 'number' && entry.subtaskCount > 0 && (
                                        <span className="tabular-nums whitespace-nowrap text-white">
                                          · {entry.subtaskDone}/{entry.subtaskCount} steps
                                        </span>
                                      )}
                                      {entry.alarmEnabled && (
                                        <Bell className="w-3 h-3 shrink-0 text-[#FBC94A]" aria-label="Alarm enabled" />
                                      )}
                                    </div>
                                  </button>

                                  {/* Clean Wrapping Bottom Controls: Active Live Focus vs Up Next Armed State */}
                                  <div className="relative z-10 mt-3 flex flex-wrap items-center justify-between gap-2 min-w-0">
                                    <span
                                      data-testid="featured-live-status"
                                      className="text-[11px] font-extrabold text-[#FFE49B] tabular-nums whitespace-nowrap"
                                    >
                                      {isActiveFeatured
                                        ? isRunningThis
                                          ? `Focus · ${formatCountdownClock(focusSecondsLeft)}`
                                          : `Running · ${formatCountdownClock(entryLiveSecondsLeft)} left`
                                        : minutesUntilNext !== null
                                          ? `Up next · In ${formatDurationHuman(minutesUntilNext)}`
                                          : 'Up next'}
                                    </span>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      {isActiveFeatured ? (
                                        <motion.button
                                          type="button"
                                          whileTap={{ scale: 0.94 }}
                                          transition={SPRING_SNAPPY}
                                          onClick={handleStartOrToggle}
                                          className="min-h-[34px] px-3 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                                        >
                                          {isRunningThis ? (
                                            <>
                                              <Pause className="w-3 h-3 fill-current" />
                                              <span className="tabular-nums">
                                                {formatCountdownClock(focusSecondsLeft)}
                                              </span>
                                            </>
                                          ) : (
                                            <>
                                              <Play className="w-3 h-3 fill-current" />
                                              <span>{isPausedThis ? 'Resume' : 'Focus'}</span>
                                            </>
                                          )}
                                        </motion.button>
                                      ) : (
                                        <motion.button
                                          type="button"
                                          whileTap={{ scale: 0.95 }}
                                          transition={SPRING_SNAPPY}
                                          onClick={handleOpenEntry}
                                          className="min-h-[34px] px-3 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
                                        >
                                          <Bell className="w-3 h-3 shrink-0" strokeWidth={2.5} />
                                          <span className="tabular-nums">
                                            {entry.alarmEnabled && autopilotEnabled
                                              ? formatTimeShort(entry.startMs)
                                              : 'Edit time'}
                                          </span>
                                        </motion.button>
                                      )}

                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.92 }}
                                        transition={SPRING_BOUNCE}
                                        data-testid="timeline-task-done-btn"
                                        aria-label={`Mark ${entry.title} done`}
                                        onClick={handleMarkDone}
                                        className="relative min-h-[34px] px-3 rounded-xl bg-[#3A28B8] hover:bg-[#2F1FA1] border border-white/35 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-xs"
                                      >
                                        <AnimatePresence>
                                          {celebratedEntryId === entry.id && <CompletionSparkBurst />}
                                        </AnimatePresence>
                                        <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} />
                                        <span>Done</span>
                                      </motion.button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </SwipeableTimelineSlot>
                          ) : (
                            <SwipeableTimelineSlot
                              disabled={entry.isCompleted}
                              canComplete={!entry.isCompleted}
                              canFocus={canStartNow}
                              roundedClass="rounded-[20px]"
                              onSwipeComplete={handleMarkDone}
                              onSwipeFocus={handleStartOrToggle}
                            >
                              {(wasDragging) => (
                                <div
                                  data-testid="timeline-task-card"
                                  className={`relative overflow-hidden flex items-center justify-between gap-2.5 pl-4 pr-3 py-3 rounded-[20px] border transition-colors ${
                                    entry.isCompleted
                                      ? 'bg-[#F7F6FC] dark:bg-[#161729] border-[#EAE7F6] dark:border-[#262844] opacity-75'
                                      : entry.isMissed
                                        ? 'bg-[#F8F7FC] dark:bg-[#17182B] border-[#E7E4F5] dark:border-[#2A2C4A] opacity-85'
                                        : isNextUpcomingRow
                                          ? 'bg-linear-to-br from-[#ECE7FF] via-[#F3F0FF] to-[#E6E0FF] hover:from-[#E5DFFF] hover:to-[#DFD8FF] dark:from-[#231F4B] dark:via-[#1E1C41] dark:to-[#1B193A] border-[#BDB2FA] dark:border-[#4D4496] shadow-[0_6px_18px_rgba(91,75,231,0.10)]'
                                          : 'bg-linear-to-br from-[#F4F1FF] via-[#F7F5FF] to-[#EFEBFF] hover:from-[#ECE7FF] hover:to-[#E7E0FF] dark:from-[#1D1B3B] dark:via-[#1A1835] dark:to-[#181631] border-[#DDD6FA] dark:border-[#342F66] shadow-[0_2px_10px_rgba(91,75,231,0.06)]'
                                  }`}
                                >
                                  {/* Signature Prioritize Purple Left Accent Bar */}
                                  {!entry.isCompleted && !entry.isMissed && (
                                    <span
                                      aria-hidden="true"
                                      className={`absolute left-0 inset-y-2.5 w-[3.5px] rounded-r-full ${
                                        isNextUpcomingRow
                                          ? 'bg-[#4F40E8] dark:bg-[#9B90FF]'
                                          : 'bg-[#7A6CF5]/85 dark:bg-[#7A6CF5]'
                                      }`}
                                    />
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!wasDragging()) handleOpenEntry();
                                    }}
                                    aria-label={`Open details for ${entry.title}`}
                                    className="min-w-0 flex-1 text-left cursor-pointer group py-0.5"
                                  >
                                    <div className="flex items-start gap-1.5 min-w-0">
                                      {entry.priority === 'HIGH' && !entry.isCompleted && (
                                        <span
                                          className="w-2 h-2 mt-1.5 rounded-full bg-[#5B4BE7] shrink-0"
                                          aria-label="High priority"
                                        />
                                      )}
                                      <span
                                        className={`text-[14px] font-bold leading-snug line-clamp-2 ${
                                          entry.isCompleted
                                            ? 'line-through text-[#8E90AA]'
                                            : entry.isMissed
                                              ? 'text-[#8E90AA]'
                                              : 'text-[#1A1B2E] group-hover:text-[#4734CE] transition-colors'
                                        }`}
                                      >
                                        {entry.title}
                                      </span>
                                    </div>

                                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-medium text-[#757794] min-w-0">
                                      <span className="tabular-nums whitespace-nowrap shrink-0">
                                        {formatDurationHuman(entry.durationMinutes)}
                                      </span>
                                      {entry.isMissed && (
                                        <span
                                          data-testid="timeline-set-aside-badge"
                                          className="rounded-full bg-[#F3F2FA] text-[#767894] border border-[#E6E3F5] px-1.5 py-0.5 text-[10px] font-bold shrink-0"
                                        >
                                          Set aside
                                        </span>
                                      )}
                                      {entry.kind === 'REPEAT' && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C7C5DA]">·</span>
                                          <span className="inline-flex items-center gap-1 text-[#5B4BE7] truncate">
                                            <Repeat className="w-3 h-3 shrink-0" />
                                            <span className="truncate">{entry.subtitle}</span>
                                          </span>
                                        </>
                                      )}
                                      {entry.kind === 'EVENT' && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C7C5DA]">·</span>
                                          <span className="text-[#6E67D8] truncate">{entry.subtitle}</span>
                                        </>
                                      )}
                                      {entry.kind === 'BLOCK' && entry.subtitle && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C7C5DA]">·</span>
                                          <span className="truncate">{entry.subtitle}</span>
                                        </>
                                      )}
                                      {typeof entry.subtaskCount === 'number' && entry.subtaskCount > 0 && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C7C5DA]">·</span>
                                          <span className="tabular-nums whitespace-nowrap shrink-0 text-[#5B4BE7]">
                                            {entry.subtaskDone}/{entry.subtaskCount}
                                          </span>
                                        </>
                                      )}
                                      {itemPhase === 'PAST_UNCONFIRMED' && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C7C5DA]">·</span>
                                          <span className="text-[#B86E14] font-bold shrink-0">
                                            Unconfirmed
                                          </span>
                                        </>
                                      )}
                                      {isNextUpcomingRow && minutesUntilNext !== null && (
                                        <>
                                          <span aria-hidden="true" className="text-[#C7C5DA]">·</span>
                                          <span
                                            data-testid="timeline-upcoming-countdown"
                                            className="text-[#5B4BE7] font-bold tabular-nums shrink-0"
                                          >
                                            Starts in {formatDurationHuman(minutesUntilNext)}
                                          </span>
                                        </>
                                      )}
                                      {entry.alarmEnabled && !entry.isCompleted && !entry.isMissed && itemPhase === 'UPCOMING' && (
                                        <Bell className="w-3 h-3 shrink-0 text-[#7C71E8]" aria-label="Alarm armed" />
                                      )}
                                    </div>
                                  </button>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    {canStartNow && !entry.isCompleted && (
                                      <motion.button
                                        type="button"
                                        whileTap={{ scale: 0.88 }}
                                        transition={SPRING_SNAPPY}
                                        onClick={handleStartOrToggle}
                                        aria-label={
                                          isRunningThis
                                            ? `Pause timer for ${entry.title}`
                                            : `Open focus for ${entry.title}`
                                        }
                                        className="w-9 h-9 rounded-full flex items-center justify-center transition cursor-pointer"
                                      >
                                        <span
                                          className={`w-7 h-7 rounded-full flex items-center justify-center transition ${
                                            isRunningThis
                                              ? 'bg-[#FBC94A] text-[#1A1B2E] shadow-2xs'
                                              : 'bg-[#FFF5D6] hover:bg-[#FBC94A] text-[#9E5B08] hover:text-[#1A1B2E]'
                                          }`}
                                        >
                                          {isRunningThis ? (
                                            <Pause className="w-3 h-3 fill-current" />
                                          ) : (
                                            <Play className="w-3 h-3 fill-current ml-0.5" />
                                          )}
                                        </span>
                                      </motion.button>
                                    )}

                                    <motion.button
                                      type="button"
                                      whileTap={{ scale: 0.92 }}
                                      transition={SPRING_BOUNCE}
                                      data-testid="timeline-task-done-btn"
                                      aria-label={
                                        entry.isCompleted
                                          ? `${entry.title} completed`
                                          : `Mark ${entry.title} done`
                                      }
                                      disabled={entry.isCompleted}
                                      onClick={handleMarkDone}
                                      className={`relative min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer ${
                                        entry.isCompleted
                                          ? 'bg-[#1E7A4F] text-white shadow-2xs'
                                          : 'bg-[#5B4BE7] hover:bg-[#4938D6] text-white shadow-xs shadow-[#5B4BE7]/25'
                                      }`}
                                    >
                                      <AnimatePresence>
                                        {celebratedEntryId === entry.id && <CompletionSparkBurst />}
                                      </AnimatePresence>
                                      <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} />
                                      <span>Done</span>
                                    </motion.button>
                                  </div>
                                </div>
                              )}
                            </SwipeableTimelineSlot>
                          )}
                        </motion.div>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* If current time is after the last item of the day, show animated purple & white NOW marker at bottom */}
                  {selectedDateKey === todayKey &&
                    timelineFlow.nowInsertIndex >= entries.length && (
                      <div
                        data-testid="timeline-now-beam"
                        className="flex items-center gap-3 py-1.5"
                      >
                        <span className="w-[60px] text-right text-[10px] font-extrabold text-[#5B4BE7] tabular-nums shrink-0">
                          {formatTimeShort(nowMs)}
                        </span>
                        <span className="relative flex items-center justify-center w-5 shrink-0">
                          <motion.span
                            animate={{ scale: [1, 1.55, 1], opacity: [0.5, 0.12, 0.5] }}
                            transition={{ repeat: Infinity, duration: 2.1, ease: 'easeInOut' }}
                            className="absolute w-4 h-4 rounded-full bg-[#6C58F4]/40"
                          />
                          <span className="relative z-10 w-2.5 h-2.5 rounded-full bg-[#5B4BE7] ring-[3px] ring-white shadow-2xs" />
                        </span>
                        <div className="relative h-[1.5px] flex-1 bg-linear-to-r from-[#5B4BE7]/80 via-[#A498FF]/45 to-transparent rounded-full overflow-hidden">
                          <span className="absolute inset-y-0 left-0 w-20 bg-linear-to-r from-transparent via-white/95 to-transparent animate-beam-shimmer" />
                        </div>
                        <span className="text-[10px] font-extrabold text-[#5B4BE7] shrink-0">
                          Now
                        </span>
                      </div>
                    )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
      </div>

      {/* Desktop Right Workspace Rail (Unscheduled Inbox + Daily Rhythm & Capacity) */}
      <aside
        aria-label="Desktop workspace side panel"
        data-testid="desktop-home-rail"
        className="hidden xl:flex flex-col gap-4 sticky top-0 min-w-0"
      >
        {/* Unscheduled Inbox Quick-Plan Card */}
        <section
          aria-label="Unscheduled inbox"
          className="rounded-[24px] bg-white border border-[#ECE9F8] p-4 shadow-2xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 rounded-xl bg-[#F3F1FF] text-[#4332C8] flex items-center justify-center shrink-0">
                <Inbox className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#1A1B2E] leading-tight truncate">
                  Inbox Queue
                </h2>
                <p className="text-[11px] font-semibold text-[#767894] tabular-nums">
                  {unscheduledInbox.length}{' '}
                  {unscheduledInbox.length === 1 ? 'task waiting' : 'tasks waiting'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => onOpenCapture(selectedDateKey)}
              className="min-h-[30px] px-2.5 rounded-xl bg-[#F5F3FF] hover:bg-[#E7E2FF] disabled:opacity-50 text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer"
            >
              <Plus className="w-3 h-3" strokeWidth={2.7} />
              <span>Add</span>
            </button>
          </div>

          {unscheduledInbox.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF9FF] border border-[#F0EFFA] px-3.5 py-4 text-center">
              <p className="text-xs font-bold text-[#1A1B2E]">Inbox is clear</p>
              <p className="text-[11px] text-[#767894] mt-0.5">
                Press <kbd className="px-1 py-0.5 rounded bg-white border border-[#E4E0F7] text-[10px] font-extrabold text-[#4332C8]">N</kbd> anytime to capture a task.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#F4F2FA]">
              {unscheduledInbox.slice(0, 6).map((task) => {
                const proj = projectMap.get(task.projectId);
                return (
                  <div key={task.id} className="py-2.5 first:pt-1 last:pb-0.5 flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenTaskDetail(task.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="text-xs font-extrabold text-[#1A1B2E] truncate hover:text-[#4332C8] transition-colors">
                        {task.title}
                      </div>
                      <div className="text-[11px] font-medium text-[#767894] tabular-nums truncate mt-0.5">
                        {formatDurationHuman(task.estimateMinutes)}
                        {proj && !proj.isInbox ? ` · ${proj.name}` : ''}
                      </div>
                    </button>
                    {onPlanTaskToday && (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => onPlanTaskToday(task.id)}
                        className="min-h-[30px] px-2.5 rounded-xl bg-[#ECE9FF] hover:bg-[#DFDAFF] disabled:opacity-50 text-[#4332C8] text-[11px] font-extrabold shrink-0 whitespace-nowrap transition cursor-pointer"
                      >
                        Plan
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Daily Capacity & Rhythm Snapshot Card */}
        <section
          aria-label="Daily capacity and routines"
          className="rounded-[24px] bg-white border border-[#ECE9F8] p-4 shadow-2xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#1A1B2E]">Day Capacity</h2>
            <span className="text-[11px] font-extrabold text-[#5B4BE7] tabular-nums">
              {progressPct}% done
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-2xl bg-[#F6F4FF] border border-[#E7E3FA] p-2.5">
              <div className="text-[10px] font-bold text-[#6A6C89]">Planned</div>
              <div className="text-sm font-extrabold text-[#1A1B2E] tabular-nums mt-0.5">
                {formatDurationHuman(capacity.plannedTaskMinutes)}
              </div>
            </div>
            <div className="rounded-2xl bg-[#FFF8E6] border border-[#F3E2B5] p-2.5">
              <div className="text-[10px] font-bold text-[#9E5B08]">Open Time</div>
              <div className="text-sm font-extrabold text-[#1A1B2E] tabular-nums mt-0.5">
                {formatDurationHuman(Math.max(0, capacity.remainingFreeMinutes))}
              </div>
            </div>
          </div>

          <div className="pt-1 border-t border-[#F2F0FA] space-y-1.5">
            {onOpenRoutines && (
              <button
                type="button"
                onClick={onOpenRoutines}
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF9FF] hover:bg-[#F2EEFF] border border-[#ECE9FA] flex items-center justify-between gap-2 text-left transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1A1B2E] min-w-0">
                  <Repeat className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                  <span className="truncate">Daily Rhythm</span>
                </span>
                <span className="text-[11px] font-bold text-[#6A6C89] tabular-nums shrink-0">
                  {activeRoutineCount} active
                </span>
              </button>
            )}

            {onOpenHabits && (
              <button
                type="button"
                onClick={onOpenHabits}
                className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF9FF] hover:bg-[#F2EEFF] border border-[#ECE9FA] flex items-center justify-between gap-2 text-left transition cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1A1B2E] min-w-0">
                  <Flame className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                  <span className="truncate">Habits &amp; Streaks</span>
                </span>
                <span className="text-[11px] font-extrabold text-[#5B4BE7] shrink-0">
                  Open
                </span>
              </button>
            )}
          </div>
        </section>
      </aside>
      </div>

      {/* Detail BottomSheet for Lifestyle Routines & Scheduled Events */}
      <BottomSheet
        open={Boolean(inspectedEntry)}
        onClose={() => setInspectedEntry(null)}
        title={inspectedEntry?.title ?? ''}
        subtitle={
          inspectedEntry
            ? inspectedEntry.itemType === 'routine'
              ? `${formatTimeShort(inspectedEntry.startMs)} · ${inspectedEntry.subtitle || 'Daily'} · ${getRoutineFlavorLabel(
                  getRoutineFlavor(
                    inspectedEntry.title,
                    inspectedEntry.routineCategory ?? inspectedEntry.eventCategory
                  )
                )}`
              : `${formatTimeShort(inspectedEntry.startMs)} - ${formatTimeShort(
                  inspectedEntry.endMs
                )} · ${formatDurationHuman(inspectedEntry.durationMinutes)}`
            : undefined
        }
      >
        {inspectedEntry && (
          <div className="space-y-4">
            {inspectedEntry.itemType === 'routine' ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0 rounded-2xl bg-[#FFFBF2] border border-[#F2E4C8] p-3">
                    <div className="text-[11px] font-bold text-[#8E6A2C]">Category</div>
                    <div className="text-sm font-extrabold text-[#1A1B2E] mt-0.5 truncate">
                      Daily Life Rhythm
                    </div>
                  </div>
                  <div className="min-w-0 rounded-2xl bg-[#F3FAF6] border border-[#D4ECDF] p-3">
                    <div className="text-[11px] font-bold text-[#287250]">Focus Timer</div>
                    <div className="text-sm font-extrabold text-[#1E7A4F] mt-0.5 truncate">
                      Off · Calm rhythm
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#5E607A] leading-relaxed">
                  Daily routines protect time for meals, movement, and rest without harsh alarms or counting against your daily work tasks.
                </p>

                <button
                  type="button"
                  onClick={() => {
                    const target = inspectedEntry;
                    setInspectedEntry(null);
                    if (target.routineKey) {
                      onCompleteRoutineSlot(target.routineKey);
                    } else if (target.kind === 'EVENT' && onCompleteEvent) {
                      onCompleteEvent(target.id, target.title, target.durationMinutes);
                    }
                  }}
                  className={`w-full min-h-[48px] rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition cursor-pointer ${
                    inspectedEntry.isCompleted
                      ? 'bg-[#F3F2FA] hover:bg-[#E7E4F8] text-[#3B3D56] border border-[#E2DFF5]'
                      : 'bg-[#1E7A4F] hover:bg-[#176440] text-white shadow-xs'
                  }`}
                >
                  <Check className="w-4 h-4" strokeWidth={3} />
                  <span>{inspectedEntry.isCompleted ? 'Unmark Enjoyed' : 'Mark Enjoyed'}</span>
                </button>

                {inspectedEntry.kind === 'REPEAT' &&
                  (() => {
                    const rawRoutine = routines.find(
                      (r) => r.id === inspectedEntry.routineSlot?.id
                    );
                    if (rawRoutine && onUpdateRoutine) {
                      return (
                        <RoutineTimelineQuickEditor
                          key={`${rawRoutine.id}:${selectedDateKey}`}
                          routine={rawRoutine}
                          selectedDateKey={selectedDateKey}
                          todayKey={todayKey}
                          isOnline={isOnline}
                          onUpdateRoutine={onUpdateRoutine}
                          onDeleteRoutine={onDeleteRoutine}
                          onOpenFullTimetable={onOpenRoutines}
                          onDone={() => setInspectedEntry(null)}
                        />
                      );
                    }
                    return onOpenRoutines ? (
                      <button
                        type="button"
                        onClick={() => {
                          setInspectedEntry(null);
                          onOpenRoutines();
                        }}
                        className="w-full min-h-[42px] rounded-2xl bg-[#F6F4FF] hover:bg-[#EAE5FF] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Edit Daily Schedule</span>
                      </button>
                    ) : null;
                  })()}
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="min-w-0 rounded-2xl bg-[#F6F4FF] border border-[#E6E2FA] p-3">
                    <div className="text-[11px] font-bold text-[#6A6C89]">Type</div>
                    <div className="text-sm font-extrabold text-[#1A1B2E] mt-0.5 truncate">
                      {inspectedEntry.kind === 'REPEAT' ? 'Repeating Focus Task' : 'Scheduled Event'}
                    </div>
                  </div>
                  <div className="min-w-0 rounded-2xl bg-[#F6F4FF] border border-[#E6E2FA] p-3">
                    <div className="text-[11px] font-bold text-[#6A6C89]">Alarm</div>
                    <div className="text-sm font-extrabold text-[#4332C8] mt-0.5 inline-flex items-center gap-1 max-w-full">
                      <Bell className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{inspectedEntry.alarmEnabled ? 'On at start' : 'Muted'}</span>
                    </div>
                  </div>
                </div>

                {!inspectedEntry.isCompleted && (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          const target = inspectedEntry;
                          setInspectedEntry(null);
                          if (target.routineKey) {
                            onCompleteRoutineSlot(target.routineKey);
                          } else if (target.kind === 'EVENT' && onCompleteEvent) {
                            onCompleteEvent(target.id, target.title, target.durationMinutes);
                          }
                        }}
                        className="min-h-[46px] rounded-2xl bg-[#1E7A4F] hover:bg-[#176440] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Check className="w-4 h-4" strokeWidth={3} />
                        <span>Done</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const target = inspectedEntry;
                          setInspectedEntry(null);
                          if (target.routineKey && onMarkMissedRoutine) {
                            onMarkMissedRoutine(target.routineKey, target.title);
                          } else if (target.kind === 'EVENT' && onMarkMissedEvent) {
                            onMarkMissedEvent(target.id, target.title);
                          }
                        }}
                        className="min-h-[46px] rounded-2xl bg-[#F3F2FA] hover:bg-[#E7E4F8] text-[#52546E] border border-[#E2DFF5] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <span>Not today</span>
                      </button>
                    </div>

                    {selectedDateKey === todayKey && canStartTimelineItem(inspectedEntry, nowMs) ? (
                      <button
                        type="button"
                        onClick={() => {
                          const target = inspectedEntry;
                          setInspectedEntry(null);
                          if (target.routineSlot) {
                            onStartRoutineSlot(target.routineSlot, selectedDateKey);
                          } else {
                            const startDate = new Date(target.startMs);
                            onStartRoutineSlot(
                              {
                                id: target.id,
                                title: target.title,
                                kind: 'EVENT',
                                category: 'OTHER',
                                itemType: 'task',
                                startMinutes: startDate.getHours() * 60 + startDate.getMinutes(),
                                durationMinutes: target.durationMinutes,
                                daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
                                alarmEnabled: target.alarmEnabled,
                                warnBeforeMinutes: 5,
                                isActive: true,
                                sortOrder: 0,
                              },
                              selectedDateKey
                            );
                          }
                        }}
                        className="w-full min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current" />
                        <span>Open Focus View</span>
                      </button>
                    ) : inspectedEntry.startMs > nowMs ? (
                      <div className="rounded-2xl bg-[#F4F1FF] border border-[#DFDAFF] px-3.5 py-2.5 text-center text-xs font-bold text-[#4332C8]">
                        Starts automatically at {formatTimeShort(inspectedEntry.startMs)} ·{' '}
                        {inspectedEntry.alarmEnabled ? 'Alarm armed' : 'Alarm muted'}
                      </div>
                    ) : null}
                  </div>
                )}

                {inspectedEntry.kind === 'REPEAT' &&
                  (() => {
                    const rawRoutine = routines.find(
                      (r) => r.id === inspectedEntry.routineSlot?.id
                    );
                    if (!rawRoutine || !onUpdateRoutine) return null;
                    return (
                      <RoutineTimelineQuickEditor
                        key={`${rawRoutine.id}:${selectedDateKey}`}
                        routine={rawRoutine}
                        selectedDateKey={selectedDateKey}
                        todayKey={todayKey}
                        isOnline={isOnline}
                        onUpdateRoutine={onUpdateRoutine}
                        onDeleteRoutine={onDeleteRoutine}
                        onOpenFullTimetable={onOpenRoutines}
                        onDone={() => setInspectedEntry(null)}
                      />
                    );
                  })()}
              </>
            )}

            {inspectedEntry.kind === 'EVENT' && onDeleteEvent && (
              <button
                type="button"
                onClick={() => {
                  const id = inspectedEntry.id;
                  setInspectedEntry(null);
                  onDeleteEvent(id);
                }}
                className="w-full min-h-[42px] rounded-2xl bg-[#FDECEC] hover:bg-[#FADADA] text-[#B83232] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove from Timeline</span>
              </button>
            )}
          </div>
        )}
      </BottomSheet>

      {onUpdateDayBounds && (
        <DayBoundsSheet
          open={dayBoundsModal.open}
          onClose={() => setDayBoundsModal({ open: false })}
          wakeMinutes={user.wakeMinutes ?? 420}
          sleepMinutes={user.sleepMinutes ?? 1380}
          initialFocus={dayBoundsModal.focus}
          disabled={!isOnline}
          onSave={onUpdateDayBounds}
        />
      )}
    </div>
  );
};
