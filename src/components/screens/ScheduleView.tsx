import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Globe,
  Inbox,
  Lock,
  Mic,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  DayCapacitySummary,
  FixedEvent,
  Project,
  RoutineSlot,
  ScheduleBlock,
  Task,
  UserSettings,
} from '../../domain/types';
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
  formatCountdownClock,
  type FocusSessionState,
} from '../../domain/focusTimer';
import { getTaskMeta, type RichTaskMeta } from '../../domain/taskMeta';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';
import { TodayEmptyTimelineIllustration } from '../artwork/BrandIllustrations';
import { BottomSheet } from '../primitives/BottomSheet';

interface ScheduleViewProps {
  nowMs: number;
  todayKey: string;
  user: UserSettings;
  capacity: DayCapacitySummary;
  projects: Project[];
  tasks: Task[];
  events: FixedEvent[];
  blocks: ScheduleBlock[];
  routines: RoutineSlot[];
  completedRoutineKeys: ReadonlySet<string>;
  completedEventIds?: ReadonlySet<string>;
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
  onCompleteEvent?: (eventId: string, title: string, durationMinutes: number) => void;
  onDeleteEvent?: (eventId: string) => void;
  onToggleAutopilot: () => void;
  onToggleFocusPause: () => void;
  onCompleteBlock: (blockId: string, taskId: string) => void;
  onOpenTaskDetail: (taskId: string, blockId?: string) => void;
  onOpenCapture: (dateKey?: string) => void;
  onOpenResolveOverload: () => void;
  onCheckInComplete: (blockId: string) => void;
  onCheckInRecover: (blockId: string) => void;
  onOpenSettings: () => void;
  onOpenLiveVoice?: () => void;
  onOpenSearchPlan?: () => void;
  onPlanTaskToday?: (taskId: string) => void;
  onOpenRoutines?: () => void;
  onOpenHabits?: () => void;
}

interface TimelineEntry {
  id: string;
  kind: 'BLOCK' | 'REPEAT' | 'EVENT';
  startMs: number;
  endMs: number;
  title: string;
  subtitle: string;
  isActive: boolean;
  isCompleted: boolean;
  durationMinutes: number;
  blockId?: string;
  taskId?: string;
  routineSlot?: RoutineSlot;
  routineKey?: string;
  alarmEnabled: boolean;
  priority?: Task['priority'];
  subtaskCount?: number;
  subtaskDone?: number;
}

function getGreeting(nowMs: number): string {
  const hour = new Date(nowMs).getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const ScheduleView: React.FC<ScheduleViewProps> = ({
  nowMs,
  todayKey,
  user,
  capacity,
  projects,
  tasks,
  events,
  blocks,
  routines,
  completedRoutineKeys,
  completedEventIds,
  autopilotEnabled,
  elapsedUnconfirmed,
  taskMetaMap,
  focusSession,
  focusSecondsLeft,
  isOnline = true,
  isDesktopShell = true,
  isPro = false,
  onStartFocus,
  onStartRoutineSlot,
  onCompleteRoutineSlot,
  onCompleteEvent,
  onDeleteEvent,
  onToggleAutopilot,
  onToggleFocusPause,
  onCompleteBlock,
  onOpenTaskDetail,
  onOpenCapture,
  onOpenResolveOverload,
  onCheckInComplete,
  onCheckInRecover,
  onOpenSettings,
  onOpenLiveVoice,
  onOpenSearchPlan,
  onPlanTaskToday,
  onOpenRoutines,
  onOpenHabits,
}) => {
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [inspectedEntry, setInspectedEntry] = useState<TimelineEntry | null>(null);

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

  const entries = useMemo(() => {
    const list: TimelineEntry[] = [];

    for (const blk of blocks) {
      if (blk.status === 'CANCELLED') continue;
      if (formatLocalDateKey(new Date(blk.startAt).getTime()) !== selectedDateKey) continue;
      const task = taskMap.get(blk.taskId);
      if (!task) continue;
      const startMs = new Date(blk.startAt).getTime();
      const endMs = new Date(blk.endAt).getTime();
      const proj = projectMap.get(task.projectId);
      const meta = getTaskMeta(taskMetaMap, task.id, task.title);

      list.push({
        id: blk.id,
        kind: 'BLOCK',
        startMs,
        endMs,
        title: task.title,
        subtitle:
          proj && !proj.isInbox
            ? task.notes
              ? `${proj.name} · ${task.notes}`
              : proj.name
            : task.notes || '',
        isActive: selectedDateKey === todayKey && nowMs >= startMs && nowMs < endMs && blk.status !== 'COMPLETED',
        isCompleted: blk.status === 'COMPLETED' || task.status === 'COMPLETED',
        durationMinutes: Math.max(5, Math.round((endMs - startMs) / 60_000)),
        blockId: blk.id,
        taskId: task.id,
        alarmEnabled: meta.alertEnabled !== false,
        priority: task.priority,
        subtaskCount: task.subtasks.length,
        subtaskDone: task.subtasks.filter((s) => s.isCompleted).length,
      });
    }

    for (const ev of events) {
      if (formatLocalDateKey(new Date(ev.startAt).getTime()) !== selectedDateKey) continue;
      const startMs = new Date(ev.startAt).getTime();
      const endMs = new Date(ev.endAt).getTime();
      const manuallyDone = completedEventIds?.has(ev.id) ?? false;
      list.push({
        id: ev.id,
        kind: 'EVENT',
        startMs,
        endMs,
        title: ev.title,
        subtitle: 'Daily essential',
        isActive: selectedDateKey === todayKey && nowMs >= startMs && nowMs < endMs && !manuallyDone,
        isCompleted: manuallyDone,
        durationMinutes: Math.max(5, Math.round((endMs - startMs) / 60_000)),
        alarmEnabled: true,
      });
    }

    const dayStartMs = dateKeyToDayStartMs(selectedDateKey);
    const activeRepeating = getActiveRoutinesForDate(routines, selectedDateKey);
    for (const slot of activeRepeating) {
      const startMs = dayStartMs + slot.startMinutes * 60_000;
      const endMs = startMs + slot.durationMinutes * 60_000;
      const routineKey = `${slot.id}:${selectedDateKey}`;
      const isCompleted = completedRoutineKeys.has(routineKey);
      list.push({
        id: `repeat:${routineKey}`,
        kind: 'REPEAT',
        startMs,
        endMs,
        title: slot.title,
        subtitle: formatRepeatDaysLabel(slot.daysOfWeek),
        isActive: selectedDateKey === todayKey && nowMs >= startMs && nowMs < endMs && !isCompleted,
        isCompleted,
        durationMinutes: slot.durationMinutes,
        routineSlot: slot,
        routineKey,
        alarmEnabled: slot.alarmEnabled,
      });
    }

    return deduplicateTimelineEntries(list);
  }, [
    blocks,
    events,
    routines,
    selectedDateKey,
    todayKey,
    nowMs,
    taskMap,
    projectMap,
    taskMetaMap,
    completedRoutineKeys,
    completedEventIds,
  ]);

  const totalCount = entries.length;
  const doneCount = entries.filter((e) => e.isCompleted).length;
  const progressPct = totalCount === 0 ? 0 : Math.round((doneCount / totalCount) * 100);

  const currentEntry = useMemo(
    () => entries.find((e) => !e.isCompleted && e.isActive) ?? null,
    [entries]
  );
  const nextEntry = useMemo(
    () =>
      entries.find(
        (e) => !e.isCompleted && e.startMs > nowMs && e.id !== currentEntry?.id
      ) ?? null,
    [entries, nowMs, currentEntry?.id]
  );
  const minutesUntilNext = nextEntry
    ? Math.max(1, Math.ceil((nextEntry.startMs - nowMs) / 60_000))
    : null;

  // Live downward-moving timeline progress % from earliest morning slot (or 8:00 AM) down to last slot
  const timelineFlow = useMemo(() => {
    const dayStart = dateKeyToDayStartMs(selectedDateKey);
    const eightAmMs = dayStart + 480 * 60_000;
    const firstStartMs = entries.length > 0 ? Math.min(eightAmMs, entries[0].startMs) : eightAmMs;
    const lastEndMs =
      entries.length > 0
        ? Math.max(dayStart + 1320 * 60_000, entries[entries.length - 1].endMs)
        : dayStart + 1320 * 60_000;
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
  }, [entries, selectedDateKey, todayKey, nowMs]);

  const selectedLabel = new Date(dateKeyToDayStartMs(selectedDateKey)).toLocaleDateString(
    undefined,
    { weekday: 'long', month: 'short', day: 'numeric' }
  );

  const ringR = 18;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - progressPct / 100);

  const firstElapsed = elapsedUnconfirmed[0] ?? null;
  const firstElapsedTask = firstElapsed ? taskMap.get(firstElapsed.taskId) ?? null : null;

  const startTimelineEntry = (target: TimelineEntry) => {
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

  return (
    <div className="space-y-4">
      {/* 1. Calm Tiimo-Style Daily Header */}
      <section
        aria-label="Daily overview"
        className={`relative -mx-4 -mt-3 px-4 pt-5 pb-5 rounded-b-[32px] bg-linear-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] text-white shadow-lg shadow-[#5B4BE7]/22 overflow-hidden ${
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
              {onOpenSearchPlan && (
                <button
                  type="button"
                  onClick={onOpenSearchPlan}
                  aria-label={
                    isPro
                      ? 'Research and plan with Google Search'
                      : 'Web Search and Plan (Pro feature)'
                  }
                  title={isPro ? 'Web Search & Plan' : 'Pro · Web Search & Plan'}
                  className="relative w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <Globe className="w-3.5 h-3.5" />
                  {!isPro && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#3A2BB8] border border-white/60 flex items-center justify-center">
                      <Lock className="w-2 h-2 text-white" />
                    </span>
                  )}
                </button>
              )}

              {onOpenLiveVoice && (
                <button
                  type="button"
                  onClick={onOpenLiveVoice}
                  aria-label={
                    isPro
                      ? 'Start Live Voice conversation'
                      : 'Live Voice Planner (Pro feature)'
                  }
                  title={isPro ? 'Live Voice Planner' : 'Pro · Live Voice Planner'}
                  className="relative w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white flex items-center justify-center transition cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  {!isPro && (
                    <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#3A2BB8] border border-white/60 flex items-center justify-center">
                      <Lock className="w-2 h-2 text-white" />
                    </span>
                  )}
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
                <span className="hidden sm:inline">{autopilotEnabled ? 'Alarms' : 'Muted'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                aria-label="Open settings"
                className="w-8 h-8 rounded-full bg-white/18 hover:bg-white/28 border border-white/30 text-white font-extrabold text-[11px] flex items-center justify-center transition cursor-pointer lg:hidden"
              >
                {initials}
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

            <div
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
            </div>
          </div>

          {/* Live Now / Up Next Focus Strip */}
          {selectedDateKey === todayKey && (currentEntry || nextEntry) && (
            <div
              data-testid="hero-now-next-strip"
              className="rounded-2xl bg-white/14 backdrop-blur-md border border-[#FBC94A]/30 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
            >
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-extrabold text-[#FFE49B]">
                  {currentEntry
                    ? focusSession && currentEntry.blockId === focusSession.blockId
                      ? `Timer running · ${formatCountdownClock(focusSecondsLeft)} left`
                      : 'Happening now'
                    : `Up next in ${formatDurationHuman(minutesUntilNext ?? 1)}`}
                </div>
                <div className="text-[13px] font-extrabold text-white truncate mt-0.5">
                  {currentEntry ? currentEntry.title : nextEntry?.title}
                </div>
                <div className="text-[11px] text-white/85 font-semibold tabular-nums truncate">
                  {currentEntry
                    ? `${formatTimeShort(currentEntry.startMs)} - ${formatTimeShort(currentEntry.endMs)}`
                    : nextEntry
                      ? `Starts at ${formatTimeShort(nextEntry.startMs)} · ${formatDurationHuman(nextEntry.durationMinutes)}`
                      : ''}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const target = currentEntry ?? nextEntry;
                  if (!target) return;
                  if (target.blockId && focusSession?.blockId === target.blockId) {
                    onStartFocus(target.blockId);
                  } else {
                    startTimelineEntry(target);
                  }
                }}
                className="min-h-[36px] px-3.5 rounded-xl bg-white/18 hover:bg-white/28 active:scale-[0.96] text-white border border-white/30 text-xs font-extrabold shrink-0 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3 h-3 fill-current" />
                <span>
                  {currentEntry?.blockId && focusSession?.blockId === currentEntry.blockId
                    ? 'Open'
                    : 'Focus'}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Clean 7-Day Date Strip */}
      <div className="grid grid-cols-7 gap-1" role="tablist" aria-label="Select day">
        {dayCapsules.map((day) => {
          const active = day.key === selectedDateKey;
          return (
            <button
              key={day.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedDateKey(day.key)}
              className={`min-h-[56px] rounded-full py-1.5 px-0.5 flex flex-col items-center justify-center transition active:scale-[0.96] cursor-pointer ${
                active
                  ? 'bg-linear-to-b from-[#4734CE] to-[#6B57F3] text-white shadow-md shadow-[#5B4BE7]/25'
                  : 'bg-white border border-[#E8E6F5] text-[#1A1B2E] hover:border-[#C7C4F0]'
              }`}
            >
              <span className={`text-[10px] font-semibold ${active ? 'text-white/85' : 'text-[#767894]'}`}>
                {day.weekday}
              </span>
              <span className="text-xs font-extrabold tabular-nums mt-0.5">{day.dayNum}</span>
              <span
                aria-hidden="true"
                className={`w-1.5 h-1.5 rounded-full mt-1 ${
                  active ? 'bg-[#FBC94A]' : day.hasActivity ? 'bg-[#C4BCFA]' : 'bg-transparent'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* 3. Overload Warning Banner (Warm Golden Accent Surface) */}
      {selectedDateKey === todayKey && capacity.isOverloaded && (
        <div className="rounded-2xl bg-[#FFF8E4] border border-[#F3D88B] p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-[#B86E14] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#1A1B2E]">
                Today is overbooked by {formatDurationHuman(capacity.overflowMinutes)}
              </div>
              <p className="text-[11px] text-[#52546E] mt-0.5">
                Tap Rebalance to move overflow tasks calmly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenResolveOverload}
            className="min-h-[34px] px-3 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold shrink-0 whitespace-nowrap cursor-pointer transition"
          >
            Rebalance
          </button>
        </div>
      )}

      {/* 4. Past-Due Task Check-In Card */}
      {selectedDateKey === todayKey && firstElapsed && firstElapsedTask && (
        <div className="rounded-2xl bg-white border border-[#DFDAFF] p-3.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 shadow-2xs">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-extrabold text-[#5B4BE7]">Time passed</div>
            <div className="text-sm font-extrabold text-[#1A1B2E] truncate">
              Did you finish &ldquo;{firstElapsedTask.title}&rdquo;?
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onCheckInComplete(firstElapsed.id)}
              className="min-h-[36px] px-3 rounded-xl bg-[#5B4BE7] text-white text-xs font-extrabold whitespace-nowrap cursor-pointer"
            >
              Done
            </button>
            <button
              type="button"
              onClick={() => onCheckInRecover(firstElapsed.id)}
              className="min-h-[36px] px-3 rounded-xl bg-[#F2F0FC] text-[#4332C8] text-xs font-extrabold whitespace-nowrap cursor-pointer"
            >
              Move
            </button>
          </div>
        </div>
      )}

      {/* 5. Desktop 2-Column Workspace (Timeline + Sticky Inbox/Capacity Rail) / Mobile Single-Column Timeline */}
      <div className="xl:grid xl:grid-cols-[minmax(0,1fr)_336px] xl:gap-5 xl:items-start space-y-4 xl:space-y-0">
      <div className="min-w-0">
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
          {/* Clean Timeline Header + 8:00 AM Flow Anchor */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F2F0FA]">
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
            <span
              data-testid="timeline-8am-anchor"
              className="text-[11px] font-bold text-[#6E67D8] tabular-nums whitespace-nowrap shrink-0"
            >
              Flow from 8:00 AM
            </span>
          </div>

          <div className="relative">
            {/* Continuous Vertical Rail Dead-Centered Through Every Node (60px time + 12px gap + 10px half-node = 82px) */}
            <motion.div
              aria-hidden="true"
              data-testid="timeline-animated-yellow-rail"
              initial={{ scaleY: 0 }}
              animate={{ scaleY: 1 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              style={{ transformOrigin: 'top' }}
              className="pointer-events-none absolute left-[82px] -translate-x-1/2 top-4 bottom-4 w-[3px] rounded-full bg-[#ECE8FA] overflow-hidden"
            >
              <motion.div
                initial={{ height: '0%' }}
                animate={{ height: `${timelineFlow.progressPct}%` }}
                transition={{ duration: 0.95, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="relative w-full rounded-full bg-linear-to-b from-[#4734CE] via-[#6C58F4] to-[#9B8EFF] overflow-hidden"
              >
                <span className="absolute inset-x-0 top-0 h-14 bg-linear-to-b from-transparent via-white/85 to-transparent animate-rail-flow" />
              </motion.div>
            </motion.div>

            {(() => {
              const featuredEntryId =
                entries.find(
                  (e) =>
                    !e.isCompleted &&
                    Boolean(e.blockId && focusSession?.blockId === e.blockId)
                )?.id ??
                entries.find((e) => !e.isCompleted && e.isActive)?.id ??
                entries.find((e) => !e.isCompleted && e.endMs > nowMs)?.id ??
                entries.find((e) => !e.isCompleted)?.id ??
                null;

              return (
                <div className="space-y-1">
                  {entries.map((entry, idx) => {
                    const prevEntry = idx > 0 ? entries[idx - 1] : null;
                    const nextRow = idx < entries.length - 1 ? entries[idx + 1] : null;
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

                    const isRunningThis = Boolean(
                      entry.blockId &&
                        focusSession?.blockId === entry.blockId &&
                        focusSession.isRunning
                    );
                    const isPausedThis = Boolean(
                      entry.blockId &&
                        focusSession?.blockId === entry.blockId &&
                        !focusSession.isRunning
                    );
                    const isFeatured = entry.id === featuredEntryId && !entry.isCompleted;
                    const isNextFeatured = Boolean(nextRow && nextRow.id === featuredEntryId && !nextRow.isCompleted);
                    const isPastSlot =
                      selectedDateKey === todayKey && entry.endMs <= nowMs && !entry.isActive;

                    const taskSlotProgress =
                      selectedDateKey === todayKey
                        ? computeTaskVerticalProgress(entry.startMs, entry.endMs, nowMs)
                        : selectedDateKey < todayKey
                          ? 100
                          : 0;

                    // Strictly show the downward vertical progress slider ONLY when this item is actively happening right now (never on future Up Next items when Now is in a gap)
                    const showDownwardSlider = isFeatured && (entry.isActive || isRunningThis);
                    const sliderFillPct = Math.max(12, Math.min(94, taskSlotProgress || 12));

                    const handleOpenEntry = () => {
                      if (entry.taskId) {
                        onOpenTaskDetail(entry.taskId, entry.blockId);
                      } else {
                        setInspectedEntry(entry);
                      }
                    };

                    const handleStartOrToggle = () => {
                      startTimelineEntry(entry);
                    };

                    const handleMarkDone = () => {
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
                          </motion.div>
                        )}

                        {/* Quiet Period Divider (Afternoon / Evening) */}
                        {showPeriodHeader && (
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

                        {/* Clean 3-Column Timeline Row: Compact Left Time | Centered Rail Node | Featured Card or Flat Row */}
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
                            ) : showDownwardSlider ? (
                              <div
                                data-testid="timeline-downward-slider"
                                className="relative z-10 w-2 flex-1 min-h-[54px] rounded-full bg-[#ECE9FF] border border-[#D8D2FA]/70 overflow-visible"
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
                                className={`relative z-10 rounded-full bg-white border-2 ring-[3px] ring-white ${
                                  isFeatured
                                    ? 'w-3 h-3 border-[#4734CE] shadow-2xs'
                                    : isPastSlot
                                      ? 'w-2.5 h-2.5 border-[#8A7EF5]'
                                      : 'w-2.5 h-2.5 border-[#5B4BE7]'
                                }`}
                              />
                            )}
                          </div>

                          {/* RIGHT CONTENT: Solid Highlight Card for Featured Item, Crisp Flat Row for All Others */}
                          {isFeatured ? (
                            <div
                              data-testid="timeline-featured-card"
                              className="flex-1 min-w-0 rounded-[20px] bg-linear-to-br from-[#4734CE] via-[#5847E4] to-[#6C58F4] text-white px-4 py-3.5 shadow-md shadow-[#5B4BE7]/22 border border-[#FBC94A]/30"
                            >
                              <button
                                type="button"
                                onClick={handleOpenEntry}
                                aria-label={`Open details for ${entry.title}`}
                                className="w-full text-left cursor-pointer group"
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

                              {/* Single-Line Featured Controls */}
                              <div className="mt-3 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-extrabold text-[#FFE49B] tabular-nums whitespace-nowrap">
                                  {entry.isActive
                                    ? `Now · ${taskSlotProgress}%`
                                    : isRunningThis
                                      ? 'Running'
                                      : 'Up next'}
                                </span>

                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    onClick={handleStartOrToggle}
                                    className="min-h-[34px] px-3.5 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.97] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shadow-xs"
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
                                        <span>{isPausedThis ? 'Resume' : 'Start'}</span>
                                      </>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    aria-label={`Mark ${entry.title} done`}
                                    onClick={handleMarkDone}
                                    className="w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 group/chk"
                                  >
                                    <span className="w-[22px] h-[22px] rounded-full bg-white/15 border-[1.75px] border-[#FBC94A]/90 group-hover/chk:bg-[#FBC94A] group-hover/chk:text-[#1A1B2E] text-transparent flex items-center justify-center transition">
                                      <Check className="w-3 h-3" strokeWidth={3} />
                                    </span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div
                              className={`flex-1 min-w-0 flex items-center justify-between gap-2 py-2.5 px-1.5 rounded-2xl hover:bg-[#F8F7FF] transition ${
                                idx < entries.length - 1 && !isNextFeatured
                                  ? 'border-b border-[#F2F0FA] rounded-b-none'
                                  : ''
                              } ${entry.isCompleted ? 'opacity-65' : ''}`}
                            >
                              <button
                                type="button"
                                onClick={handleOpenEntry}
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
                                  {entry.alarmEnabled && !entry.isCompleted && (
                                    <Bell className="w-3 h-3 shrink-0 text-[#7C71E8]" aria-label="Alarm enabled" />
                                  )}
                                </div>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {!entry.isCompleted && (
                                  <button
                                    type="button"
                                    onClick={handleStartOrToggle}
                                    aria-label={
                                      isRunningThis
                                        ? `Pause timer for ${entry.title}`
                                        : `Start timer for ${entry.title}`
                                    }
                                    className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer ${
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
                                  </button>
                                )}

                                <button
                                  type="button"
                                  aria-label={
                                    entry.isCompleted
                                      ? `${entry.title} completed`
                                      : `Mark ${entry.title} done`
                                  }
                                  disabled={entry.isCompleted}
                                  onClick={handleMarkDone}
                                  className="w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 group/chk"
                                >
                                  <span
                                    className={`w-[20px] h-[20px] rounded-full border-[1.75px] flex items-center justify-center transition ${
                                      entry.isCompleted
                                        ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                                        : 'bg-white border-[#CFCBE6] group-hover/chk:border-[#5B4BE7] text-transparent group-hover/chk:text-[#5B4BE7]'
                                    }`}
                                  >
                                    <Check className="w-3 h-3" strokeWidth={3} />
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </motion.div>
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
                  {isPro ? 'Open' : 'Pro'}
                </span>
              </button>
            )}
          </div>
        </section>
      </aside>
      </div>

      {/* Detail BottomSheet for Daily Essentials (EVENT) & Repeating Routines (REPEAT) */}
      <BottomSheet
        open={Boolean(inspectedEntry)}
        onClose={() => setInspectedEntry(null)}
        title={inspectedEntry?.title ?? ''}
        subtitle={
          inspectedEntry
            ? `${formatTimeShort(inspectedEntry.startMs)} - ${formatTimeShort(
                inspectedEntry.endMs
              )} · ${formatDurationHuman(inspectedEntry.durationMinutes)}`
            : undefined
        }
      >
        {inspectedEntry && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="min-w-0 rounded-2xl bg-[#F6F4FF] border border-[#E6E2FA] p-3">
                <div className="text-[11px] font-bold text-[#6A6C89]">Type</div>
                <div className="text-sm font-extrabold text-[#1A1B2E] mt-0.5 truncate">
                  {inspectedEntry.kind === 'REPEAT' ? 'Repeating Routine' : 'Daily Essential'}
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
              <div className="grid grid-cols-2 gap-2.5">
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
                  className="min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Start Timer</span>
                </button>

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
                  className="min-h-[46px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Check className="w-4 h-4" strokeWidth={3} />
                  <span>Mark Done</span>
                </button>
              </div>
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
    </div>
  );
};
