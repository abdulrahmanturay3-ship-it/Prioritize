import React, { useId } from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
  animated?: boolean;
}

/**
 * Prioritize sculpted emblem: engineered to stay razor-sharp and recognizable
 * from tiny 20px thumb/tab sizes up to splash heroes.
 * Features a 3D-lit royal indigo squircle, an interlocking timeline-pillar + forward
 * ribbon "P" silhouette, and a faceted golden priority north-star spark inside the bowl.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 32,
  className = '',
  animated = false,
}) => {
  const bgGradId = useId();
  const topBevelId = useId();
  const ribbonShadeId = useId();
  const sparkGradId = useId();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgGradId} x1="6" y1="2" x2="58" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2B24C6" />
          <stop offset="48%" stopColor="#4F40E8" />
          <stop offset="100%" stopColor="#7C5DFA" />
        </linearGradient>
        <linearGradient id={topBevelId} x1="32" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={ribbonShadeId} x1="20" y1="30" x2="48" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C7D2FE" />
          <stop offset="100%" stopColor="#FFFFFF" />
        </linearGradient>
        <radialGradient id={sparkGradId} cx="0.4" cy="0.35" r="0.7">
          <stop offset="0%" stopColor="#FFF8D2" />
          <stop offset="55%" stopColor="#FBC94A" />
          <stop offset="100%" stopColor="#E69B12" />
        </radialGradient>
      </defs>

      {/* Deep tactile outer squircle + subtle bottom depth edge */}
      <rect width="64" height="64" rx="18" fill="#231AA6" />
      <rect y="0" width="64" height="61.5" rx="17.5" fill={`url(#${bgGradId})`} />
      {/* Soft inner specular highlight */}
      <rect x="2" y="2" width="60" height="57.5" rx="15.5" fill={`url(#${topBevelId})`} />

      {/* Subtle architectural time-arc accent in lower right */}
      <path
        d="M36 53C45.3888 53 53 45.3888 53 36"
        stroke="#FFFFFF"
        strokeOpacity="0.18"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Sculpted Interlocking Timeline-Pillar (Left Stem) */}
      <rect x="17" y="13" width="10.5" height="38" rx="5.25" fill="#FFFFFF" />

      {/* Folded Ribbon Lower Return (subtle lavender depth under the P bowl) */}
      <path
        d="M27.5 32.5H37.2C41.8 32.5 45.2 30.2 45.2 26.8H52.5C52.5 35.1 46.2 41 37.2 41H27.5V32.5Z"
        fill={`url(#${ribbonShadeId})`}
      />

      {/* Forward-Sweeping Sculpted Upper Loop */}
      <path
        d="M22.25 13H37.2C46.3 13 52.5 18.7 52.5 26.8C52.5 34.9 46.3 40.8 37.2 40.8H27.5V32.2H36.6C40.7 32.2 43.2 30.1 43.2 26.8C43.2 23.5 40.7 21.4 36.6 21.4H22.25V13Z"
        fill="#FFFFFF"
      />

      {/* Faceted 4-Point Golden Priority Spark nestled cleanly inside the P-bowl */}
      <path
        d="M35.8 20.6L37.5 25.1L42 26.8L37.5 28.5L35.8 33L34.1 28.5L29.6 26.8L34.1 25.1L35.8 20.6Z"
        fill={`url(#${sparkGradId})`}
        className={animated ? 'animate-brand-spark' : undefined}
        style={{ transformOrigin: '35.8px 26.8px' }}
      />
    </svg>
  );
};
