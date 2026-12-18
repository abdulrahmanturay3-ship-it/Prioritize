import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clampTiltAngles,
  isDropSpike,
  isFaceDownOrientation,
  isShakeGesture,
  type AccelerationSample,
  type TiltAngles,
} from '../domain/devicePhysics';

interface UseDevicePhysicsOptions {
  enableShake: boolean;
  enableTilt: boolean;
  enableFaceDownZen: boolean;
  onShake?: () => void;
  onFaceDownChange?: (faceDown: boolean) => void;
  onDropDetected?: () => void;
}

export interface DevicePhysicsState {
  tilt: TiltAngles;
  isFaceDown: boolean;
  sensorPermission: 'granted' | 'prompt' | 'denied' | 'unsupported';
  requestMotionPermission: () => Promise<boolean>;
  triggerSimulatedShake: () => void;
}

type MotionEventConstructorWithPermission = typeof DeviceMotionEvent & {
  requestPermission?: () => Promise<'granted' | 'denied'>;
};

/**
 * Safe, permission-aware mobile sensor & physics hook:
 * - Shake-to-Quick-Add via DeviceMotionEvent (debounced 1.8s)
 * - 3D Tilt Depth via DeviceOrientationEvent (clamped to +-6 deg)
 * - Face-Down Focus Zen & Drop Protection via gravity vector
 */
export function useDevicePhysics(options: UseDevicePhysicsOptions): DevicePhysicsState {
  const {
    enableShake,
    enableTilt,
    enableFaceDownZen,
    onShake,
    onFaceDownChange,
    onDropDetected,
  } = options;

  const [tilt, setTilt] = useState<TiltAngles>({ rotateX: 0, rotateY: 0 });
  const [isFaceDown, setIsFaceDown] = useState(false);
  const [sensorPermission, setSensorPermission] = useState<
    'granted' | 'prompt' | 'denied' | 'unsupported'
  >(() => {
    if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') {
      return 'unsupported';
    }
    const ctor = DeviceMotionEvent as MotionEventConstructorWithPermission;
    return typeof ctor.requestPermission === 'function' ? 'prompt' : 'granted';
  });

  const prevAccelRef = useRef<AccelerationSample | null>(null);
  const lastShakeAtRef = useRef<number>(0);
  const lastDropAtRef = useRef<number>(0);
  const faceDownRef = useRef<boolean>(false);

  const callbacksRef = useRef({ onShake, onFaceDownChange, onDropDetected });
  callbacksRef.current = { onShake, onFaceDownChange, onDropDetected };

  const requestMotionPermission = useCallback(async () => {
    if (typeof window === 'undefined' || typeof DeviceMotionEvent === 'undefined') {
      setSensorPermission('unsupported');
      return false;
    }
    const ctor = DeviceMotionEvent as MotionEventConstructorWithPermission;
    if (typeof ctor.requestPermission === 'function') {
      try {
        const res = await ctor.requestPermission();
        setSensorPermission(res === 'granted' ? 'granted' : 'denied');
        return res === 'granted';
      } catch {
        setSensorPermission('denied');
        return false;
      }
    }
    setSensorPermission('granted');
    return true;
  }, []);

  const triggerSimulatedShake = useCallback(() => {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([25, 30, 25]);
    }
    callbacksRef.current.onShake?.();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || sensorPermission !== 'granted') return;
    if (!enableShake && !enableFaceDownZen) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity;
      if (!acc || acc.x == null || acc.y == null || acc.z == null) return;
      const sample: AccelerationSample = { x: acc.x, y: acc.y, z: acc.z };
      const now = Date.now();

      if (enableShake && now - lastShakeAtRef.current > 1800) {
        if (isShakeGesture(sample, prevAccelRef.current)) {
          lastShakeAtRef.current = now;
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate([25, 30, 25]);
          }
          callbacksRef.current.onShake?.();
        }
      }

      if (enableFaceDownZen) {
        const nextFaceDown = isFaceDownOrientation(sample);
        if (nextFaceDown !== faceDownRef.current) {
          faceDownRef.current = nextFaceDown;
          setIsFaceDown(nextFaceDown);
          callbacksRef.current.onFaceDownChange?.(nextFaceDown);
        }

        if (now - lastDropAtRef.current > 3500 && isDropSpike(sample)) {
          lastDropAtRef.current = now;
          callbacksRef.current.onDropDetected?.();
        }
      }

      prevAccelRef.current = sample;
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [enableShake, enableFaceDownZen, sensorPermission]);

  useEffect(() => {
    if (typeof window === 'undefined' || sensorPermission !== 'granted' || !enableTilt) {
      setTilt((prev) => (prev.rotateX === 0 && prev.rotateY === 0 ? prev : { rotateX: 0, rotateY: 0 }));
      return;
    }

    let lastUpdateAt = 0;
    let lastTilt: TiltAngles = { rotateX: 0, rotateY: 0 };

    const handleOrientation = (event: DeviceOrientationEvent) => {
      if (event.beta == null || event.gamma == null) return;
      const now = Date.now();
      if (now - lastUpdateAt < 150) return;
      // Neutral holding angle is around beta = 45 deg
      const rawX = (event.beta - 45) * 0.14;
      const rawY = event.gamma * 0.18;
      const next = clampTiltAngles(rawX, rawY, 6);
      if (
        Math.abs(next.rotateX - lastTilt.rotateX) < 0.25 &&
        Math.abs(next.rotateY - lastTilt.rotateY) < 0.25
      ) {
        return;
      }
      lastUpdateAt = now;
      lastTilt = next;
      setTilt(next);
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => window.removeEventListener('deviceorientation', handleOrientation);
  }, [enableTilt, sensorPermission]);

  return {
    tilt,
    isFaceDown,
    sensorPermission,
    requestMotionPermission,
    triggerSimulatedShake,
  };
}
