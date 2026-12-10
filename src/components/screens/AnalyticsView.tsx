import React, { useMemo, useState } from 'react';
import {
  Activity,
  Clock,
  Flame,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type { DayCapacitySummary, WorkspaceState } from '../../domain/types';
import type { TaskFeedbackEntry } from '../../domain/executionLearning';
import { computeDashboardAnalytics } from '../../domain/insightsMetrics';
import { computeFrictionInsights } from '../../domain/patternLearning';
import { HABIT_CATEGORY_META } from '../../domain/habitEngine';
import { formatDurationHuman } from '../../domain/scheduler';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';

interface AnalyticsViewProps {
  workspace: WorkspaceState;
  capacity: DayCapacitySummary;
  todayKey: string;
  feedbackEntries?: TaskFeedbackEntry[];
  onOpenJarvisAudit: () => void;
  onOpenHabitsInPlan: () => void;
}

const HEATMAP_COLORS: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[#F1EFFB] text-[#9A9BB5]',
  1: 'bg-[#DBD4FF] text-[#4332C8]',
  2: 'bg-[#A694FF] text-white',
  3: 'bg-[#6F5BF0] text-white',
  4: 'bg-[#4332C8] text-[#FBC94A]',
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  workspace,
  capacity,
  todayKey,
  feedbackEntries = [],
  onOpenJarvisAudit,
  onOpenHabitsInPlan,
}) => {
  const analytics = useMemo(
    () => computeDashboardAnalytics(workspace, capacity, todayKey),
    [workspace, capacity, todayKey]
  );

  const frictionInsights = useMemo(
    () =>
      computeFrictionInsights({
        feedbackEntries,
        focusSessions: workspace.focusSessions ?? [],
        blocks: workspace.blocks,
        todayKey,
      }),
    [feedbackEntries, workspace.focusSessions, workspace.blocks, todayKey]
  );

  const [chartTab, setChartTab] = useState<'HISTORY' | 'FORECAST'>('HISTORY');
  const [selectedHeatmapIdx, setSelectedHeatmapIdx] = useState(
    Math.max(0, analytics.last30DaysHeatmap.length - 1)
  );
  const [selectedBarIdx, setSelectedBarIdx] = useState(6);

  const selectedHeatmapCell =
    analytics.last30DaysHeatmap[selectedHeatmapIdx] ??
    analytics.last30DaysHeatmap[analytics.last30DaysHeatmap.length - 1];

  const maxHistoryMins = Math.max(
    60,
    ...analytics.last7DaysHistory.map((d) => Math.max(d.plannedMinutes, d.completedMinutes))
  );
  const maxForecastHrs = Math.max(
    4,
    ...analytics.weeklyRhythm.map((d) => d.focusHours + d.protectedHours)
  );

  const activeHistoryDay =
    analytics.last7DaysHistory[selectedBarIdx] ?? analytics.last7DaysHistory[6];
  const activeForecastDay =
    analytics.weeklyRhythm[selectedBarIdx] ?? analytics.weeklyRhythm[0];

  return (
    <div className="space-y-4">
      {/* 1. Real Execution Streak & Weekly Summary Hero */}
      <section
        aria-label="Analytics overview"
        className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] text-white p-5 shadow-lg shadow-[#5B4BE7]/22"
      >
        <TopographicContourOverlay variant="dashboard" />

        <div className="relative z-10 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold text-white/80">Real Progress</div>
              <h1 className="text-2xl font-extrabold tracking-tight leading-tight mt-0.5">
                Analytics
              </h1>
            </div>

            <button
              type="button"
              onClick={onOpenJarvisAudit}
              className="min-h-[38px] px-3.5 rounded-full bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Charlie Blue Audit</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl bg-white/14 backdrop-blur-md border border-white/20 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-[#FBC94A]">
                <Flame className="w-3.5 h-3.5" />
                <span>Streak</span>
              </div>
              <div className="text-xl font-extrabold tabular-nums mt-1">
                {analytics.currentStreakDays} {analytics.currentStreakDays === 1 ? 'day' : 'days'}
              </div>
            </div>

            <div className="rounded-2xl bg-white/14 backdrop-blur-md border border-white/20 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-white/85">
                <Clock className="w-3.5 h-3.5" />
                <span>7-Day Focus</span>
              </div>
              <div className="text-xl font-extrabold tabular-nums mt-1">
                {formatDurationHuman(analytics.totalFocusMinutesLast7)}
              </div>
            </div>

            <div className="rounded-2xl bg-white/14 backdrop-blur-md border border-white/20 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-white/85">
                <Activity className="w-3.5 h-3.5" />
                <span>Active (30d)</span>
              </div>
              <div className="text-xl font-extrabold tabular-nums mt-1">
                {analytics.activeDaysLast30}/30
              </div>
            </div>

            <div className="rounded-2xl bg-white/14 backdrop-blur-md border border-white/20 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold text-white/85">
                <Target className="w-3.5 h-3.5" />
                <span>Habits Today</span>
              </div>
              <div className="text-xl font-extrabold tabular-nums mt-1">
                {analytics.habitsCompletedToday}/{analytics.habitsScheduledToday}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 1.5 Charlie Blue 30-Day Deep Review (What worked, what tripped you up, 1 tweak) */}
      <section
        data-testid="charlie-friction-review-card"
        className="rounded-[24px] bg-linear-to-br from-[#F6F4FF] via-white to-[#FFFBF0] border-2 border-[#E2DCFB] p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#4332C8]">
              <Sparkles className="w-3.5 h-3.5 text-[#5B4BE7]" />
              <span>Charlie Blue 30-Day Review</span>
            </div>
            <h2 className="text-sm font-extrabold text-[#1A1B2E] mt-0.5">
              {frictionInsights.winsHeadline}
            </h2>
          </div>
          <span className="text-[10px] font-extrabold text-[#52546E] bg-white border border-[#E5E1FA] px-2 py-0.5 rounded-full tabular-nums shrink-0">
            {frictionInsights.totalObservations}{' '}
            {frictionInsights.totalObservations === 1 ? 'check-in' : 'check-ins'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* What worked */}
          <div className="rounded-2xl bg-white border border-[#E8E5F8] p-3 space-y-1.5">
            <div className="text-[11px] font-extrabold text-[#1E7A4F]">What worked</div>
            <ul className="space-y-1">
              {frictionInsights.whatWorked.map((line) => (
                <li key={line} className="text-xs text-[#34364E] leading-snug">
                  • {line}
                </li>
              ))}
            </ul>
          </div>

          {/* What tripped you up */}
          <div className="rounded-2xl bg-white border border-[#E8E5F8] p-3 space-y-2">
            <div className="text-[11px] font-extrabold text-[#B86E14]">What tripped you up</div>
            {frictionInsights.frictionBreakdown.length > 0 ? (
              <div className="space-y-1.5">
                {frictionInsights.frictionBreakdown.slice(0, 3).map((item) => (
                  <div key={item.tag} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#1A1B2E]">
                      <span>{item.label}</span>
                      <span className="tabular-nums text-[#9E5B08]">{item.pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#FFF4DC] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#D97706]"
                        style={{ width: `${Math.max(12, item.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#52546E] leading-snug">
                {frictionInsights.missedBlocksCount > 0
                  ? `${frictionInsights.missedBlocksCount} blocks slipped past their window in the last 30 days.`
                  : 'No recurring obstacles logged yet. Tap a task check-in whenever something slows you down.'}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-[#ECE9FF]/60 border border-[#DDD7FA] px-3 py-2 text-xs font-semibold text-[#31249A] leading-snug">
          <span className="font-extrabold">Next week&apos;s tweak: </span>
          {frictionInsights.nextWeekAdjustment}
        </div>
      </section>

      {/* 2. Responsive 2-Column Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 30-Day Consistency Heatmap */}
        <section className="rounded-[24px] bg-white border border-[#E8E6F5] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1A1B2E]">30-Day Consistency</h2>
              <p className="text-xs text-[#52546E]">
                Tap any day to inspect completed focus and habits
              </p>
            </div>
            <span className="text-xs font-extrabold text-[#5B4BE7] tabular-nums shrink-0 whitespace-nowrap">
              {analytics.activeDaysLast30} active
            </span>
          </div>

          {selectedHeatmapCell && (
            <div
              data-testid="heatmap-readout"
              className="rounded-xl bg-[#F7F6FF] border border-[#E7E3FA] px-3 py-2 flex items-center justify-between text-xs"
            >
              <span className="font-extrabold text-[#1A1B2E]">
                {selectedHeatmapCell.isToday
                  ? `Today (${selectedHeatmapCell.weekday} ${selectedHeatmapCell.dayNum})`
                  : `${selectedHeatmapCell.weekday} ${selectedHeatmapCell.dayNum} · ${selectedHeatmapCell.dateKey}`}
              </span>
              <span className="font-bold text-[#4332C8] tabular-nums">
                {selectedHeatmapCell.completedCount}{' '}
                {selectedHeatmapCell.completedCount === 1 ? 'win' : 'wins'}
                {selectedHeatmapCell.focusMinutes > 0
                  ? ` · ${formatDurationHuman(selectedHeatmapCell.focusMinutes)}`
                  : ''}
              </span>
            </div>
          )}

          <div className="grid grid-cols-10 gap-1.5" role="group" aria-label="Last 30 days heatmap">
            {analytics.last30DaysHeatmap.map((cell, idx) => {
              const selected = idx === selectedHeatmapIdx;
              return (
                <button
                  key={cell.dateKey}
                  type="button"
                  onClick={() => setSelectedHeatmapIdx(idx)}
                  aria-label={`${cell.dateKey}: ${cell.completedCount} completed`}
                  className={`aspect-square rounded-lg text-[10px] font-extrabold tabular-nums flex items-center justify-center transition cursor-pointer ${
                    HEATMAP_COLORS[cell.intensity]
                  } ${
                    selected
                      ? 'ring-2 ring-[#1A1B2E] ring-offset-1 scale-105'
                      : cell.isToday
                        ? 'ring-2 ring-[#FBC94A]'
                        : ''
                  }`}
                >
                  {cell.dayNum}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between text-[10px] font-bold text-[#767894]">
            <span>30 days ago</span>
            <div className="flex items-center gap-1">
              <span>Less</span>
              {([0, 1, 2, 3, 4] as const).map((lvl) => (
                <span key={lvl} className={`w-2.5 h-2.5 rounded-xs ${HEATMAP_COLORS[lvl]}`} />
              ))}
              <span>More</span>
            </div>
            <span>Today</span>
          </div>
        </section>

        {/* Planned vs Completed (Last 7d) + Next 7 Days Load */}
        <section className="rounded-[24px] bg-white border border-[#E8E6F5] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1A1B2E]">
                {chartTab === 'HISTORY' ? 'Planned vs. Done' : 'Upcoming 7 Days'}
              </h2>
              <p className="text-xs text-[#52546E]">
                {chartTab === 'HISTORY'
                  ? 'Real completed focus time over the last 7 days'
                  : 'Scheduled hours from your timetable and tasks'}
              </p>
            </div>
            <div className="inline-flex rounded-xl bg-[#F2F1FA] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setChartTab('HISTORY');
                  setSelectedBarIdx(6);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  chartTab === 'HISTORY' ? 'bg-white text-[#4332C8] shadow-2xs' : 'text-[#52546E]'
                }`}
              >
                Last 7d
              </button>
              <button
                type="button"
                onClick={() => {
                  setChartTab('FORECAST');
                  setSelectedBarIdx(0);
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                  chartTab === 'FORECAST' ? 'bg-white text-[#4332C8] shadow-2xs' : 'text-[#52546E]'
                }`}
              >
                Next 7d
              </button>
            </div>
          </div>

          {chartTab === 'HISTORY' && activeHistoryDay && (
            <div
              data-testid="weekly-bar-readout"
              className="rounded-xl bg-[#F7F6FF] border border-[#E7E3FA] px-3 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs"
            >
              <span className="font-extrabold text-[#1A1B2E] shrink-0">
                {activeHistoryDay.isToday
                  ? `Today (${activeHistoryDay.weekday})`
                  : `${activeHistoryDay.weekday} ${activeHistoryDay.dayNum}`}
              </span>
              <span className="font-bold text-[#4332C8] tabular-nums">
                {formatDurationHuman(activeHistoryDay.completedMinutes)} done of{' '}
                {formatDurationHuman(activeHistoryDay.plannedMinutes)} ·{' '}
                {activeHistoryDay.habitsDone}/{activeHistoryDay.habitsScheduled} habits
              </span>
            </div>
          )}

          {chartTab === 'FORECAST' && activeForecastDay && (
            <div
              data-testid="weekly-bar-readout"
              className="rounded-xl bg-[#F7F6FF] border border-[#E7E3FA] px-3 py-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs"
            >
              <span className="font-extrabold text-[#1A1B2E] shrink-0">
                {activeForecastDay.isToday
                  ? `Today (${activeForecastDay.weekday})`
                  : `${activeForecastDay.weekday} ${activeForecastDay.dayNum}`}
              </span>
              <span className="font-bold text-[#4332C8] tabular-nums">
                {activeForecastDay.focusHours}h tasks · {activeForecastDay.protectedHours}h busy ·{' '}
                {activeForecastDay.itemCount} items
              </span>
            </div>
          )}

          <div className="grid grid-cols-7 gap-2 items-end h-[146px] pt-2">
            {chartTab === 'HISTORY'
              ? analytics.last7DaysHistory.map((d, idx) => {
                  const selected = idx === selectedBarIdx;
                  const plannedPct = Math.max(8, Math.round((d.plannedMinutes / maxHistoryMins) * 100));
                  const donePct = Math.round((d.completedMinutes / maxHistoryMins) * 100);
                  return (
                    <button
                      key={d.dateKey}
                      type="button"
                      onClick={() => setSelectedBarIdx(idx)}
                      aria-label={`${d.weekday}: ${d.completedMinutes} minutes done`}
                      className="h-full flex flex-col items-center justify-end gap-1.5 group cursor-pointer"
                    >
                      <div className="w-full flex-1 flex items-end justify-center gap-1">
                        <div
                          className="w-2.5 rounded-t-md bg-[#E3DEFF] transition-all"
                          style={{ height: `${plannedPct}%` }}
                        />
                        <div
                          className={`w-2.5 rounded-t-md transition-all ${
                            d.completedMinutes === 0
                              ? 'bg-[#D7D2F7]'
                              : selected
                                ? 'bg-[#FBC94A]'
                                : 'bg-[#5B4BE7]'
                          }`}
                          style={{
                            height:
                              d.completedMinutes > 0
                                ? `${Math.max(10, donePct)}%`
                                : '3px',
                          }}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-extrabold ${
                          selected || d.isToday ? 'text-[#4332C8]' : 'text-[#767894]'
                        }`}
                      >
                        {d.isToday ? 'Today' : d.weekday}
                      </span>
                    </button>
                  );
                })
              : analytics.weeklyRhythm.map((d, idx) => {
                  const selected = idx === selectedBarIdx;
                  const total = d.focusHours + d.protectedHours;
                  const barPct = Math.max(8, Math.round((total / maxForecastHrs) * 100));
                  return (
                    <button
                      key={d.dateKey}
                      type="button"
                      onClick={() => setSelectedBarIdx(idx)}
                      aria-label={`${d.weekday}: ${total.toFixed(1)} planned hours`}
                      className="h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer"
                    >
                      <div className="w-full flex-1 flex items-end justify-center">
                        <div
                          className={`w-5 rounded-t-lg transition-all ${
                            selected ? 'bg-[#FBC94A]' : 'bg-[#5B4BE7]'
                          }`}
                          style={{ height: `${barPct}%` }}
                        />
                      </div>
                      <span
                        className={`text-[10px] font-extrabold ${
                          selected || d.isToday ? 'text-[#4332C8]' : 'text-[#767894]'
                        }`}
                      >
                        {d.isToday ? 'Today' : d.weekday}
                      </span>
                    </button>
                  );
                })}
          </div>

          <div className="flex items-center gap-4 text-[10px] font-bold text-[#767894]">
            {chartTab === 'HISTORY' ? (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#E3DEFF]" />
                  Planned
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#5B4BE7]" />
                  Completed
                </span>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#5B4BE7]" />
                Scheduled hours (tasks + repeating timetable)
              </span>
            )}
          </div>
        </section>

        {/* Habit Streaks Leaderboard */}
        <section className="rounded-[24px] bg-white border border-[#E8E6F5] p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1A1B2E]">Habit Streaks</h2>
              <p className="text-xs text-[#52546E]">
                Last 7 days consistency across your active habits
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenHabitsInPlan}
              className="text-xs font-extrabold text-[#5B4BE7] hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>

          {analytics.habitStats.length === 0 ? (
            <div className="rounded-2xl bg-[#FAF9FF] border border-dashed border-[#D3CCF8] p-5 text-center space-y-2">
              <p className="text-xs font-bold text-[#1A1B2E]">No habits tracked yet</p>
              <button
                type="button"
                onClick={onOpenHabitsInPlan}
                className="min-h-[34px] px-3.5 rounded-full bg-[#ECE9FF] text-[#4332C8] text-xs font-extrabold cursor-pointer"
              >
                Create First Habit
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {analytics.habitStats.map((stat) => {
                const meta = HABIT_CATEGORY_META[stat.habit.category] ?? HABIT_CATEGORY_META.OTHER;
                return (
                  <div
                    key={stat.habit.id}
                    className="rounded-2xl bg-[#FAF9FF] border border-[#EAE6FA] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-extrabold text-[#1A1B2E] truncate">
                        {stat.habit.title}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#767894] mt-0.5 tabular-nums">
                        <span style={{ color: meta.accent }}>{meta.label}</span>
                        <span>·</span>
                        <span>{stat.completionRate7d}% this week</span>
                        <span>·</span>
                        <span>Best {stat.bestStreak}d</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1">
                        {stat.last7Days.map((d) => (
                          <span
                            key={d.dateKey}
                            className={`w-2.5 h-2.5 rounded-full ${
                              d.done
                                ? 'bg-[#5B4BE7]'
                                : d.scheduled
                                  ? 'bg-[#E2DDF8]'
                                  : 'bg-transparent border border-[#E2DDF8]'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="min-w-[42px] text-right text-xs font-extrabold text-[#D97706] tabular-nums inline-flex items-center justify-end gap-0.5">
                        <Flame className="w-3.5 h-3.5" />
                        {stat.currentStreak}d
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Time-Blindness Calibration & Today's Time Balance */}
        <section className="rounded-[24px] bg-white border border-[#E8E6F5] p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1A1B2E]">Time Calibration</h2>
              <p className="text-xs text-[#52546E]">
                How closely your plans match real focus sessions
              </p>
            </div>
            <span className="w-8 h-8 rounded-xl bg-[#ECE9FF] text-[#5B4BE7] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>

          <div className="rounded-2xl bg-[#FAF9FF] border border-[#E7E3FA] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#1A1B2E]">
                {analytics.timeAccuracy.headline}
              </span>
              {analytics.timeAccuracy.bestEnergyWindow && (
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#1E7A4F] shrink-0">
                  <Zap className="w-3 h-3" />
                  Peak: {analytics.timeAccuracy.bestEnergyWindow}
                </span>
              )}
            </div>
            <p className="text-xs text-[#52546E] leading-relaxed">
              {analytics.timeAccuracy.advice}
            </p>
            <div className="text-[11px] font-semibold text-[#767894] tabular-nums">
              Based on {analytics.timeAccuracy.sessionsCount}{' '}
              {analytics.timeAccuracy.sessionsCount === 1 ? 'logged session' : 'logged sessions'}
            </div>
          </div>

          {/* Today's Time Balance Breakdown Bar */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-[#1A1B2E]">Today&apos;s Balance</span>
              <span className="font-semibold text-[#767894] tabular-nums">
                {formatDurationHuman(capacity.workWindowMinutes)} active window
              </span>
            </div>
            <div className="h-3 rounded-full bg-[#F1EFFF] overflow-hidden flex">
              {analytics.donutSegments.map((seg) => (
                <div
                  key={seg.id}
                  title={`${seg.label}: ${formatDurationHuman(seg.minutes)}`}
                  style={{
                    width: `${seg.percent}%`,
                    backgroundColor: seg.color,
                  }}
                />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              {analytics.donutSegments.map((seg) => (
                <div
                  key={seg.id}
                  className="flex items-center justify-between text-[11px] rounded-xl bg-[#FAF9FF] px-2.5 py-1.5"
                >
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#1A1B2E]">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-extrabold text-[#52546E] tabular-nums">
                    {formatDurationHuman(seg.minutes)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
