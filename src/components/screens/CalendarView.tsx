import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Play,
  Plus,
  Repeat,
} from 'lucide-react';
import type { Project, RoutineSlot, ScheduleBlock, Task } from '../../domain/types';
import {
  buildMonthCalendarGrid,
  formatMonthHeading,
  getAgendaForDate,
  parseDateKeyParts,
  shiftDateKeyByDays,
  shiftMonth,
} from '../../domain/calendarGrid';
import { dateKeyToDayStartMs, formatDurationHuman } from '../../domain/scheduler';
import { TodayEmptyTimelineIllustration } from '../artwork/BrandIllustrations';

interface CalendarViewProps {
  todayKey: string;
  projects: Project[];
  tasks: Task[];
  blocks: ScheduleBlock[];
  routines: RoutineSlot[];
  completedRoutineKeys: ReadonlySet<string>;
  isOnline: boolean;
  onStartFocus: (blockId: string) => void;
  onStartRoutineSlot: (slot: RoutineSlot, dateKey: string) => void;
  onCompleteRoutineSlot: (routineKey: string) => void;
  onCompleteTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onScheduleTaskForDate: (taskId: string, dateKey: string) => void;
  onOpenTaskDetail: (taskId: string, blockId?: string) => void;
  onOpenCaptureForDate: (dateKey: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const CalendarView: React.FC<CalendarViewProps> = ({
  todayKey,
  projects,
  tasks,
  blocks,
  routines,
  completedRoutineKeys,
  isOnline,
  onStartFocus,
  onStartRoutineSlot,
  onCompleteRoutineSlot,
  onCompleteTask,
  onScheduleTaskForDate,
  onOpenTaskDetail,
  onOpenCaptureForDate,
}) => {
  const initialParts = useMemo(() => parseDateKeyParts(todayKey), [todayKey]);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.monthIndex);
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);

  useEffect(() => {
    setSelectedDateKey(todayKey);
    setViewYear(initialParts.year);
    setViewMonth(initialParts.monthIndex);
  }, [todayKey, initialParts.year, initialParts.monthIndex]);

  const monthHeading = useMemo(
    () => formatMonthHeading(viewYear, viewMonth),
    [viewYear, viewMonth]
  );

  const cells = useMemo(
    () =>
      buildMonthCalendarGrid({
        year: viewYear,
        monthIndex: viewMonth,
        todayKey,
        tasks,
        blocks,
        routines,
        projects,
        completedRoutineKeys,
      }),
    [viewYear, viewMonth, todayKey, tasks, blocks, routines, projects, completedRoutineKeys]
  );

  const selectedAgenda = useMemo(
    () =>
      getAgendaForDate({
        dateKey: selectedDateKey,
        tasks,
        blocks,
        routines,
        projects,
        completedRoutineKeys,
      }),
    [selectedDateKey, tasks, blocks, routines, projects, completedRoutineKeys]
  );

  const unscheduledInbox = useMemo(() => {
    const scheduledTaskIds = new Set(
      blocks.filter((b) => b.status !== 'CANCELLED').map((b) => b.taskId)
    );
    return tasks.filter(
      (t) => t.status !== 'COMPLETED' && !scheduledTaskIds.has(t.id) && !t.dueLocalDate
    );
  }, [tasks, blocks]);

  const selectedDateHeading = useMemo(() => {
    const d = new Date(dateKeyToDayStartMs(selectedDateKey));
    const formatted = d.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    return selectedDateKey === todayKey ? `Today · ${formatted}` : formatted;
  }, [selectedDateKey, todayKey]);

  const totalSelectedMinutes = selectedAgenda
    .filter((item) => !item.isCompleted)
    .reduce((sum, item) => sum + item.durationMinutes, 0);

  const handleShiftMonth = (delta: number) => {
    const next = shiftMonth(viewYear, viewMonth, delta);
    setViewYear(next.year);
    setViewMonth(next.monthIndex);
  };

  const handleJumpToday = () => {
    const parts = parseDateKeyParts(todayKey);
    setViewYear(parts.year);
    setViewMonth(parts.monthIndex);
    setSelectedDateKey(todayKey);
  };

  const handleCalendarCellKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    currentDateKey: string
  ) => {
    let deltaDays = 0;
    if (e.key === 'ArrowLeft') deltaDays = -1;
    else if (e.key === 'ArrowRight') deltaDays = 1;
    else if (e.key === 'ArrowUp') deltaDays = -7;
    else if (e.key === 'ArrowDown') deltaDays = 7;
    else if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      handleJumpToday();
      window.requestAnimationFrame(() => {
        const el = document.querySelector<HTMLButtonElement>(
          `[data-calendar-date="${todayKey}"]`
        );
        el?.focus();
      });
      return;
    } else {
      return;
    }

    e.preventDefault();
    const nextDateKey = shiftDateKeyByDays(currentDateKey, deltaDays);
    const nextParts = parseDateKeyParts(nextDateKey);
    setSelectedDateKey(nextDateKey);
    if (nextParts.year !== viewYear || nextParts.monthIndex !== viewMonth) {
      setViewYear(nextParts.year);
      setViewMonth(nextParts.monthIndex);
    }
    window.requestAnimationFrame(() => {
      const el = document.querySelector<HTMLButtonElement>(
        `[data-calendar-date="${nextDateKey}"]`
      );
      el?.focus();
    });
  };

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-[#1A1B2E]">Calendar</h1>
          <p className="text-xs font-medium text-[#6A6C89]">
            Pick any day to view or plan your tasks
          </p>
        </div>

        <button
          type="button"
          onClick={handleJumpToday}
          className="min-h-[38px] px-3.5 rounded-xl bg-[#ECE9FF] hover:bg-[#DDD8FF] text-[#4332C8] text-xs font-extrabold whitespace-nowrap transition cursor-pointer"
        >
          Today
        </button>
      </div>

      {/* Interactive Desktop 2-Col / Mobile Stack Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Month Grid Card */}
        <section
          aria-label="Monthly task calendar"
          className="lg:col-span-7 bg-white border border-[#EAE7F8] rounded-[24px] p-4 shadow-2xs"
        >
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-base font-extrabold text-[#1A1B2E] tracking-tight">
              {monthHeading}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => handleShiftMonth(-1)}
                className="w-9 h-9 rounded-xl bg-[#F7F6FF] hover:bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Next month"
                onClick={() => handleShiftMonth(1)}
                className="w-9 h-9 rounded-xl bg-[#F7F6FF] hover:bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Weekday Labels */}
          <div className="grid grid-cols-7 gap-1 mb-1.5">
            {WEEKDAY_HEADERS.map((label) => (
              <div
                key={label}
                className="text-center text-[11px] font-bold text-[#7A7C96] py-1"
              >
                {label}
              </div>
            ))}
          </div>

          {/* Date Cells */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((cell) => {
              const isSelected = cell.dateKey === selectedDateKey;
              const openCount = Math.max(0, cell.taskCount - cell.completedCount);
              const dotCount = Math.min(3, cell.taskCount);

              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  data-calendar-date={cell.dateKey}
                  aria-label={`${cell.dateKey}, ${cell.taskCount} tasks`}
                  aria-pressed={isSelected}
                  onKeyDown={(e) => handleCalendarCellKeyDown(e, cell.dateKey)}
                  onClick={() => {
                    setSelectedDateKey(cell.dateKey);
                    if (!cell.isCurrentMonth) {
                      const parts = parseDateKeyParts(cell.dateKey);
                      setViewYear(parts.year);
                      setViewMonth(parts.monthIndex);
                    }
                  }}
                  className={`min-h-[46px] rounded-2xl flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#5B4BE7] text-white shadow-sm shadow-[#5B4BE7]/25'
                      : cell.isToday
                        ? 'bg-[#ECE9FF] text-[#4332C8] font-extrabold'
                        : cell.isCurrentMonth
                          ? 'bg-transparent hover:bg-[#F7F6FF] text-[#1A1B2E]'
                          : 'bg-transparent text-[#B4B6C9] hover:bg-[#FAF9FF]'
                  }`}
                >
                  <span className="text-xs font-extrabold tabular-nums leading-none">
                    {cell.dayNumber}
                  </span>

                  <div className="flex items-center justify-center gap-0.5 h-1.5">
                    {dotCount > 0 ? (
                      Array.from({ length: dotCount }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`w-1.5 h-1.5 rounded-full ${
                            isSelected
                              ? 'bg-[#FBC94A]'
                              : openCount === 0
                                ? 'bg-[#1E7A4F]'
                                : cell.hasHighPriority && idx === 0
                                  ? 'bg-[#E54D4D]'
                                  : 'bg-[#5B4BE7]'
                          }`}
                        />
                      ))
                    ) : (
                      <span className="w-1 h-1 rounded-full bg-transparent" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Selected Day Agenda + Unscheduled Inbox Column */}
        <div className="lg:col-span-5 space-y-4">
          <section
            aria-label="Selected day tasks"
            className="bg-white border border-[#EAE7F8] rounded-[24px] p-4 shadow-2xs space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1EFFA]">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#1A1B2E] truncate">
                  {selectedDateHeading}
                </div>
                <div className="text-[11px] font-medium text-[#6A6C89] mt-0.5 tabular-nums">
                  {selectedAgenda.length === 0
                    ? 'Open day'
                    : `${selectedAgenda.length} ${selectedAgenda.length === 1 ? 'task' : 'tasks'}${
                        totalSelectedMinutes > 0
                          ? ` · ${formatDurationHuman(totalSelectedMinutes)} planned`
                          : ' · All done'
                      }`}
                </div>
              </div>

              <button
                type="button"
                disabled={!isOnline}
                onClick={() => onOpenCaptureForDate(selectedDateKey)}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2.6} />
                <span>Add Task</span>
              </button>
            </div>

            {selectedAgenda.length === 0 ? (
              <div className="py-5 text-center space-y-2.5">
                <TodayEmptyTimelineIllustration compact />
                <div className="text-sm font-extrabold text-[#1A1B2E]">No tasks planned</div>
                <p className="text-xs text-[#6A6C89] max-w-[240px] mx-auto leading-relaxed">
                  Add a timed task with a reminder or pick one from your Inbox below.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#F3F1FA]">
                {selectedAgenda.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center gap-2.5"
                  >
                    <button
                      type="button"
                      disabled={!isOnline || item.isCompleted}
                      aria-label={`Complete ${item.title}`}
                      onClick={() => {
                        if (item.taskId) {
                          onCompleteTask(item.taskId);
                        } else if (item.routineKey) {
                          onCompleteRoutineSlot(item.routineKey);
                        }
                      }}
                      className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                        item.isCompleted
                          ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                          : 'border-[#CBC6EE] hover:border-[#5B4BE7] bg-white'
                      }`}
                    >
                      {item.isCompleted && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                    </button>

                    {item.taskId ? (
                      <button
                        type="button"
                        onClick={() => onOpenTaskDetail(item.taskId!, item.blockId)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div
                          className={`text-sm font-bold leading-snug line-clamp-2 ${
                            item.isCompleted ? 'line-through text-[#8D8FA7]' : 'text-[#1A1B2E]'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6A6C89] mt-0.5 tabular-nums min-w-0 overflow-hidden">
                          {item.kind === 'REPEAT' ? (
                            <Repeat className="w-3 h-3 text-[#5B4BE7] shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 text-[#5B4BE7] shrink-0" />
                          )}
                          <span className="shrink-0 whitespace-nowrap">{item.timeLabel}</span>
                          <span aria-hidden="true" className="shrink-0">·</span>
                          <span className="shrink-0 whitespace-nowrap">{formatDurationHuman(item.durationMinutes)}</span>
                          {item.listName !== 'Inbox' && (
                            <>
                              <span aria-hidden="true" className="shrink-0">·</span>
                              <span className="min-w-0 truncate">{item.listName}</span>
                            </>
                          )}
                        </div>
                      </button>
                    ) : (
                      <div className="flex-1 min-w-0 text-left">
                        <div
                          className={`text-sm font-bold leading-snug line-clamp-2 ${
                            item.isCompleted ? 'line-through text-[#8D8FA7]' : 'text-[#1A1B2E]'
                          }`}
                        >
                          {item.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#6A6C89] mt-0.5 tabular-nums min-w-0 overflow-hidden">
                          <Repeat className="w-3 h-3 text-[#5B4BE7] shrink-0" />
                          <span className="shrink-0 whitespace-nowrap">{item.timeLabel}</span>
                          <span aria-hidden="true" className="shrink-0">·</span>
                          <span className="shrink-0 whitespace-nowrap">{formatDurationHuman(item.durationMinutes)}</span>
                          {item.listName !== 'Inbox' && (
                            <>
                              <span aria-hidden="true" className="shrink-0">·</span>
                              <span className="min-w-0 truncate">{item.listName}</span>
                            </>
                          )}
                        </div>
                      </div>
                    )}

                    {!item.isCompleted && (item.blockId || item.routineSlot) && (
                      <button
                        type="button"
                        aria-label={`Start timer for ${item.title}`}
                        onClick={() => {
                          if (item.blockId) {
                            onStartFocus(item.blockId);
                          } else if (item.routineSlot) {
                            onStartRoutineSlot(item.routineSlot, selectedDateKey);
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-xl bg-[#ECE9FF] hover:bg-[#DDD8FF] text-[#4332C8] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Start</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Unscheduled Inbox Quick-Place Card */}
          {unscheduledInbox.length > 0 && (
            <section
              aria-label="Unscheduled inbox tasks"
              className="bg-white border border-[#EAE7F8] rounded-[24px] p-4 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1A1B2E] min-w-0">
                  <Inbox className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
                  <span className="truncate">Unscheduled Inbox ({unscheduledInbox.length})</span>
                </div>
                <span className="text-[11px] font-medium text-[#7A7C96]">
                  Tap to place on selected day
                </span>
              </div>

              <div className="divide-y divide-[#F3F1FA]">
                {unscheduledInbox.slice(0, 5).map((task) => (
                  <div key={task.id} className="py-2 flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#1A1B2E] truncate">{task.title}</div>
                      <div className="text-[11px] text-[#6A6C89] tabular-nums">
                        {formatDurationHuman(task.estimateMinutes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onScheduleTaskForDate(task.id, selectedDateKey)}
                      className="min-h-[34px] px-3 rounded-xl bg-[#F3F1FF] hover:bg-[#E4DFFF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      <span>Schedule</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
