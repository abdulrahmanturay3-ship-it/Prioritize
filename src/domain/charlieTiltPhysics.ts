/**
 * Pure deterministic 2D tilt-slide & idle-sleep physics for Charlie Blue.
 * Models Charlie's floating robot head sliding smoothly across a tilted phone
 * screen like a polished puck on a tilted table, with deadzone stability,
 * soft friction damping, gentle edge rebound, and tilt-linked roll angle.
 */

export interface CharlieTiltBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface CharlieTiltPhysicsState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tiltRollDeg: number;
  isSliding: boolean;
}

export interface CharlieTiltStepInput {
  state: CharlieTiltPhysicsState;
  /** Left/right tilt in degrees (DeviceOrientation gamma: -90..90; + = tilted right) */
  gammaDeg: number;
  /** Front/back tilt in degrees relative to comfortable holding angle (~38 deg) */
  betaDeg: number;
  /** Elapsed frame time in seconds (clamped for stability) */
  dtSec: number;
  bounds: CharlieTiltBounds;
  /** Resting ergonomic tilt angle in degrees (default ~38° held in hand) */
  neutralBetaDeg?: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createInitialTiltState(): CharlieTiltPhysicsState {
  return {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    tiltRollDeg: 0,
    isSliding: false,
  };
}

/**
 * Steps Charlie's table-slide physics forward by `dtSec`.
 * - Ignores tiny hand tremor inside a ±7° deadzone so Charlie rests steadily.
 * - Accelerates smoothly down the slope when tilted past the deadzone.
 * - Damps velocity smoothly and rebounds gently off viewport borders.
 */
export function stepCharlieTiltSlide(input: CharlieTiltStepInput): CharlieTiltPhysicsState {
  const { state, bounds } = input;
  const dt = clamp(Number.isFinite(input.dtSec) ? input.dtSec : 0.016, 0.004, 0.05);
  const neutralBeta = input.neutralBetaDeg ?? 38;

  const rawGamma = Number.isFinite(input.gammaDeg) ? clamp(input.gammaDeg, -65, 65) : 0;
  const rawBetaDelta = Number.isFinite(input.betaDeg)
    ? clamp(input.betaDeg - neutralBeta, -55, 55)
    : 0;

  const deadzone = 7;
  const effGamma =
    Math.abs(rawGamma) <= deadzone
      ? 0
      : Math.sign(rawGamma) * (Math.abs(rawGamma) - deadzone);
  const effBeta =
    Math.abs(rawBetaDelta) <= deadzone
      ? 0
      : Math.sign(rawBetaDelta) * (Math.abs(rawBetaDelta) - deadzone);

  // Gravity acceleration along the tilted "table" surface (px/s^2)
  const gravityGain = 22;
  const ax = effGamma * gravityGain;
  const ay = effBeta * gravityGain;

  // Viscous friction keeps motion silky & controllable (never frantic)
  const damping = Math.exp(-3.4 * dt);
  let vx = (state.vx + ax * dt) * damping;
  let vy = (state.vy + ay * dt) * damping;

  const maxSpeed = 420;
  const speed = Math.hypot(vx, vy);
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed;
    vx *= scale;
    vy *= scale;
  }

  let x = state.x + vx * dt;
  let y = state.y + vy * dt;

  // Soft viewport edge containment with subtle cushion rebound
  if (x < bounds.minX) {
    x = bounds.minX;
    vx = Math.abs(vx) * 0.22;
  } else if (x > bounds.maxX) {
    x = bounds.maxX;
    vx = -Math.abs(vx) * 0.22;
  }

  if (y < bounds.minY) {
    y = bounds.minY;
    vy = Math.abs(vy) * 0.22;
  } else if (y > bounds.maxY) {
    y = bounds.maxY;
    vy = -Math.abs(vy) * 0.22;
  }

  // Stop microscopic floating-point drift when settled
  if (Math.abs(vx) < 1.5 && effGamma === 0) vx = 0;
  if (Math.abs(vy) < 1.5 && effBeta === 0) vy = 0;

  const tiltRollDeg = Number(clamp(vx * 0.045 + effGamma * 0.16, -16, 16).toFixed(1));
  const isSliding = Math.hypot(vx, vy) > 22;

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    vx: Number(vx.toFixed(2)),
    vy: Number(vy.toFixed(2)),
    tiltRollDeg,
    isSliding,
  };
}

export type CharlieIdleLifecycle = 'active' | 'sitting_low' | 'sleeping';

/**
 * Pure idle-rest lifecycle:
 * - 0..12s since last user interaction → 'active'
 * - 12..28s untouched → 'sitting_low' (settles calmly onto the bottom edge)
 * - 28s+ untouched → 'sleeping' (closes glowing LED eyes with zZz thought icon)
 */
export function resolveCharlieIdleLifecycle(
  idleMs: number,
  options?: { sitAfterMs?: number; sleepAfterMs?: number }
): CharlieIdleLifecycle {
  const safeIdle = Number.isFinite(idleMs) ? Math.max(0, idleMs) : 0;
  const sitAfter = options?.sitAfterMs ?? 12_000;
  const sleepAfter = options?.sleepAfterMs ?? 28_000;
  if (safeIdle >= sleepAfter) return 'sleeping';
  if (safeIdle >= sitAfter) return 'sitting_low';
  return 'active';
}
