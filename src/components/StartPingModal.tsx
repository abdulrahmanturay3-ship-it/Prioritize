import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Bell, BellRing, Check, Clock, Moon, Play, Sunrise, Volume2, VolumeX, X } from 'lucide-react';
import type { AlarmSoundStyle, RoutineCategory, TimelineItemType } from '../domain/types';
import { ROUTINE_CATEGORY_META } from '../domain/routineEngine';
import { MISSED_CHECKIN_REASONS } from '../domain/timelineExecution';
import { formatDurationHuman, formatTimeShort } from '../domain/scheduler';
import {
  playHeadsUpChime,
  sendLocalBrowserNotification,
  startRepeatingAlarm,
  stopRepeatingAlarm,
} from '../lib/alarmAudio';
import { usePhonePortalContainer } from './MobilePhoneFrame';

export interface StartPingContext {
  slotKey: string;
  mode?: 'START' | 'END';
  itemType?: TimelineItemType;
  title: string;
  category: RoutineCategory;
  startMs: number;
  endMs: number;
  durationMinutes: number;
  blockId?: string;
  taskId?: string;
  routineId?: string;
  nextTitle?: string | null;
  nextStartMs?: number | null;
}

interface StartPingModalProps {
  ping: StartPingContext | null;
  alarmSound: AlarmSoundStyle;
  alarmVibrate: boolean;
  onAcknowledgeStart?: (ping: StartPingContext) => void;
  onStartNow: (ping: StartPingContext) => void;
  onMarkDone?: (ping: StartPingContext) => void;
  onMarkMissed?: (ping: StartPingContext, reason?: string, customNote?: string) => void;
  onSnooze: (ping: StartPingContext, minutes: number) => void;
  onSkip: (ping: StartPingContext) => void;
}

export const StartPingModal: React.FC<StartPingModalProps> = ({
  ping,
  alarmSound,
  alarmVibrate,
  onAcknowledgeStart,
  onStartNow,
  onMarkDone,
  onMarkMissed,
  onSnooze,
  onSkip,
}) => {
  const portalContainer = usePhonePortalContainer();
  const [muted, setMuted] = useState(false);
  const [isGentleInAppPing, setIsGentleInAppPing] = useState(false);
  const [endStep, setEndStep] = useState<'ASK' | 'WHY'>('ASK');
  const [missedReason, setMissedReason] = useState<string>(MISSED_CHECKIN_REASONS[0].label);
  const [missedNote, setMissedNote] = useState('');
  const backdropPointerDownRef = useRef(false);

  const pingRef = useRef(ping);
  pingRef.current = ping;
  const pingKey = ping ? `${ping.slotKey}:${ping.mode ?? 'START'}:${ping.startMs}` : null;

  const isAnchorPing = ping?.itemType === 'anchor';
  const isEndBanking = !isAnchorPing && ping?.mode === 'END';

  useEffect(() => {
    setEndStep('ASK');
    setMissedReason(MISSED_CHECKIN_REASONS[0].label);
    setMissedNote('');

    const activePing = pingRef.current;
    if (!pingKey || !activePing) {
      stopRepeatingAlarm();
      setIsGentleInAppPing(false);
      return;
    }

    const isInsideApp =
      typeof document !== 'undefined' && document.visibilityState === 'visible';

    if (activePing.itemType === 'anchor') {
      // Day Anchors (Wake Up & Wind Down & Sleep) ONLY trigger a gentle, dismissible Reminder Ping
      stopRepeatingAlarm();
      setIsGentleInAppPing(true);
      setMuted(true);
      playHeadsUpChime(alarmVibrate);
      if (!isInsideApp) {
        sendLocalBrowserNotification(
          `${formatTimeShort(activePing.startMs)} · ${activePing.title}`,
          'Daily time reminder.'
        );
      }
      return () => {
        stopRepeatingAlarm();
      };
    }

    if (activePing.mode === 'END') {
      if (isInsideApp) {
        stopRepeatingAlarm();
        setIsGentleInAppPing(true);
        setMuted(true);
        playHeadsUpChime(alarmVibrate);
      } else {
        setIsGentleInAppPing(false);
        setMuted(false);
        startRepeatingAlarm('TIME_UP', alarmSound, alarmVibrate);
        sendLocalBrowserNotification(
          `Time's up: ${activePing.title}`,
          `Did you finish "${activePing.title}"? Tap to let us know.`
        );
      }
    } else {
      // Automatic start-time alarm right when scheduled time arrives
      setIsGentleInAppPing(false);
      setMuted(false);
      startRepeatingAlarm('START_PING', alarmSound, alarmVibrate);
      if (!isInsideApp) {
        sendLocalBrowserNotification(
          `Starting now: ${activePing.title}`,
          `${formatTimeShort(activePing.startMs)} - ${formatTimeShort(activePing.endMs)} · Time to start this task.`
        );
      }
    }

    return () => {
      stopRepeatingAlarm();
    };
  }, [pingKey, alarmSound, alarmVibrate]);

  const meta = ping ? ROUTINE_CATEGORY_META[ping.category] ?? ROUTINE_CATEGORY_META.DEEP_WORK : null;
  const isWakeStyle = Boolean(ping && /\bwake|alarm|morning\b/i.test(ping.title));
  const isSleepStyle = Boolean(ping && /\bsleep|bedtime|wind\s*down\b/i.test(ping.title));

  const handleBackdropDismiss = () => {
    if (!ping) return;
    stopRepeatingAlarm();
    if (isEndBanking) {
      onSnooze(ping, 10);
    } else if (onAcknowledgeStart) {
      onAcknowledgeStart(ping);
    } else {
      onSkip(ping);
    }
  };

  const modalNode = (
    <AnimatePresence>
      {ping && meta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onPointerDown={(e) => {
            backdropPointerDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (backdropPointerDownRef.current && e.target === e.currentTarget) {
              handleBackdropDismiss();
            }
            backdropPointerDownRef.current = false;
          }}
          className={`${
            portalContainer ? 'absolute' : 'fixed'
          } inset-0 z-[65] pointer-events-auto flex items-end sm:items-center justify-center bg-[#141528]/78 backdrop-blur-sm p-3`}
          role="dialog"
          aria-modal="true"
          aria-label={isEndBanking ? 'Scheduled time finished check-in' : 'Scheduled start alarm'}
        >
          <motion.div
            initial={{ y: 48, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 30, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="w-full max-w-md rounded-[28px] bg-white border border-[#E4DFF8] shadow-2xl overflow-hidden"
          >
            {/* Top Banner */}
            <div className="relative bg-linear-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] px-5 pt-5 pb-6 text-white text-center">
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold bg-white/18 text-white">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: isAnchorPing ? '#FBC94A' : meta.color }}
                  />
                  <span>{isAnchorPing ? 'Daily Time' : meta.label}</span>
                </span>

                {isGentleInAppPing ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/18 px-2.5 py-1 text-[10px] font-extrabold text-white">
                    <Bell className="w-3 h-3" />
                    <span>{isAnchorPing ? 'Reminder' : 'Soft chime'}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (muted) {
                        setMuted(false);
                        startRepeatingAlarm(
                          isEndBanking ? 'TIME_UP' : 'START_PING',
                          alarmSound,
                          alarmVibrate
                        );
                      } else {
                        setMuted(true);
                        stopRepeatingAlarm();
                      }
                    }}
                    aria-label={muted ? 'Unmute alarm' : 'Mute alarm'}
                    className="inline-flex items-center gap-1 rounded-full bg-white/18 hover:bg-white/28 px-2.5 py-1 text-[10px] font-extrabold text-white transition cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                    <span>{muted ? 'Muted' : 'Ringing'}</span>
                  </button>
                )}
              </div>

              <div className="flex justify-center mb-3">
                <motion.div
                  animate={
                    muted || isGentleInAppPing ? { rotate: 0 } : { rotate: [-12, 12, -10, 10, 0] }
                  }
                  transition={{
                    type: 'tween',
                    ease: 'easeInOut',
                    repeat: muted || isGentleInAppPing ? 0 : Infinity,
                    repeatDelay: 1.1,
                    duration: 0.6,
                  }}
                  className="w-16 h-16 rounded-full bg-[#FBC94A] text-[#1A1B2E] flex items-center justify-center shadow-lg ring-4 ring-white/25"
                >
                  {isAnchorPing ? (
                    isSleepStyle ? (
                      <Moon className="w-7 h-7" strokeWidth={2.4} />
                    ) : (
                      <Sunrise className="w-7 h-7" strokeWidth={2.4} />
                    )
                  ) : isGentleInAppPing ? (
                    <Bell className="w-7 h-7" strokeWidth={2.4} />
                  ) : (
                    <BellRing className="w-8 h-8" strokeWidth={2.4} />
                  )}
                </motion.div>
              </div>

              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FBC94A]">
                {isAnchorPing
                  ? isSleepStyle
                    ? 'Wind-Down Reminder'
                    : 'Wake-Up Reminder'
                  : isEndBanking
                    ? "Time's Up · Did You Finish?"
                    : isWakeStyle
                      ? 'Morning Reminder'
                      : 'Time to Start'}
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight mt-1 leading-tight">
                {ping.title}
              </h2>
              <p className="text-xs font-semibold text-white/85 mt-1.5 tabular-nums">
                {isAnchorPing
                  ? `${formatTimeShort(ping.startMs)} · ${isSleepStyle ? 'End of day' : 'Start of day'}`
                  : `${formatTimeShort(ping.startMs)} - ${formatTimeShort(ping.endMs)} · ${formatDurationHuman(ping.durationMinutes)}`}
              </p>
            </div>

            {/* Action Area */}
            <div className="p-5 space-y-3">
              {ping.nextTitle && ping.nextStartMs && (
                <div className="rounded-2xl bg-[#F7F6FF] border border-[#E6E2F8] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#52546E] truncate">
                    Up next: <strong className="text-[#1A1B2E]">{ping.nextTitle}</strong>
                  </span>
                  <span className="font-extrabold text-[#5B4BE7] tabular-nums shrink-0">
                    {formatTimeShort(ping.nextStartMs)}
                  </span>
                </div>
              )}

              {isAnchorPing ? (
                <>
                  <p className="text-xs text-[#5E607A] text-center font-medium leading-relaxed">
                    {isSleepStyle
                      ? 'Time to wrap up your day calmly. No timers or reminders needed.'
                      : 'Good morning — your day is ready whenever you are.'}
                  </p>

                  <button
                    type="button"
                    data-testid="anchor-ping-dismiss"
                    onClick={() => {
                      stopRepeatingAlarm();
                      if (onAcknowledgeStart) {
                        onAcknowledgeStart(ping);
                      } else {
                        onSkip(ping);
                      }
                    }}
                    className="w-full min-h-[52px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] border-b-[3px] border-[#D49D1F] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                  >
                    <Check className="w-4 h-4" strokeWidth={2.8} />
                    <span>Got it · Dismiss</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopRepeatingAlarm();
                      onSnooze(ping, 10);
                    }}
                    className="w-full min-h-[42px] rounded-2xl bg-[#F5F4FB] hover:bg-[#EAE8F6] text-[#52546E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>Remind in 10m</span>
                  </button>
                </>
              ) : isEndBanking ? (
                endStep === 'ASK' ? (
                  <>
                    <p className="text-sm font-extrabold text-[#1A1B2E] text-center leading-snug">
                      Did you do &ldquo;{ping.title}&rdquo;?
                    </p>
                    <p className="text-xs text-[#5E607A] text-center font-medium leading-relaxed -mt-1">
                      Nothing is marked done until you confirm it.
                    </p>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          stopRepeatingAlarm();
                          if (onMarkDone) {
                            onMarkDone(ping);
                          } else {
                            onSkip(ping);
                          }
                        }}
                        className="min-h-[50px] rounded-2xl bg-[#1E7A4F] hover:bg-[#176440] active:scale-[0.98] text-white font-extrabold text-sm border-b-[3px] border-[#114B30] shadow-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Check className="w-4 h-4" strokeWidth={2.9} />
                        <span>Yes, I did it</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          stopRepeatingAlarm();
                          setEndStep('WHY');
                        }}
                        className="min-h-[50px] rounded-2xl bg-[#F3F2FA] hover:bg-[#E7E4F8] active:scale-[0.98] text-[#3B3D56] font-extrabold text-sm border border-[#E2DFF5] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <X className="w-4 h-4" strokeWidth={2.6} />
                        <span>No, I missed it</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        stopRepeatingAlarm();
                        onSnooze(ping, 10);
                      }}
                      className="w-full min-h-[42px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Need +10m</span>
                    </button>
                  </>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-[#1A1B2E]">
                        What happened?
                      </p>
                      <button
                        type="button"
                        onClick={() => setEndStep('ASK')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#6E6F8C] hover:text-[#1A1B2E] cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Back</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {MISSED_CHECKIN_REASONS.map((r) => {
                        const active = missedReason === r.label;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setMissedReason(r.label)}
                            className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                              active
                                ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                                : 'bg-[#F7F6FF] border-[#E6E2F8] text-[#4C4E69]'
                            }`}
                          >
                            {r.label}
                          </button>
                        );
                      })}
                    </div>

                    <div>
                      <label htmlFor="end-ping-missed-note" className="sr-only">
                        Optional note about what happened
                      </label>
                      <input
                        id="end-ping-missed-note"
                        type="text"
                        value={missedNote}
                        onChange={(e) => setMissedNote(e.target.value)}
                        placeholder="Quick note (optional)..."
                        className="w-full min-h-[40px] rounded-xl bg-[#F7F6FF] border border-[#E4DFF8] focus:border-[#5B4BE7] px-3 text-xs font-semibold text-[#1A1B2E] outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        stopRepeatingAlarm();
                        if (onMarkMissed) {
                          onMarkMissed(ping, missedReason, missedNote.trim());
                        } else {
                          onSkip(ping);
                        }
                      }}
                      className="w-full min-h-[48px] rounded-2xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-sm font-extrabold transition cursor-pointer"
                    >
                      Save &amp; Continue
                    </button>
                  </div>
                )
              ) : (
                <>
                  <p className="text-xs text-[#5E607A] text-center font-medium leading-relaxed">
                    {isWakeStyle
                      ? 'Your morning plan has started. Tap below to turn off this reminder.'
                      : 'It is time to start this task.'}
                  </p>

                  {/* Primary: Acknowledge alarm and let timeline keep auto-running */}
                  <button
                    type="button"
                    onClick={() => {
                      stopRepeatingAlarm();
                      if (onAcknowledgeStart) {
                        onAcknowledgeStart(ping);
                      } else {
                        onSkip(ping);
                      }
                    }}
                    className="w-full min-h-[52px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] border-b-[3px] border-[#D49D1F] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
                  >
                    <Check className="w-4 h-4" strokeWidth={2.8} />
                    <span>{isWakeStyle ? 'I am awake · Keep going' : 'Got it · Keep going'}</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        stopRepeatingAlarm();
                        onStartNow(ping);
                      }}
                      className="min-h-[44px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Open Focus Timer</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        stopRepeatingAlarm();
                        onSnooze(ping, 10);
                      }}
                      className="min-h-[44px] rounded-2xl bg-[#F5F4FB] hover:bg-[#EAE8F6] text-[#52546E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Snooze +10m</span>
                    </button>
                  </div>
                </>
              )}
            </div>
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
