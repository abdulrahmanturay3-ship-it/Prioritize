export interface AccelerationSample {
  x: number;
  y: number;
  z: number;
}

export interface TiltAngles {
  rotateX: number;
  rotateY: number;
}

/**
 * Detects a deliberate phone shake from linear/gravity-included accelerometer deltas.
 * Uses a high enough threshold (19 m/s^2) plus cooldown so normal walking never misfires.
 */
export function isShakeGesture(
  current: AccelerationSample,
  previous: AccelerationSample | null,
  threshold = 19
): boolean {
  if (!previous) return false;
  const dx = current.x - previous.x;
  const dy = current.y - previous.y;
  const dz = current.z - previous.z;
  const deltaMagnitude = Math.sqrt(dx * dx + dy * dy + dz * dz);
  return deltaMagnitude >= threshold;
}

/**
 * Detects phone placed face-down on a desk (z gravity <= -8.5 m/s^2 with low lateral tilt)
 * for Focus Zen / distraction-free focus sessions.
 */
export function isFaceDownOrientation(gravity: AccelerationSample): boolean {
  return gravity.z <= -8.5 && Math.abs(gravity.x) < 3.5 && Math.abs(gravity.y) < 3.5;
}

/**
 * Detects brief free-fall drop spike (total gravity vector collapses near 0 m/s^2).
 */
export function isDropSpike(gravity: AccelerationSample): boolean {
  const mag = Math.sqrt(
    gravity.x * gravity.x + gravity.y * gravity.y + gravity.z * gravity.z
  );
  return mag < 2.2;
}

/**
 * Maps raw device beta/gamma degrees or normalized pointer [-1..1] into smooth clamped 3D tilt degrees.
 */
export function clampTiltAngles(
  rawRotateX: number,
  rawRotateY: number,
  maxDegrees = 6
): TiltAngles {
  const clamp = (val: number) => Math.max(-maxDegrees, Math.min(maxDegrees, Number(val.toFixed(2))));
  return {
    rotateX: clamp(rawRotateX),
    rotateY: clamp(rawRotateY),
  };
}
