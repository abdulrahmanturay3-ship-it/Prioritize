import React from 'react';
import { motion, useReducedMotion } from 'motion/react';

/**
 * Luminous abstract orbital & illustrated backdrop positioned behind the Hero
 * desktop and mobile screens: warm sun-to-moon glow, concentric sweeping orbital
 * arcs circling the corners, botanical sprigs, floating clocks, mini note cards,
 * crescent moon, and morning tea cup — 100% GPU-composited SVG.
 */
export const HeroOrbitalBackdrop: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-hidden="true"
      data-testid="hero-orbital-backdrop"
      className="pointer-events-none absolute -inset-x-4 -inset-y-6 sm:-inset-x-8 sm:-inset-y-8 select-none"
    >
      <svg
        viewBox="0 0 600 420"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full overflow-visible"
      >
        <defs>
          {/* Warm sunrise glow (top-left & bottom-left) */}
          <radialGradient id="hob-sun-glow" cx="28%" cy="32%" r="54%">
            <stop offset="0%" stopColor="#F5C443" stopOpacity="0.34" />
            <stop offset="48%" stopColor="#FCE18D" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#FCE18D" stopOpacity="0" />
          </radialGradient>

          {/* Cool lavender-periwinkle moon glow (right & bottom-right) */}
          <radialGradient id="hob-moon-glow" cx="76%" cy="56%" r="52%">
            <stop offset="0%" stopColor="#8B7BF6" stopOpacity="0.26" />
            <stop offset="52%" stopColor="#C9C0FF" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#C9C0FF" stopOpacity="0" />
          </radialGradient>

          {/* Golden sun orb behind top-left corner */}
          <radialGradient id="hob-sun-orb" cx="42%" cy="38%" r="60%">
            <stop offset="0%" stopColor="#FFF5CC" />
            <stop offset="55%" stopColor="#F8CF58" />
            <stop offset="100%" stopColor="#F2B92E" stopOpacity="0.88" />
          </radialGradient>

          {/* Sweeping sun-to-moon orbital stroke gradient */}
          <linearGradient id="hob-arc-grad" x1="56" y1="68" x2="546" y2="338" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F5C443" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#A99BFF" stopOpacity="0.65" />
            <stop offset="78%" stopColor="#6E5EF0" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#F5C443" stopOpacity="0.72" />
          </linearGradient>

          {/* Soft pastel swoosh ribbon */}
          <linearGradient id="hob-ribbon-grad" x1="88" y1="40" x2="520" y2="380" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFE599" stopOpacity="0.45" />
            <stop offset="52%" stopColor="#D6CEFF" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#FDE4A1" stopOpacity="0.4" />
          </linearGradient>
        </defs>

        {/* Soft Ambient Dual-Tone Aura */}
        <ellipse cx="220" cy="180" rx="225" ry="168" fill="url(#hob-sun-glow)" />
        <ellipse cx="420" cy="245" rx="215" ry="165" fill="url(#hob-moon-glow)" />

        {/* Sweeping Translucent Ribbon Arc Behind Screens */}
        <path
          d="M52 248 C34 148, 126 38, 294 34 C458 30, 562 126, 548 242 C536 336, 434 394, 286 388 C154 382, 70 326, 52 248 Z"
          stroke="url(#hob-ribbon-grad)"
          strokeWidth="12"
          strokeLinecap="round"
        />

        {/* Primary Crisp Orbital Arc Circling All Four Corners (GPU stroke-dashoffset flow) */}
        <g transform="rotate(-8 300 212)">
          <motion.ellipse
            cx="300"
            cy="212"
            rx="258"
            ry="166"
            stroke="url(#hob-arc-grad)"
            strokeWidth="1.65"
            strokeDasharray="10 8"
            strokeOpacity="0.86"
            animate={prefersReducedMotion ? undefined : { strokeDashoffset: [0, -144] }}
            transition={{ repeat: Infinity, duration: 16, ease: 'linear' }}
          />
          {/* Subtle glowing gold & periwinkle beads anchored on the outer orbit */}
          <circle cx="556" cy="204" r="4.5" fill="#F5C443" />
          <circle cx="44" cy="224" r="3.8" fill="#7D6DF2" fillOpacity="0.88" />
        </g>

        {/* Secondary Fine Inner Halo Arc */}
        <ellipse
          cx="304"
          cy="210"
          rx="236"
          ry="150"
          transform="rotate(5 304 210)"
          stroke="#B5ABF5"
          strokeWidth="1.15"
          strokeOpacity="0.48"
        />

        {/* TOP-LEFT CORNER: Warm Glowing Sun Orb + Radiant Ring */}
        <g>
          <circle cx="112" cy="60" r="34" fill="#F5C443" fillOpacity="0.16" />
          <circle cx="112" cy="60" r="22" fill="url(#hob-sun-orb)" />
          <circle
            cx="112"
            cy="60"
            r="28"
            stroke="#F5C443"
            strokeWidth="1.2"
            strokeDasharray="4 4"
            strokeOpacity="0.6"
          />
        </g>

        {/* TOP-RIGHT CORNER: Mini Paper Note + Analog Clock + Crescent Moon + Twinkling Stars */}
        <motion.g
          animate={prefersReducedMotion ? undefined : { y: [0, -3.5, 0] }}
          transition={{ repeat: Infinity, duration: 4.8, ease: 'easeInOut' }}
        >
          {/* Floating Mini Tilted Paper Note peeking from top-right */}
          <g transform="translate(468 20) rotate(12)">
            <rect
              x="0"
              y="0"
              width="34"
              height="26"
              rx="6"
              fill="#FFFFFF"
              stroke="#C9C1F6"
              strokeWidth="1.25"
            />
            <line x1="7" y1="9" x2="25" y2="9" stroke="#A79DF2" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="7" y1="15" x2="21" y2="15" stroke="#D7D2FA" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="7" y1="20" x2="17" y2="20" stroke="#F5C443" strokeWidth="1.6" strokeLinecap="round" />
          </g>

          {/* Crisp Analog Clock circling top-right corner */}
          <g transform="translate(516 56)">
            <circle cx="16" cy="16" r="15" fill="#FFFFFF" stroke="#8C7DF5" strokeWidth="1.5" />
            <circle cx="16" cy="16" r="11.5" stroke="#ECE9FF" strokeWidth="1.1" />
            <path d="M16 9.5V16L20.5 18.5" stroke="#5B4BE7" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="16" cy="16" r="1.5" fill="#F5C443" />
          </g>

          {/* Soft Golden Crescent Moon & Sparkle */}
          <path
            d="M556 106 C550.8 106 546.6 110.2 546.6 115.4 C546.6 120.6 550.8 124.8 556 124.8 C558.7 124.8 561.1 123.6 562.8 121.7 C561.1 122.2 559.2 122 557.5 121.1 C553.9 119.3 552.5 114.9 554.3 111.3 C555.2 109.4 556.9 107.9 558.8 107.1 C557.9 106.4 557 106 556 106 Z"
            fill="#F5C443"
            fillOpacity="0.92"
          />
        </motion.g>

        {/* BOTTOM-LEFT CORNER: Tilted Mini Sticky Note + Botanical Leaf Sprig + Cozy Coffee Cup + Clock */}
        <motion.g
          animate={prefersReducedMotion ? undefined : { y: [0, 3, 0] }}
          transition={{ repeat: Infinity, duration: 5.4, ease: 'easeInOut' }}
        >
          {/* Tilted Floating Mini Note Card on Left Edge */}
          <g transform="translate(22 252) rotate(-14)">
            <rect
              x="0"
              y="0"
              width="34"
              height="38"
              rx="7"
              fill="#FFFDF6"
              stroke="#E6D9B2"
              strokeWidth="1.3"
            />
            <line x1="8" y1="12" x2="24" y2="12" stroke="#CBB782" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="8" y1="19" x2="26" y2="19" stroke="#DCD3B7" strokeWidth="1.6" strokeLinecap="round" />
            <line x1="8" y1="26" x2="19" y2="26" stroke="#DCD3B7" strokeWidth="1.6" strokeLinecap="round" />
          </g>

          {/* Botanical Olive-Sage Leaf Sprig Arching Behind Lower-Left */}
          <g stroke="#7C9473" strokeWidth="1.45" strokeLinecap="round" strokeLinejoin="round">
            <path d="M98 378 C74 348, 56 322, 42 292" fill="none" />
            <path d="M56 320 C42 314, 34 304, 33 292 C44 294, 54 302, 56 320 Z" fill="#C4D8B9" fillOpacity="0.88" />
            <path d="M68 338 C52 336, 42 328, 38 318 C50 318, 62 325, 68 338 Z" fill="#B5CEAA" fillOpacity="0.85" />
            <path d="M64 334 C72 318, 82 310, 92 308 C88 320, 78 330, 64 334 Z" fill="#D2E3C8" fillOpacity="0.88" />
            <path d="M82 358 C66 360, 54 355, 48 346 C60 344, 74 348, 82 358 Z" fill="#B5CEAA" fillOpacity="0.85" />
            <path d="M82 356 C92 344, 102 338, 112 338 C106 349, 95 356, 82 356 Z" fill="#C4D8B9" fillOpacity="0.88" />
          </g>

          {/* Cozy Morning Tea / Coffee Cup at Lower-Left Center */}
          <g transform="translate(154 362)">
            {/* Subtle steam wisps */}
            <path d="M12 -4 C10 -9, 14 -12, 12 -16" stroke="#B7AFEA" strokeWidth="1.3" strokeLinecap="round" />
            <path d="M19 -5 C17 -10, 21 -13, 19 -17" stroke="#F5C443" strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.8" />
            {/* Cup body */}
            <path
              d="M4 2 H28 V15 C28 21.6 22.6 26 16 26 C9.4 26 4 21.6 4 15 V2 Z"
              fill="#FFFFFF"
              stroke="#7A76B5"
              strokeWidth="1.5"
            />
            {/* Cup handle */}
            <path
              d="M28 6 H31.5 C34.5 6 36.5 8.2 36.5 11 C36.5 13.8 34.5 16 31.5 16 H28"
              stroke="#7A76B5"
              strokeWidth="1.5"
              fill="none"
            />
            {/* Warm tea band */}
            <path d="M5.5 6 H26.5" stroke="#F5C443" strokeWidth="2.2" strokeLinecap="round" />
            {/* Saucer */}
            <ellipse cx="16" cy="27.5" rx="16" ry="3.2" fill="#ECE9FF" stroke="#A79DF2" strokeWidth="1.1" />
          </g>

          {/* Mini Bottom Clock Icon */}
          <g transform="translate(216 366)">
            <circle cx="13" cy="13" r="12" fill="#FFFFFF" stroke="#9B8EF7" strokeWidth="1.4" />
            <path d="M13 8V13L16.5 15" stroke="#5B4BE7" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        </motion.g>

        {/* RIGHT EDGE BEHIND PHONE: Soft Lavender Botanical Leaf Sprig */}
        <g stroke="#8E81EB" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" opacity="0.82">
          <path d="M538 342 C554 316, 566 292, 574 266" fill="none" />
          <path d="M562 296 C574 290, 582 280, 584 268 C573 271, 564 280, 562 296 Z" fill="#DCD6FF" fillOpacity="0.85" />
          <path d="M554 316 C568 314, 578 306, 582 296 C570 296, 559 304, 554 316 Z" fill="#E8E3FF" fillOpacity="0.9" />
          <path d="M548 330 C562 332, 572 326, 576 318 C565 316, 554 321, 548 330 Z" fill="#DCD6FF" fillOpacity="0.85" />
        </g>

        {/* Twinkling Accent 4-Point Stars Around Corners */}
        <motion.g
          animate={
            prefersReducedMotion
              ? { opacity: 0.9 }
              : { opacity: [0.55, 1, 0.55], scale: [0.92, 1.08, 0.92] }
          }
          transition={{ repeat: Infinity, duration: 3.1, ease: 'easeInOut' }}
          style={{ transformOrigin: '300px 210px' }}
        >
          <path d="M46 112 L48 106 L50 112 L56 114 L50 116 L48 122 L46 116 L40 114 Z" fill="#F5C443" />
          <path d="M556 154 L557.5 149.5 L559 154 L563.5 155.5 L559 157 L557.5 161.5 L556 157 L551.5 155.5 Z" fill="#8C7DF5" />
          <path d="M366 382 L367.8 376.8 L369.6 382 L374.8 383.8 L369.6 385.6 L367.8 390.8 L366 385.6 L360.8 383.8 Z" fill="#F5C443" />
          <circle cx="436" cy="24" r="3" fill="#F5C443" fillOpacity="0.85" />
          <circle cx="88" cy="156" r="2.6" fill="#A79DF2" fillOpacity="0.8" />
          <circle cx="526" cy="364" r="3" fill="#F5C443" fillOpacity="0.8" />
        </motion.g>
      </svg>
    </div>
  );
};
