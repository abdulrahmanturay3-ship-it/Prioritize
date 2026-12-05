import React, { useRef, useState } from 'react';
import { Minus, Moon, Plus, Sparkles, Sun } from 'lucide-react';
import type { MorningRitualId, PeakFocus, UserPersona } from '../../domain/types';
import { computeSleepAndWakeMetrics, formatMinutesTo12h } from '../../domain/blueprint';
import {
  clockMinutesToDialPoint,
  describeClockwiseDialArc,
  normalizeClockMinutes,
  pointToClockMinutes,
} from '../../domain/sleepArc';

import artWelcomeLayer from '../../assets/images/art_welcome_layer_1795898638244.webp';
import artMorningKickstart from '../../assets/images/art_morning_kickstart_1795898638984.webp';
import artFocusZone from '../../assets/images/art_focus_zone_1795898639945.webp';
import artCalmCheckin from '../../assets/images/art_calm_checkin_1795898641303.webp';
import artRecoveryRebalance from '../../assets/images/art_recovery_rebalance_1795898641372.webp';
import artDayComplete from '../../assets/images/art_day_complete_1795898643971.webp';

export type EditorialSceneId =
  | 'welcome'
  | 'morning'
  | 'focus'
  | 'checkin'
  | 'recovery'
  | 'complete';

export interface EditorialSceneMeta {
  id: EditorialSceneId;
  title: string;
  moment: string;
  caption: string;
  src: string;
  alt: string;
}

export const EDITORIAL_SCENES: Record<EditorialSceneId, EditorialSceneMeta> = {
  welcome: {
    id: 'welcome',
    title: 'Personal Execution Layer',
    moment: 'First Launch & Onboarding',
    caption: 'Turns scattered thoughts and hours into a calm, realistic daily blueprint.',
    src: artWelcomeLayer,
    alt: 'Warm editorial illustration of scattered clock hands and notes flowing into organized schedule blocks',
  },
  morning: {
    id: 'morning',
    title: 'Morning Kickstart',
    moment: 'Wake-Up & Daily Launch',
    caption: 'Warm sunrise launch with gentle micro-habits before diving into focus work.',
    src: artMorningKickstart,
    alt: 'Warm editorial illustration of golden morning sunlight streaming through an arched window onto coffee and water',
  },
  focus: {
    id: 'focus',
    title: 'Deep Focus Halo',
    moment: 'Active Focus Session',
    caption: 'Protects one active block inside a calm boundary while distractions stay outside.',
    src: artFocusZone,
    alt: 'Warm editorial illustration of a focused person at a tidy desk inside a golden halo with soft clouds outside',
  },
  checkin: {
    id: 'checkin',
    title: "Time's Up, Calm Check-In",
    moment: 'Block Ended Without Guilt',
    caption: 'A gentle progress check when a block ends, leading smoothly to done or recovery.',
    src: artCalmCheckin,
    alt: 'Warm editorial illustration of a minimalist hourglass with golden sand and botanical sprig on a lavender pedestal',
  },
  recovery: {
    id: 'recovery',
    title: 'Calm Recovery Rebalance',
    moment: 'Plan Shift & Reschedule',
    caption: 'Slides flexible blocks cleanly around protected golden anchors with clear explanations.',
    src: artRecoveryRebalance,
    alt: 'Warm editorial illustration of hands gently sliding lavender schedule tiles around a locked golden stone anchor',
  },
  complete: {
    id: 'complete',
    title: 'Growth & Time Reclaimed',
    moment: 'Day Complete & Evening Recap',
    caption: 'Celebrates completed steps and the calm momentum built across your day.',
    src: artDayComplete,
    alt: 'Warm editorial illustration of golden stepping stones ascending lavender hills toward a crescent moon',
  },
};

interface EditorialArtworkProps {
  scene: EditorialSceneId;
  className?: string;
  imgClassName?: string;
}

/**
 * Renders one of Prioritize's 6 signature warm editorial vector artworks
 * with a zero-broken-image CSS + SVG fallback container.
 */
export const EditorialArtwork: React.FC<EditorialArtworkProps> = ({
  scene,
  className = '',
  imgClassName = '',
}) => {
  const [failed, setFailed] = useState(false);
  const meta = EDITORIAL_SCENES[scene];

  if (failed) {
    return (
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#ECE9FF] via-[#F7F7FC] to-[#FFF5DC] flex flex-col items-center justify-center p-6 text-center ${className}`}
        role="img"
        aria-label={meta.alt}
      >
        <div className="w-12 h-12 rounded-2xl bg-white/90 border border-[#E8E6F5] flex items-center justify-center text-[#5552D6] shadow-xs mb-2">
          <Sparkles className="w-5 h-5" strokeWidth={2} />
        </div>
        <div className="text-xs font-extrabold text-[#1A1B2E]">{meta.title}</div>
      </div>
    );
  }

  const sceneFitClass = scene === 'complete' ? 'scale-[1.22]' : '';

  return (
    <div className={`relative overflow-hidden bg-[#F7F7FC] ${className}`}>
      <img
        src={meta.src}
        alt={meta.alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${sceneFitClass} ${imgClassName}`}
      />
    </div>
  );
};

/**
 * Custom Warm Editorial Vector SVGs for all 6 Personas (matching Prioritize's #5552D6 / #FBC94A / #1A1B2E ink language).
 */
export const PersonaVectorIllustration: React.FC<{ persona: UserPersona; size?: number }> = ({
  persona,
  size = 56,
}) => {
  switch (persona) {
    case 'WORKER':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="18" fill="#ECE9FF" />
          <rect x="14" y="24" width="36" height="24" rx="6" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2.2" />
          <path d="M24 24V19C24 16.8 25.8 15 28 15H36C38.2 15 40 16.8 40 19V24" stroke="#1A1B2E" strokeWidth="2.2" />
          <rect x="14" y="32" width="36" height="5" fill="#FBC94A" />
          <rect x="28" y="30" width="8" height="9" rx="2.5" fill="#5552D6" stroke="#1A1B2E" strokeWidth="2" />
        </svg>
      );
    case 'FREELANCER':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="18" fill="#FFF5DC" />
          <circle cx="32" cy="32" r="18" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2.2" />
          <path d="M32 18L36 30L46 32L36 36L32 46L28 36L18 32L28 30L32 18Z" fill="#5552D6" stroke="#1A1B2E" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="32" cy="32" r="3.5" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="1.8" />
        </svg>
      );
    case 'ARTIST':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="18" fill="#ECE9FF" />
          <path d="M16 42C16 27 25 17 36 17C44 17 49 22 49 28C49 33 45 36 41 36C38 36 37 38 38 41C39 44 37 47 32 47C22 47 16 46 16 42Z" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2.2" />
          <circle cx="26" cy="29" r="3.2" fill="#5552D6" />
          <circle cx="35" cy="24" r="3.2" fill="#FBC94A" />
          <circle cx="42" cy="29" r="2.8" fill="#6C6CE5" />
          <circle cx="25" cy="38" r="2.8" fill="#FBC94A" />
        </svg>
      );
    case 'STUDENT':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="18" fill="#FFF5DC" />
          <path d="M14 23C14 21 16 19 19 19H30C31.5 19 32 20 32 22V45C32 45 26 42 18 42C15.5 42 14 41 14 39V23Z" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2.2" />
          <path d="M50 23C50 21 48 19 45 19H34C32.5 19 32 20 32 22V45C32 45 38 42 46 42C48.5 42 50 41 50 39V23Z" fill="#ECE9FF" stroke="#1A1B2E" strokeWidth="2.2" />
          <path d="M38 26H45M38 32H45" stroke="#5552D6" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="23" cy="29" r="3.5" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="1.8" />
        </svg>
      );
    case 'FOUNDER':
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="18" fill="#ECE9FF" />
          <path d="M32 14C39 20 42 29 42 38L32 43L22 38C22 29 25 20 32 14Z" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="32" cy="28" r="4" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="2" />
          <path d="M22 36L15 41L18 46L25 41" fill="#5552D6" stroke="#1A1B2E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M42 36L49 41L46 46L39 41" fill="#5552D6" stroke="#1A1B2E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M29 45L32 51L35 45" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case 'CUSTOM':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="56" height="56" rx="18" fill="#FFF5DC" />
          <rect x="14" y="18" width="16" height="12" rx="4" fill="#5552D6" stroke="#1A1B2E" strokeWidth="2" />
          <rect x="34" y="18" width="16" height="12" rx="4" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2" />
          <rect x="14" y="34" width="16" height="12" rx="4" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="2" />
          <rect x="34" y="34" width="16" height="12" rx="4" fill="#ECE9FF" stroke="#1A1B2E" strokeWidth="2" />
        </svg>
      );
  }
};

/**
 * Directly finger-draggable 24-Hour Sleep & Wake Sky Ring.
 * Drag the Sun (wake) or Moon (bedtime) handle anywhere around the full 24-hour clock,
 * including past midnight (e.g., 2:00 AM, 3:00 AM, 4:00 AM bedtimes) with zero artificial cap.
 */
export const SleepWakeHorizonArc: React.FC<{
  wakeMinutes: number;
  sleepMinutes: number;
  onChangeWakeMinutes?: (minutes: number) => void;
  onChangeSleepMinutes?: (minutes: number) => void;
}> = ({ wakeMinutes, sleepMinutes, onChangeWakeMinutes, onChangeSleepMinutes }) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<'wake' | 'sleep' | null>(null);

  const { awakeHoursLabel, sleepHoursLabel } = computeSleepAndWakeMetrics(
    wakeMinutes,
    sleepMinutes
  );

  const cx = 130;
  const cy = 126;
  const r = 88;
  const interactive = Boolean(onChangeWakeMinutes || onChangeSleepMinutes);

  const wakePt = clockMinutesToDialPoint(cx, cy, r, wakeMinutes);
  const sleepPt = clockMinutesToDialPoint(cx, cy, r, sleepMinutes);
  const awakeArcPath = describeClockwiseDialArc(cx, cy, r, wakeMinutes, sleepMinutes);

  const updateFromPointer = (clientX: number, clientY: number, handle: 'wake' | 'sleep') => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = ((clientX - rect.left) / rect.width) * 260;
    const py = ((clientY - rect.top) / rect.height) * 252;
    const snappedMinutes = pointToClockMinutes(cx, cy, px, py, 15);
    if (handle === 'wake') {
      onChangeWakeMinutes?.(snappedMinutes);
    } else {
      onChangeSleepMinutes?.(snappedMinutes);
    }
  };

  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!interactive) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * 260;
    const py = ((e.clientY - rect.top) / rect.height) * 252;

    const distWake = Math.hypot(px - wakePt.x, py - wakePt.y);
    const distSleep = Math.hypot(px - sleepPt.x, py - sleepPt.y);
    const chosen: 'wake' | 'sleep' = distWake <= distSleep ? 'wake' : 'sleep';
    setDraggingHandle(chosen);
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY, chosen);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingHandle) return;
    updateFromPointer(e.clientX, e.clientY, draggingHandle);
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingHandle) return;
    setDraggingHandle(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const nudgeWake = (delta: number) => {
    onChangeWakeMinutes?.(normalizeClockMinutes(wakeMinutes + delta));
  };

  const nudgeSleep = (delta: number) => {
    onChangeSleepMinutes?.(normalizeClockMinutes(sleepMinutes + delta));
  };

  return (
    <div className="space-y-3">
      <div className="rounded-[24px] bg-[#FAF9FF] border border-[#E8E6F5] p-3">
        <svg
          ref={svgRef}
          viewBox="0 0 260 252"
          data-testid="sleep-wake-dial"
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={handleSvgPointerUp}
          className={`w-full max-w-[244px] mx-auto block select-none ${
            interactive ? 'touch-none cursor-grab active:cursor-grabbing' : ''
          }`}
          role="img"
          aria-label={`24-hour rhythm dial showing ${awakeHoursLabel} awake and ${sleepHoursLabel} sleep`}
        >
          {/* Full 24h night / sleep ring */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="#ECE9FF"
            strokeWidth="22"
          />

          {/* Subtle hour tick marks */}
          {Array.from({ length: 24 }).map((_, hr) => {
            const inner = clockMinutesToDialPoint(cx, cy, r - 18, hr * 60);
            const outer = clockMinutesToDialPoint(cx, cy, r - 14, hr * 60);
            const isMajor = hr % 6 === 0;
            return (
              <line
                key={hr}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke={isMajor ? '#8E88D8' : '#D5D1F0'}
                strokeWidth={isMajor ? '2' : '1.2'}
                strokeLinecap="round"
              />
            );
          })}

          {/* 24h Cardinal Labels (Noon top, 6 PM right, Midnight bottom, 6 AM left) */}
          <text x={cx} y="20" textAnchor="middle" fill="#767894" fontSize="10" fontWeight="700">
            12 PM
          </text>
          <text x="242" y={cy + 3} textAnchor="middle" fill="#767894" fontSize="10" fontWeight="700">
            6 PM
          </text>
          <text x={cx} y="244" textAnchor="middle" fill="#767894" fontSize="10" fontWeight="700">
            12 AM
          </text>
          <text x="18" y={cy + 3} textAnchor="middle" fill="#767894" fontSize="10" fontWeight="700">
            6 AM
          </text>

          {/* Golden waking daylight sweep (supports crossing midnight to 3 AM / 4 AM!) */}
          <path
            d={awakeArcPath}
            fill="none"
            stroke="#FBC94A"
            strokeWidth="22"
            strokeLinecap="round"
          />

          {/* Center live readout */}
          <text
            x={cx}
            y={cy - 4}
            textAnchor="middle"
            fill="#1A1B2E"
            fontSize="21"
            fontWeight="800"
            style={{ fontVariantNumeric: 'tabular-nums' }}
          >
            {awakeHoursLabel}
          </text>
          <text x={cx} y={cy + 14} textAnchor="middle" fill="#52546E" fontSize="11" fontWeight="600">
            awake · {sleepHoursLabel} sleep
          </text>
          {interactive && (
            <text x={cx} y={cy + 30} textAnchor="middle" fill="#5B4BE7" fontSize="9.5" fontWeight="700">
              Drag sun or moon
            </text>
          )}

          {/* Draggable Sun (Wake) Handle */}
          <g
            data-testid="wake-handle"
            transform={`translate(${wakePt.x}, ${wakePt.y})`}
            className="cursor-grab active:cursor-grabbing"
          >
            <circle
              r={draggingHandle === 'wake' ? 18 : 15}
              fill="#FBC94A"
              stroke="#FFFFFF"
              strokeWidth="3"
              style={{ filter: 'drop-shadow(0 3px 6px rgba(26,27,46,0.22))' }}
            />
            <circle r="5" fill="#1A1B2E" />
          </g>

          {/* Draggable Moon (Bedtime) Handle */}
          <g
            data-testid="sleep-handle"
            transform={`translate(${sleepPt.x}, ${sleepPt.y})`}
            className="cursor-grab active:cursor-grabbing"
          >
            <circle
              r={draggingHandle === 'sleep' ? 18 : 15}
              fill="#5B4BE7"
              stroke="#FFFFFF"
              strokeWidth="3"
              style={{ filter: 'drop-shadow(0 3px 6px rgba(26,27,46,0.24))' }}
            />
            <path
              d="M 2 -6 C -3 -5 -6 -1 -5 3 C -4 7 0 9 4 8 C 0 6 -1 2 0 -2 C 1 -4 2 -5 2 -6 Z"
              fill="#FBC94A"
            />
          </g>
        </svg>
      </div>

      {/* Direct Tap Readout Chips with Fine +/- 30m Buttons (No Secondary Sliders) */}
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-[#FFF7E2] border border-[#F3DC9B] px-3 py-2.5 space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#9E5B08] whitespace-nowrap">
              <Sun className="w-3.5 h-3.5 shrink-0" />
              <span>Wake up</span>
            </div>
            {onChangeWakeMinutes && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Wake up 30 minutes earlier"
                  onClick={() => nudgeWake(-30)}
                  className="w-6 h-6 rounded-lg bg-white border border-[#EED285] text-[#1A1B2E] flex items-center justify-center active:scale-95 transition"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Wake up 30 minutes later"
                  onClick={() => nudgeWake(30)}
                  className="w-6 h-6 rounded-lg bg-white border border-[#EED285] text-[#1A1B2E] flex items-center justify-center active:scale-95 transition"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
          <div
            data-testid="wake-time-label"
            className="text-[16px] font-extrabold text-[#1A1B2E] tabular-nums leading-none"
          >
            {formatMinutesTo12h(wakeMinutes)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#F3F0FF] border border-[#DED8FA] px-3 py-2.5 space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1">
            <div className="inline-flex items-center gap-1 text-[11px] font-bold text-[#4332C8] whitespace-nowrap">
              <Moon className="w-3.5 h-3.5 shrink-0" />
              <span>Bedtime</span>
            </div>
            {onChangeSleepMinutes && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Bedtime 30 minutes earlier"
                  onClick={() => nudgeSleep(-30)}
                  className="w-6 h-6 rounded-lg bg-white border border-[#D4CCF7] text-[#1A1B2E] flex items-center justify-center active:scale-95 transition"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Bedtime 30 minutes later"
                  onClick={() => nudgeSleep(30)}
                  className="w-6 h-6 rounded-lg bg-white border border-[#D4CCF7] text-[#1A1B2E] flex items-center justify-center active:scale-95 transition"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
          <div
            data-testid="sleep-time-label"
            className="text-[16px] font-extrabold text-[#1A1B2E] tabular-nums leading-none"
          >
            {formatMinutesTo12h(sleepMinutes)}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Custom Warm Editorial Vector SVGs for Morning Kickstart Habits.
 */
export const MorningRitualVector: React.FC<{ ritual: MorningRitualId; size?: number }> = ({
  ritual,
  size = 44,
}) => {
  switch (ritual) {
    case 'water':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <rect width="48" height="48" rx="14" fill="#ECE9FF" />
          <path d="M16 14H32L29.5 36H18.5L16 14Z" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M17.4 23H30.6L29.5 36H18.5L17.4 23Z" fill="#6C6CE5" fillOpacity="0.35" />
          <path d="M24 18C25.5 20 26.5 21.5 26.5 23C26.5 24.4 25.4 25.5 24 25.5C22.6 25.5 21.5 24.4 21.5 23C21.5 21.5 22.5 20 24 18Z" fill="#5552D6" />
        </svg>
      );
    case 'stretch':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <rect width="48" height="48" rx="14" fill="#FFF5DC" />
          <circle cx="24" cy="14" r="4" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="2" />
          <path d="M14 21L24 24L34 21M24 24V34M19 39L24 34L29 39" stroke="#1A1B2E" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'coffee':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <rect width="48" height="48" rx="14" fill="#FFF5DC" />
          <path d="M14 21H31V31C31 34.3 28.3 37 25 37H20C16.7 37 14 34.3 14 31V21Z" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2" />
          <path d="M31 23H34C35.7 23 37 24.3 37 26C37 27.7 35.7 29 34 29H31" stroke="#1A1B2E" strokeWidth="2" />
          <path d="M19 16C19 14.5 20 13.5 20 12M25 16C25 14.5 26 13.5 26 12" stroke="#5552D6" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'walk':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <rect width="48" height="48" rx="14" fill="#ECE9FF" />
          <circle cx="31" cy="15" r="5" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="1.8" />
          <path d="M11 35C16 28 24 27 37 35" stroke="#5552D6" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M18 30C21 25 25 25 28 30" stroke="#1A1B2E" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'review':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
          <rect width="48" height="48" rx="14" fill="#ECE9FF" />
          <rect x="14" y="12" width="20" height="24" rx="5" fill="#FFFFFF" stroke="#1A1B2E" strokeWidth="2" />
          <path d="M19 20L21.5 22.5L26.5 17.5" stroke="#5552D6" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M19 28H29" stroke="#FBC94A" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
  }
};

/**
 * Custom Warm Editorial Energy Curve SVG for Peak Focus Step.
 */
export const FocusCurveVector: React.FC<{ peak: PeakFocus }> = ({ peak }) => {
  const path =
    peak === 'MORNING'
      ? 'M 6 38 C 16 10, 34 8, 48 22 C 62 34, 78 36, 94 38'
      : peak === 'MIDDAY'
        ? 'M 6 38 C 22 36, 36 10, 50 10 C 64 10, 78 34, 94 38'
        : 'M 6 38 C 22 36, 40 32, 56 20 C 70 10, 82 10, 94 26';

  const peakDot =
    peak === 'MORNING' ? { cx: 28, cy: 13 } : peak === 'MIDDAY' ? { cx: 50, cy: 10 } : { cx: 78, cy: 13 };

  return (
    <svg viewBox="0 0 100 46" className="w-24 h-11 shrink-0" aria-hidden="true">
      <line x1="6" y1="40" x2="94" y2="40" stroke="#E8E6F5" strokeWidth="1.5" />
      <path d={path} fill="none" stroke="#5552D6" strokeWidth="2.8" strokeLinecap="round" />
      <circle cx={peakDot.cx} cy={peakDot.cy} r="4.5" fill="#FBC94A" stroke="#1A1B2E" strokeWidth="1.8" />
    </svg>
  );
};

/**
 * Brand-themed warm editorial SVG illustration for the empty-state Today view
 * when no tasks are scheduled. Matches Prioritize's Violet (#5B4BE7),
 * Sunbeam Gold (#FBC94A), Soft Lavender (#ECE9FF), and Deep Ink (#1A1B2E) palette.
 */
export const TodayEmptyTimelineIllustration: React.FC<{
  compact?: boolean;
  className?: string;
}> = ({ compact = false, className = '' }) => {
  return (
    <svg
      viewBox="0 0 260 184"
      fill="none"
      role="img"
      aria-label="Calm open daily timeline illustration with a golden morning sun above an empty schedule rail"
      data-testid="today-empty-svg"
      className={`${compact ? 'w-[176px] h-[124px]' : 'w-[228px] h-[162px]'} mx-auto block select-none ${className}`}
    >
      <defs>
        <linearGradient id="prioritizeEmptyArch" x1="130" y1="12" x2="130" y2="168" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ECE9FF" />
          <stop offset="68%" stopColor="#F7F5FF" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="prioritizeEmptySunGlow" x1="186" y1="22" x2="186" y2="82" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE8A3" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FBC94A" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="prioritizeEmptyRail" x1="64" y1="42" x2="64" y2="154" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5B4BE7" />
          <stop offset="55%" stopColor="#8E81F6" />
          <stop offset="100%" stopColor="#DFDAFA" />
        </linearGradient>
        <linearGradient id="prioritizeEmptyCardFill" x1="82" y1="54" x2="210" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#5B4BE7" />
          <stop offset="100%" stopColor="#7A65F5" />
        </linearGradient>
      </defs>

      {/* Serene Soft Arched Horizon Backdrop */}
      <path
        d="M36 164V94C36 48.7 72.7 12 118 12H142C187.3 12 224 48.7 224 94V164H36Z"
        fill="url(#prioritizeEmptyArch)"
      />

      {/* Warm Morning Sun Halo & Rising Sun */}
      <circle cx="186" cy="50" r="28" fill="url(#prioritizeEmptySunGlow)" />
      <circle cx="186" cy="50" r="14" fill="#FBC94A" />
      <circle cx="186" cy="50" r="14" stroke="#FFFDF5" strokeWidth="2.5" />

      {/* Subtle Minimalist Clouds */}
      <path
        d="M58 38H84C87.3 38 90 35.3 90 32C90 28.9 87.6 26.3 84.5 26C83.1 21.9 79.2 19 74.6 19C69.3 19 65 22.9 64.2 28C60.7 28.4 58 31.4 58 35V38Z"
        fill="#FFFFFF"
        fillOpacity="0.9"
      />
      <path
        d="M196 90H220C222.8 90 225 87.8 225 85C225 82.4 223 80.3 220.5 80C219.4 76.8 216.4 74.5 212.8 74.5C208.6 74.5 205.2 77.6 204.6 81.7C201.9 82.1 199.8 84.4 199.8 87.2C199.8 88.8 198 90 196 90Z"
        fill="#FFFFFF"
        fillOpacity="0.85"
      />

      {/* Base Horizon Line */}
      <line x1="30" y1="164" x2="230" y2="164" stroke="#E4DFF8" strokeWidth="2" strokeLinecap="round" />

      {/* 8:00 AM Vertical Timeline Rail */}
      <line
        x1="64"
        y1="52"
        x2="64"
        y2="152"
        stroke="url(#prioritizeEmptyRail)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="4 4"
      />

      {/* Top 8:00 Node (Active Brand Dot) */}
      <circle cx="64" cy="54" r="9" fill="#E6E1FF" />
      <circle cx="64" cy="54" r="5" fill="#5B4BE7" stroke="#FFFFFF" strokeWidth="2" />

      {/* Featured Open Morning Slot Card (Violet Brand Anchor) */}
      <g>
        <rect
          x="82"
          y="40"
          width="126"
          height="46"
          rx="14"
          fill="url(#prioritizeEmptyCardFill)"
        />
        {/* Plus Circle Inside Card */}
        <circle cx="101" cy="63" r="10" fill="#FBC94A" />
        <path
          d="M101 58.5V67.5M96.5 63H105.5"
          stroke="#1A1B2E"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Clean Abstract Task Copy Lines */}
        <rect x="119" y="54" width="54" height="6" rx="3" fill="#FFFFFF" fillOpacity="0.95" />
        <rect x="119" y="66" width="34" height="5" rx="2.5" fill="#FFFFFF" fillOpacity="0.45" />
        {/* 8:00 AM Mini Time Stamp */}
        <rect x="178" y="54" width="20" height="6" rx="3" fill="#FBC94A" fillOpacity="0.9" />
      </g>

      {/* Midday Timeline Node */}
      <circle cx="64" cy="112" r="5" fill="#FFFFFF" stroke="#9B90F2" strokeWidth="2.2" />

      {/* Open Second Slot Placeholder Card */}
      <rect
        x="82"
        y="98"
        width="112"
        height="34"
        rx="12"
        fill="#FFFFFF"
        stroke="#DFDAFA"
        strokeWidth="1.8"
      />
      <circle cx="99" cy="115" r="6" stroke="#CBC4F4" strokeWidth="1.8" />
      <rect x="113" y="109" width="46" height="5" rx="2.5" fill="#DCD6FA" />
      <rect x="113" y="118" width="28" height="4" rx="2" fill="#ECE9FF" />

      {/* Evening Node & Calm Breathing Slot */}
      <circle cx="64" cy="148" r="4" fill="#E3DEFA" />
      <rect
        x="82"
        y="141"
        width="82"
        height="14"
        rx="7"
        fill="#F4F2FF"
      />

      {/* Minimal Geometric Spark Accents */}
      <path
        d="M214 58L215.5 61.5L219 63L215.5 64.5L214 68L212.5 64.5L209 63L212.5 61.5L214 58Z"
        fill="#FBC94A"
      />
      <circle cx="48" cy="84" r="2.5" fill="#CFC8F8" />
      <circle cx="218" cy="126" r="2.5" fill="#DFDAFA" />
    </svg>
  );
};
