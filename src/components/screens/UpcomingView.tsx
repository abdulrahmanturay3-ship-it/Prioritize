import React, { useMemo, useState } from 'react';
import { CalendarDays, Check, Clock, Plus, Repeat, Trash2 } from 'lucide-react';
import type {
  DeadlineKind,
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
import { PlanView } from './PlanView';

interface UpcomingViewProps {
  todayKey: string;
  projects: Project[];
  tasks: Task[];
  blocks: ScheduleBlock[];
  routines: RoutineSlot[];
  isOnline: boolean;
  onPlanTaskToday: (taskId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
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
  onOpenCaptureForDate: (dateKey: string) => void;
  onOpenCaptureForProject: (projectId?: string) => void;
}

interface DayBucketItem {
  id: string;
  kind: 'TASK' | 'REPEAT';
  title: string;
  timeLabel: string;
  durationMinutes: number;
  subtitle: string;
  isCompleted: boolean;
  taskId?: string;
  blockId?: string;
  sortMinutes: number;
}

export const UpcomingView: React.FC<UpcomingViewProps> = ({
  todayKey,
  projects,
  tasks,
  blocks,
  routines,
  isOnline,
  onPlanTaskToday,
  onCompleteTask,
  onDeleteTask,
  onCreateProject,
  onDeleteProject,
  onCreateQuickTask,
  onOpenTaskDetail,
  onOpenCaptureForDate,
  onOpenCaptureForProject,
}) => {
  const [segment, setSegment] = useState<'WEEK' | 'INBOX_LISTS'>('WEEK');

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
  }, [todayKey, blocks, tasks, routines, taskMap, projectMap]);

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
          <h1 className="text-xl font-extrabold tracking-tight text-[#1A1B2E]">Upcoming</h1>
          <p className="text-xs font-medium text-[#6A6C89] tabular-nums truncate">
            {totalUpcomingCount} {totalUpcomingCount === 1 ? 'task' : 'tasks'} over the next 7 days
          </p>
        </div>

        <button
          type="button"
          disabled={!isOnline}
          onClick={() => onOpenCaptureForDate(addDaysToDateKey(todayKey, 1))}
          className="min-h-[40px] px-3.5 rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-sm shadow-[#5B4BE7]/20 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 shrink-0" strokeWidth={2.5} />
          <span>Add Task</span>
        </button>
      </div>

      {/* Mobile & Tablet Segmented Control: Next 7 Days | Inbox & Lists */}
      <div
        role="tablist"
        aria-label="Upcoming view mode"
        className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#EEEBFA] lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'WEEK'}
          onClick={() => setSegment('WEEK')}
          className={`min-h-[38px] px-2 rounded-xl text-xs font-extrabold truncate transition cursor-pointer ${
            segment === 'WEEK'
              ? 'bg-white text-[#4332C8] shadow-2xs'
              : 'text-[#6A6C89] hover:text-[#1A1B2E]'
          }`}
        >
          Next 7 Days ({totalUpcomingCount})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={segment === 'INBOX_LISTS'}
          onClick={() => setSegment('INBOX_LISTS')}
          className={`min-h-[38px] px-2 rounded-xl text-xs font-extrabold truncate transition cursor-pointer ${
            segment === 'INBOX_LISTS'
              ? 'bg-white text-[#4332C8] shadow-2xs'
              : 'text-[#6A6C89] hover:text-[#1A1B2E]'
          }`}
        >
          Inbox &amp; Lists ({inboxCount})
        </button>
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
              className="bg-white border border-[#EAE7F8] rounded-[22px] p-4 shadow-2xs"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F2F0FA]">
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarDays
                    className={`w-4 h-4 shrink-0 ${
                      bucket.isToday ? 'text-[#5B4BE7]' : 'text-[#8D8FA7]'
                    }`}
                  />
                  <h2 className="text-sm font-extrabold text-[#1A1B2E] truncate">
                    {bucket.heading}
                  </h2>
                  <span className="text-xs font-semibold text-[#7A7C96] tabular-nums shrink-0 whitespace-nowrap">
                    {bucket.shortDate}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() => onOpenCaptureForDate(bucket.dateKey)}
                  aria-label={`Add task for ${bucket.heading}`}
                  className="min-h-[32px] px-2.5 rounded-xl bg-[#F5F3FF] hover:bg-[#E7E2FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer"
                >
                  <Plus className="w-3 h-3 shrink-0" strokeWidth={2.6} />
                  <span>Add</span>
                </button>
              </div>

              {bucket.items.length === 0 ? (
                <p className="text-xs text-[#8D8FA7] pt-3 pb-1">No tasks planned</p>
              ) : (
                <div className="divide-y divide-[#F4F2FA] pt-1">
                  {bucket.items.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center gap-3 first:pt-2.5 last:pb-0.5"
                    >
                      {item.kind === 'TASK' && item.taskId ? (
                        <button
                          type="button"
                          disabled={!isOnline || item.isCompleted}
                          aria-label={`Complete ${item.title}`}
                          onClick={() => onCompleteTask(item.taskId!)}
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                            item.isCompleted
                              ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                              : 'border-[#CBC6EE] hover:border-[#5B4BE7] bg-white'
                          }`}
                        >
                          {item.isCompleted && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </button>
                      ) : (
                        <span className="w-6 h-6 rounded-full bg-[#ECE9FF] text-[#5B4BE7] flex items-center justify-center shrink-0">
                          <Repeat className="w-3.5 h-3.5" />
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (item.taskId) onOpenTaskDetail(item.taskId, item.blockId);
                        }}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div
                          className={`text-sm font-bold truncate ${
                            item.isCompleted
                              ? 'line-through text-[#8D8FA7]'
                              : 'text-[#1A1B2E]'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6A6C89] mt-0.5 tabular-nums min-w-0 overflow-hidden">
                          <Clock className="w-3 h-3 text-[#5B4BE7] shrink-0" />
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
