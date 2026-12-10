import React from 'react';
import { motion } from 'motion/react';
import {
  Bell,
  Check,
  Coffee,
  Dumbbell,
  Moon,
  Pencil,
  Repeat,
  Sparkles,
  Sunrise,
  UtensilsCrossed,
} from 'lucide-react';
import { formatTimeShort } from '../../domain/scheduler';
import {
  getRoutineFlavorLabel,
  type RoutineFlavor,
} from '../../domain/timelineCategories';
import { SPRING_BOUNCE, SPRING_SNAPPY, triggerHaptic } from '../../lib/microInteractions';

export interface DayAnchorMarkerProps {
  role: 'wake' | 'sleep';
  title: string;
  timeMs: number;
  isNextDay?: boolean;
  autopilotEnabled: boolean;
  onConfigureDayBounds?: (role: 'wake' | 'sleep') => void;
}

/**
 * Sleek, minimal day boundary marker for Wake Up and Wind Down & Sleep.
 * Single timestamp only (no duration range), no Focus button, no task checkbox.
 * Directly tappable to edit your Wake Up and Sleep times right on the timeline.
 */
export const DayAnchorMarker: React.FC<DayAnchorMarkerProps> = ({
  role,
  title,
  timeMs,
  isNextDay = false,
  autopilotEnabled,
  onConfigureDayBounds,
}) => {
  const isWake = role === 'wake';
  const Icon = isWake ? Sunrise : Moon;

  return (
    <div
      data-testid={`timeline-anchor-${role}`}
      className={`flex items-center gap-3 ${isWake ? 'pb-2 pt-0.5' : 'pt-2.5 pb-0.5'}`}
    >
      {/* Single Timestamp Only (No End Time / No Duration Range) */}
      <div
        data-testid="timeline-anchor-time"
        className="w-[60px] shrink-0 text-right select-none"
      >
        <span className="text-[11px] font-extrabold tabular-nums leading-tight whitespace-nowrap text-[#5B4BE7] dark:text-[#A99EFF]">
          {formatTimeShort(timeMs)}
        </span>
      </div>

      {/* Centered Rail Boundary Node */}
      <div className="relative w-5 shrink-0 flex items-center justify-center">
        <span className="relative z-10 w-5 h-5 rounded-full flex items-center justify-center ring-[3px] ring-white dark:ring-[#141522] bg-[#EEEBFF] dark:bg-[#221D3D] text-[#5B4BE7] dark:text-[#B4AAFF]">
          <Icon className="w-3 h-3" strokeWidth={2.4} />
        </span>
      </div>

      {/* Sleek Brand-Purple Day Boundary Capsule for both Wake Up and Wind Down & Sleep */}
      <button
        type="button"
        onClick={() => {
          if (onConfigureDayBounds) {
            triggerHaptic('tap');
            onConfigureDayBounds(role);
          }
        }}
        aria-label={`Edit ${title} time (currently ${formatTimeShort(timeMs)})`}
        className={`flex-1 min-w-0 rounded-2xl border px-3 py-2 flex items-center justify-between gap-2 text-left group transition-colors bg-[#F6F4FF] hover:bg-[#EEEAFF] dark:bg-[#191730] dark:hover:bg-[#211E3F] border-[#E2DCFA] dark:border-[#302B58] ${
          onConfigureDayBounds ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-2">
          <span className="text-[12.5px] font-extrabold tracking-tight leading-snug text-[#3F31B5] dark:text-[#CFC8FF]">
            {title}
          </span>
          <span className="text-[10.5px] font-extrabold shrink-0 whitespace-nowrap text-[#B87700] dark:text-[#FBC94A]">
            <span className="hidden sm:inline">· </span>
            {isWake ? 'Day start' : isNextDay ? 'Next day' : 'Day end'}
          </span>
        </div>

        <span className="inline-flex items-center gap-1.5 shrink-0">
          {autopilotEnabled && (
            <Bell
              className="hidden sm:block w-3 h-3 text-[#7B6EE8] dark:text-[#9E95F5]"
              aria-hidden="true"
            />
          )}
          {onConfigureDayBounds && (
            <span className="w-6 h-6 rounded-lg flex items-center justify-center transition-colors bg-[#E9E4FF]/90 group-hover:bg-[#DDD5FF] dark:bg-[#292452] text-[#4734CE] dark:text-[#C5BDFF]">
              <Pencil className="w-3 h-3" strokeWidth={2.4} />
            </span>
          )}
        </span>
      </button>
    </div>
  );
};

export interface LifestyleRoutineCardProps {
  id: string;
  title: string;
  startMs: number;
  repeatLabel: string;
  flavor: RoutineFlavor;
  isEnjoyed: boolean;
  isUpNext?: boolean;
  startsInLabel?: string;
  onToggleEnjoyed: () => void;
  onInspect: () => void;
}

const FUEL_BALANCE_ROUTINE_STYLE = {
  surface:
    'bg-linear-to-br from-[#FFFDF5] via-[#FFFCF0] to-[#FFF8E1] hover:from-[#FFF8DF] hover:to-[#FFF1C7] dark:bg-none dark:bg-[#221D13] dark:hover:bg-[#2B2417] border-[#F2DB9B] dark:border-[#4D3E1F]',
  surfaceDone:
    'bg-[#F7F6FC] dark:bg-[#161729] border-[#EAE7F6] dark:border-[#262844]',
  iconBg:
    'bg-[#FEF0C3] text-[#B06C00] dark:bg-[#3A2D15] dark:text-[#FBC94A]',
  nodeBorder: 'border-[#E59E0B] dark:border-[#FBC94A]',
  metaText: 'text-[#C27B00] dark:text-[#FBC94A]',
  toggleIdle:
    'bg-[#FFF3CC] hover:bg-[#FDE69E] dark:bg-[#352A14] dark:hover:bg-[#46371A] border-[#EDD07E] dark:border-[#5C4820] text-[#8F5600] dark:text-[#FBC94A]',
} as const;

const FLAVOR_STYLES: Record<
  RoutineFlavor,
  {
    surface: string;
    surfaceDone: string;
    iconBg: string;
    nodeBorder: string;
    metaText: string;
    toggleIdle: string;
  }
> = {
  meal: FUEL_BALANCE_ROUTINE_STYLE,
  workout: FUEL_BALANCE_ROUTINE_STYLE,
  entertainment: FUEL_BALANCE_ROUTINE_STYLE,
  care: FUEL_BALANCE_ROUTINE_STYLE,
};

function renderFlavorIcon(flavor: RoutineFlavor) {
  switch (flavor) {
    case 'meal':
      return <UtensilsCrossed className="w-3.5 h-3.5" strokeWidth={2.2} />;
    case 'workout':
      return <Dumbbell className="w-3.5 h-3.5" strokeWidth={2.2} />;
    case 'entertainment':
      return <Sparkles className="w-3.5 h-3.5" strokeWidth={2.2} />;
    default:
      return <Coffee className="w-3.5 h-3.5" strokeWidth={2.2} />;
  }
}

/**
 * Quieter light-surface lifestyle pill for Breakfast, Lunch, Supper, Workout, and Entertainment.
 * When `isUpNext` is set (only when no Focus Tasks are active or upcoming today), elevates to
 * Prioritize's signature Royal Purple spotlight card with a gentle 1-tap "Done" button (no Focus Timer).
 */
export const LifestyleRoutineCard: React.FC<LifestyleRoutineCardProps> = ({
  title,
  startMs,
  repeatLabel,
  flavor,
  isEnjoyed,
  isUpNext = false,
  startsInLabel,
  onToggleEnjoyed,
  onInspect,
}) => {
  const palette = FLAVOR_STYLES[flavor];
  const flavorLabel = getRoutineFlavorLabel(flavor);
  const showPurpleSpotlight = isUpNext && !isEnjoyed;

  if (showPurpleSpotlight) {
    return (
      <div
        data-testid="timeline-routine-upnext-card"
        data-routine-flavor={flavor}
        className="flex items-stretch gap-3 my-1.5"
      >
        <div
          data-testid="timeline-routine-time"
          className="w-[60px] shrink-0 text-right select-none pt-3.5"
        >
          <span className="text-[11px] font-extrabold tabular-nums leading-tight whitespace-nowrap text-[#4734CE] dark:text-[#B5ACFF]">
            {formatTimeShort(startMs)}
          </span>
        </div>

        <div className="relative w-5 shrink-0 flex flex-col items-center pt-4">
          <span className="relative z-10 w-3 h-3 rounded-full bg-white dark:bg-[#141522] border-2 border-[#4734CE] dark:border-[#9B90FF] ring-[3px] ring-white dark:ring-[#181A30] shadow-2xs" />
        </div>

        <div className="flex-1 min-w-0 relative overflow-hidden rounded-[20px] bg-linear-to-br from-[#4734CE] via-[#5847E4] to-[#6C58F4] text-white px-4 py-3.5 shadow-md shadow-[#5B4BE7]/22 border border-[#FBC94A]/30">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-linear-to-r from-transparent via-white/18 to-transparent animate-card-sheen"
          />
          <button
            type="button"
            onClick={onInspect}
            aria-label={`Inspect ${title} daily routine`}
            className="relative z-10 w-full text-left cursor-pointer group"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[15px] font-extrabold leading-snug text-white line-clamp-2">
                {title}
              </span>
              <span className="w-7 h-7 rounded-xl bg-white/15 text-[#FFE49B] flex items-center justify-center shrink-0">
                {renderFlavorIcon(flavor)}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold text-[#FFE17D]">
              <Repeat className="w-3 h-3 shrink-0 opacity-90" />
              <span className="truncate">
                {repeatLabel} · {flavorLabel}
              </span>
            </div>
          </button>

          <div className="relative z-10 mt-3 flex items-center justify-between gap-2 min-w-0">
            <span className="text-[11px] font-extrabold text-[#FFE49B] tabular-nums truncate">
              {startsInLabel ? `Up next · In ${startsInLabel}` : 'Up next'}
            </span>
            <motion.button
              type="button"
              data-testid="routine-enjoy-toggle"
              aria-pressed={false}
              aria-label={`Mark ${title} enjoyed`}
              whileTap={{ scale: 0.93 }}
              transition={SPRING_BOUNCE}
              onClick={() => {
                triggerHaptic('success');
                onToggleEnjoyed();
              }}
              className="min-h-[34px] px-3.5 rounded-xl bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] border-b-2 border-[#D49D1F] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-xs transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={3} />
              <span>Done</span>
            </motion.button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="timeline-routine-card"
      data-routine-flavor={flavor}
      className="flex items-center gap-3 py-0.5"
    >
      {/* Left Time Column: Gentle Single Start Time (No End-Time Pressure) */}
      <div
        data-testid="timeline-routine-time"
        className="w-[60px] shrink-0 text-right select-none"
      >
        <span
          className={`text-[11px] font-bold tabular-nums leading-tight whitespace-nowrap ${
            isEnjoyed
              ? 'text-[#9FA1B8] dark:text-[#6D708C]'
              : 'text-[#737591] dark:text-[#9FA2BE]'
          }`}
        >
          {formatTimeShort(startMs)}
        </span>
      </div>

      {/* Centered Rail Node: Soft Hollow Circle or Gentle Emerald Check */}
      <div className="relative w-5 shrink-0 flex items-center justify-center">
        {isEnjoyed ? (
          <span className="relative z-10 w-4 h-4 rounded-full bg-[#1E7A4F] text-white flex items-center justify-center ring-[3px] ring-white dark:ring-[#181A30]">
            <Check className="w-2.5 h-2.5" strokeWidth={3.3} />
          </span>
        ) : (
          <span
            className={`relative z-10 w-2.5 h-2.5 rounded-full bg-white dark:bg-[#141522] border-2 ${palette.nodeBorder} ring-[3px] ring-white dark:ring-[#181A30]`}
          />
        )}
      </div>

      {/* Quiet Light Lifestyle Pill */}
      <div
        className={`flex-1 min-w-0 rounded-2xl border border-dashed px-2.5 sm:px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
          isEnjoyed ? `${palette.surfaceDone} opacity-75` : palette.surface
        }`}
      >
        <button
          type="button"
          onClick={onInspect}
          aria-label={`Inspect ${title} daily routine`}
          className="min-w-0 flex-1 flex items-center gap-2 sm:gap-2.5 text-left cursor-pointer group py-0.5"
        >
          <span
            className={`hidden sm:flex w-7 h-7 rounded-xl items-center justify-center shrink-0 ${palette.iconBg}`}
          >
            {renderFlavorIcon(flavor)}
          </span>
          <div className="min-w-0 flex-1">
            <div
              className={`text-[13px] font-bold leading-snug line-clamp-2 sm:truncate ${
                isEnjoyed
                  ? 'text-[#767894] dark:text-[#8A8CA8] line-through'
                  : 'text-[#31334D] dark:text-[#E5E7F5]'
              }`}
            >
              {title}
            </div>
            <div
              data-testid="routine-subtext-yellow"
              className={`mt-0.5 flex items-center gap-1 text-[11px] font-extrabold truncate ${palette.metaText}`}
            >
              <span className="sm:hidden shrink-0 inline-flex items-center">
                {renderFlavorIcon(flavor)}
              </span>
              <Repeat className="hidden sm:block w-2.5 h-2.5 shrink-0 opacity-90" />
              <span className="truncate">
                {repeatLabel} · {flavorLabel}
              </span>
            </div>
          </div>
        </button>

        {/* Gentle 1-Tap "Done / Enjoyed" Toggle */}
        <motion.button
          type="button"
          data-testid="routine-enjoy-toggle"
          aria-pressed={isEnjoyed}
          aria-label={isEnjoyed ? `Unmark ${title}` : `Mark ${title} enjoyed`}
          whileTap={{ scale: 0.93 }}
          transition={isEnjoyed ? SPRING_SNAPPY : SPRING_BOUNCE}
          onClick={() => {
            triggerHaptic('success');
            onToggleEnjoyed();
          }}
          className={`min-h-[34px] px-2.5 sm:px-3 rounded-xl border text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 whitespace-nowrap transition cursor-pointer ${
            isEnjoyed
              ? 'bg-[#1E7A4F] border-[#1E7A4F] text-white shadow-2xs'
              : palette.toggleIdle
          }`}
        >
          <Check
            className={`w-3.5 h-3.5 shrink-0 ${isEnjoyed ? 'opacity-100' : 'opacity-70'}`}
            strokeWidth={2.8}
          />
          <span>{isEnjoyed ? 'Enjoyed' : 'Done'}</span>
        </motion.button>
      </div>
    </div>
  );
};
