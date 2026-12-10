import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { CompletionCelebrationEvent } from '../domain/sfxFeedback';
import { SPRING_BOUNCE } from '../lib/microInteractions';

interface CompletionCelebrationOverlayProps {
  event: CompletionCelebrationEvent | null;
  onDismiss: () => void;
}

const CONFETTI_PARTICLES: ReadonlyArray<{
  id: number;
  x: number;
  y: number;
  rotate: number;
  color: string;
  shape: 'rect' | 'circle' | 'star';
  delay: number;
}> = [
  { id: 1, x: -108, y: -64, rotate: -48, color: '#FBC94A', shape: 'rect', delay: 0.01 },
  { id: 2, x: -76, y: -98, rotate: 64, color: '#5B4BE7', shape: 'circle', delay: 0.03 },
  { id: 3, x: -38, y: -112, rotate: 120, color: '#FFE484', shape: 'star', delay: 0.02 },
  { id: 4, x: 18, y: -116, rotate: -90, color: '#818CF8', shape: 'rect', delay: 0.04 },
  { id: 5, x: 70, y: -100, rotate: 45, color: '#FBC94A', shape: 'star', delay: 0.01 },
  { id: 6, x: 108, y: -66, rotate: -65, color: '#A5B4FC', shape: 'circle', delay: 0.03 },
  { id: 7, x: -118, y: -14, rotate: 110, color: '#818CF8', shape: 'rect', delay: 0.05 },
  { id: 8, x: 118, y: -18, rotate: -130, color: '#FBC94A', shape: 'rect', delay: 0.04 },
  { id: 9, x: -84, y: 40, rotate: 75, color: '#C7D2FE', shape: 'star', delay: 0.06 },
  { id: 10, x: 86, y: 38, rotate: -80, color: '#FFE484', shape: 'circle', delay: 0.05 },
];

/**
 * Snappy, non-blocking completion toast styled in Prioritize's signature
 * Indigo + Warm Gold + Midnight Glass palette (zero clashing dark green).
 * Always auto-dismisses cleanly after 1.75s using a stable callback ref so
 * 1-second clock ticks in App.tsx can never reset the dismiss timer.
 */
export const CompletionCelebrationOverlay: React.FC<CompletionCelebrationOverlayProps> = ({
  event,
  onDismiss,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const eventId = event?.id ?? null;

  useEffect(() => {
    if (eventId === null) return;
    const timer = window.setTimeout(() => {
      onDismissRef.current();
    }, 1750);
    return () => window.clearTimeout(timer);
  }, [eventId]);

  return (
    <AnimatePresence>
      {event && (
        <motion.div
          key={event.id}
          data-testid="completion-celebration-overlay"
          data-celebration-kind={event.kind}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="pointer-events-none fixed inset-x-0 top-16 sm:top-20 z-[70] flex items-start justify-center px-4"
          aria-live="polite"
        >
          <div className="relative flex flex-col items-center justify-center">
            {/* On-time Indigo & Gold SVG Confetti Burst */}
            {event.kind === 'on_time' && !prefersReducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
              >
                {CONFETTI_PARTICLES.map((p) => (
                  <motion.svg
                    key={p.id}
                    width="13"
                    height="13"
                    viewBox="0 0 14 14"
                    initial={{ x: 0, y: 0, scale: 0.25, rotate: 0, opacity: 1 }}
                    animate={{
                      x: p.x,
                      y: p.y,
                      scale: [0.3, 1.12, 0.72],
                      rotate: p.rotate,
                      opacity: [1, 1, 0],
                    }}
                    transition={{
                      duration: 0.84,
                      delay: p.delay,
                      ease: 'easeOut',
                    }}
                    className="absolute overflow-visible"
                  >
                    {p.shape === 'rect' ? (
                      <rect x="3" y="2" width="8" height="10" rx="2.5" fill={p.color} />
                    ) : p.shape === 'circle' ? (
                      <circle cx="7" cy="7" r="4.5" fill={p.color} />
                    ) : (
                      <path
                        d="M7 1L8.7 5.2L13 7L8.7 8.8L7 13L5.3 8.8L1 7L5.3 5.2Z"
                        fill={p.color}
                      />
                    )}
                  </motion.svg>
                ))}
              </div>
            )}

            {/* Prioritize Signature Indigo & Gold Glass Toast (tap to dismiss immediately) */}
            <motion.button
              type="button"
              onClick={() => onDismissRef.current()}
              initial={{ scale: 0.82, y: -12, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: -10, opacity: 0 }}
              transition={SPRING_BOUNCE}
              className="pointer-events-auto relative rounded-2xl px-4 py-3 text-left shadow-[0_18px_44px_rgba(32,27,82,0.34)] border border-[#7B6DF6]/45 bg-linear-to-br from-[#231F54]/96 via-[#1B193D]/96 to-[#14152B]/96 backdrop-blur-md text-white flex items-center gap-3 max-w-[310px] cursor-pointer"
            >
              {/* Animated SVG Icon: Crisp Gold Check Spark vs Warm Golden Thumbs-Up */}
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-[#FBC94A]/18 border border-[#FBC94A]/45">
                {event.kind === 'finished_late' ? (
                  <motion.svg
                    width="24"
                    height="24"
                    viewBox="0 0 32 32"
                    fill="none"
                    aria-hidden="true"
                    animate={
                      prefersReducedMotion
                        ? { rotate: 0 }
                        : { rotate: [-12, 10, -4, 0], scale: [0.86, 1.12, 1] }
                    }
                    transition={{ duration: 0.56, ease: 'easeOut' }}
                  >
                    <path
                      d="M9.5 14.5V26H6.2C5.2 26 4.5 25.3 4.5 24.3V16.2C4.5 15.2 5.2 14.5 6.2 14.5H9.5Z"
                      fill="#FBC94A"
                    />
                    <path
                      d="M11.8 14.2L15.7 6.3C16.2 5.3 17.4 4.8 18.5 5.2C19.6 5.6 20.2 6.8 19.9 8L18.8 12.6H24.6C26.4 12.6 27.7 14.2 27.3 16L25.8 23.2C25.4 24.8 24 26 22.3 26H12.2C11.4 26 10.8 25.4 10.8 24.6V15.4C10.8 14.9 11.2 14.5 11.8 14.2Z"
                      fill="#FFE484"
                      stroke="#FBC94A"
                      strokeWidth="1.4"
                      strokeLinejoin="round"
                    />
                  </motion.svg>
                ) : (
                  <motion.svg
                    width="24"
                    height="24"
                    viewBox="0 0 32 32"
                    fill="none"
                    aria-hidden="true"
                  >
                    <circle cx="16" cy="16" r="12" fill="#FBC94A" fillOpacity="0.2" />
                    <motion.path
                      d="M10 16.5L14.2 20.7L22.5 11.8"
                      stroke="#FFE484"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.34, ease: 'easeOut' }}
                    />
                  </motion.svg>
                )}
              </div>

              <div className="min-w-0">
                <div className="text-[13px] font-extrabold leading-tight text-[#FFE484]">
                  {event.headline}
                </div>
                <div className="text-xs font-bold text-white truncate mt-0.5">
                  {event.taskTitle}
                </div>
                <div className="text-[11px] font-medium text-[#C8C9E8] mt-0.5 leading-snug">
                  {event.subline}
                </div>
              </div>
            </motion.button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
