import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  BellRing,
  Check,
  Clock,
  Flame,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AlarmSoundStyle } from '../domain/types';
import type { EnergyFeeling, SessionOutcome } from '../domain/memoryEngine';
import type { StartTimingChoice, TaskDifficultyTag } from '../domain/executionLearning';
import { formatDurationHuman, formatTimeShort } from '../domain/scheduler';
import {
  sendLocalBrowserNotification,
  startRepeatingAlarm,
  stopRepeatingAlarm,
} from '../lib/alarmAudio';
import { EditorialArtwork } from './artwork/BrandIllustrations';
import { usePhonePortalContainer } from './MobilePhoneFrame';

export interface TimeUpAlarmContext {
  blockId: string;
  taskId: string;
  taskTitle: string;
  projectName: string;
  plannedMinutes: number;
  elapsedMinutes: number;
  addedExtraMinutes: number;
  blockStartMs?: number;
  blockEndMs?: number;
}

export interface TimeUpNextSlotPreview {
  title: string;
  startMs: number;
  blockId?: string;
  routineId?: string;
}

export interface TimeUpReflectionPayload {
  outcome: SessionOutcome;
  actualMinutes: number;
  addedExtraMinutes: number;
  energyAfter: EnergyFeeling;
  startTiming: StartTimingChoice;
  difficulty: TaskDifficultyTag;
  reflectionNote: string;
}

interface TimeUpAlarmModalProps {
  alarm: TimeUpAlarmContext | null;
  alarmSound?: AlarmSoundStyle;
  alarmVibrate?: boolean;
  nextSlot?: TimeUpNextSlotPreview | null;
  onCompleteAndStartNext?: () => void;
  onSnooze: (extraMinutes: number) => void;
  onSubmitReflection: (payload: TimeUpReflectionPayload) => void;
  onDismiss: () => void;
}

export const TimeUpAlarmModal: React.FC<TimeUpAlarmModalProps> = ({
  alarm,
  alarmSound = 'BELL',
  alarmVibrate = true,
  nextSlot = null,
  onCompleteAndStartNext,
  onSnooze,
  onSubmitReflection,
  onDismiss,
}) => {
  const portalContainer = usePhonePortalContainer();
  const [phase, setPhase] = useState<'RINGING' | 'REFLECT'>('RINGING');
  const [muted, setMuted] = useState(false);
  const [outcome, setOutcome] = useState<SessionOutcome>('COMPLETED');
  const [actualMinutes, setActualMinutes] = useState(60);
  const [addedExtraMinutes, setAddedExtraMinutes] = useState(0);
  const [energyAfter, setEnergyAfter] = useState<EnergyFeeling>('STEADY');
  const [startTiming, setStartTiming] = useState<StartTimingChoice>('ON_TIME');
  const [difficulty, setDifficulty] = useState<TaskDifficultyTag>('SMOOTH');
  const [reflectionNote, setReflectionNote] = useState('');

  useEffect(() => {
    if (!alarm) {
      stopRepeatingAlarm();
      return;
    }
    setPhase('RINGING');
    setMuted(false);
    setOutcome('COMPLETED');
    setActualMinutes(Math.max(5, alarm.elapsedMinutes || alarm.plannedMinutes));
    setAddedExtraMinutes(alarm.addedExtraMinutes || 0);
    setEnergyAfter('STEADY');
    setStartTiming('ON_TIME');
    setDifficulty('SMOOTH');
    setReflectionNote('');
    startRepeatingAlarm('TIME_UP', alarmSound, alarmVibrate);
    sendLocalBrowserNotification(
      `Time is up: ${alarm.taskTitle}`,
      nextSlot
        ? `Up next: ${nextSlot.title} at ${formatTimeShort(nextSlot.startMs)}`
        : 'Tap to check in and keep your day moving.'
    );
    return () => {
      stopRepeatingAlarm();
    };
  }, [alarm, alarmSound, alarmVibrate, nextSlot]);

  const modalNode = (
    <AnimatePresence>
      {alarm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={`${
            portalContainer ? 'absolute' : 'fixed'
          } inset-0 z-[60] pointer-events-auto flex items-end sm:items-center justify-center bg-[#141528]/72 backdrop-blur-sm p-3`}
          role="dialog"
          aria-modal="true"
          aria-label={phase === 'RINGING' ? 'Time is up alarm' : 'Session learning check-in'}
        >
          <motion.div
            initial={{ y: 40, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 30, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="w-full max-h-[92%] overflow-y-auto rounded-[28px] bg-white border border-[#E4DFF8] shadow-2xl overflow-hidden"
          >
            {phase === 'RINGING' ? (
              <div className="flex flex-col">
                {/* Full-bleed Top Alarm Visual */}
                <div className="relative h-40 w-full overflow-hidden">
                  <EditorialArtwork
                    scene="complete"
                    className="w-full h-full rounded-none border-0"
                    imgClassName="w-full h-full object-cover object-center"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-b from-[#3A29B8]/35 via-[#4332C8]/25 to-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (muted) {
                        setMuted(false);
                        startRepeatingAlarm('TIME_UP', alarmSound, alarmVibrate);
                      } else {
                        setMuted(true);
                        stopRepeatingAlarm();
                      }
                    }}
                    aria-label={muted ? 'Unmute alarm' : 'Mute alarm'}
                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 hover:bg-white backdrop-blur-md px-3 py-1 text-[11px] font-extrabold text-[#4332C8] shadow-xs transition"
                  >
                    {muted ? (
                      <VolumeX className="w-3.5 h-3.5 text-[#767894]" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-[#5B4BE7]" />
                    )}
                    <span>{muted ? 'Muted' : 'Ringing'}</span>
                  </button>
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2">
                    <motion.div
                      animate={muted ? { rotate: 0 } : { rotate: [-10, 10, -8, 8, 0] }}
                      transition={{ repeat: muted ? 0 : Infinity, repeatDelay: 1.4, duration: 0.65 }}
                      className="w-14 h-14 rounded-full bg-gradient-to-br from-[#FBC94A] to-[#F3AE24] text-[#1A1B2E] flex items-center justify-center shadow-lg ring-4 ring-white"
                    >
                      <BellRing className="w-7 h-7" strokeWidth={2.4} />
                    </motion.div>
                  </div>
                </div>

                <div className="px-5 pt-2 pb-5 text-center space-y-4">
                  <div className="space-y-1">
                    <div className="text-[11px] font-extrabold tracking-wide text-[#5B4BE7]">
                      Timer Finished
                    </div>
                    <h2 className="text-2xl font-extrabold text-[#1A1B2E] tracking-tight">
                      Time is up!
                    </h2>
                    <p className="text-sm font-bold text-[#4332C8] line-clamp-2">
                      {alarm.taskTitle}
                    </p>
                    <p className="text-xs text-[#52546E] tabular-nums">
                      {alarm.blockStartMs && alarm.blockEndMs
                        ? `${formatTimeShort(alarm.blockStartMs)} - ${formatTimeShort(alarm.blockEndMs)} · `
                        : ''}
                      Goal: {formatDurationHuman(alarm.plannedMinutes)}
                    </p>
                  </div>

                  {nextSlot && (
                    <div className="rounded-2xl bg-[#F4F1FF] border border-[#DFDAFF] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left">
                      <div className="min-w-0">
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#5B4BE7]">
                          Up next on your timetable
                        </div>
                        <div className="text-xs font-extrabold text-[#1A1B2E] truncate mt-0.5">
                          {nextSlot.title}
                        </div>
                      </div>
                      <span className="text-[11px] font-extrabold text-[#4332C8] tabular-nums shrink-0">
                        {formatTimeShort(nextSlot.startMs)}
                      </span>
                    </div>
                  )}

                  <div className="space-y-2.5 pt-1">
                    {nextSlot && onCompleteAndStartNext && (
                      <button
                        type="button"
                        onClick={() => {
                          stopRepeatingAlarm();
                          onCompleteAndStartNext();
                        }}
                        className="w-full min-h-[50px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] font-extrabold text-sm shadow-sm border-b-[3px] border-[#D9A11E] transition flex items-center justify-center gap-2"
                      >
                        <span>Done &amp; Start Next</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        stopRepeatingAlarm();
                        setPhase('REFLECT');
                      }}
                      className={
                        nextSlot && onCompleteAndStartNext
                          ? 'w-full min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] active:scale-[0.98] text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5'
                          : 'w-full min-h-[50px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] font-extrabold text-sm shadow-sm border-b-[3px] border-[#D9A11E] transition flex items-center justify-center gap-2'
                      }
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Tap to check in</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          stopRepeatingAlarm();
                          onSnooze(5);
                        }}
                        className="min-h-[42px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold transition inline-flex items-center justify-center gap-1.5"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>5 more min</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          stopRepeatingAlarm();
                          onDismiss();
                        }}
                        className="min-h-[42px] rounded-2xl bg-[#F7F6FF] hover:bg-[#ECEAF8] text-[#52546E] text-xs font-bold transition"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  stopRepeatingAlarm();
                  onSubmitReflection({
                    outcome,
                    actualMinutes,
                    addedExtraMinutes,
                    energyAfter,
                    startTiming,
                    difficulty,
                    reflectionNote,
                  });
                }}
                className="p-5 space-y-4"
              >
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#5B4BE7]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick Check-In</span>
                  </div>
                  <h2 className="text-lg font-extrabold text-[#1A1B2E] leading-snug">
                    How did &ldquo;{alarm.taskTitle}&rdquo; go?
                  </h2>
                  <p className="text-xs text-[#52546E]">
                    This helps Prioritize learn your pace and plan easier days for you.
                  </p>
                </div>

                {/* Q1: Did you finish it? */}
                <div className="space-y-2">
                  <span className="block text-xs font-extrabold text-[#1A1B2E]">
                    1. Did you finish it?
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'COMPLETED', label: 'Yes, done', icon: Check },
                        { id: 'PARTIAL', label: 'Something came up', icon: Clock },
                        { id: 'DEFERRED', label: 'Move to later', icon: RefreshCw },
                      ] as const
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = outcome === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setOutcome(opt.id)}
                          className={`min-h-[44px] rounded-xl px-2 py-2 text-[11px] font-extrabold transition flex flex-col items-center justify-center gap-1 border-2 ${
                            active
                              ? 'bg-[#ECE9FF] border-[#5B4BE7] text-[#4332C8]'
                              : 'bg-[#F7F6FF] border-transparent text-[#52546E]'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" strokeWidth={2.4} />
                          <span className="text-center leading-tight">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {outcome !== 'COMPLETED' && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {['Coffee or break', 'Took a bit longer', 'Got interrupted'].map((reason) => (
                        <button
                          key={reason}
                          type="button"
                          onClick={() => setReflectionNote(reason)}
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition ${
                            reflectionNote === reason
                              ? 'bg-[#5B4BE7] text-white'
                              : 'bg-[#FFF5DC] text-[#9E5B08] hover:bg-[#FCE8B8]'
                          }`}
                        >
                          {reason}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Q2: How long did it actually take? */}
                <div className="rounded-2xl bg-[#F7F6FF] border border-[#E6E3F6] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#1A1B2E]">
                      2. How long did it take?
                    </span>
                    <span className="text-xs font-extrabold text-[#5B4BE7] tabular-nums">
                      {formatDurationHuman(actualMinutes)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      aria-label="Subtract 10 minutes"
                      onClick={() => setActualMinutes((m) => Math.max(5, m - 10))}
                      className="w-10 h-9 rounded-xl bg-white border border-[#DED9FA] text-[#1A1B2E] flex items-center justify-center hover:border-[#5B4BE7]"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-1.5 flex-wrap justify-center">
                      {[30, 60, 90, 120].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setActualMinutes(preset)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums transition ${
                            actualMinutes === preset
                              ? 'bg-[#5B4BE7] text-white'
                              : 'bg-white border border-[#E4DFF8] text-[#52546E]'
                          }`}
                        >
                          {formatDurationHuman(preset)}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Add 10 minutes"
                      onClick={() => setActualMinutes((m) => Math.min(720, m + 10))}
                      className="w-10 h-9 rounded-xl bg-white border border-[#DED9FA] text-[#1A1B2E] flex items-center justify-center hover:border-[#5B4BE7]"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Q3: How did you start? */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-extrabold text-[#1A1B2E]">
                    3. How did you start?
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'ON_TIME', label: 'On time' },
                        { id: 'LATE', label: 'Started late' },
                        { id: 'EARLY', label: 'Started early' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setStartTiming(opt.id)}
                        className={`min-h-[38px] rounded-xl text-[11px] font-extrabold transition border cursor-pointer ${
                          startTiming === opt.id
                            ? 'bg-[#FFF4D6] border-[#FBC94A] text-[#9E5B08]'
                            : 'bg-[#F7F6FF] border-[#E6E3F6] text-[#52546E]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Q4: What were your difficulties? */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-extrabold text-[#1A1B2E]">
                    4. What were your difficulties?
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'SMOOTH', label: 'Smooth flow', energy: 'ENERGIZED' as const },
                        { id: 'DISTRACTED', label: 'Got distracted', energy: 'STEADY' as const },
                        { id: 'TOO_LONG', label: 'Took longer', energy: 'STEADY' as const },
                        { id: 'LOW_ENERGY', label: 'Low energy', energy: 'DRAINED' as const },
                        { id: 'WAITING', label: 'Interrupted', energy: 'STEADY' as const },
                      ] as const
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setDifficulty(d.id);
                          setEnergyAfter(d.energy);
                          if (d.id === 'TOO_LONG') {
                            setAddedExtraMinutes(15);
                          }
                        }}
                        className={`min-h-[34px] px-3 rounded-xl text-[11px] font-extrabold transition border inline-flex items-center justify-center gap-1 cursor-pointer ${
                          difficulty === d.id
                            ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                            : 'bg-[#F7F6FF] border-[#E6E3F6] text-[#52546E]'
                        }`}
                      >
                        {d.id === 'SMOOTH' && <Flame className="w-3 h-3" />}
                        <span>{d.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Optional Note */}
                <div>
                  <label
                    htmlFor="memory-reflection-note"
                    className="block text-xs font-extrabold text-[#1A1B2E] mb-1"
                  >
                    Quick note (optional)
                  </label>
                  <input
                    id="memory-reflection-note"
                    type="text"
                    value={reflectionNote}
                    onChange={(e) => setReflectionNote(e.target.value)}
                    placeholder="e.g., Needed quiet time to polish numbers"
                    className="w-full rounded-xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-3 py-2.5 text-xs font-semibold text-[#1A1B2E] outline-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] font-extrabold text-sm border-b-[3px] border-[#D9A11E] transition"
                >
                  Save to Memory &amp; Continue
                </button>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (portalContainer) {
    return createPortal(modalNode, portalContainer);
  }
  return modalNode;
};
