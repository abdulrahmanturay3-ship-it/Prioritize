import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  CalendarClock,
  Check,
  Clock,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AlarmSoundStyle } from '../domain/types';
import type { EnergyFeeling, SessionOutcome } from '../domain/memoryEngine';
import type { StartTimingChoice, TaskDifficultyTag } from '../domain/executionLearning';
import { MISSED_CHECKIN_REASONS } from '../domain/timelineExecution';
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
  const [phase, setPhase] = useState<'RINGING' | 'ASK' | 'WHY'>('RINGING');
  const [muted, setMuted] = useState(false);
  const [selectedReason, setSelectedReason] = useState<string>(MISSED_CHECKIN_REASONS[0].label);
  const [reflectionNote, setReflectionNote] = useState('');
  const backdropPointerDownRef = useRef(false);

  const nextSlotRef = useRef(nextSlot);
  nextSlotRef.current = nextSlot;
  const alarmTitleRef = useRef(alarm?.taskTitle ?? '');
  alarmTitleRef.current = alarm?.taskTitle ?? '';

  const alarmKey = alarm
    ? `${alarm.blockId}:${alarm.taskId}:${alarm.addedExtraMinutes}`
    : null;

  useEffect(() => {
    if (!alarmKey) {
      stopRepeatingAlarm();
      return;
    }
    setPhase('RINGING');
    setMuted(false);
    setSelectedReason(MISSED_CHECKIN_REASONS[0].label);
    setReflectionNote('');
    startRepeatingAlarm('TIME_UP', alarmSound, alarmVibrate);
    const preview = nextSlotRef.current;
    sendLocalBrowserNotification(
      `Time is up: ${alarmTitleRef.current}`,
      preview
        ? `Up next: ${preview.title} at ${formatTimeShort(preview.startMs)}`
        : 'Tap to check in and keep your day moving.'
    );
    return () => {
      stopRepeatingAlarm();
    };
  }, [alarmKey, alarmSound, alarmVibrate]);

  const submitAnswer = (outcome: SessionOutcome, reasonLabel?: string) => {
    if (!alarm) return;
    stopRepeatingAlarm();
    const note = [reasonLabel, reflectionNote.trim()].filter(Boolean).join(' — ');
    const difficulty: TaskDifficultyTag =
      outcome === 'COMPLETED'
        ? 'SMOOTH'
        : reasonLabel === 'Low energy'
          ? 'LOW_ENERGY'
          : reasonLabel === 'Ran out of time'
            ? 'TOO_LONG'
            : 'WAITING';
    const energyAfter: EnergyFeeling =
      outcome === 'COMPLETED'
        ? 'ENERGIZED'
        : reasonLabel === 'Low energy'
          ? 'DRAINED'
          : 'STEADY';

    onSubmitReflection({
      outcome,
      actualMinutes: Math.max(5, alarm.elapsedMinutes || alarm.plannedMinutes),
      addedExtraMinutes: alarm.addedExtraMinutes || 0,
      energyAfter,
      startTiming: 'ON_TIME',
      difficulty,
      reflectionNote: note,
    });
  };

  const modalNode = (
    <AnimatePresence>
      {alarm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(e) => {
            backdropPointerDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (backdropPointerDownRef.current && e.target === e.currentTarget) {
              stopRepeatingAlarm();
              onDismiss();
            }
            backdropPointerDownRef.current = false;
          }}
          className={`${
            portalContainer ? 'absolute' : 'fixed'
          } inset-0 z-[60] pointer-events-auto flex items-end sm:items-center justify-center bg-[#141528]/72 backdrop-blur-sm p-3`}
          role="dialog"
          aria-modal="true"
          aria-label={phase === 'RINGING' ? 'Time is up alarm' : 'Quick task check-in'}
        >
          <motion.div
            initial={{ y: 40, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 30, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className="w-full max-w-md max-h-[92%] overflow-y-auto rounded-[28px] bg-white border border-[#E4DFF8] shadow-2xl overflow-hidden"
          >
            {phase === 'RINGING' ? (
              <div className="flex flex-col">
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
                    className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 hover:bg-white backdrop-blur-md px-3 py-1 text-[11px] font-extrabold text-[#4332C8] shadow-xs transition cursor-pointer"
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
                      transition={{
                        type: 'tween',
                        ease: 'easeInOut',
                        repeat: muted ? 0 : Infinity,
                        repeatDelay: 1.4,
                        duration: 0.65,
                      }}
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
                        className="w-full min-h-[50px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] font-extrabold text-sm shadow-sm border-b-[3px] border-[#D9A11E] transition flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <span>Done &amp; Continue Next</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        stopRepeatingAlarm();
                        setPhase('ASK');
                      }}
                      className={
                        nextSlot && onCompleteAndStartNext
                          ? 'w-full min-h-[44px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4B3CD6] active:scale-[0.98] text-white font-extrabold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer'
                          : 'w-full min-h-[50px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] font-extrabold text-sm shadow-sm border-b-[3px] border-[#D9A11E] transition flex items-center justify-center gap-2 cursor-pointer'
                      }
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Check in</span>
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          stopRepeatingAlarm();
                          onSnooze(5);
                        }}
                        className="min-h-[42px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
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
                        className="min-h-[42px] rounded-2xl bg-[#F7F6FF] hover:bg-[#ECEAF8] text-[#52546E] text-xs font-bold transition cursor-pointer"
                      >
                        Later
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ) : phase === 'ASK' ? (
              <div className="p-5 space-y-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#5B4BE7]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Quick Check-In</span>
                  </div>
                  <h2 className="text-xl font-extrabold text-[#1A1B2E] leading-snug">
                    Did you finish &ldquo;{alarm.taskTitle}&rdquo;?
                  </h2>
                  <p className="text-xs text-[#52546E]">
                    Your answer updates today&apos;s timeline right away.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => submitAnswer('COMPLETED')}
                    className="min-h-[52px] rounded-2xl bg-[#1E7A4F] hover:bg-[#176440] text-white text-sm font-extrabold border-b-[3px] border-[#114B30] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Check className="w-4 h-4" strokeWidth={3} />
                    <span>Yes, I did it</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPhase('WHY')}
                    className="min-h-[52px] rounded-2xl bg-[#F3F2FA] hover:bg-[#E7E4F8] text-[#3B3D56] border border-[#E2DFF5] text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <X className="w-4 h-4" strokeWidth={2.6} />
                    <span>No, not yet</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitAnswer('DEFERRED', selectedReason);
                }}
                className="p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="text-[11px] font-extrabold text-[#5B4BE7]">Quick Check-In</div>
                    <h2 className="text-lg font-extrabold text-[#1A1B2E] leading-snug">
                      No worries — what happened?
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPhase('ASK')}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#6E6F8C] hover:text-[#1A1B2E] cursor-pointer shrink-0 pt-1"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Back</span>
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reason">
                  {MISSED_CHECKIN_REASONS.map((r) => {
                    const active = selectedReason === r.label;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedReason(r.label)}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                          active
                            ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                            : 'bg-[#F7F6FF] border-[#E6E3F6] text-[#52546E]'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>

                <div>
                  <label
                    htmlFor="memory-reflection-note"
                    className="sr-only"
                  >
                    Optional note about what happened
                  </label>
                  <input
                    id="memory-reflection-note"
                    type="text"
                    value={reflectionNote}
                    onChange={(e) => setReflectionNote(e.target.value)}
                    placeholder="Optional note (e.g. Got pulled into another call)..."
                    className="w-full min-h-[42px] rounded-xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-3 text-xs font-semibold text-[#1A1B2E] outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => submitAnswer('PARTIAL', selectedReason)}
                    className="min-h-[46px] rounded-2xl bg-[#FFF5DC] hover:bg-[#FDEBA8] text-[#9A5B0F] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <CalendarClock className="w-3.5 h-3.5" />
                    <span>Move to later</span>
                  </button>
                  <button
                    type="submit"
                    className="min-h-[46px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold transition cursor-pointer"
                  >
                    Save &amp; Set Aside
                  </button>
                </div>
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
