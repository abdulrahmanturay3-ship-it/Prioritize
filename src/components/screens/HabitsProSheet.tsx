import React, { useMemo, useState } from 'react';
import { Award, Check, Clock, Flame, Plus, Sparkles, Target, Trash2 } from 'lucide-react';
import type { Habit, HabitCategory, HabitLog, UserPersona } from '../../domain/types';
import {
  HABIT_CATEGORY_META,
  computeHabitGoalProgress,
  computeHabitStreak,
  formatHabitDurationLabel,
  isHabitScheduledOnDate,
  parseHabitScheduleMeta,
} from '../../domain/habitEngine';
import { getPersonaStarterHabits, type PersonaStarterHabit } from '../../domain/personaTemplates';
import { formatMinutesTo12h, parseHHMMToMinutes } from '../../domain/blueprint';
import { dateKeyToDayStartMs } from '../../domain/scheduler';
import { BottomSheet } from '../primitives/BottomSheet';

export interface CreateHabitInput {
  title: string;
  category: HabitCategory;
  daysOfWeek: number[];
  targetPerDay: number;
  reminderMinutes?: number | null;
  durationMinutes?: number | null;
  goalDays?: number | null;
}

export interface HabitsTrackerContentProps {
  todayKey: string;
  habits: Habit[];
  habitLogs: HabitLog[];
  persona?: UserPersona;
  isOnline: boolean;
  onCreateHabit: (payload: CreateHabitInput) => Promise<void>;
  onToggleHabitToday: (habitId: string, nextDone: boolean, dateKey?: string) => Promise<void>;
  onDeleteHabit: (habitId: string) => Promise<void>;
}

interface HabitsProSheetProps extends HabitsTrackerContentProps {
  open: boolean;
  onClose: () => void;
}

const CATEGORIES: HabitCategory[] = ['HEALTH', 'FOCUS', 'FITNESS', 'MINDFUL', 'CREATIVE', 'OTHER'];

type FrequencyPreset = 'DAILY' | 'WEEKDAYS' | 'THREE_X';
const FREQUENCY_PRESETS: Array<{ id: FrequencyPreset; label: string; days: number[] }> = [
  { id: 'DAILY', label: 'Every day', days: [0, 1, 2, 3, 4, 5, 6] },
  { id: 'WEEKDAYS', label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { id: 'THREE_X', label: '3x / week', days: [1, 3, 5] },
];

const DURATION_CHIPS: Array<{ label: string; minutes: number | null }> = [
  { label: 'Quick', minutes: null },
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
];

const GOAL_WINDOW_CHIPS: Array<{ label: string; days: number | null }> = [
  { label: 'Ongoing', days: null },
  { label: '7 days', days: 7 },
  { label: '14 days', days: 14 },
  { label: '30 days', days: 30 },
];

const SHORT_WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function getShortDayLetter(dateKey: string): string {
  const dow = new Date(dateKeyToDayStartMs(dateKey)).getDay();
  return SHORT_WEEKDAYS[dow] ?? 'D';
}

export const HabitsTrackerContent: React.FC<HabitsTrackerContentProps> = ({
  todayKey,
  habits,
  habitLogs,
  persona,
  isOnline,
  onCreateHabit,
  onToggleHabitToday,
  onDeleteHabit,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<HabitCategory>('HEALTH');
  const [frequency, setFrequency] = useState<FrequencyPreset>('DAILY');
  const [preferredTime, setPreferredTime] = useState(''); // optional HH:MM
  const [durationMinutes, setDurationMinutes] = useState<number | null>(null);
  const [goalDays, setGoalDays] = useState<number | null>(14);
  const [saving, setSaving] = useState(false);

  const activeHabits = useMemo(() => habits.filter((h) => h.isActive), [habits]);

  const habitStats = useMemo(
    () =>
      activeHabits.map((h) => ({
        stat: computeHabitStreak(h, habitLogs, todayKey),
        meta: parseHabitScheduleMeta(h),
        goal: computeHabitGoalProgress(h, habitLogs, todayKey),
      })),
    [activeHabits, habitLogs, todayKey]
  );

  const summary = useMemo(() => {
    const dueToday = habitStats.filter((item) => isHabitScheduledOnDate(item.stat.habit, todayKey));
    const doneToday = dueToday.filter((item) => item.stat.completedToday).length;
    const totalDue = dueToday.length;
    const todayPct = totalDue === 0 ? 0 : Math.round((doneToday / totalDue) * 100);
    const bestActiveStreak = habitStats.reduce((m, item) => Math.max(m, item.stat.currentStreak), 0);
    const avg7d =
      habitStats.length === 0
        ? 0
        : Math.round(
            habitStats.reduce((sum, item) => sum + item.stat.completionRate7d, 0) /
              habitStats.length
          );
    return { doneToday, totalDue, todayPct, bestActiveStreak, avg7d };
  }, [habitStats, todayKey]);

  const personaStarters = useMemo(() => getPersonaStarterHabits(persona), [persona]);

  const existingTitleSet = useMemo(
    () => new Set(activeHabits.map((h) => h.title.trim().toLowerCase())),
    [activeHabits]
  );

  const availableStarters = useMemo(
    () => personaStarters.filter((s) => !existingTitleSet.has(s.title.toLowerCase())),
    [personaStarters, existingTitleSet]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = title.trim();
    if (!clean || !isOnline || saving) return;
    const preset = FREQUENCY_PRESETS.find((p) => p.id === frequency) ?? FREQUENCY_PRESETS[0];
    const reminderMinutes = preferredTime ? parseHHMMToMinutes(preferredTime) : null;
    setSaving(true);
    try {
      await onCreateHabit({
        title: clean,
        category,
        daysOfWeek: preset.days,
        targetPerDay: 1,
        reminderMinutes,
        durationMinutes,
        goalDays,
      });
      setTitle('');
      setPreferredTime('');
    } finally {
      setSaving(false);
    }
  };

  const handleAddStarter = async (starter: PersonaStarterHabit) => {
    if (!isOnline || saving) return;
    setSaving(true);
    try {
      await onCreateHabit({
        title: starter.title,
        category: starter.category,
        daysOfWeek: starter.daysOfWeek,
        targetPerDay: 1,
        reminderMinutes: starter.reminderMinutes,
        durationMinutes: starter.durationMinutes,
        goalDays: starter.goalDays,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Consistency Overview Card */}
      {activeHabits.length > 0 && (
        <div
          data-testid="habits-summary-card"
          className="rounded-2xl bg-linear-to-br from-[#4734CE] via-[#5B4BE7] to-[#7460F5] text-white p-4 space-y-3 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-bold text-[#FFE49B]">Today&apos;s habits</div>
              <div className="text-lg font-extrabold tabular-nums mt-0.5">
                {summary.doneToday} of {summary.totalDue} done
              </div>
            </div>
            <div className="flex items-center gap-3 text-right">
              <div>
                <div className="text-[10px] font-semibold text-white/75">Top streak</div>
                <div className="text-sm font-extrabold text-[#FBC94A] inline-flex items-center gap-1 tabular-nums">
                  <Flame className="w-3.5 h-3.5 fill-current" />
                  <span>{summary.bestActiveStreak}d</span>
                </div>
              </div>
              <div className="h-7 w-px bg-white/20" />
              <div>
                <div className="text-[10px] font-semibold text-white/75">7-day avg</div>
                <div className="text-sm font-extrabold text-white tabular-nums">
                  {summary.avg7d}%
                </div>
              </div>
            </div>
          </div>

          <div className="h-2 rounded-full bg-white/20 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#FBC94A] transition-all duration-300"
              style={{ width: `${summary.todayPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Quick Add Habit Form with Optional Daily Time, Duration & Goal Window */}
      <form
        onSubmit={(e) => void handleAdd(e)}
        data-testid="habit-create-form"
        className="rounded-2xl bg-[#FAF9FF] border border-[#E6E2FA] p-3.5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!isOnline}
            data-testid="habit-title-input"
            placeholder="e.g., Practice singing, Read 20 pages, Drink 2L water"
            aria-label="New habit name"
            className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-white border border-[#DED9FA] focus:border-[#5B4BE7] px-3.5 text-sm font-semibold text-[#1A1B2E] outline-none"
          />
          <button
            type="submit"
            data-testid="habit-add-submit"
            disabled={!isOnline || saving || !title.trim()}
            className="min-h-[42px] px-4 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-45 text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
        </div>

        {/* Time on Timeline + Duration + Goal Window */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-white border border-[#EAE6FA] px-3 py-2 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="habit-time-input"
                className="text-[11px] font-extrabold text-[#52546E] inline-flex items-center gap-1"
              >
                <Clock className="w-3 h-3 text-[#B86E14]" />
                <span>Preferred time (optional)</span>
              </label>
              {preferredTime && (
                <button
                  type="button"
                  onClick={() => setPreferredTime('')}
                  className="text-[10px] font-bold text-[#5B4BE7] hover:underline cursor-pointer"
                >
                  Anytime
                </button>
              )}
            </div>
            <input
              id="habit-time-input"
              data-testid="habit-time-input"
              type="time"
              value={preferredTime}
              onChange={(e) => setPreferredTime(e.target.value)}
              className="w-full rounded-lg bg-[#F7F6FF] border border-[#E4DFF8] px-2.5 py-1.5 text-xs font-extrabold text-[#1A1B2E] tabular-nums outline-none focus:border-[#5B4BE7]"
            />
            <p className="text-[10px] font-medium text-[#767894]">
              {preferredTime
                ? 'Shows on your Today timeline as a calm Habit card.'
                : 'Leave blank to show in your top Habits check-in bar.'}
            </p>
          </div>

          <div className="rounded-xl bg-white border border-[#EAE6FA] px-3 py-2 space-y-2">
            <div>
              <span className="block text-[11px] font-extrabold text-[#52546E] mb-1">Duration</span>
              <div className="flex flex-wrap gap-1">
                {DURATION_CHIPS.map((chip) => {
                  const active = durationMinutes === chip.minutes;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      data-testid={`habit-duration-${chip.minutes ?? 'quick'}`}
                      onClick={() => setDurationMinutes(chip.minutes)}
                      className={`min-h-[26px] px-2 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                        active
                          ? 'bg-[#5B4BE7] text-white'
                          : 'bg-[#F4F3FB] text-[#52546E] hover:bg-[#EAE7FA]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-[11px] font-extrabold text-[#52546E] mb-1">
                Practice goal
              </span>
              <div className="flex flex-wrap gap-1">
                {GOAL_WINDOW_CHIPS.map((chip) => {
                  const active = goalDays === chip.days;
                  return (
                    <button
                      key={chip.label}
                      type="button"
                      data-testid={`habit-goal-${chip.days ?? 'ongoing'}`}
                      onClick={() => setGoalDays(chip.days)}
                      className={`min-h-[26px] px-2 rounded-lg text-[10px] font-extrabold transition cursor-pointer ${
                        active
                          ? 'bg-[#D97706] text-white'
                          : 'bg-[#FFF8EA] text-[#9E5B08] hover:bg-[#FFEEC9]'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {CATEGORIES.map((cat) => {
              const meta = HABIT_CATEGORY_META[cat];
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[28px] px-2.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] text-white'
                      : 'bg-white border border-[#E6E2FA] text-[#52546E] hover:bg-[#ECE9FF]'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>

          <div className="inline-flex items-center rounded-lg bg-white border border-[#E6E2FA] p-0.5">
            {FREQUENCY_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setFrequency(preset.id)}
                className={`px-2 py-1 rounded-md text-[10px] font-extrabold transition cursor-pointer ${
                  frequency === preset.id
                    ? 'bg-[#ECE9FF] text-[#4332C8]'
                    : 'text-[#6A6C89]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </form>

      {/* Active Habits List with Interactive 7-Day Check-In Grid */}
      {habitStats.length === 0 ? (
        <div className="rounded-2xl bg-[#FAF9FF] border border-[#EAE7F8] p-5 text-center space-y-3">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-[#1A1B2E]">Start your habit stack</div>
            <p className="text-xs text-[#6A6C89]">
              Pick a habit tailored to your rhythm or add your own skill to practice over 7, 14, or 30 days.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {personaStarters.map((starter) => (
              <button
                key={starter.title}
                type="button"
                disabled={!isOnline || saving}
                onClick={() => void handleAddStarter(starter)}
                className="min-h-[34px] px-3 rounded-xl bg-white hover:bg-[#ECE9FF] border border-[#DED8FA] text-xs font-bold text-[#4332C8] inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3 text-[#F5B526]" />
                <span>{starter.title}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {habitStats.map(({ stat, meta: scheduleMeta, goal }) => {
            const { habit, completedToday, currentStreak, bestStreak, last7Days, completionRate7d } =
              stat;
            const dueToday = isHabitScheduledOnDate(habit, todayKey);
            const catMeta = HABIT_CATEGORY_META[habit.category];
            const durLabel = formatHabitDurationLabel(scheduleMeta.durationMinutes);

            return (
              <div
                key={habit.id}
                data-testid="habit-tracker-row"
                className="rounded-2xl border border-[#EAE7F8] bg-white p-3.5 space-y-3 shadow-2xs"
              >
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={!isOnline}
                    aria-label={`${completedToday ? 'Uncheck' : 'Complete'} ${habit.title} today`}
                    onClick={() => void onToggleHabitToday(habit.id, !completedToday, todayKey)}
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                      completedToday
                        ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white'
                        : 'border-[#CBC6EE] hover:border-[#5B4BE7] bg-white'
                    }`}
                  >
                    {completedToday && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-sm font-extrabold truncate ${
                          completedToday ? 'line-through text-[#8D8FA7]' : 'text-[#1A1B2E]'
                        }`}
                      >
                        {habit.title}
                      </span>
                      {scheduleMeta.reminderMinutes !== null && (
                        <span className="text-[10px] font-extrabold text-[#9E5B08] bg-[#FFF5DC] px-2 py-0.5 rounded-full tabular-nums">
                          {formatMinutesTo12h(scheduleMeta.reminderMinutes)}
                          {durLabel ? ` · ${durLabel}` : ''}
                        </span>
                      )}
                      {scheduleMeta.reminderMinutes === null && durLabel && (
                        <span className="text-[10px] font-bold text-[#52546E] bg-[#F4F3FB] px-2 py-0.5 rounded-full">
                          {durLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-[#6A6C89] mt-0.5 tabular-nums">
                      <span style={{ color: catMeta.text }} className="font-bold">
                        {catMeta.label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 text-[#B86E14] font-extrabold">
                        <Flame className="w-3 h-3" />
                        {currentStreak}d
                      </span>
                      {goal.goalDays && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[#1E7A4F] font-bold">
                            <Target className="w-3 h-3" />
                            Day {goal.dayNumber}/{goal.goalDays}
                          </span>
                        </>
                      )}
                      {bestStreak > currentStreak && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-[#5B4BE7]">
                            <Award className="w-3 h-3" />
                            Best {bestStreak}d
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{completionRate7d}% (7d)</span>
                      {!dueToday && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Rest day</span>
                        </>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!isOnline}
                    aria-label={`Delete habit ${habit.title}`}
                    onClick={() => void onDeleteHabit(habit.id)}
                    className="w-7 h-7 rounded-full text-[#9A9BB5] hover:text-[#C63636] hover:bg-[#FDECEC] flex items-center justify-center shrink-0 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Goal window progress bar when a 7/14/30-day goal is active */}
                {goal.goalDays && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-bold text-[#6A6C89] tabular-nums">
                      <span>{goal.goalDays}-day practice challenge</span>
                      <span className="text-[#1E7A4F]">
                        {goal.completedInWindow} of {goal.goalDays} completed ({goal.percent}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#F1EFFB] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#1E7A4F] transition-all duration-300"
                        style={{ width: `${goal.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Interactive 7-Day Rolling Check-In Strip */}
                <div className="grid grid-cols-7 gap-1 pt-1 border-t border-[#F4F2FC]">
                  {last7Days.map((day) => {
                    const isToday = day.dateKey === todayKey;
                    const letter = getShortDayLetter(day.dateKey);
                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        disabled={!isOnline}
                        aria-label={`${habit.title} on ${day.dateKey}: ${day.done ? 'completed' : 'not completed'}`}
                        aria-pressed={day.done}
                        onClick={() => void onToggleHabitToday(habit.id, !day.done, day.dateKey)}
                        className="flex flex-col items-center gap-1 py-0.5 rounded-lg hover:bg-[#F7F6FF] transition cursor-pointer"
                      >
                        <span
                          className={`text-[10px] font-bold ${
                            isToday ? 'text-[#5B4BE7]' : 'text-[#8E90AA]'
                          }`}
                        >
                          {letter}
                        </span>
                        <span
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-extrabold transition ${
                            day.done
                              ? 'bg-[#5B4BE7] text-white shadow-2xs'
                              : isToday
                                ? 'bg-[#FFF5D6] border-2 border-[#FBC94A] text-[#9E5B08]'
                                : day.scheduled
                                  ? 'bg-[#F4F3FB] border border-[#E2DDF8] text-transparent'
                                  : 'bg-[#FAFAFD] border border-dashed border-[#E8E6F5] text-transparent'
                          }`}
                        >
                          {day.done ? <Check className="w-3 h-3" strokeWidth={3} /> : '·'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {availableStarters.length > 0 && (
            <div className="pt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#8E90AA] mr-1">
                Quick add:
              </span>
              {availableStarters.slice(0, 3).map((starter) => (
                <button
                  key={starter.title}
                  type="button"
                  disabled={!isOnline || saving}
                  onClick={() => void handleAddStarter(starter)}
                  className="min-h-[28px] px-2.5 rounded-lg bg-[#F7F6FF] hover:bg-[#ECE9FF] border border-[#E5E0FA] text-[11px] font-bold text-[#4332C8] inline-flex items-center gap-1 transition cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{starter.title}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const HabitsProSheet: React.FC<HabitsProSheetProps> = ({
  open,
  onClose,
  ...contentProps
}) => {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Daily Habits & Practice Goals"
      subtitle="Build skills and calm daily consistency over 7, 14, or 30 days."
      badgeText="Habits"
      maxWidthClass="lg:max-w-[680px]"
    >
      <HabitsTrackerContent {...contentProps} />
    </BottomSheet>
  );
};
