import React, { useId } from 'react';

interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * Prioritize iconic "P" monogram: sculptural folded-ribbon letter P on signature
 * deep royal-to-violet purple with a warm golden focal spark tucked inside the bowl.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ size = 32, className = '' }) => {
  const bgGradId = useId();
  const shineGradId = useId();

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
        <linearGradient id={bgGradId} x1="4" y1="2" x2="60" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4532CC" />
          <stop offset="55%" stopColor="#5D4BE8" />
          <stop offset="100%" stopColor="#8163FA" />
        </linearGradient>
        <linearGradient id={shineGradId} x1="12" y1="8" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Rounded squircle emblem */}
      <rect width="64" height="64" rx="18" fill={`url(#${bgGradId})`} />
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${shineGradId})`} />

      {/* Subtle architectural orbital accent behind the P */}
      <circle cx="48" cy="48" r="14" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="2" />

      {/* Bold continuous geometric "P" letterform */}
      <path
        d="M21 15H36.5C44.508 15 50 20.15 50 27.5C50 34.85 44.508 40 36.5 40H29.5V48.5C29.5 50.985 27.485 53 25 53C22.515 53 20.5 50.985 20.5 48.5V19.5C20.5 17.015 20.5 15 21 15ZM29.5 23.2V31.8H36.1C39.2 31.8 41.2 30.15 41.2 27.5C41.2 24.85 39.2 23.2 36.1 23.2H29.5Z"
        fill="#FFFFFF"
      />

      {/* Warm golden priority dot nestled cleanly inside the bowl opening */}
      <circle cx="35.6" cy="27.5" r="3.4" fill="#FBC94A" />
    </svg>
  );
};
