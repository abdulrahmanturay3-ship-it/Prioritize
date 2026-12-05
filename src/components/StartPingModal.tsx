import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { BellRing, Check, Clock, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import type { AlarmSoundStyle, RoutineCategory } from '../domain/types';
import { ROUTINE_CATEGORY_META } from '../domain/routineEngine';
import { formatDurationHuman, formatTimeShort } from '../domain/scheduler';
import {
  sendLocalBrowserNotification,
  startRepeatingAlarm,
  stopRepeatingAlarm,
} from '../lib/alarmAudio';
import { usePhonePortalContainer } from './MobilePhoneFrame';

export interface StartPingContext {
  slotKey: string;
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
  onStartNow: (ping: StartPingContext) => void;
  onMarkDone?: (ping: StartPingContext) => void;
  onSnooze: (ping: StartPingContext, minutes: number) => void;
  onSkip: (ping: StartPingContext) => void;
}

export const StartPingModal: React.FC<StartPingModalProps> = ({
  ping,
  alarmSound,
  alarmVibrate,
  onStartNow,
  onMarkDone,
  onSnooze,
  onSkip,
}) => {
  const portalContainer = usePhonePortalContainer();
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    if (!ping) {
      stopRepeatingAlarm();
      return;
    }
    setMuted(false);
    startRepeatingAlarm('START_PING', alarmSound, alarmVibrate);
    sendLocalBrowserNotification(
      `Time to start: ${ping.title}`,
      `${formatTimeShort(ping.startMs)} - ${formatTimeShort(ping.endMs)} (${formatDurationHuman(ping.durationMinutes)})`
    );
    return () => {
      stopRepeatingAlarm();
    };
  }, [ping, alarmSound, alarmVibrate]);

  const meta = ping ? ROUTINE_CATEGORY_META[ping.category] ?? ROUTINE_CATEGORY_META.DEEP_WORK : null;

  const modalNode = (
    <AnimatePresence>
      {ping && meta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className={`${
            portalContainer ? 'absolute' : 'fixed'
          } inset-0 z-[65] pointer-events-auto flex items-end sm:items-center justify-center bg-[#141528]/78 backdrop-blur-sm p-3`}
          role="dialog"
          aria-modal="true"
          aria-label="Scheduled activity start alarm"
        >
          <motion.div
            initial={{ y: 48, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 30, scale: 0.96, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            className="w-full rounded-[28px] bg-white border border-[#E4DFF8] shadow-2xl overflow-hidden"
          >
            {/* Top Purple Alarm Banner */}
            <div className="relative bg-gradient-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] px-5 pt-5 pb-6 text-white text-center">
              <div className="flex items-center justify-between mb-3">
                <span
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold bg-white/18 text-white"
                >
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span>{meta.label}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (muted) {
                      setMuted(false);
                      startRepeatingAlarm('START_PING', alarmSound, alarmVibrate);
                    } else {
                      setMuted(true);
                      stopRepeatingAlarm();
                    }
                  }}
                  aria-label={muted ? 'Unmute alarm' : 'Mute alarm'}
                  className="inline-flex items-center gap-1 rounded-full bg-white/18 hover:bg-white/28 px-2.5 py-1 text-[10px] font-extrabold text-white transition"
                >
                  {muted ? <VolumeX className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                  <span>{muted ? 'Muted' : 'Ringing'}</span>
                </button>
              </div>

              <div className="flex justify-center mb-3">
                <motion.div
                  animate={muted ? { rotate: 0 } : { rotate: [-12, 12, -10, 10, 0] }}
                  transition={{ repeat: muted ? 0 : Infinity, repeatDelay: 1.1, duration: 0.6 }}
                  className="w-16 h-16 rounded-full bg-[#FBC94A] text-[#1A1B2E] flex items-center justify-center shadow-lg ring-4 ring-white/25"
                >
                  <BellRing className="w-8 h-8" strokeWidth={2.4} />
                </motion.div>
              </div>

              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#FBC94A]">
                Time to Start
              </div>
              <h2 className="text-2xl font-extrabold tracking-tight mt-1 leading-tight">
                {ping.title}
              </h2>
              <p className="text-xs font-semibold text-white/85 mt-1.5 tabular-nums">
                {formatTimeShort(ping.startMs)} - {formatTimeShort(ping.endMs)} ·{' '}
                {formatDurationHuman(ping.durationMinutes)}
              </p>
            </div>

            {/* Action Area */}
            <div className="p-5 space-y-3">
              {ping.nextTitle && ping.nextStartMs && (
                <div className="rounded-2xl bg-[#F7F6FF] border border-[#E6E2F8] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#52546E] truncate">
                    After this: <strong className="text-[#1A1B2E]">{ping.nextTitle}</strong>
                  </span>
                  <span className="font-extrabold text-[#5B4BE7] tabular-nums shrink-0">
                    {formatTimeShort(ping.nextStartMs)}
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  stopRepeatingAlarm();
                  onStartNow(ping);
                }}
                className="w-full min-h-[52px] rounded-2xl bg-[#FBC94A] hover:bg-[#F5BE32] active:scale-[0.98] text-[#1A1B2E] font-extrabold text-sm border-b-[3px] border-[#D49D1F] shadow-sm inline-flex items-center justify-center gap-2 transition"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Now</span>
              </button>

              <div className={`grid gap-2 ${onMarkDone ? 'grid-cols-3' : 'grid-cols-2'}`}>
                {onMarkDone && (
                  <button
                    type="button"
                    onClick={() => {
                      stopRepeatingAlarm();
                      onMarkDone(ping);
                    }}
                    className="min-h-[44px] rounded-2xl bg-[#E7F8EF] hover:bg-[#D5F2E2] text-[#166534] text-xs font-extrabold inline-flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" strokeWidth={2.7} />
                    <span>Did it</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    stopRepeatingAlarm();
                    onSnooze(ping, 10);
                  }}
                  className="min-h-[44px] rounded-2xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Snooze 10m</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopRepeatingAlarm();
                    onSkip(ping);
                  }}
                  className="min-h-[44px] rounded-2xl bg-[#F7F6FF] hover:bg-[#ECEAF8] text-[#52546E] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  <span>Skip</span>
                </button>
              </div>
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
