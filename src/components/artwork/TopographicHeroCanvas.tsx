import React from 'react';
import { motion } from 'motion/react';

/**
 * Rich abstract purple wave, orbital ring, and topographic contour backdrop
 * for Prioritize's signature purple hero, spotlight cards, active timeline block, and dashboard header.
 */
export const TopographicContourOverlay: React.FC<{
  variant?: 'hero' | 'card' | 'dashboard';
  className?: string;
}> = ({ variant = 'hero', className = '' }) => {
  const opacity = variant === 'hero' ? 0.44 : variant === 'dashboard' ? 0.34 : 0.3;

  return (
    <div
      aria-hidden="true"
      data-testid="topographic-animated-overlay"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      {/* Abstract glowing violet & warm golden radial depth orbs */}
      <motion.div
        animate={{ scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute -top-20 -right-14 w-72 h-72 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(167,139,250,0.48) 0%, rgba(124,95,248,0.16) 50%, transparent 74%)',
        }}
      />
      <motion.div
        animate={{ scale: [1, 1.12, 1], opacity: [0.75, 1, 0.75] }}
        transition={{ duration: 7.5, repeat: Infinity, ease: 'easeInOut', delay: 0.6 }}
        className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(251,201,74,0.38) 0%, rgba(251,201,74,0.1) 54%, transparent 76%)',
        }}
      />

      {/* Abstract floating geometric orbital arcs (animated dashed golden ring) */}
      <svg
        viewBox="0 0 600 280"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full"
      >
        <circle
          cx="510"
          cy="52"
          r="92"
          fill="none"
          stroke="#FFFFFF"
          strokeOpacity="0.14"
          strokeWidth="1.5"
        />
        <circle
          cx="510"
          cy="52"
          r="134"
          fill="none"
          stroke="#FBC94A"
          strokeOpacity="0.45"
          strokeWidth="1.6"
          strokeDasharray="8 10"
          className="animate-orbit-spin"
        />
        <circle
          cx="76"
          cy="236"
          r="68"
          fill="none"
          stroke="#FBC94A"
          strokeOpacity="0.28"
          strokeWidth="1.4"
          strokeDasharray="5 9"
          className="animate-orbit-spin"
        />
      </svg>

      {/* Flowing animated topographic contour asset lines with golden highlight ribbons */}
      <motion.svg
        viewBox="0 0 600 260"
        preserveAspectRatio="none"
        className="absolute -inset-x-4 inset-y-0 w-[calc(100%+2rem)] h-full animate-contour-drift"
        initial={{ opacity: opacity * 0.75 }}
        animate={{ opacity }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      >
        <g fill="none" stroke="url(#purpleAbstractStroke)" strokeWidth="1.4">
          <path d="M-40 38 C 90 8, 175 130, 320 72 C 440 24, 520 96, 640 44" />
          <path d="M-40 58 C 100 26, 188 148, 332 90 C 450 42, 526 112, 640 62" />
          <path d="M-40 78 C 110 44, 200 164, 344 108 C 460 60, 532 128, 640 80" />
          <path d="M-40 98 C 120 62, 212 180, 356 126 C 470 78, 538 144, 640 98" />
          <path d="M-40 120 C 130 82, 224 196, 368 144 C 482 96, 544 162, 640 118" />
          <path d="M-40 144 C 138 104, 236 212, 380 162 C 494 114, 550 180, 640 138" />
          <path d="M-40 168 C 146 128, 248 228, 392 180 C 506 134, 558 198, 640 158" />
          <path d="M-40 194 C 154 152, 258 244, 404 198 C 518 154, 566 216, 640 178" />
        </g>

        {/* Animated luminous golden yellow accent contour ribbons */}
        <g fill="none" stroke="url(#goldenAccentRibbon)" strokeWidth="2.1" strokeLinecap="round">
          <path
            d="M-40 78 C 110 44, 200 164, 344 108 C 460 60, 532 128, 640 80"
            strokeDasharray="76 164"
            className="animate-contour-flow"
          />
          <path
            d="M-40 144 C 138 104, 236 212, 380 162 C 494 114, 550 180, 640 138"
            strokeDasharray="60 180"
            style={{ animationDuration: '10.5s', animationDelay: '-3.5s' }}
            className="animate-contour-flow"
          />
        </g>

        <defs>
          <linearGradient id="purpleAbstractStroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.3" />
            <stop offset="50%" stopColor="#DDD6FE" stopOpacity="0.82" />
            <stop offset="100%" stopColor="#FBC94A" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="goldenAccentRibbon" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFE8A3" stopOpacity="0.2" />
            <stop offset="50%" stopColor="#FBC94A" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FFE8A3" stopOpacity="0.25" />
          </linearGradient>
        </defs>
      </motion.svg>
    </div>
  );
};

/**
 * Animated SVG Daily Progress Ring with golden stroke and tabular percentage readout.
 */
export const DailyProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}> = ({ percent, size = 92, strokeWidth = 9, label = 'Today' }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Daily focus progress: ${clamped} percent`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        {/* Track */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255, 255, 255, 0.22)"
          strokeWidth={strokeWidth}
        />
        {/* Active golden progress arc */}
        {clamped > 0 ? (
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="#FBC94A"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ type: 'spring', stiffness: 120, damping: 20, mass: 0.8 }}
          />
        ) : (
          <circle
            cx={size - strokeWidth / 2}
            cy={size / 2}
            r={strokeWidth / 2}
            fill="#FBC94A"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-lg font-extrabold text-white leading-none tabular-nums">
          {clamped}%
        </span>
        <span className="text-[10px] font-semibold text-white/80 mt-1 leading-none">
          {label}
        </span>
      </div>
    </div>
  );
};
