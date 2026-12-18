import React from 'react';
import { Flame, Inbox, Plus, Repeat } from 'lucide-react';
import { formatDurationHuman } from '../../domain/scheduler';
import type { DayCapacitySummary, Project, Task } from '../../domain/types';

interface TodayDesktopSideRailProps {
  selectedDateKey: string;
  unscheduledInbox: Task[];
  projectMap: ReadonlyMap<string, Project>;
  capacity: DayCapacitySummary;
  progressPct: number;
  activeRoutineCount: number;
  isOnline: boolean;
  onOpenCapture: (dateKey?: string) => void;
  onOpenTaskDetail: (taskId: string) => void;
  onPlanTaskToday?: (taskId: string) => void;
  onOpenRoutines?: () => void;
  onOpenHabits?: () => void;
}

/**
 * Sticky desktop side panel on Today showing the Waiting List (unscheduled tasks),
 * Time Left Today summary, and quick links to Daily Times and Daily Habits.
 */
export const TodayDesktopSideRail: React.FC<TodayDesktopSideRailProps> = ({
  selectedDateKey,
  unscheduledInbox,
  projectMap,
  capacity,
  progressPct,
  activeRoutineCount,
  isOnline,
  onOpenCapture,
  onOpenTaskDetail,
  onPlanTaskToday,
  onOpenRoutines,
  onOpenHabits,
}) => {
  return (
    <aside
      aria-label="Desktop day summary side panel"
      data-testid="desktop-home-rail"
      className="hidden xl:flex flex-col gap-4 sticky top-0 min-w-0"
    >
      {/* Waiting List (Tasks without a time yet) */}
      <section
        aria-label="Waiting list"
        className="rounded-[24px] bg-white dark:bg-[#17192E] border border-[#ECE9F8] dark:border-[#2B2E52] p-4 shadow-2xs space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-[#F3F1FF] dark:bg-[#24274A] text-[#4332C8] dark:text-[#B5ACFF] flex items-center justify-center shrink-0">
              <Inbox className="w-3.5 h-3.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#1A1B2E] dark:text-white leading-tight truncate">
                Waiting List
              </h2>
              <p className="text-[11px] font-semibold text-[#767894] dark:text-[#A4A8C7] tabular-nums">
                {unscheduledInbox.length}{' '}
                {unscheduledInbox.length === 1 ? 'task waiting' : 'tasks waiting'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={!isOnline}
            onClick={() => onOpenCapture(selectedDateKey)}
            className="min-h-[36px] px-3 rounded-xl bg-[#F5F3FF] dark:bg-[#24274A] hover:bg-[#E7E2FF] dark:hover:bg-[#2F3361] disabled:opacity-50 text-[#4332C8] dark:text-[#C8C2FF] text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer"
          >
            <Plus className="w-3 h-3" strokeWidth={2.7} />
            <span>Add</span>
          </button>
        </div>

        {unscheduledInbox.length === 0 ? (
          <div className="rounded-2xl bg-[#FAF9FF] dark:bg-[#1C1F38] border border-[#F0EFFA] dark:border-[#2A2D4F] px-3.5 py-4 text-center">
            <p className="text-xs font-bold text-[#1A1B2E] dark:text-white">All clear</p>
            <p className="text-[11px] text-[#767894] dark:text-[#A4A8C7] mt-0.5">
              Press{' '}
              <kbd className="px-1 py-0.5 rounded bg-white dark:bg-[#25284A] border border-[#E4E0F7] dark:border-[#3A3E70] text-[10px] font-extrabold text-[#4332C8] dark:text-[#C5BEFF]">
                N
              </kbd>{' '}
              anytime to add a task.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F4F2FA] dark:divide-[#26294A]">
            {unscheduledInbox.slice(0, 6).map((task) => {
              const proj = projectMap.get(task.projectId);
              return (
                <div
                  key={task.id}
                  className="py-2.5 first:pt-1 last:pb-0.5 flex items-center gap-2.5"
                >
                  <button
                    type="button"
                    onClick={() => onOpenTaskDetail(task.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-xs font-extrabold text-[#1A1B2E] dark:text-white truncate hover:text-[#4332C8] dark:hover:text-[#B5ACFF] transition-colors">
                      {task.title}
                    </div>
                    <div className="text-[11px] font-medium text-[#767894] dark:text-[#A4A8C7] tabular-nums truncate mt-0.5">
                      {formatDurationHuman(task.estimateMinutes)}
                      {proj && !proj.isInbox ? ` · ${proj.name}` : ''}
                    </div>
                  </button>
                  {onPlanTaskToday && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={() => onPlanTaskToday(task.id)}
                      className="min-h-[36px] px-3 rounded-xl bg-[#ECE9FF] dark:bg-[#26294F] hover:bg-[#DFDAFF] dark:hover:bg-[#313566] disabled:opacity-50 text-[#4332C8] dark:text-[#C8C2FF] text-[11px] font-extrabold shrink-0 whitespace-nowrap transition cursor-pointer"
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

      {/* Time Left Today & Quick Links */}
      <section
        aria-label="Time left today and daily links"
        className="rounded-[24px] bg-white dark:bg-[#17192E] border border-[#ECE9F8] dark:border-[#2B2E52] p-4 shadow-2xs space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#1A1B2E] dark:text-white">
            Time Left Today
          </h2>
          <span className="text-[11px] font-extrabold text-[#5B4BE7] dark:text-[#B5ACFF] tabular-nums">
            {progressPct}% done
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-[#F6F4FF] dark:bg-[#202344] border border-[#E7E3FA] dark:border-[#323663] p-2.5">
            <div className="text-[10px] font-bold text-[#6A6C89] dark:text-[#A8ACC9]">Planned</div>
            <div className="text-sm font-extrabold text-[#1A1B2E] dark:text-white tabular-nums mt-0.5">
              {formatDurationHuman(capacity.plannedTaskMinutes)}
            </div>
          </div>
          <div className="rounded-2xl bg-[#FFF8E6] dark:bg-[#2A2215] border border-[#F3E2B5] dark:border-[#574420] p-2.5">
            <div className="text-[10px] font-bold text-[#9E5B08] dark:text-[#FBC94A]">
              Free Time
            </div>
            <div className="text-sm font-extrabold text-[#1A1B2E] dark:text-white tabular-nums mt-0.5">
              {formatDurationHuman(Math.max(0, capacity.remainingFreeMinutes))}
            </div>
          </div>
        </div>

        <div className="pt-1 border-t border-[#F2F0FA] dark:border-[#26294A] space-y-1.5">
          {onOpenRoutines && (
            <button
              type="button"
              onClick={onOpenRoutines}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF9FF] dark:bg-[#1D203B] hover:bg-[#F2EEFF] dark:hover:bg-[#262A4D] border border-[#ECE9FA] dark:border-[#2F335C] flex items-center justify-between gap-2 text-left transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1A1B2E] dark:text-white min-w-0">
                <Repeat className="w-3.5 h-3.5 text-[#5B4BE7] dark:text-[#A9A0FF] shrink-0" />
                <span className="truncate">Daily Times</span>
              </span>
              <span className="text-[11px] font-bold text-[#6A6C89] dark:text-[#A4A8C7] tabular-nums shrink-0">
                {activeRoutineCount} set
              </span>
            </button>
          )}

          {onOpenHabits && (
            <button
              type="button"
              onClick={onOpenHabits}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[#FAF9FF] dark:bg-[#1D203B] hover:bg-[#F2EEFF] dark:hover:bg-[#262A4D] border border-[#ECE9FA] dark:border-[#2F335C] flex items-center justify-between gap-2 text-left transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-xs font-extrabold text-[#1A1B2E] dark:text-white min-w-0">
                <Flame className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBC94A] shrink-0" />
                <span className="truncate">Daily Habits</span>
              </span>
              <span className="text-[11px] font-extrabold text-[#5B4BE7] dark:text-[#B5ACFF] shrink-0">
                Open
              </span>
            </button>
          )}
        </div>
      </section>
    </aside>
  );
};
