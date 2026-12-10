import React, { useEffect, useId, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { EASE_PREMIUM, SPRING_BOUNCE, SPRING_SNAPPY, triggerHaptic } from '../lib/microInteractions';
import { playSfx } from '../lib/appSfx';
import {
  computeCharlieSparkLag,
  type CharlieGazeDirection,
  type CharlieThoughtIcon,
} from '../domain/charlieBehavior';

export type CharlieMood =
  | 'greeting'
  | 'sitting'
  | 'walking'
  | 'ringing'
  | 'peeking'
  | 'empathy'
  | 'thinking'
  | 'celebrating'
  | 'listening'
  | 'inspecting'
  | 'dizzy'
  | 'excited'
  | 'sleepy'
  | 'focused'
  | 'pondering'
  | 'affectionate'
  | 'proud'
  | 'confused'
  | 'angry'
  | 'shock'
  | 'hurry';

interface CharlieBlueProps {
  mood?: CharlieMood;
  size?: number;
  lookAt?: CharlieGazeDirection;
  /** Continuous normalized gaze vector in [-1, 1] for live cursor/tap/input tracking */
  gazeVector?: { x: number; y: number } | null;
  /** Locks head proportions & shell colors smoothly while user drags Charlie across screen */
  isDragging?: boolean;
  /** Optional physical tilt roll angle from device orientation sliding */
  tiltRollDeg?: number;
  interactive?: boolean;
  onTap?: () => void;
  /** Triggered when the user holds / gently pets Charlie Blue (~420ms press) */
  onPet?: () => void;
  className?: string;
  ariaLabel?: string;
}

const GAZE_OFFSETS: Record<CharlieGazeDirection, { x: number; y: number }> = {
  center: { x: 0, y: 0 },
  left: { x: -4.4, y: 0 },
  right: { x: 4.4, y: 0 },
  up: { x: 0, y: -3.2 },
  down: { x: 0, y: 3.2 },
};

const THINKING_SACCADES: Array<{ x: number; y: number }> = [
  { x: -3.2, y: -2.8 },
  { x: 2.8, y: -3.0 },
  { x: -1.4, y: -2.0 },
  { x: 3.4, y: -1.4 },
];

const SPARK_SPRING = {
  type: 'spring' as const,
  stiffness: 190,
  damping: 18,
  mass: 0.75,
};

/**
 * Custom mini SVG micro-icon badge displayed inside Charlie Blue's thought cloud
 * (exclamation, question, shock, angry, happy, excited, finished green tick,
 * hurry-up clock, sleepy moon, dizzy spiral).
 */
export const CharlieMicroIcon: React.FC<{
  icon: CharlieThoughtIcon;
  size?: number;
}> = ({ icon, size = 18 }) => {
  switch (icon) {
    case 'finished':
      return (
        <span
          data-testid="charlie-micro-icon-finished"
          className="w-6 h-6 rounded-lg bg-[#22C55E]/20 border border-[#4ADE80]/55 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M4.5 10.5L8.2 14.2L15.6 6.2"
              stroke="#4ADE80"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      );

    case 'hurry':
      return (
        <span
          data-testid="charlie-micro-icon-hurry"
          className="w-6 h-6 rounded-lg bg-[#FBC94A]/20 border border-[#FBC94A]/55 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="10" cy="11" r="6.2" stroke="#FBC94A" strokeWidth="1.9" />
            <path d="M10 7.6V11L12.6 12.6" stroke="#FFE484" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M7.5 3H12.5" stroke="#FBC94A" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
      );

    case 'exclamation':
      return (
        <span
          data-testid="charlie-micro-icon-exclamation"
          className="w-6 h-6 rounded-lg bg-[#FBC94A]/20 border border-[#FBC94A]/55 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path d="M10 4V11.2" stroke="#FBC94A" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="10" cy="15.4" r="1.6" fill="#FFE484" />
          </svg>
        </span>
      );

    case 'question':
      return (
        <span
          data-testid="charlie-micro-icon-question"
          className="w-6 h-6 rounded-lg bg-[#818CF8]/22 border border-[#A5B4FC]/50 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M7.2 7.2C7.2 5.4 8.5 4.2 10.2 4.2C11.9 4.2 13.1 5.3 13.1 6.8C13.1 8.1 12.1 8.9 11 9.5C10.2 10 10 10.5 10 11.4"
              stroke="#FFE484"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
            <circle cx="10" cy="14.9" r="1.4" fill="#FFE484" />
          </svg>
        </span>
      );

    case 'shock':
      return (
        <span
          data-testid="charlie-micro-icon-shock"
          className="w-6 h-6 rounded-lg bg-[#FBC94A]/22 border border-[#FBC94A]/55 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M11.2 2.8L5.6 10.8H10L8.8 17.2L14.4 9.2H10L11.2 2.8Z"
              fill="#FFE484"
              stroke="#FBC94A"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      );

    case 'angry':
      return (
        <span
          data-testid="charlie-micro-icon-angry"
          className="w-6 h-6 rounded-lg bg-[#FB7185]/20 border border-[#FB7185]/50 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M6.2 6.2C8 8 8 9.2 6.2 11M13.8 6.2C12 8 12 9.2 13.8 11M7 14C8.8 12.2 11.2 12.2 13 14M7 4C8.8 5.8 11.2 5.8 13 4"
              stroke="#FB7185"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </span>
      );

    case 'dizzy':
      return (
        <span
          data-testid="charlie-micro-icon-dizzy"
          className="w-6 h-6 rounded-lg bg-[#818CF8]/22 border border-[#A5B4FC]/50 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M10 10C10 8.5 12 8.5 12 10C12 12.2 8 12.2 8 10C8 7 13.5 7 13.5 10C13.5 13.8 6.5 13.8 6.5 10C6.5 5.6 15 5.6 15 10"
              stroke="#C7D2FE"
              strokeWidth="1.7"
              strokeLinecap="round"
            />
          </svg>
        </span>
      );

    case 'sleep':
      return (
        <span
          data-testid="charlie-micro-icon-sleep"
          className="w-6 h-6 rounded-lg bg-[#818CF8]/20 border border-[#A5B4FC]/45 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M12.6 4.4C9.5 4.4 7 6.9 7 10C7 13.1 9.5 15.6 12.6 15.6C13.9 15.6 15.1 15.1 16 14.3C15.1 14.5 14.1 14.4 13.2 13.9C11.2 12.9 10.4 10.4 11.3 8.3C11.8 7 12.9 6.1 14.1 5.7C13.6 4.9 13.1 4.4 12.6 4.4Z"
              fill="#FBC94A"
            />
          </svg>
        </span>
      );

    case 'excited':
      return (
        <span
          data-testid="charlie-micro-icon-excited"
          className="w-6 h-6 rounded-lg bg-[#FBC94A]/20 border border-[#FBC94A]/50 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M10 3.2L11.7 8.3L16.8 10L11.7 11.7L10 16.8L8.3 11.7L3.2 10L8.3 8.3Z"
              fill="#FFE484"
            />
          </svg>
        </span>
      );

    case 'happy':
    default:
      return (
        <span
          data-testid="charlie-micro-icon-happy"
          className="w-6 h-6 rounded-lg bg-[#5B4BE7]/25 border border-[#A5B4FC]/50 flex items-center justify-center shrink-0"
        >
          <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <path
              d="M10 4L11.4 8.2L15.6 9.6L11.4 11L10 15.2L8.6 11L4.4 9.6L8.6 8.2Z"
              fill="#FBC94A"
            />
          </svg>
        </span>
      );
  }
};

/**
 * Charlie Blue — Pure Floating Robot Head Companion (Zero hands, zero feet, zero mouth).
 * Sculpted obsidian-indigo visor helmet + hyper-expressive glowing LED robot eyes +
 * floating golden North-Star spark + custom floating micro-icon reactions.
 * Size and shell colors stay 100% locked while dragging across the screen.
 */
export const CharlieBlue: React.FC<CharlieBlueProps> = ({
  mood = 'greeting',
  size = 64,
  lookAt,
  gazeVector = null,
  isDragging = false,
  tiltRollDeg = 0,
  interactive = true,
  onTap,
  onPet,
  className = '',
  ariaLabel = 'Charlie Blue, your AI companion',
}) => {
  const uid = useId().replace(/:/g, '');
  const shellGradId = `cb-head-${uid}`;
  const visorGradId = `cb-visor-${uid}`;
  const rimGradId = `cb-rim-${uid}`;
  const sparkGradId = `cb-spark-${uid}`;

  const prefersReducedMotion = useReducedMotion();
  const [tapExcited, setTapExcited] = useState(false);
  const [localPetting, setLocalPetting] = useState(false);
  const [blinking, setBlinking] = useState(false);
  const [autoGaze, setAutoGaze] = useState<CharlieGazeDirection>('center');
  const [saccadeIdx, setSaccadeIdx] = useState(0);

  const tapExcitedTimerRef = useRef<number | null>(null);
  const localPetTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const petTriggeredOnPressRef = useRef(false);

  useEffect(() => {
    return () => {
      if (tapExcitedTimerRef.current) window.clearTimeout(tapExcitedTimerRef.current);
      if (localPetTimerRef.current) window.clearTimeout(localPetTimerRef.current);
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // Natural lifelike LED eye blink with occasional double-blink
  useEffect(() => {
    if (prefersReducedMotion) return;
    let t1: number | undefined;
    let t2: number | undefined;
    let t3: number | undefined;
    let t4: number | undefined;

    const schedule = () => {
      const waitMs = 2800 + Math.floor(Math.random() * 2400);
      t1 = window.setTimeout(() => {
        setBlinking(true);
        const doDouble = Math.random() < 0.28;
        t2 = window.setTimeout(() => {
          setBlinking(false);
          if (doDouble) {
            t3 = window.setTimeout(() => {
              setBlinking(true);
              t4 = window.setTimeout(() => {
                setBlinking(false);
                schedule();
              }, 95);
            }, 85);
          } else {
            schedule();
          }
        }, 110);
      }, waitMs);
    };

    schedule();
    return () => {
      if (t1) window.clearTimeout(t1);
      if (t2) window.clearTimeout(t2);
      if (t3) window.clearTimeout(t3);
      if (t4) window.clearTimeout(t4);
    };
  }, [prefersReducedMotion]);

  // Autonomous subtle curious eye glances when idle
  useEffect(() => {
    if (lookAt || gazeVector) return;
    const directions: CharlieGazeDirection[] = [
      'center',
      'left',
      'center',
      'right',
      'up',
      'center',
    ];
    let idx = 0;
    const id = window.setInterval(() => {
      idx = (idx + 1) % directions.length;
      setAutoGaze(directions[idx]);
    }, 3000);
    return () => window.clearInterval(id);
  }, [lookAt, gazeVector]);

  const effectiveMood: CharlieMood = isDragging
    ? 'sitting'
    : mood === 'dizzy' || mood === 'angry' || mood === 'confused' || mood === 'shock' || mood === 'hurry'
      ? mood
      : mood === 'affectionate' || localPetting
        ? 'affectionate'
        : tapExcited && mood !== 'ringing'
          ? 'excited'
          : mood;

  const isCelebrating = effectiveMood === 'celebrating';
  const isExcited = effectiveMood === 'excited';
  const isDizzy = effectiveMood === 'dizzy';
  const isInspecting = effectiveMood === 'inspecting';
  const isRinging = effectiveMood === 'ringing';
  const isHurry = effectiveMood === 'hurry';
  const isShock = effectiveMood === 'shock';
  const isWalking = effectiveMood === 'walking';
  const isSitting = effectiveMood === 'sitting';
  const isSleepy = effectiveMood === 'sleepy';
  const isListening = effectiveMood === 'listening';
  const isPeeking = effectiveMood === 'peeking';
  const isFocused = effectiveMood === 'focused';
  const isPondering = effectiveMood === 'pondering';
  const isThinking = effectiveMood === 'thinking';
  const isAffectionate = effectiveMood === 'affectionate';
  const isProud = effectiveMood === 'proud';
  const isConfused = effectiveMood === 'confused';
  const isAngry = effectiveMood === 'angry';

  useEffect(() => {
    if (prefersReducedMotion || (!isThinking && !isPondering)) return;
    const id = window.setInterval(() => {
      setSaccadeIdx((prev) => (prev + 1) % THINKING_SACCADES.length);
    }, 1200);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, isThinking, isPondering]);

  const discreteGaze: CharlieGazeDirection =
    lookAt ??
    (isRinging || isShock || isHurry
      ? 'center'
      : isPeeking
        ? 'left'
        : isThinking || isPondering
          ? 'up'
          : isSleepy
            ? 'down'
            : autoGaze);

  const eyeShift =
    (isThinking || isPondering) && !prefersReducedMotion
      ? THINKING_SACCADES[saccadeIdx]
      : gazeVector && !isDizzy && !isCelebrating && !isExcited && !isAffectionate && !isShock
        ? {
            x: Math.max(-5.2, Math.min(5.2, gazeVector.x * 5.2)),
            y: Math.max(-3.6, Math.min(3.6, gazeVector.y * 3.6)),
          }
        : GAZE_OFFSETS[discreteGaze];

  const sparkLag = computeCharlieSparkLag(eyeShift, effectiveMood);

  // Clean head tilt (zero size distortion while dragging!)
  const baseTilt = isDragging
    ? 0
    : isConfused
      ? -12
      : isAngry || isShock
        ? 0
        : isPeeking
          ? -10
          : isPondering
            ? -6
            : isThinking
              ? 7
              : effectiveMood === 'empathy'
                ? -5
                : gazeVector && !isDizzy && !isAffectionate
                  ? Math.max(-6, Math.min(6, gazeVector.x * 6))
                  : 0;

  const combinedTilt = Math.max(-18, Math.min(18, baseTilt + tiltRollDeg));

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerDown = () => {
    if (!interactive || isDragging) return;
    petTriggeredOnPressRef.current = false;
    cancelLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      petTriggeredOnPressRef.current = true;
      triggerHaptic('select');
      playSfx('charliePurr');
      if (onPet) {
        onPet();
      } else {
        setLocalPetting(true);
        if (localPetTimerRef.current) window.clearTimeout(localPetTimerRef.current);
        localPetTimerRef.current = window.setTimeout(() => setLocalPetting(false), 2000);
      }
    }, 440);
  };

  const handleTap = () => {
    if (!interactive || isDragging) return;
    if (petTriggeredOnPressRef.current) {
      petTriggeredOnPressRef.current = false;
      return;
    }
    triggerHaptic('tap');
    playSfx('charlieHappy');
    if (mood !== 'dizzy' && mood !== 'angry' && mood !== 'shock') {
      setTapExcited(true);
      if (tapExcitedTimerRef.current) window.clearTimeout(tapExcitedTimerRef.current);
      tapExcitedTimerRef.current = window.setTimeout(() => setTapExcited(false), 640);
    }
    onTap?.();
  };

  // Smooth float animations — strictly locked to scale=1 when dragging so Charlie NEVER resizes!
  const svgAnimate =
    prefersReducedMotion || isDragging
      ? { y: 0, rotate: combinedTilt, x: 0 }
      : isAngry
        ? { y: [0, -1.5, 0], rotate: [-3.5, 3.5, -3.5], x: [-2, 2, -2] }
        : isShock
          ? { y: [0, -5, 0], rotate: [-4, 4, -4], x: 0 }
          : isHurry || isRinging
            ? { y: [0, -3.5, 0], rotate: [-5, 5, -5], x: 0 }
            : isConfused
              ? { y: [0, -2.4, 0], rotate: [-13, -8, -13], x: 0 }
              : isDizzy
                ? { y: [0, -2, 0], rotate: [-10, 10, -10], x: [-2, 2, -2] }
                : isAffectionate
                  ? { y: [0, -2.8, 0], rotate: [-4, 4, -4], x: 0 }
                  : isCelebrating || isExcited
                    ? { y: [0, -7, 0], rotate: [-4, 4, -4], x: 0 }
                    : isSleepy
                      ? { y: [3.2, 4.4, 3.2], rotate: -4, x: 0 }
                      : isWalking
                        ? { y: [0, -3.5, 0], rotate: [-4, 4, -4], x: 0 }
                        : isSitting
                          ? { y: [2, -0.8, 2], rotate: combinedTilt, x: 0 }
                          : { y: [0, -3, 0], rotate: combinedTilt, x: 0 };

  const svgTransition =
    prefersReducedMotion || isDragging
      ? SPRING_SNAPPY
      : isAngry
        ? { type: 'tween' as const, repeat: Infinity, duration: 0.34, ease: 'easeInOut' as const }
        : isShock
          ? { type: 'tween' as const, repeat: Infinity, duration: 0.44, ease: 'easeInOut' as const }
          : isHurry || isRinging
            ? { type: 'tween' as const, repeat: Infinity, duration: 0.42, ease: 'easeInOut' as const }
            : isConfused
              ? { type: 'tween' as const, repeat: Infinity, duration: 1.9, ease: 'easeInOut' as const }
              : isDizzy
                ? { type: 'tween' as const, repeat: Infinity, duration: 0.56, ease: 'easeInOut' as const }
                : isAffectionate
                  ? { type: 'tween' as const, repeat: Infinity, duration: 0.9, ease: 'easeInOut' as const }
                  : isCelebrating || isExcited
                    ? { type: 'tween' as const, repeat: Infinity, duration: 0.58, ease: 'easeInOut' as const }
                    : isSleepy
                      ? { type: 'tween' as const, repeat: Infinity, duration: 3.4, ease: 'easeInOut' as const }
                      : isWalking
                        ? { type: 'tween' as const, repeat: Infinity, duration: 0.72, ease: 'easeInOut' as const }
                        : {
                            y: {
                              type: 'tween' as const,
                              repeat: Infinity,
                              duration: isFocused ? 3.8 : 2.8,
                              ease: 'easeInOut' as const,
                            },
                            rotate: SPRING_SNAPPY,
                            x: SPRING_SNAPPY,
                          };

  // Crisp LED eye color (never shifts weirdly during drag!)
  const eyeFill = isDragging
    ? '#FFFFFF'
    : isAngry
      ? '#FFE4E6'
      : isCelebrating || isProud
        ? '#DCFCE7'
        : isHurry || isRinging || isShock || isListening || isFocused || isConfused
          ? '#FFF6D1'
          : '#FFFFFF';

  const leftEyeHeight = isFocused
    ? 9.5
    : isAngry
      ? 14
      : isConfused
        ? 19.5
        : isInspecting || isHurry || isRinging
          ? 18.8
          : effectiveMood === 'empathy'
            ? 13.5
            : 16.8;

  const rightEyeHeight = isFocused
    ? 9.5
    : isAngry
      ? 14
      : isConfused
        ? 12
        : isInspecting
          ? 15.8
          : isPondering
            ? 14.6
            : isHurry || isRinging
              ? 18.8
              : effectiveMood === 'empathy'
                ? 13.5
                : 16.8;

  const leftEyeY = isFocused ? 49 : isConfused ? 43 : isAngry ? 47 : isHurry || isRinging ? 43.5 : 45.2;
  const rightEyeY = isFocused ? 49 : isConfused ? 47.5 : isAngry ? 47 : isHurry || isRinging ? 43.5 : 45.2;

  const mascotContent = (
    <>
      {/* Grounded Floating Contact Shadow (soft & subtle, zero distracting color flashes) */}
      <motion.span
        aria-hidden="true"
        animate={
          prefersReducedMotion || isDragging
            ? { scaleX: isDragging ? 0.72 : 1, opacity: isDragging ? 0.14 : 0.22 }
            : isCelebrating || isExcited
              ? { scaleX: [0.92, 0.64, 0.92], opacity: [0.24, 0.11, 0.24] }
              : isSleepy
                ? { scaleX: 1.06, opacity: 0.28 }
                : { scaleX: [1.02, 0.9, 1.02], opacity: [0.24, 0.16, 0.24] }
        }
        transition={{
          repeat: isDragging ? 0 : Infinity,
          duration: isCelebrating || isExcited ? 0.58 : 2.8,
          ease: 'easeInOut',
        }}
        className="pointer-events-none absolute -bottom-0.5 w-[56%] h-[10%] rounded-full bg-[#121325]/32 blur-[2px]"
      />

      {/* PURE FLOATING ROBOT HEAD VECTOR (ZERO HANDS, ZERO FEET, ZERO MOUTH) */}
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 96 96"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        animate={svgAnimate}
        transition={svgTransition}
        style={{ transformOrigin: '48px 54px' }}
        className="relative z-10 overflow-visible"
      >
        <defs>
          <radialGradient id={shellGradId} cx="32%" cy="24%" r="76%">
            <stop offset="0%" stopColor="#3B3E6D" />
            <stop offset="50%" stopColor="#1D1F3C" />
            <stop offset="100%" stopColor="#111226" />
          </radialGradient>
          <linearGradient id={visorGradId} x1="22" y1="34" x2="74" y2="74" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0C0D1D" />
            <stop offset="55%" stopColor="#13152B" />
            <stop offset="100%" stopColor="#1B1E3B" />
          </linearGradient>
          <linearGradient id={rimGradId} x1="16" y1="22" x2="80" y2="82" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#949BFF" stopOpacity="0.82" />
            <stop offset="52%" stopColor="#5B4BE7" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#FBC94A" stopOpacity="0.54" />
          </linearGradient>
          <radialGradient id={sparkGradId} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#FFF9DB" />
            <stop offset="55%" stopColor="#FBC94A" />
            <stop offset="100%" stopColor="#E0940E" />
          </radialGradient>
        </defs>

        {/* === FLOATING MICRO-ICON WATERMARKS AROUND CHARLIE'S HEAD === */}

        {/* Finished the job: Crisp Emerald Green Tick Badge */}
        {(isCelebrating || isProud) && (
          <motion.g
            data-testid="charlie-svg-finished-mark"
            animate={prefersReducedMotion ? { opacity: 1 } : { y: [1.5, -4, 1.5], scale: [0.94, 1.08, 0.94] }}
            transition={{ repeat: Infinity, duration: 1.25, ease: 'easeInOut' }}
            style={{ transformOrigin: '79px 19px' }}
          >
            <circle cx="79" cy="19" r="10" fill="#16A34A" stroke="#86EFAC" strokeWidth="1.8" />
            <path
              d="M74.4 19.3L77.5 22.4L83.8 15.8"
              stroke="#FFFFFF"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </motion.g>
        )}

        {/* Hurry Up / Behind Schedule: Ticking Golden Clock Micro-Icon */}
        {isHurry && (
          <motion.g
            data-testid="charlie-svg-hurry-mark"
            animate={prefersReducedMotion ? { opacity: 1 } : { rotate: [-10, 10, -10], y: [1, -3.5, 1] }}
            transition={{ repeat: Infinity, duration: 0.72, ease: 'easeInOut' }}
            style={{ transformOrigin: '79px 19px' }}
          >
            <circle cx="79" cy="20" r="9.5" fill="#171930" stroke="#FBC94A" strokeWidth="2.2" />
            <path d="M79 15V20L82.5 22" stroke="#FFE484" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M76 8.2H82" stroke="#FBC94A" strokeWidth="2.2" strokeLinecap="round" />
          </motion.g>
        )}

        {/* Exclamation (!) Micro-Icon on Alarm / Ringing */}
        {isRinging && (
          <motion.g
            data-testid="charlie-svg-exclamation-mark"
            animate={prefersReducedMotion ? { opacity: 1 } : { y: [1, -4.5, 1], scale: [0.92, 1.15, 0.92] }}
            transition={{ repeat: Infinity, duration: 0.55, ease: 'easeInOut' }}
            style={{ transformOrigin: '79px 18px' }}
          >
            <path d="M79 8.5V19.2" stroke="#FBC94A" strokeWidth="3.8" strokeLinecap="round" />
            <circle cx="79" cy="25.2" r="2.3" fill="#FFE484" />
          </motion.g>
        )}

        {/* Shock Lightning Bolt Micro-Icon */}
        {isShock && (
          <motion.g
            data-testid="charlie-svg-shock-mark"
            animate={prefersReducedMotion ? { opacity: 1 } : { scale: [0.88, 1.2, 0.88], y: [1, -4, 1] }}
            transition={{ repeat: Infinity, duration: 0.48, ease: 'easeInOut' }}
            style={{ transformOrigin: '79px 18px' }}
          >
            <path
              d="M80.8 7.5L73.5 18.2H79.2L77.4 27.5L85 16.4H79.3L80.8 7.5Z"
              fill="#FFE484"
              stroke="#FBC94A"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </motion.g>
        )}

        {/* Excited Sparkles */}
        {isExcited && (
          <g>
            <motion.path
              d="M16 21L18 16L20 21L25 23L20 25L18 30L16 25L11 23Z"
              fill="#FBC94A"
              animate={prefersReducedMotion ? { opacity: 0.9 } : { scale: [0.7, 1.25, 0.7], opacity: [0.55, 1, 0.55] }}
              transition={{ repeat: Infinity, duration: 0.72, ease: 'easeInOut' }}
              style={{ transformOrigin: '18px 23px' }}
            />
            <motion.circle
              cx="81"
              cy="20"
              r="3.2"
              fill="#818CF8"
              animate={prefersReducedMotion ? { opacity: 0.9 } : { scale: [0.7, 1.25, 0.7], opacity: [0.6, 1, 0.6] }}
              transition={{ repeat: Infinity, duration: 0.72, delay: 0.16, ease: 'easeInOut' }}
              style={{ transformOrigin: '81px 20px' }}
            />
          </g>
        )}

        {/* Affectionate Floating Heart */}
        {isAffectionate && (
          <g>
            <motion.path
              d="M18 25C18 23.4 19.3 22.2 20.8 22.2C21.7 22.2 22.5 22.7 23 23.4C23.5 22.7 24.3 22.2 25.2 22.2C26.7 22.2 28 23.4 28 25C28 27.4 23 30.4 23 30.4C23 30.4 18 27.4 18 25Z"
              fill="#F472B6"
              animate={prefersReducedMotion ? { opacity: 0.9 } : { y: [2, -6.5, 2], scale: [0.88, 1.15, 0.88], opacity: [0.5, 1, 0.5] }}
              transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
              style={{ transformOrigin: '23px 26px' }}
            />
          </g>
        )}

        {/* Confused Floating Golden SVG Question Mark (?) */}
        {isConfused && (
          <motion.g
            data-testid="charlie-svg-confused-mark"
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { y: [1.5, -5, 1.5], rotate: [-6, 8, -6] }
            }
            transition={{ repeat: Infinity, duration: 1.45, ease: 'easeInOut' }}
            style={{ transformOrigin: '79px 18px' }}
          >
            <path
              d="M73.5 14.2C73.5 10.6 76.2 8.2 79.6 8.2C83 8.2 85.4 10.4 85.4 13.4C85.4 16 83.6 17.4 81.4 18.6C79.8 19.5 79.3 20.4 79.3 22.1"
              stroke="#FBC94A"
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="79.3" cy="27.2" r="2.1" fill="#FBC94A" />
          </motion.g>
        )}

        {/* Angry Anime Cross-Mark & Steam Curl */}
        {isAngry && (
          <g data-testid="charlie-svg-angry-mark">
            <motion.g
              animate={
                prefersReducedMotion
                  ? { scale: 1 }
                  : { scale: [0.84, 1.18, 0.84], rotate: [-4, 4, -4] }
              }
              transition={{ repeat: Infinity, duration: 0.52, ease: 'easeInOut' }}
              style={{ transformOrigin: '78px 18px' }}
            >
              <path
                d="M74 12C76.2 14.2 76.2 15.8 74 18M82 12C79.8 14.2 79.8 15.8 82 18M75 21C77.2 18.8 78.8 18.8 81 21M75 9C77.2 11.2 78.8 11.2 81 9"
                stroke="#FB7185"
                strokeWidth="2.5"
                strokeLinecap="round"
                fill="none"
              />
            </motion.g>
            <motion.path
              d="M17 22C14.5 19.5 15 15.8 18 14.2C20 13.2 21 11.2 19.5 9.2"
              stroke="#FDA4AF"
              strokeWidth="2.2"
              strokeLinecap="round"
              fill="none"
              animate={
                prefersReducedMotion
                  ? { opacity: 0.85 }
                  : { y: [1, -4.5, 1], opacity: [0.45, 1, 0.45] }
              }
              transition={{ repeat: Infinity, duration: 0.7, ease: 'easeInOut' }}
            />
          </g>
        )}

        {/* Dizzy Orbiting Golden Stars Halo */}
        {isDizzy && (
          <motion.g
            animate={prefersReducedMotion ? { rotate: 0 } : { rotate: [0, 360] }}
            transition={{ repeat: Infinity, duration: 1.15, ease: 'linear' }}
            style={{ transformOrigin: '48px 16px' }}
          >
            <path
              d="M28 14L29.6 10.5L31.2 14L34.7 15.6L31.2 17.2L29.6 20.7L28 17.2L24.5 15.6Z"
              fill="#FBC94A"
            />
            <path
              d="M64 12L65.4 9L66.8 12L69.8 13.4L66.8 14.8L65.4 17.8L64 14.8L61 13.4Z"
              fill="#FFE484"
            />
            <circle cx="48" cy="7" r="2.6" fill="#818CF8" />
          </motion.g>
        )}

        {/* Sleepy Floating zZz & Crescent */}
        {isSleepy && (
          <motion.g
            animate={prefersReducedMotion ? { opacity: 0.85 } : { y: [0, -4, 0], opacity: [0.65, 1, 0.65] }}
            transition={{ repeat: Infinity, duration: 2.4, ease: 'easeInOut' }}
          >
            <path
              d="M77.5 14C74.7 14 72.5 16.2 72.5 19C72.5 21.8 74.7 24 77.5 24C78.9 24 80.2 23.4 81.1 22.5C80.3 22.7 79.4 22.6 78.6 22.2C76.7 21.3 75.9 19.1 76.7 17.2C77.2 16 78.2 15.1 79.4 14.7C78.8 14.2 78.2 14 77.5 14Z"
              fill="#FBC94A"
            />
          </motion.g>
        )}

        {/* Thinking & Pondering Ambient Thought Dots */}
        {(isThinking || isPondering) && (
          <g>
            <motion.circle
              cx="74"
              cy="20"
              r="2.4"
              fill="#FBC94A"
              animate={prefersReducedMotion ? { opacity: 0.8 } : { y: [0, -2.8, 0], opacity: [0.4, 1, 0.4] }}
              transition={{ repeat: Infinity, duration: isThinking ? 0.85 : 1.5, ease: 'easeInOut' }}
            />
            <motion.circle
              cx="83"
              cy="14"
              r="3.4"
              fill="#818CF8"
              animate={prefersReducedMotion ? { opacity: 0.85 } : { y: [0, -3.6, 0], opacity: [0.5, 1, 0.5] }}
              transition={{ repeat: Infinity, duration: isThinking ? 0.85 : 1.5, delay: 0.25, ease: 'easeInOut' }}
            />
          </g>
        )}

        {/* SIGNATURE FLOATING GOLDEN NORTH-STAR ANTENNA ORB */}
        {!isDizzy && (
          <motion.g
            animate={{
              x: isDragging ? 0 : sparkLag.x,
              y: isDragging ? 0 : sparkLag.y,
              rotate: isDragging ? 0 : sparkLag.rotate,
              scale: isDragging ? 1 : sparkLag.scale,
            }}
            transition={SPARK_SPRING}
            style={{ transformOrigin: '48px 13px' }}
          >
            <motion.g
              animate={
                prefersReducedMotion || isDragging
                  ? { y: 0 }
                  : isRinging || isHurry
                    ? { y: [0, -3, 0], scale: [1, 1.15, 1] }
                    : isFocused
                      ? { y: [0, -1.6, 0], opacity: [0.88, 1, 0.88] }
                      : { y: [0, -2.6, 0], rotate: [-5, 5, -5] }
              }
              transition={{
                repeat: isDragging ? 0 : Infinity,
                duration: isRinging || isHurry ? 0.5 : isFocused ? 3.4 : 2.6,
                ease: 'easeInOut',
              }}
              style={{ transformOrigin: '48px 13px' }}
            >
              <circle cx="48" cy="13.5" r="4.4" fill={`url(#${sparkGradId})`} />
              <circle cx="46.8" cy="12.3" r="1.35" fill="#FFFFFF" fillOpacity="0.92" />
            </motion.g>
          </motion.g>
        )}

        {/* SCULPTURAL ROBOT HEAD SHELL (Pure floating head — zero hands, zero feet) */}
        <rect
          x="13"
          y="24"
          width="70"
          height="60"
          rx="28"
          fill={`url(#${shellGradId})`}
          stroke={`url(#${rimGradId})`}
          strokeWidth="2.3"
        />

        {/* Crisp Top Helmet Specular Reflection */}
        <path
          d="M29 30.2C35.2 26.8 41.6 26 48 26C54.4 26 60.8 26.8 67 30.2"
          stroke="#FFFFFF"
          strokeOpacity="0.34"
          strokeWidth="2.6"
          strokeLinecap="round"
        />

        {/* Recessed Obsidian Glass Face Visor */}
        <rect
          x="20"
          y="33"
          width="56"
          height="42"
          rx="20"
          fill={`url(#${visorGradId})`}
          stroke="#4F46E5"
          strokeOpacity="0.28"
          strokeWidth="1.3"
        />

        {/* Subtle Glass Visor Diagonal Sheen */}
        <path
          d="M28 38.5C33.5 36.2 40.5 35.6 46.5 35.9"
          stroke="#FFFFFF"
          strokeOpacity="0.14"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* HYPER-EXPRESSIVE LED ROBOT EYES ONLY (ZERO MOUTH / ZERO FACE CLUTTER) */}
        <motion.g
          animate={{ x: eyeShift.x, y: eyeShift.y }}
          transition={SPRING_SNAPPY}
        >
          {isDizzy ? (
            <g>
              <motion.g
                animate={prefersReducedMotion ? { rotate: 0 } : { rotate: [0, 360] }}
                transition={{ repeat: Infinity, duration: 0.65, ease: 'linear' }}
                style={{ transformOrigin: '36px 54px' }}
              >
                <path
                  d="M36 54 C36 51.6 39.2 51.6 39.2 54 C39.2 57.6 32.8 57.6 32.8 54 C32.8 49.2 41.2 49.2 41.2 54 C41.2 59.6 31.4 59.6 31.4 54"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  fill="none"
                />
              </motion.g>
              <motion.g
                animate={prefersReducedMotion ? { rotate: 0 } : { rotate: [360, 0] }}
                transition={{ repeat: Infinity, duration: 0.65, ease: 'linear' }}
                style={{ transformOrigin: '60px 54px' }}
              >
                <path
                  d="M60 54 C60 51.6 63.2 51.6 63.2 54 C63.2 57.6 56.8 57.6 56.8 54 C56.8 49.2 65.2 49.2 65.2 54 C65.2 59.6 55.4 59.6 55.4 54"
                  stroke="#FFFFFF"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  fill="none"
                />
              </motion.g>
            </g>
          ) : isShock ? (
            /* Wide circular shocked LED ring eyes O O */
            <g>
              <circle cx="36" cy="54" r="7.4" stroke="#FFE484" strokeWidth="3.2" fill="#0B0C1A" />
              <circle cx="36" cy="54" r="2.2" fill="#FFFFFF" />
              <circle cx="60" cy="54" r="7.4" stroke="#FFE484" strokeWidth="3.2" fill="#0B0C1A" />
              <circle cx="60" cy="54" r="2.2" fill="#FFFFFF" />
            </g>
          ) : isAffectionate ? (
            /* Warm happy-squint LED arcs */
            <g stroke="#FFF1F7" strokeWidth="4.2" strokeLinecap="round" fill="none">
              <path d="M29 56C31.5 49 39.5 49 42.5 56" />
              <path d="M53.5 56C56.5 49 64.5 49 67 56" />
            </g>
          ) : isCelebrating || isExcited || isProud ? (
            /* Joyful beaming LED crescent-smile eyes */
            <g
              stroke={isCelebrating || isProud ? '#86EFAC' : '#FFFFFF'}
              strokeWidth="4.2"
              strokeLinecap="round"
              fill="none"
            >
              <path d="M29.5 55.5C32 49 39.5 49 42 55.5" />
              <path d="M54 55.5C56.5 49 64 49 66.5 55.5" />
            </g>
          ) : isSleepy ? (
            /* Serene closed sleeping LED arcs */
            <g stroke="#C7D2FE" strokeWidth="3.4" strokeLinecap="round" fill="none">
              <path d="M30 54.5C33 58.2 39 58.2 42 54.5" />
              <path d="M54 54.5C57 58.2 63 58.2 66 54.5" />
            </g>
          ) : blinking ? (
            <g stroke="#FFFFFF" strokeWidth="3.6" strokeLinecap="round">
              <line x1="30" y1="54" x2="42" y2="54" />
              <line x1="54" y1="54" x2="66" y2="54" />
            </g>
          ) : (
            <g>
              {/* Left Glowing LED Eye Pill */}
              <rect
                x="29.5"
                y={leftEyeY}
                width="13"
                height={leftEyeHeight}
                rx={isFocused ? 4.8 : 6.5}
                fill={eyeFill}
              />
              <circle
                cx={33.4 + eyeShift.x * 0.18}
                cy={leftEyeY + leftEyeHeight * 0.28 + eyeShift.y * 0.16}
                r={isFocused ? 1.2 : 1.6}
                fill="#FFFFFF"
              />

              {/* Right Glowing LED Eye Pill */}
              <rect
                x="53.5"
                y={rightEyeY}
                width="13"
                height={rightEyeHeight}
                rx={isFocused ? 4.8 : 6.5}
                fill={eyeFill}
              />
              <circle
                cx={57.4 + eyeShift.x * 0.18}
                cy={rightEyeY + rightEyeHeight * 0.28 + eyeShift.y * 0.16}
                r={isFocused ? 1.2 : 1.6}
                fill="#FFFFFF"
              />

              {/* Sharp Angled LED V-Cut Brows on Angry */}
              {isAngry && (
                <g stroke="#0E1022" strokeWidth="5.4" strokeLinecap="round">
                  <line x1="27" y1="42.5" x2="44.5" y2="49.2" />
                  <line x1="69" y1="42.5" x2="51.5" y2="49.2" />
                </g>
              )}
              {isAngry && (
                <g stroke="#FB7185" strokeWidth="2.4" strokeLinecap="round">
                  <line x1="28.5" y1="41.5" x2="43.5" y2="47.4" />
                  <line x1="67.5" y1="41.5" x2="52.5" y2="47.4" />
                </g>
              )}

              {/* Subtle Raised Curious Eye Arc on Confused (no mouth!) */}
              {isConfused && (
                <path
                  d="M29 39.2C33 36.2 38.5 36.4 42.5 38.8"
                  fill="none"
                  stroke="#FBC94A"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}
            </g>
          )}
        </motion.g>
      </motion.svg>
    </>
  );

  if (!interactive) {
    return (
      <motion.div
        aria-hidden="true"
        className={`relative inline-flex items-center justify-center select-none rounded-full ${className}`}
        style={{ width: size, height: size }}
        data-testid="charlie-blue-mascot"
        data-mood={effectiveMood}
        data-head-only="true"
      >
        {mascotContent}
      </motion.div>
    );
  }

  return (
    <motion.button
      type="button"
      onPointerDown={handlePointerDown}
      onPointerUp={cancelLongPress}
      onPointerLeave={cancelLongPress}
      onPointerCancel={cancelLongPress}
      onClick={handleTap}
      aria-label={ariaLabel}
      whileHover={isDragging ? undefined : { scale: 1.06, y: -1.5 }}
      whileTap={isDragging ? undefined : { scale: 0.96 }}
      transition={SPRING_BOUNCE}
      className={`relative inline-flex items-center justify-center select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] rounded-full cursor-pointer ${className}`}
      style={{ width: size, height: size }}
      data-testid="charlie-blue-mascot"
      data-mood={effectiveMood}
      data-head-only="true"
    >
      {mascotContent}
    </motion.button>
  );
};

interface CharlieSpeechBubbleProps {
  mood?: CharlieMood;
  lookAt?: CharlieGazeDirection;
  gazeVector?: { x: number; y: number } | null;
  message: string;
  subMessage?: string;
  badge?: string;
  thoughtIcon?: CharlieThoughtIcon;
  size?: number;
  interactive?: boolean;
  onTapMascot?: () => void;
  className?: string;
}

/**
 * Companion + Sculpted Thought Bubble row used in Onboarding & Charlie Blue Lab.
 */
export const CharlieSpeechBubble: React.FC<CharlieSpeechBubbleProps> = ({
  mood = 'greeting',
  lookAt,
  gazeVector = null,
  message,
  subMessage,
  badge,
  thoughtIcon,
  size = 64,
  interactive = true,
  onTapMascot,
  className = '',
}) => {
  return (
    <div
      data-testid="charlie-speech-row"
      className={`flex items-center gap-3.5 ${className}`}
    >
      <CharlieBlue
        size={size}
        mood={mood}
        lookAt={lookAt}
        gazeVector={gazeVector}
        interactive={interactive}
        onTap={onTapMascot}
        className="shrink-0"
      />

      <motion.div
        key={`${mood}-${message}`}
        initial={{ opacity: 0, y: 6, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.2, ease: EASE_PREMIUM }}
        className="relative flex-1 min-w-0 rounded-[22px] bg-white border-2 border-[#E3DFFA] px-3.5 py-2.5 shadow-2xs"
      >
        {/* Sculpted Thought-Cloud Trailing Dots */}
        <span
          aria-hidden="true"
          className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-white border-2 border-[#E3DFFA]"
        />
        <span
          aria-hidden="true"
          className="absolute -left-[18px] top-[56%] w-1.5 h-1.5 rounded-full bg-[#C9C2F5]"
        />
        <div className="flex items-start gap-2.5">
          {thoughtIcon && <CharlieMicroIcon icon={thoughtIcon} size={14} />}
          <div className="min-w-0 flex-1">
            {badge && (
              <div className="text-[11px] font-bold text-[#5B4BE7] mb-0.5">{badge}</div>
            )}
            <p className="text-[13px] font-extrabold text-[#1A1B2E] leading-snug">{message}</p>
            {subMessage && (
              <p className="text-[11px] font-semibold text-[#5E607D] mt-0.5 leading-snug">
                {subMessage}
              </p>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
