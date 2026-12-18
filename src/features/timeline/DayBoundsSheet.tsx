import React, { useEffect, useRef, useState } from 'react';
import { Moon, Sunrise } from 'lucide-react';
import { BottomSheet } from '../../components/primitives/BottomSheet';
import { SleepDayNightSlider } from '../../components/SleepDayNightSlider';
import {
  computeSleepAndWakeMetrics,
  formatMinutesTo12h,
  formatMinutesToHHMM,
  parseHHMMToMinutes,
} from '../../domain/blueprint';
import { triggerHaptic } from '../../lib/microInteractions';
import { playSfx } from '../../lib/appSfx';

export interface DayBoundsSheetProps {
  open: boolean;
  onClose: () => void;
  wakeMinutes: number;
  sleepMinutes: number;
  initialFocus?: 'wake' | 'sleep';
  disabled?: boolean;
  onSave: (next: { wakeMinutes: number; sleepMinutes: number }) => Promise<void> | void;
}

export const WAKE_SLEEP_PRESETS: ReadonlyArray<{
  id: string;
  label: string;
  wakeMinutes: number;
  sleepMinutes: number;
}> = [
  { id: 'early', label: 'Early Bird', wakeMinutes: 360, sleepMinutes: 1320 }, // 6 AM – 10 PM
  { id: 'classic', label: 'Classic', wakeMinutes: 420, sleepMinutes: 1380 }, // 7 AM – 11 PM
  { id: 'night-owl', label: 'Night Owl', wakeMinutes: 600, sleepMinutes: 120 }, // 10 AM – 2 AM
  { id: 'late-shift', label: 'Late Shift', wakeMinutes: 840, sleepMinutes: 300 }, // 2 PM – 5 AM
];

export const DayBoundsSheet: React.FC<DayBoundsSheetProps> = ({
  open,
  onClose,
  wakeMinutes,
  sleepMinutes,
  initialFocus,
  disabled = false,
  onSave,
}) => {
  const [draftWake, setDraftWake] = useState(wakeMinutes);
  const [draftSleep, setDraftSleep] = useState(sleepMinutes);
  const [saving, setSaving] = useState(false);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !wasOpenRef.current;
    wasOpenRef.current = open;
    if (justOpened) {
      setDraftWake(wakeMinutes);
      setDraftSleep(sleepMinutes);
    }
  }, [open, wakeMinutes, sleepMinutes]);

  const metrics = computeSleepAndWakeMetrics(draftWake, draftSleep);
  const sleepsPastMidnight = draftSleep <= draftWake;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled || saving) return;
    setSaving(true);
    try {
      triggerHaptic('success');
      playSfx('click');
      await onSave({ wakeMinutes: draftWake, sleepMinutes: draftSleep });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Wake Up & Sleep"
      subtitle="Set your real day boundaries — including late nights past midnight."
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        data-testid="day-bounds-form"
        className="space-y-4"
      >
        {/* 1-Tap Rhythm Presets */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {WAKE_SLEEP_PRESETS.map((preset) => {
            const active =
              draftWake === preset.wakeMinutes && draftSleep === preset.sleepMinutes;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`day-bounds-preset-${preset.id}`}
                onClick={() => {
                  triggerHaptic('select');
                  playSfx('click');
                  setDraftWake(preset.wakeMinutes);
                  setDraftSleep(preset.sleepMinutes);
                }}
                className={`rounded-xl border px-2.5 py-2 text-left transition-colors duration-75 cursor-pointer ${
                  active
                    ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white shadow-xs'
                    : 'bg-[#F8F7FE] dark:bg-[#1C1E38] border-[#E7E3FA] dark:border-[#2C2F54] text-[#1A1B2E] dark:text-[#F0F1FA] hover:border-[#5B4BE7]'
                }`}
              >
                <div className="text-[11px] font-extrabold leading-tight">{preset.label}</div>
                <div
                  className={`text-[10px] font-semibold tabular-nums mt-0.5 ${
                    active ? 'text-white/85' : 'text-[#6A6C89] dark:text-[#9CA0C4]'
                  }`}
                >
                  {formatMinutesTo12h(preset.wakeMinutes)} –{' '}
                  {formatMinutesTo12h(preset.sleepMinutes)}
                </div>
              </button>
            );
          })}
        </div>

        {/* Direct Native Time Inputs (Exact minute precision, full 24h support) */}
        <div className="grid grid-cols-2 gap-3">
          <div
            className={`rounded-2xl border p-3 transition ${
              initialFocus === 'wake'
                ? 'bg-[#FFFBF0] dark:bg-[#231D12] border-[#E8B84A] dark:border-[#7B5D1C]'
                : 'bg-[#FFFBF0] dark:bg-[#1E1A12] border-[#F2E2BA] dark:border-[#3A2E1A]'
            }`}
          >
            <label
              htmlFor="day-bounds-wake-input"
              className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#9E5B08] dark:text-[#F6C85F] mb-1.5"
            >
              <Sunrise className="w-3.5 h-3.5 shrink-0" />
              <span>Wake Up</span>
            </label>
            <input
              id="day-bounds-wake-input"
              data-testid="day-bounds-wake-input"
              type="time"
              value={formatMinutesToHHMM(draftWake)}
              onChange={(e) => {
                if (!e.target.value) return;
                setDraftWake(parseHHMMToMinutes(e.target.value));
              }}
              className="w-full min-h-[40px] rounded-xl bg-white dark:bg-[#141628] border border-[#EED9A4] dark:border-[#4A3B1E] px-2.5 text-sm font-extrabold text-[#1A1B2E] dark:text-[#F5F6FF] tabular-nums outline-none focus:border-[#D97706]"
            />
          </div>

          <div
            className={`rounded-2xl border p-3 transition ${
              initialFocus === 'sleep'
                ? 'bg-[#F5F3FF] dark:bg-[#1B1836] border-[#6C58F4] dark:border-[#6C58F4]'
                : 'bg-[#F5F3FF] dark:bg-[#17162B] border-[#DFDAFA] dark:border-[#2E2A52]'
            }`}
          >
            <label
              htmlFor="day-bounds-sleep-input"
              className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#4332C8] dark:text-[#B5ACFF] mb-1.5"
            >
              <Moon className="w-3.5 h-3.5 shrink-0" />
              <span>Sleep / Bedtime</span>
            </label>
            <input
              id="day-bounds-sleep-input"
              data-testid="day-bounds-sleep-input"
              type="time"
              value={formatMinutesToHHMM(draftSleep)}
              onChange={(e) => {
                if (!e.target.value) return;
                setDraftSleep(parseHHMMToMinutes(e.target.value));
              }}
              className="w-full min-h-[40px] rounded-xl bg-white dark:bg-[#141628] border border-[#D4CDF8] dark:border-[#393466] px-2.5 text-sm font-extrabold text-[#1A1B2E] dark:text-[#F5F6FF] tabular-nums outline-none focus:border-[#5B4BE7]"
            />
          </div>
        </div>

        {/* Live Rhythm Summary */}
        <div
          data-testid="day-bounds-summary"
          className="rounded-xl bg-[#F7F6FF] dark:bg-[#1A1C35] border border-[#E8E5F8] dark:border-[#2B2F52] px-3.5 py-2 flex items-center justify-between gap-2 text-xs font-bold"
        >
          <span className="text-[#4332C8] dark:text-[#B5ACFF] tabular-nums">
            {metrics.awakeHoursLabel} awake · {metrics.sleepHoursLabel} sleep
          </span>
          <span className="text-[11px] font-semibold text-[#6A6C89] dark:text-[#9CA0C4]">
            {sleepsPastMidnight ? 'Ends after midnight' : 'Same-evening bedtime'}
          </span>
        </div>

        {/* Interactive 24-Hour Day & Night Dial */}
        <SleepDayNightSlider
          wakeMinutes={draftWake}
          sleepMinutes={draftSleep}
          onChangeWake={setDraftWake}
          onChangeSleep={setDraftSleep}
        />

        <button
          type="submit"
          disabled={disabled || saving}
          data-testid="day-bounds-save-btn"
          className="w-full min-h-[48px] bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white font-extrabold text-sm rounded-2xl shadow-sm transition cursor-pointer"
        >
          {saving
            ? 'Saving…'
            : `Save (${formatMinutesTo12h(draftWake)} – ${formatMinutesTo12h(draftSleep)})`}
        </button>
      </form>
    </BottomSheet>
  );
};
