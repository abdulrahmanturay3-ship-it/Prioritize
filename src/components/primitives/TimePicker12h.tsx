import React from 'react';
import { motion } from 'motion/react';
import {
  format12hPartsToHHMM,
  parseHHMMTo12hParts,
} from '../../domain/timelineHelpers';
import { SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';

interface TimePicker12hProps {
  value: string; // canonical "HH:MM"
  onChange: (nextHHMM: string) => void;
  ariaLabelPrefix: string;
  compact?: boolean;
  minuteStep?: 5 | 15;
}

const HOURS_12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export const TimePicker12h: React.FC<TimePicker12hProps> = ({
  value,
  onChange,
  ariaLabelPrefix,
  compact = false,
  minuteStep = 15,
}) => {
  const parts = parseHHMMTo12hParts(value);

  const minuteOptions = React.useMemo(() => {
    const opts: number[] = [];
    for (let m = 0; m < 60; m += minuteStep) {
      opts.push(m);
    }
    if (!opts.includes(parts.minute)) {
      opts.push(parts.minute);
      opts.sort((a, b) => a - b);
    }
    return opts;
  }, [minuteStep, parts.minute]);

  const handleHourChange = (nextHour12: number) => {
    triggerHaptic('select');
    onChange(format12hPartsToHHMM(nextHour12, parts.minute, parts.meridiem));
  };

  const handleMinuteChange = (nextMinute: number) => {
    triggerHaptic('select');
    onChange(format12hPartsToHHMM(parts.hour12, nextMinute, parts.meridiem));
  };

  const handleMeridiemToggle = (nextMeridiem: 'AM' | 'PM') => {
    triggerHaptic('select');
    onChange(format12hPartsToHHMM(parts.hour12, parts.minute, nextMeridiem));
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center rounded-xl bg-[#F4F1FF] border border-[#DDD6FA] focus-within:border-[#5B4BE7] focus-within:ring-2 focus-within:ring-[#5B4BE7]/20 tabular-nums shrink-0 transition-shadow ${
        compact ? 'gap-0.5 px-1.5 py-0.5' : 'gap-1 px-2 py-1'
      }`}
    >
      <select
        aria-label={`${ariaLabelPrefix} hour`}
        value={parts.hour12}
        onChange={(e) => handleHourChange(Number(e.target.value))}
        className={`bg-transparent font-extrabold text-[#4332C8] outline-none cursor-pointer rounded-lg hover:bg-white/70 transition-colors ${
          compact ? 'min-h-[34px] px-1 text-xs' : 'min-h-[40px] px-1.5 text-sm'
        }`}
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h} className="text-[#1A1B2E]">
            {h}
          </option>
        ))}
      </select>

      <span className="text-xs font-extrabold text-[#7B74BE] select-none">:</span>

      <select
        aria-label={`${ariaLabelPrefix} minute`}
        value={parts.minute}
        onChange={(e) => handleMinuteChange(Number(e.target.value))}
        className={`bg-transparent font-extrabold text-[#4332C8] outline-none cursor-pointer rounded-lg hover:bg-white/70 transition-colors ${
          compact ? 'min-h-[34px] px-1 text-xs' : 'min-h-[40px] px-1.5 text-sm'
        }`}
      >
        {minuteOptions.map((m) => (
          <option key={m} value={m} className="text-[#1A1B2E]">
            {String(m).padStart(2, '0')}
          </option>
        ))}
      </select>

      <motion.button
        type="button"
        whileTap={{ scale: 0.9 }}
        transition={SPRING_SNAPPY}
        aria-label={`${ariaLabelPrefix} AM or PM (currently ${parts.meridiem})`}
        onClick={() => handleMeridiemToggle(parts.meridiem === 'AM' ? 'PM' : 'AM')}
        className={`ml-0.5 rounded-lg bg-white hover:bg-[#ECE8FF] border border-[#D8D1FA] font-extrabold text-[#4332C8] shadow-2xs transition-colors cursor-pointer ${
          compact ? 'min-h-[32px] px-2 text-[11px]' : 'min-h-[36px] px-2.5 text-xs'
        }`}
      >
        {parts.meridiem}
      </motion.button>
    </div>
  );
};
