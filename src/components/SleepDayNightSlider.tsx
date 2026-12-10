import React, { useCallback, useRef, useState } from 'react';
import { Minus, Moon, Plus, Sun } from 'lucide-react';
import {
  clockMinutesToDialPoint,
  describeClockwiseDialArc,
  normalizeClockMinutes,
  pointToClockMinutes,
} from '../domain/sleepArc';
import { computeSleepAndWakeMetrics, formatMinutesTo12h } from '../domain/blueprint';

interface SleepDayNightSliderProps {
  wakeMinutes: number;
  sleepMinutes: number;
  onChangeWake: (nextMinutes: number) => void;
  onChangeSleep: (nextMinutes: number) => void;
}

const SIZE = 244;
const CX = SIZE / 2;
const CY = SIZE / 2;
const RADIUS = 88;

export const SleepDayNightSlider: React.FC<SleepDayNightSliderProps> = ({
  wakeMinutes,
  sleepMinutes,
  onChangeWake,
  onChangeSleep,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState<'wake' | 'sleep' | null>(null);

  const metrics = computeSleepAndWakeMetrics(wakeMinutes, sleepMinutes);
  const wakePoint = clockMinutesToDialPoint(CX, CY, RADIUS, wakeMinutes);
  const sleepPoint = clockMinutesToDialPoint(CX, CY, RADIUS, sleepMinutes);

  const dayArcPath = describeClockwiseDialArc(CX, CY, RADIUS, wakeMinutes, sleepMinutes);
  const nightArcPath = describeClockwiseDialArc(CX, CY, RADIUS, sleepMinutes, wakeMinutes);

  const updateFromClientPoint = useCallback(
    (clientX: number, clientY: number, activeHandle: 'wake' | 'sleep') => {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const px = ((clientX - rect.left) / rect.width) * SIZE;
      const py = ((clientY - rect.top) / rect.height) * SIZE;
      const snapped = pointToClockMinutes(CX, CY, px, py, 15);
      if (activeHandle === 'wake') {
        onChangeWake(snapped);
      } else {
        onChangeSleep(snapped);
      }
    },
    [onChangeWake, onChangeSleep]
  );

  const handlePointerDown = (
    handle: 'wake' | 'sleep',
    e: React.PointerEvent<SVGGElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(handle);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore capture errors in synthetic test environments
    }
    updateFromClientPoint(e.clientX, e.clientY, handle);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    e.preventDefault();
    updateFromClientPoint(e.clientX, e.clientY, dragging);
  };

  const handlePointerUp = () => {
    if (dragging) setDragging(null);
  };

  return (
    <div
      data-testid="sleep-day-night-slider"
      className="rounded-[24px] bg-white dark:bg-[#17192E] border border-[#E7E3FA] dark:border-[#2C2F54] p-4 space-y-3 shadow-2xs"
    >
      {/* Interactive 24-Hour Day & Night Circular Dial */}
      <div className="flex flex-col items-center">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className="w-[228px] h-[228px] sm:w-[244px] sm:h-[244px] select-none touch-none overflow-visible"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          role="group"
          aria-label="Day and night wake and sleep circular slider"
        >
          <defs>
            <linearGradient id="prioritizeDayArc" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FDE084" />
              <stop offset="55%" stopColor="#FBC94A" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
            <linearGradient id="prioritizeNightArc" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#3B2CB8" />
              <stop offset="100%" stopColor="#6B58F3" />
            </linearGradient>
          </defs>

          {/* Soft Outer Ambient Halo */}
          <circle cx={CX} cy={CY} r={RADIUS + 18} fill="#F7F6FF" />

          {/* Subtle Inner Clock Face */}
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS - 18}
            fill="#FFFFFF"
            stroke="#ECE8FB"
            strokeWidth="1.5"
          />

          {/* 24-Hour Tick Marks */}
          {Array.from({ length: 24 }).map((_, hour) => {
            const ptInner = clockMinutesToDialPoint(CX, CY, RADIUS - 15, hour * 60);
            const ptOuter = clockMinutesToDialPoint(
              CX,
              CY,
              hour % 6 === 0 ? RADIUS - 8 : RADIUS - 11,
              hour * 60
            );
            return (
              <line
                key={hour}
                x1={ptInner.x}
                y1={ptInner.y}
                x2={ptOuter.x}
                y2={ptOuter.y}
                stroke={hour % 6 === 0 ? '#9D95DB' : '#DDD8F7'}
                strokeWidth={hour % 6 === 0 ? 2 : 1.2}
                strokeLinecap="round"
              />
            );
          })}

          {/* Base Track */}
          <circle
            cx={CX}
            cy={CY}
            r={RADIUS}
            fill="none"
            stroke="#EAE6FB"
            strokeWidth="18"
          />

          {/* Sleep / Night Arc (Indigo) */}
          <path
            d={nightArcPath}
            fill="none"
            stroke="url(#prioritizeNightArc)"
            strokeWidth="18"
            strokeLinecap="round"
          />

          {/* Awake / Day Arc (Sunbeam Gold) */}
          <path
            d={dayArcPath}
            fill="none"
            stroke="url(#prioritizeDayArc)"
            strokeWidth="18"
            strokeLinecap="round"
          />

          {/* Cardinal Time Markers */}
          <text
            x={CX}
            y={CY - RADIUS + 28}
            textAnchor="middle"
            className="fill-[#7A7C98] text-[9px] font-extrabold"
          >
            12 PM
          </text>
          <text
            x={CX}
            y={CY + RADIUS - 21}
            textAnchor="middle"
            className="fill-[#7A7C98] text-[9px] font-extrabold"
          >
            12 AM
          </text>
          <text
            x={CX - RADIUS + 34}
            y={CY + 3}
            textAnchor="middle"
            className="fill-[#7A7C98] text-[9px] font-extrabold"
          >
            6 AM
          </text>
          <text
            x={CX + RADIUS - 34}
            y={CY + 3}
            textAnchor="middle"
            className="fill-[#7A7C98] text-[9px] font-extrabold"
          >
            6 PM
          </text>

          {/* Center Summary Readout */}
          <text
            x={CX}
            y={CY - 8}
            textAnchor="middle"
            className="fill-[#1A1B2E] text-[15px] font-extrabold"
          >
            {metrics.awakeHoursLabel} day
          </text>
          <text
            x={CX}
            y={CY + 10}
            textAnchor="middle"
            className="fill-[#5B4BE7] text-[11px] font-bold"
          >
            {metrics.sleepHoursLabel} sleep
          </text>
          <text
            x={CX}
            y={CY + 24}
            textAnchor="middle"
            className="fill-[#8A8CA8] text-[9px] font-semibold"
          >
            Drag Sun or Moon
          </text>

          {/* Draggable WAKE (Sun) Handle */}
          <g
            transform={`translate(${wakePoint.x}, ${wakePoint.y})`}
            onPointerDown={(e) => handlePointerDown('wake', e)}
            className="cursor-grab active:cursor-grabbing"
            role="slider"
            aria-label="Wake up time"
            aria-valuemin={0}
            aria-valuemax={1435}
            aria-valuenow={wakeMinutes}
            tabIndex={0}
          >
            <circle
              r={dragging === 'wake' ? 18 : 15}
              fill="#FFFFFF"
              stroke="#F59E0B"
              strokeWidth="3"
              className="transition-all"
            />
            <g transform="translate(-7, -7)">
              <Sun width={14} height={14} color="#D97706" strokeWidth={2.5} />
            </g>
          </g>

          {/* Draggable SLEEP (Moon) Handle */}
          <g
            transform={`translate(${sleepPoint.x}, ${sleepPoint.y})`}
            onPointerDown={(e) => handlePointerDown('sleep', e)}
            className="cursor-grab active:cursor-grabbing"
            role="slider"
            aria-label="Sleep time"
            aria-valuemin={0}
            aria-valuemax={1435}
            aria-valuenow={sleepMinutes}
            tabIndex={0}
          >
            <circle
              r={dragging === 'sleep' ? 18 : 15}
              fill="#4332C8"
              stroke="#FFFFFF"
              strokeWidth="3"
              className="transition-all"
            />
            <g transform="translate(-7, -7)">
              <Moon width={14} height={14} color="#FDE084" strokeWidth={2.5} />
            </g>
          </g>
        </svg>
      </div>

      {/* Crisp Wake & Bedtime Fine-Tune Steppers */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-[#FFF9EB] border border-[#F5E0A8] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#9E5B08]">
              <Sun className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <span>Wake</span>
            </span>
            <span className="text-xs font-extrabold text-[#1A1B2E] tabular-nums whitespace-nowrap">
              {formatMinutesTo12h(wakeMinutes)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              aria-label="Wake up 15 minutes earlier"
              onClick={() => onChangeWake(normalizeClockMinutes(wakeMinutes - 15))}
              className="min-h-[30px] rounded-lg bg-white hover:bg-[#FEF2D1] border border-[#F2DAA0] text-[#9E5B08] flex items-center justify-center transition cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Wake up 15 minutes later"
              onClick={() => onChangeWake(normalizeClockMinutes(wakeMinutes + 15))}
              className="min-h-[30px] rounded-lg bg-white hover:bg-[#FEF2D1] border border-[#F2DAA0] text-[#9E5B08] flex items-center justify-center transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F4F1FF] border border-[#DFDAFA] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#4332C8] shrink-0">
              <Moon className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
              <span>Sleep</span>
            </span>
            <span className="text-xs font-extrabold text-[#1A1B2E] tabular-nums whitespace-nowrap">
              {formatMinutesTo12h(sleepMinutes)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1">
            <button
              type="button"
              aria-label="Bedtime 15 minutes earlier"
              onClick={() => onChangeSleep(normalizeClockMinutes(sleepMinutes - 15))}
              className="min-h-[30px] rounded-lg bg-white hover:bg-[#ECE8FF] border border-[#D8D1FA] text-[#4332C8] flex items-center justify-center transition cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label="Bedtime 15 minutes later"
              onClick={() => onChangeSleep(normalizeClockMinutes(sleepMinutes + 15))}
              className="min-h-[30px] rounded-lg bg-white hover:bg-[#ECE8FF] border border-[#D8D1FA] text-[#4332C8] flex items-center justify-center transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
