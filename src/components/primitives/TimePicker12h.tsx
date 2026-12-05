import React from 'react';
import {
  format12hPartsToHHMM,
  parseHHMMTo12hParts,
} from '../../domain/timelineHelpers';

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
    onChange(format12hPartsToHHMM(nextHour12, parts.minute, parts.meridiem));
  };

  const handleMinuteChange = (nextMinute: number) => {
    onChange(format12hPartsToHHMM(parts.hour12, nextMinute, parts.meridiem));
  };

  const handleMeridiemToggle = (nextMeridiem: 'AM' | 'PM') => {
    onChange(format12hPartsToHHMM(parts.hour12, parts.minute, nextMeridiem));
  };

  return (
    <div
      className={`inline-flex items-center rounded-xl bg-[#F4F1FF] border border-[#DDD6FA] tabular-nums shrink-0 ${
        compact ? 'gap-0.5 px-1.5 py-1' : 'gap-1 px-2 py-1.5'
      }`}
    >
      <select
        aria-label={`${ariaLabelPrefix} hour`}
        value={parts.hour12}
        onChange={(e) => handleHourChange(Number(e.target.value))}
        className={`bg-transparent font-extrabold text-[#4332C8] outline-none cursor-pointer ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        {HOURS_12.map((h) => (
          <option key={h} value={h} className="text-[#1A1B2E]">
            {h}
          </option>
        ))}
      </select>

      <span className="text-[11px] font-extrabold text-[#7B74BE] select-none">:</span>

      <select
        aria-label={`${ariaLabelPrefix} minute`}
        value={parts.minute}
        onChange={(e) => handleMinuteChange(Number(e.target.value))}
        className={`bg-transparent font-extrabold text-[#4332C8] outline-none cursor-pointer ${
          compact ? 'text-[11px]' : 'text-xs'
        }`}
      >
        {minuteOptions.map((m) => (
          <option key={m} value={m} className="text-[#1A1B2E]">
            {String(m).padStart(2, '0')}
          </option>
        ))}
      </select>

      <button
        type="button"
        aria-label={`${ariaLabelPrefix} AM or PM (currently ${parts.meridiem})`}
        onClick={() => handleMeridiemToggle(parts.meridiem === 'AM' ? 'PM' : 'AM')}
        className={`ml-0.5 rounded-lg bg-white hover:bg-[#ECE8FF] border border-[#D8D1FA] font-extrabold text-[#4332C8] transition cursor-pointer ${
          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
        }`}
      >
        {parts.meridiem}
      </button>
    </div>
  );
};
