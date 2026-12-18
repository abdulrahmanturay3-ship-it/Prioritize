import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarDays, Check, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import type {
  DeadlineKind,
  FixedEvent,
  Priority,
  Project,
  RoutineSlot,
  ScheduleBlock,
  Task,
} from '../../domain/types';
import { getActiveRoutinesForDate, formatRepeatDaysLabel } from '../../domain/routineEngine';
import {
  addDaysToDateKey,
  dateKeyToDayStartMs,
  formatDurationHuman,
  formatLocalDateKey,
  formatTimeShort,
} from '../../domain/scheduler';
import { SPRING_BOUNCE, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';
import { PlanView } from './PlanView';

interface UpcomingViewProps {
  todayKey: string;
  projects: Project[];
  tasks: Task[];
  events?: FixedEvent[];
  blocks: ScheduleBlock[];
  routines: RoutineSlot[];
  completedEventIds?: ReadonlySet<string>;
  isOnline: boolean;
  onPlanTaskToday: (taskId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onClearTaskFromTimeline?: (taskId: string, blockId?: string) => void;
  onDeleteTask: (taskId: string) => void;
  onCompleteEvent?: (eventId: string, title: string, durationMinutes: number) => void;
  onDeleteEvent?: (eventId: string) => void;
  onCreateProject: (name: string, colorToken: Project['colorToken']) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onCreateQuickTask: (payload: {
    title: string;
    notes: string;
    projectId: string;
    priority: Priority;
    estimateMinutes: number;
    splittable: boolean;
    deadlineKind: DeadlineKind;
    scheduleNow: boolean;
    scheduledDateKey?: string;
    preferredStartTime?: string;
    alertEnabled?: boolean;
  }) => Promise<void>;
  onOpenTaskDetail: (taskId: string, blockId?: string) => void;
  onOpenEventEdit?: (eventId: string) => void;
  onOpenRoutines?: () => void;
  onOpenCaptureForDate: (dateKey: string) => void;
  onOpenCaptureForProject: (projectId?: string) => void;
}

interface DayBucketItem {
  id: string;
  kind: 'TASK' | 'REPEAT' | 'EVENT';
  title: string;
  timeLabel: string;
  durationMinutes: number;
  subtitle: string;
  isCompleted: boolean;
  taskId?: string;
  blockId?: string;
  eventId?: string;
  sortMinutes: number;
}

const EVENT_CATEGORY_LABELS: Record<FixedEvent['category'], string> = {
  MEETING: 'Event',
  CLASS_WORK: 'Class & Work',
  LUNCH: 'Meal',
  BREAK: 'Break',
  OTHER: 'Event',
};

export const UpcomingView: React.FC<UpcomingViewProps> = ({
  todayKey,
  projects,
  tasks,
  events = [],
  blocks,
  routines,
  completedEventIds,
  isOnline,
  onPlanTaskToday,
  onCompleteTask,
  onClearTaskFromTimeline,
  onDeleteTask,
  onCompleteEvent,
  onDeleteEvent,
  onCreateProject,
  onDeleteProject,
  onCreateQuickTask,
  onOpenTaskDetail,
  onOpenEventEdit,
  onOpenRoutines,
  onOpenCaptureForDate,
  onOpenCaptureForProject,
}) => {
  const [segment, setSegment] = useState<'INBOX_LISTS' | 'WEEK'>('INBOX_LISTS');

  const projectMap = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const dayBuckets = useMemo(() => {
    return [0, 1, 2, 3, 4, 5, 6].map((offset) => {
      const dateKey = addDaysToDateKey(todayKey, offset);
      const dayStartMs = dateKeyToDayStartMs(dateKey);
      const d = new Date(dayStartMs);
      const heading =
        offset === 0
          ? 'Today'
          : offset === 1
            ? 'Tomorrow'
            : d.toLocaleDateString(undefined, { weekday: 'long' });
      const shortDate = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

      const items: DayBucketItem[] = [];
      const seenTaskIds = new Set<string>();
      const seenTitles = new Set<string>();

      for (const blk of blocks) {
        if (blk.status === 'CANCELLED') continue;
        const startMs = new Date(blk.startAt).getTime();
        if (formatLocalDateKey(startMs) !== dateKey) continue;
        const task = taskMap.get(blk.taskId);
        if (!task) continue;
        const endMs = new Date(blk.endAt).getTime();
        const durationMinutes = Math.max(5, Math.round((endMs - startMs) / 60_000));
        const proj = projectMap.get(task.projectId);
        const startDate = new Date(startMs);
        const sortMinutes = startDate.getHours() * 60 + startDate.getMinutes();

        seenTaskIds.add(task.id);
        seenTitles.add(task.title.trim().toLowerCase());
        items.push({
          id: `blk:${blk.id}`,
          kind: 'TASK',
          title: task.title,
          timeLabel: formatTimeShort(startMs),
          durationMinutes,
          subtitle: proj && !proj.isInbox ? proj.name : '',
          isCompleted: blk.status === 'COMPLETED' || task.status === 'COMPLETED',
          taskId: task.id,
          blockId: blk.id,
          sortMinutes,
        });
      }

      for (const t of tasks) {
        if (seenTaskIds.has(t.id)) continue;
        if (t.dueLocalDate !== dateKey) continue;
        const proj = projectMap.get(t.projectId);
        seenTitles.add(t.title.trim().toLowerCase());
        items.push({
          id: `due:${t.id}`,
          kind: 'TASK',
          title: t.title,
          timeLabel: 'Anytime',
          durationMinutes: t.estimateMinutes,
          subtitle: proj && !proj.isInbox ? proj.name : '',
          isCompleted: t.status === 'COMPLETED',
          taskId: t.id,
          sortMinutes: 1440,
        });
      }

      for (const ev of events) {
        const startMs = new Date(ev.startAt).getTime();
        if (!Number.isFinite(startMs) || formatLocalDateKey(startMs) !== dateKey) continue;
        const endMs = new Date(ev.endAt).getTime();
        const durationMinutes = Number.isFinite(endMs)
          ? Math.max(5, Math.round((endMs - startMs) / 60_000))
          : 30;
        const startDate = new Date(startMs);
        const sortMinutes = startDate.getHours() * 60 + startDate.getMinutes();

        seenTitles.add(ev.title.trim().toLowerCase());
        items.push({
          id: `ev:${ev.id}`,
          kind: 'EVENT',
          title: ev.title,
          timeLabel: formatTimeShort(startMs),
          durationMinutes,
          subtitle: EVENT_CATEGORY_LABELS[ev.category] ?? 'Event',
          isCompleted: Boolean(completedEventIds?.has(ev.id)),
          eventId: ev.id,
          sortMinutes,
        });
      }

      const activeRepeats = getActiveRoutinesForDate(routines, dateKey);
      for (const r of activeRepeats) {
        if (seenTitles.has(r.title.trim().toLowerCase())) continue;
        const startMs = dayStartMs + r.startMinutes * 60_000;
        items.push({
          id: `rep:${r.id}:${dateKey}`,
          kind: 'REPEAT',
          title: r.title,
          timeLabel: formatTimeShort(startMs),
          durationMinutes: r.durationMinutes,
          subtitle: formatRepeatDaysLabel(r.daysOfWeek),
          isCompleted: false,
          sortMinutes: r.startMinutes,
        });
      }

      items.sort((a, b) => a.sortMinutes - b.sortMinutes);

      return {
        dateKey,
        heading,
        shortDate,
        isToday: offset === 0,
        items,
      };
    });
  }, [todayKey, blocks, tasks, events, routines, taskMap, projectMap, completedEventIds]);

  const totalUpcomingCount = dayBuckets.reduce(
    (sum, b) => sum + b.items.filter((i) => !i.isCompleted).length,
    0
  );

  const inboxCount = tasks.filter(
    (t) =>
      t.status !== 'COMPLETED' &&
      !blocks.some((b) => b.taskId === t.id && b.status !== 'CANCELLED')
  ).length;

  return (
    <div className="space-y-4">
      {/* Header & Clean Segmented Switch */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-extrabold tracking-tight text-[#1A1B2E] dark:text-[#F3F4FA]">
            Inbox &amp; Upcoming
          </h1>
          <p className="text-xs font-medium text-[#6A6C89] dark:text-[#A4A8C7] tabular-nums truncate">
            {inboxCount} with no time yet · {totalUpcomingCount} {totalUpcomingCount === 1 ? 'item' : 'items'} over the next 7 days
          </p>
        </div>

        <button
          type="button"
          disabled={!isOnline}
          onClick={() => onOpenCaptureForDate(addDaysToDateKey(todayKey, 1))}
          className="min-h-[40px] px-3.5 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-sm shadow-[#5B4BE7]/20 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
          <span>Add Item</span>
        </button>
      </div>

      {/* Mobile & Tablet Segmented Control: Inbox & Lists | Next 7 Days */}
      <div
        role="tablist"
        aria-label="Inbox and upcoming view mode"
        className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#EEEBFA] dark:bg-[#191B30] lg:hidden"
      >
        {(
          [
            { id: 'INBOX_LISTS' as const, label: `Inbox & Projects (${inboxCount})` },
            { id: 'WEEK' as const, label: `Next 7 Days (${totalUpcomingCount})` },
          ] as const
        ).map((tab) => {
          const active = segment === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                triggerHaptic('select');
                setSegment(tab.id);
              }}
              className={`relative min-h-[38px] px-2 rounded-xl text-xs font-extrabold truncate transition-colors cursor-pointer ${
                active
                  ? 'text-[#4332C8] dark:text-[#F3F4FA]'
                  : 'text-[#6A6C89] dark:text-[#989CB8] hover:text-[#1A1B2E] dark:hover:text-[#F3F4FA]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="scheduled-segment-pill"
                  transition={SPRING_SNAPPY}
                  className="absolute inset-0 rounded-xl bg-white dark:bg-[#252846] shadow-2xs"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Desktop Side-by-Side Split / Mobile Tabbed Content */}
      <div
        data-testid="upcoming-desktop-split"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      >
        {/* Left: Next 7 Days Schedule */}
        <div
          className={`lg:col-span-7 space-y-3 ${
            segment === 'WEEK' ? 'block' : 'hidden lg:block'
          }`}
        >
          {dayBuckets.map((bucket) => (
            <section
              key={bucket.dateKey}
              className="bg-white dark:bg-[#131426] border border-[#EAE7F8] dark:border-[#252742] rounded-[22px] p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F2F0FA] dark:border-[#232540]">
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarDays
                    className={`w-4 h-4 shrink-0 ${
                      bucket.isToday ? 'text-[#5B4BE7] dark:text-[#A99CFF]' : 'text-[#8D8FA7]'
                    }`}
                  />
                  <h2 className="text-sm font-extrabold text-[#1A1B2E] dark:text-[#F3F4FA] truncate">
                    {bucket.heading}
                  </h2>
                  <span className="text-xs font-semibold text-[#7A7C96] dark:text-[#989CB8] tabular-nums shrink-0 whitespace-nowrap">
                    {bucket.shortDate}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => onOpenCaptureForDate(bucket.dateKey)}
                  aria-label={`Add task for ${bucket.heading}`}
                  className="min-h-[32px] px-2.5 rounded-xl bg-[#F5F3FF] dark:bg-[#222544] hover:bg-[#E7E2FF] dark:hover:bg-[#2E3158] text-[#4332C8] dark:text-[#C5BEFF] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" strokeWidth={2.6} />
                  <span>Add</span>
                </button>
              </div>

              {bucket.items.length === 0 ? (
                <p className="text-xs text-[#8D8FA7] dark:text-[#7E82A1] pt-3 pb-1">No tasks planned</p>
              ) : (
                <div className="divide-y divide-[#F4F2FA] dark:divide-[#20223A] pt-1">
                  {bucket.items.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center gap-3 first:pt-2.5 last:pb-0.5"
                    >
                      {item.kind === 'TASK' && item.taskId ? (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.86 }}
                          transition={SPRING_BOUNCE}
                          disabled={!isOnline || item.isCompleted}
                          aria-label={`Complete ${item.title}`}
                          onClick={() => {
                            triggerHaptic('success');
                            onCompleteTask(item.taskId!);
                          }}
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                            item.isCompleted
                              ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                              : 'border-[#CBC6EE] dark:border-[#494C73] hover:border-[#5B4BE7] bg-white dark:bg-[#191B30]'
                          }`}
                        >
                          {item.isCompleted && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </motion.button>
                      ) : item.kind === 'EVENT' && item.eventId ? (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.86 }}
                          transition={SPRING_BOUNCE}
                          disabled={!isOnline || item.isCompleted}
                          aria-label={`Complete ${item.title}`}
                          onClick={() => {
                            triggerHaptic('success');
                            onCompleteEvent?.(item.eventId!, item.title, item.durationMinutes);
                          }}
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                            item.isCompleted
                              ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                              : 'border-[#F2B830] hover:border-[#D99B16] bg-[#FFFBEB] dark:bg-[#2A2315]'
                          }`}
                        >
                          {item.isCompleted && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </motion.button>
                      ) : (
                        <span className="w-6 h-6 rounded-full bg-[#ECE9FF] dark:bg-[#25284A] text-[#5B4BE7] dark:text-[#A99CFF] flex items-center justify-center shrink-0">
                          <Repeat className="w-3.5 h-3.5" />
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (item.taskId) onOpenTaskDetail(item.taskId, item.blockId);
                          else if (item.kind === 'EVENT' && item.eventId && onOpenEventEdit) {
                            onOpenEventEdit(item.eventId);
                          } else if (item.kind === 'REPEAT' && onOpenRoutines) {
                            onOpenRoutines();
                          }
                        }}
                        className={`flex-1 min-w-0 text-left ${
                          item.taskId ||
                          (item.kind === 'EVENT' && item.eventId && onOpenEventEdit) ||
                          (item.kind === 'REPEAT' && onOpenRoutines)
                            ? 'cursor-pointer'
                            : 'cursor-default'
                        }`}
                      >
                        <div
                          className={`text-sm font-bold truncate ${
                            item.isCompleted
                              ? 'line-through text-[#8D8FA7]'
                              : 'text-[#1A1B2E] dark:text-[#F3F4FA]'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6A6C89] dark:text-[#9FA3C2] mt-0.5 tabular-nums min-w-0 overflow-hidden">
                          {item.kind === 'EVENT' ? (
                            <CalendarDays className="w-3 h-3 text-[#D99B16] shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 text-[#5B4BE7] dark:text-[#A99CFF] shrink-0" />
                          )}
                          <span className="shrink-0 whitespace-nowrap">{item.timeLabel}</span>
                          <span aria-hidden="true" className="shrink-0">·</span>
                          <span className="shrink-0 whitespace-nowrap">{formatDurationHuman(item.durationMinutes)}</span>
                          {item.subtitle && (
                            <>
                              <span aria-hidden="true" className="shrink-0">·</span>
                              <span className="min-w-0 truncate">{item.subtitle}</span>
                            </>
                          )}
                        </div>
                      </button>

                      {item.taskId && (
                        <button
                          type="button"
                          disabled={!isOnline}
                          aria-label={`Delete ${item.title}`}
                          onClick={() => onDeleteTask(item.taskId!)}
                          className="w-8 h-8 rounded-full text-[#9A9BB5] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center shrink-0 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {item.kind === 'EVENT' && item.eventId && onDeleteEvent && (
                        <button
                          type="button"
                          disabled={!isOnline}
                          aria-label={`Delete ${item.title}`}
                          onClick={() => onDeleteEvent(item.eventId!)}
                          className="w-8 h-8 rounded-full text-[#9A9BB5] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center shrink-0 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>

        {/* Right: Persistent Desktop Inbox & Lists Panel */}
        <div
          className={`lg:col-span-5 lg:sticky lg:top-0 min-w-0 ${
            segment === 'INBOX_LISTS' ? 'block' : 'hidden lg:block'
          }`}
        >
          <PlanView
            projects={projects}
            tasks={tasks}
            blocks={blocks}
            todayKey={todayKey}
            isOnline={isOnline}
            initialSegment="INBOX"
            embedded
            onPlanTaskToday={onPlanTaskToday}
            onCompleteTask={onCompleteTask}
            onClearTaskFromTimeline={onClearTaskFromTimeline}
            onDeleteTask={onDeleteTask}
            onCreateProject={onCreateProject}
            onDeleteProject={onDeleteProject}
            onCreateQuickTask={onCreateQuickTask}
            onOpenTaskDetail={onOpenTaskDetail}
            onOpenCapture={onOpenCaptureForProject}
          />
        </div>
      </div>
    </div>
  );
};
