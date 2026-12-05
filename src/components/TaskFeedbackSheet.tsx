import React, { useEffect, useState } from 'react';
import { Check, Clock, Sparkles } from 'lucide-react';
import { formatDurationHuman } from '../domain/scheduler';
import type {
  StartTimingChoice,
  TaskDifficultyTag,
  TaskFeedbackEntry,
} from '../domain/executionLearning';
import { BottomSheet } from './primitives/BottomSheet';

export interface TaskFeedbackTarget {
  taskId: string | null;
  taskTitle: string;
  plannedMinutes: number;
}

interface TaskFeedbackSheetProps {
  target: TaskFeedbackTarget | null;
  onClose: () => void;
  onSubmit: (feedback: Omit<TaskFeedbackEntry, 'id' | 'recordedAt'>) => void;
}

const START_CHOICES: Array<{ id: StartTimingChoice; label: string }> = [
  { id: 'ON_TIME', label: 'Started on time' },
  { id: 'LATE', label: 'Started late' },
  { id: 'EARLY', label: 'Started early' },
];

const DIFFICULTY_CHOICES: Array<{ id: TaskDifficultyTag; label: string }> = [
  { id: 'SMOOTH', label: 'Smooth flow' },
  { id: 'DISTRACTED', label: 'Got distracted' },
  { id: 'TOO_LONG', label: 'Took longer' },
  { id: 'LOW_ENERGY', label: 'Low energy' },
  { id: 'WAITING', label: 'Interrupted' },
];

export const TaskFeedbackSheet: React.FC<TaskFeedbackSheetProps> = ({
  target,
  onClose,
  onSubmit,
}) => {
  const [completedStatus, setCompletedStatus] = useState<'COMPLETED' | 'PARTIAL' | 'DEFERRED'>(
    'COMPLETED'
  );
  const [actualMinutes, setActualMinutes] = useState(30);
  const [startTiming, setStartTiming] = useState<StartTimingChoice>('ON_TIME');
  const [difficulty, setDifficulty] = useState<TaskDifficultyTag>('SMOOTH');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!target) return;
    setCompletedStatus('COMPLETED');
    setActualMinutes(Math.max(5, target.plannedMinutes));
    setStartTiming('ON_TIME');
    setDifficulty('SMOOTH');
    setNote('');
  }, [target]);

  if (!target) return null;

  const durationPresets = Array.from(
    new Set([
      Math.max(10, target.plannedMinutes - 15),
      target.plannedMinutes,
      target.plannedMinutes + 15,
      target.plannedMinutes + 30,
    ])
  ).slice(0, 4);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({
      taskId: target.taskId,
      taskTitle: target.taskTitle,
      plannedMinutes: target.plannedMinutes,
      actualMinutes,
      completedStatus,
      startTiming,
      difficulty,
      note: note.trim(),
    });
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(target)}
      onClose={onClose}
      title="Quick Pace Check-In"
      subtitle={`Completed "${target.taskTitle}" · Optional 10-second log to calibrate your estimates.`}
    >
      <form onSubmit={handleSave} className="space-y-4">
        {/* Q1: Did you do this? */}
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold text-[#1A1B2E]">1. Did you finish it?</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'COMPLETED', label: 'Yes, done' },
                { id: 'PARTIAL', label: 'Partly done' },
                { id: 'DEFERRED', label: 'Not yet' },
              ] as const
            ).map((opt) => {
              const active = completedStatus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCompletedStatus(opt.id)}
                  className={`min-h-[40px] rounded-xl text-xs font-extrabold border-2 transition cursor-pointer ${
                    active
                      ? 'bg-[#ECE9FF] border-[#5B4BE7] text-[#4332C8]'
                      : 'bg-[#F7F6FF] border-transparent text-[#52546E]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q2: How long did it take? */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-extrabold text-[#1A1B2E]">2. How long did it take?</span>
            <span className="font-extrabold text-[#5B4BE7] tabular-nums inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {formatDurationHuman(actualMinutes)}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {durationPresets.map((mins) => {
              const active = actualMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setActualMinutes(mins)}
                  className={`min-h-[38px] rounded-xl text-xs font-extrabold tabular-nums border transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                      : 'bg-[#F7F6FF] border-[#E6E2F8] text-[#52546E]'
                  }`}
                >
                  {formatDurationHuman(mins)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q3: Did you start on time? */}
        <div className="space-y-1.5">
          <div className="text-xs font-extrabold text-[#1A1B2E]">3. How did you start?</div>
          <div className="grid grid-cols-3 gap-2">
            {START_CHOICES.map((opt) => {
              const active = startTiming === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStartTiming(opt.id)}
                  className={`min-h-[38px] rounded-xl px-2 text-[11px] font-extrabold border transition cursor-pointer ${
                    active
                      ? 'bg-[#FFF4D6] border-[#FBC94A] text-[#9E5B08]'
                      : 'bg-[#F7F6FF] border-[#E6E2F8] text-[#52546E]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Q4: What were your difficulties? */}
        <div className="space-y-2">
          <div className="text-xs font-extrabold text-[#1A1B2E]">
            4. What were your difficulties?
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DIFFICULTY_CHOICES.map((opt) => {
              const active = difficulty === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDifficulty(opt.id)}
                  className={`min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold border transition cursor-pointer ${
                    active
                      ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                      : 'bg-[#F7F6FF] border-[#E6E2F8] text-[#52546E]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note (e.g., phone calls slowed me down)..."
            aria-label="Difficulty note"
            className="w-full min-h-[42px] rounded-xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] focus:bg-white px-3.5 text-xs font-semibold text-[#1A1B2E] outline-none"
          />
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] rounded-2xl bg-[#F2F1FA] hover:bg-[#E6E3F6] text-[#52546E] text-xs font-extrabold transition cursor-pointer"
          >
            Skip
          </button>
          <button
            type="submit"
            className="col-span-2 min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 shadow-md shadow-[#5B4BE7]/25 transition cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#FBC94A]" />
            <span>Save Feedback</span>
            <Check className="w-4 h-4" />
          </button>
        </div>
      </form>
    </BottomSheet>
  );
};
