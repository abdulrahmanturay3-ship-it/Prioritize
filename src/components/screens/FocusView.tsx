import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BellRing,
  Check,
  ChevronLeft,
  Pause,
  Play,
  Plus,
  Sparkles,
} from 'lucide-react';
import type { ScheduleBlock, Task } from '../../domain/types';
import {
  computeLiveBlockProgress,
  formatCountdownClock,
  type FocusSessionState,
} from '../../domain/focusTimer';
import { formatDurationHuman, formatTimeShort } from '../../domain/scheduler';
import { EditorialArtwork } from '../artwork/BrandIllustrations';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';

interface FocusViewProps {
  block: ScheduleBlock;
  task: Task;
  session: FocusSessionState;
  secondsLeft: number;
  focusNowMs: number;
  isOnline: boolean;
  onBack: () => void;
  onTogglePause: () => void;
  onSelectSubtask: (subtaskId: string | null) => void;
  onComplete: (blockId: string, taskId: string) => void;
  onTriggerTimeUpAlarm: () => void;
  onToggleSubtask: (taskId: string, subtaskId: string, nextCompleted: boolean) => void;
  onAddSubtask: (taskId: string, title: string) => void;
  onNeedMoreTime: (taskId: string, extraMinutes: number) => void;
}

const STARTER_STEP_IDEAS = [
  'Open what I need',
  'Do the first 10 minutes',
  'Wrap up and save',
];

export const FocusView: React.FC<FocusViewProps> = ({
  block,
  task,
  session,
  secondsLeft,
  focusNowMs,
  isOnline,
  onBack,
  onTogglePause,
  onSelectSubtask,
  onComplete,
  onTriggerTimeUpAlarm,
  onToggleSubtask,
  onAddSubtask,
  onNeedMoreTime,
}) => {
  const [newSubtask, setNewSubtask] = useState('');
  const [showMoreTimePicker, setShowMoreTimePicker] = useState(false);

  const formattedClock = formatCountdownClock(secondsLeft);
  const liveProgress = computeLiveBlockProgress(session, focusNowMs);
  const remainingFraction =
    session.totalSeconds > 0
      ? Math.max(0, Math.min(1, secondsLeft / session.totalSeconds))
      : 0;
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - remainingFraction);

  const completedSubtasks = task.subtasks.filter((s) => s.isCompleted).length;
  const activeSubtask =
    task.subtasks.find((s) => s.id === session.activeSubtaskId && !s.isCompleted) ??
    task.subtasks.find((s) => !s.isCompleted) ??
    null;

  const blockStartMs = session.blockStartMs ?? new Date(block.startAt).getTime();
  const blockEndMs = session.blockEndMs ?? new Date(block.endAt).getTime();

  const handleAddSubtaskSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim() || !isOnline) return;
    onAddSubtask(task.id, newSubtask.trim());
    setNewSubtask('');
  };

  return (
    <div className="space-y-4">
      {/* Top Bar: Leaving this screen NEVER pauses or stops your timer */}
      <div className="flex items-center justify-between gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.94 }}
          onClick={onBack}
          className="min-h-[42px] inline-flex items-center gap-1 text-sm font-extrabold text-[#1A1B2E] hover:text-[#5B4BE7] pr-2 transition"
        >
          <ChevronLeft className="w-5 h-5" />
          <span>Back to Today</span>
        </motion.button>
        <span className="bg-[#ECE9FF] text-[#5B4BE7] text-[11px] font-extrabold px-3 py-1 rounded-full">
          {session.isRunning ? 'Counting down' : 'Paused'}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 lg:items-start">
        {/* Left Column: Signature Purple Countdown Card */}
        <div className="lg:col-span-7 space-y-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] p-5 lg:p-7 text-white text-center shadow-lg shadow-[#5B4BE7]/25"
          >
        <TopographicContourOverlay variant="card" />

        <div className="relative z-10">
          <div className="text-[11px] font-extrabold tracking-wide text-white/85">
            Working on
          </div>
          <h1 className="text-xl font-extrabold mt-1 line-clamp-2 headline-balance">
            {task.title}
          </h1>

          {activeSubtask && (
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/20 px-3 py-1 text-[11px] font-bold text-white/95 max-w-full">
              <Sparkles className="w-3 h-3 text-[#FBC94A] shrink-0" />
              <span className="truncate">Right now: {activeSubtask.title}</span>
            </div>
          )}

          {/* Golden Visual Countdown Ring */}
          <div className="relative w-40 h-40 mx-auto my-4 flex items-center justify-center">
            <svg className="w-40 h-40 -rotate-90" viewBox="0 0 152 152" aria-hidden="true">
              <circle
                cx="76"
                cy="76"
                r={radius}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="9"
                fill="none"
              />
              <circle
                cx="76"
                cy="76"
                r={radius}
                stroke="#FBC94A"
                strokeWidth="9"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={circumference}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-500"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                data-testid="focus-view-clock"
                className="text-3xl font-extrabold tabular-nums leading-none"
              >
                {formattedClock}
              </span>
              <span className="text-xs text-white/90 mt-1.5 tabular-nums">
                {formatDurationHuman(Math.round(session.totalSeconds / 60))} goal
              </span>
            </div>
          </div>

          {/* Live Time Window Progression Bar */}
          <div className="rounded-2xl bg-white/12 border border-white/18 px-3.5 py-2.5 mb-4 text-left space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
              <span className="text-white/80">{formatTimeShort(blockStartMs)}</span>
              <span
                data-testid="focus-live-window-clock"
                className="text-[#FBC94A] font-extrabold"
              >
                {(() => {
                  const elapsedSecs = Math.max(0, session.totalSeconds - secondsLeft);
                  const elapsedMins = Math.floor(elapsedSecs / 60);
                  const pct = Math.round(liveProgress.progressPct);
                  return elapsedMins > 0 ? `${elapsedMins}m elapsed · ${pct}%` : `${pct}% elapsed`;
                })()}
              </span>
              <span className="text-white/80">{formatTimeShort(blockEndMs)}</span>
            </div>
            <div className="relative h-2 rounded-full bg-white/20 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FBC94A] to-[#FFE08A] transition-all duration-500"
                style={{ width: `${Math.max(4, liveProgress.progressPct)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              disabled={!isOnline}
              onClick={() => onComplete(block.id, task.id)}
              className="min-h-[46px] bg-[#FBC94A] hover:bg-[#F5BE32] disabled:opacity-50 text-[#1A1B2E] font-extrabold text-sm rounded-full shadow-sm transition inline-flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" strokeWidth={2.6} />
              <span>I&apos;m done</span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={onTogglePause}
              className="min-h-[46px] border border-white/80 hover:bg-white/15 text-white font-bold text-sm rounded-full transition inline-flex items-center justify-center gap-1.5"
            >
              {session.isRunning ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{session.isRunning ? 'Pause' : 'Keep going'}</span>
            </motion.button>
          </div>
        </div>
          </motion.div>

          {/* Clear, Plain-English Reassurance Card */}
          <div className="bg-white border border-[#E8E6F5] rounded-[20px] p-3.5 flex items-center gap-3">
            <EditorialArtwork
              scene="focus"
              className="w-16 h-14 rounded-xl shrink-0 border border-[#ECE9FF]"
            />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-[#5B4BE7]">Safe to leave this screen</div>
              <p className="text-[11px] text-[#52546E] leading-relaxed mt-0.5">
                Your timer keeps counting even if you switch tabs or apps.
                <span className="hidden lg:inline"> Press Space to pause or resume anytime.</span>
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Small Steps + End Early / Need More Time */}
        <div className="lg:col-span-5 space-y-4">

      {/* Friendly Small Steps Checklist with 1-Tap Starter Ideas */}
      <div className="bg-white border border-[#E8E6F5] rounded-[22px] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#1A1B2E]">
            Small steps{' '}
            {task.subtasks.length > 0 && (
              <span className="text-[#767894] font-bold tabular-nums">
                ({completedSubtasks} of {task.subtasks.length} done)
              </span>
            )}
          </h2>
          <span className="text-[11px] font-semibold text-[#767894]">
            {task.subtasks.length > 0 ? 'Tap box when done' : 'Make it easy to start'}
          </span>
        </div>

        {task.subtasks.length === 0 ? (
          <div className="space-y-2.5">
            <p className="text-xs text-[#52546E]">
              Big tasks feel lighter in tiny pieces. Tap one to add it or type your own:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {STARTER_STEP_IDEAS.map((idea) => (
                <motion.button
                  key={idea}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={!isOnline}
                  onClick={() => onAddSubtask(task.id, idea)}
                  className="min-h-[34px] px-3 py-1.5 rounded-full bg-[#F3F1FF] hover:bg-[#E6E2FF] text-[#4332C8] text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                >
                  <Plus className="w-3 h-3" strokeWidth={2.6} />
                  <span>{idea}</span>
                </motion.button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {task.subtasks.map((sub) => {
                const isCurrentStep = activeSubtask?.id === sub.id;
                return (
                  <motion.li
                    key={sub.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex items-center gap-2 rounded-xl px-2 py-1.5 transition ${
                      isCurrentStep ? 'bg-[#F4F2FF] border border-[#DFDAFF]' : ''
                    }`}
                  >
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.88 }}
                      disabled={!isOnline}
                      aria-label={`${sub.isCompleted ? 'Uncheck' : 'Complete'} step ${sub.title}`}
                      onClick={() => onToggleSubtask(task.id, sub.id, !sub.isCompleted)}
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition ${
                        sub.isCompleted
                          ? 'bg-[#5B4BE7] text-white'
                          : 'border-2 border-[#C7C4F0] bg-white hover:border-[#5B4BE7]'
                      }`}
                    >
                      {sub.isCompleted && <Check className="w-3.5 h-3.5" strokeWidth={2.7} />}
                    </motion.button>
                    <button
                      type="button"
                      onClick={() => onSelectSubtask(sub.isCompleted ? null : sub.id)}
                      className={`flex-1 text-left text-xs py-1 ${
                        sub.isCompleted
                          ? 'line-through text-[#767894]'
                          : isCurrentStep
                            ? 'text-[#4332C8] font-extrabold'
                            : 'text-[#1A1B2E] font-semibold'
                      }`}
                    >
                      {sub.title}
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}

        <form onSubmit={handleAddSubtaskSubmit} className="flex items-center gap-2 pt-2 border-t border-[#F0EFFA]">
          <input
            type="text"
            value={newSubtask}
            onChange={(e) => setNewSubtask(e.target.value)}
            disabled={!isOnline}
            placeholder="Write a tiny step..."
            aria-label="New small step"
            className="flex-1 rounded-xl bg-[#F7F6FF] border border-[#E8E6F5] px-3 py-2 text-xs font-semibold text-[#1A1B2E] placeholder:text-[#767894] outline-none focus:border-[#5B4BE7]"
          />
          <motion.button
            type="submit"
            whileTap={{ scale: 0.92 }}
            disabled={!isOnline || !newSubtask.trim()}
            aria-label="Add small step"
            className="min-w-[38px] min-h-[38px] rounded-xl bg-[#ECE9FF] hover:bg-[#DCD7FF] disabled:opacity-40 text-[#5B4BE7] flex items-center justify-center"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} />
          </motion.button>
        </form>
      </div>

      {/* End Early & Need More Time */}
      <div className="space-y-2.5 pb-4">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={onTriggerTimeUpAlarm}
          className="w-full min-h-[44px] bg-white hover:bg-[#FAF9FF] border border-[#DFDAFF] text-[#4332C8] font-extrabold text-xs px-5 py-3 rounded-full transition flex items-center justify-center gap-2"
        >
          <BellRing className="w-4 h-4 text-[#F5B526]" />
          <span>Finish early &amp; check in</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          disabled={!isOnline}
          onClick={() => setShowMoreTimePicker((v) => !v)}
          className="w-full min-h-[46px] bg-[#ECE9FF] hover:bg-[#DFDAFF] disabled:opacity-50 text-[#5B4BE7] font-extrabold text-xs px-5 py-3 rounded-full transition flex items-center justify-center gap-2"
        >
          <span>Need more time?</span>
          <ArrowRight className="w-4 h-4" strokeWidth={2.2} />
        </motion.button>

        <AnimatePresence>
          {showMoreTimePicker && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="bg-white border border-[#E8E6F5] rounded-2xl p-4 space-y-3"
            >
              <div className="text-xs font-bold text-[#52546E]">
                How many extra minutes do you need? We will gently move the rest of your day.
              </div>
              <div className="grid grid-cols-3 gap-2">
                {[15, 30, 45].map((extra) => (
                  <motion.button
                    key={extra}
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    onClick={() => {
                      setShowMoreTimePicker(false);
                      onNeedMoreTime(task.id, extra);
                    }}
                    className="min-h-[42px] bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] font-extrabold text-xs rounded-full tabular-nums transition"
                  >
                    +{extra} min
                  </motion.button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
        </div>
      </div>
    </div>
  );
};
