import type { PeakFocus, ScheduleBlock } from './types.ts';
import { formatLocalDateKey } from './scheduler.ts';

/**
 * Normalizes any minute value into [0, 1439] (24-hour clock).
 */
export function normalizeClockMinutes(minutes: number): number {
  const rounded = Math.round(minutes);
  return ((rounded % 1440) + 1440) % 1440;
}

/**
 * Snaps any clock minute value to the nearest step (default 15 minutes).
 */
export function snapClockMinutes(minutes: number, stepMinutes = 15): number {
  const step = Math.max(1, stepMinutes);
  const snapped = Math.round(minutes / step) * step;
  return normalizeClockMinutes(snapped);
}

/**
 * Maps 24-hour clock minutes to a dial angle in degrees where:
 * - 12:00 PM (720) = 0 deg (12 o'clock / top, midday sun)
 * - 06:00 PM (1080) = 90 deg (3 o'clock / right, sunset)
 * - 12:00 AM (0) = 180 deg (6 o'clock / bottom, midnight)
 * - 03:00 AM (180) = 225 deg (7:30 o'clock / lower-left)
 * - 06:00 AM (360) = 270 deg (9 o'clock / left, sunrise)
 */
export function clockMinutesToDialAngleDeg(minutes: number): number {
  const norm = normalizeClockMinutes(minutes);
  const shifted = (norm - 720 + 1440) % 1440;
  return (shifted / 1440) * 360;
}

/**
 * Converts a dial angle (0 = top / 12 PM, clockwise) back to snapped 24-hour clock minutes.
 */
export function dialAngleDegToClockMinutes(angleDeg: number, stepMinutes = 15): number {
  const normDeg = ((angleDeg % 360) + 360) % 360;
  const minutesFromNoon = (normDeg / 360) * 1440;
  return snapClockMinutes(minutesFromNoon + 720, stepMinutes);
}

/**
 * Converts a 2D point (px, py) around center (cx, cy) into a 24-hour clock minute value.
 */
export function pointToClockMinutes(
  cx: number,
  cy: number,
  px: number,
  py: number,
  stepMinutes = 15
): number {
  const dx = px - cx;
  const dy = py - cy;
  // atan2(dx, -dy) gives 0 rad at top (12 o'clock), increasing clockwise
  const rad = Math.atan2(dx, -dy);
  const deg = (rad * 180) / Math.PI;
  return dialAngleDegToClockMinutes(deg, stepMinutes);
}

/**
 * Returns (x, y) coordinates on a circle for a given 24-hour clock minute value.
 */
export function clockMinutesToDialPoint(
  cx: number,
  cy: number,
  radius: number,
  minutes: number
): { x: number; y: number } {
  const deg = clockMinutesToDialAngleDeg(minutes);
  const rad = ((deg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

/**
 * Builds an SVG arc path sweeping clockwise from startMinutes to endMinutes
 * around (cx, cy) with given radius. Properly wraps across midnight (e.g. 7 AM -> 3 AM).
 */
export function describeClockwiseDialArc(
  cx: number,
  cy: number,
  radius: number,
  startMinutes: number,
  endMinutes: number
): string {
  const s = normalizeClockMinutes(startMinutes);
  const e = normalizeClockMinutes(endMinutes);
  let span = e - s;
  if (span <= 0) span += 1440;
  // Prevent degenerate 360-deg full-circle SVG arc collapse
  const safeSpan = Math.max(15, Math.min(1425, span));
  const safeEnd = normalizeClockMinutes(s + safeSpan);

  const startPt = clockMinutesToDialPoint(cx, cy, radius, s);
  const endPt = clockMinutesToDialPoint(cx, cy, radius, safeEnd);
  const largeArcFlag = safeSpan > 720 ? 1 : 0;

  return `M ${startPt.x.toFixed(2)} ${startPt.y.toFixed(2)} A ${radius} ${radius} 0 ${largeArcFlag} 1 ${endPt.x.toFixed(2)} ${endPt.y.toFixed(2)}`;
}

/**
 * Computes recommended active start/end hours matching the user's selected Peak Energy time.
 * Selecting Evening shifts the active window cleanly into afternoon/evening instead of staying at 10 AM.
 */
export function getRecommendedHoursForPeak(peak: PeakFocus): {
  workStartMinutes: number;
  workEndMinutes: number;
} {
  if (peak === 'MORNING') {
    return { workStartMinutes: 480, workEndMinutes: 960 }; // 8:00 AM - 4:00 PM
  }
  if (peak === 'MIDDAY') {
    return { workStartMinutes: 600, workEndMinutes: 1080 }; // 10:00 AM - 6:00 PM
  }
  return { workStartMinutes: 780, workEndMinutes: 1320 }; // 1:00 PM - 10:00 PM
}

/**
 * Finds the next chronological uncompleted scheduled block on the given date
 * so completing one task automatically queues and starts the next one.
 */
export function findNextScheduledBlockForAutoAdvance(
  blocks: ScheduleBlock[],
  completedBlockId: string,
  todayKey: string
): ScheduleBlock | null {
  const completedBlock = blocks.find((b) => b.id === completedBlockId);
  const completedStartMs = completedBlock ? new Date(completedBlock.startAt).getTime() : 0;

  const candidates = blocks
    .filter((b) => {
      if (b.id === completedBlockId) return false;
      if (b.status === 'COMPLETED' || b.status === 'CANCELLED') return false;
      return formatLocalDateKey(new Date(b.startAt).getTime()) === todayKey;
    })
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());

  if (candidates.length === 0) return null;

  // Prefer the first upcoming task at or after the completed task's start time;
  // otherwise fall back to the earliest remaining task today.
  const upcoming = candidates.find(
    (b) => new Date(b.startAt).getTime() >= completedStartMs
  );
  return upcoming ?? candidates[0];
}
