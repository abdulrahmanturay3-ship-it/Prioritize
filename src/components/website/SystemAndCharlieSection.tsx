import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  AudioLines,
  Check,
  CheckSquare,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { CharlieBlue, type CharlieMood } from '../CharlieBlue';
import {
  FIRST_60_STEPS,
  PERSONA_CARDS,
  buildAppLaunchQuery,
} from '../../domain/websiteDemo';
import deskArtImg from '../../assets/images/onboarding_anchors_life_1796097772706.webp';

interface SystemAndCharlieSectionProps {
  onOpenApp: (query?: string) => void;
}

const CHARLIE_ORBIT_PILLS: ReadonlyArray<{
  id: 'voice' | 'habits' | 'checkins' | 'rebalance';
  label: string;
  mood: CharlieMood;
  caption: string;
  icon: React.ComponentType<{ className?: string }>;
  positionClass: string;
}> = [
  {
    id: 'voice',
    label: 'Live Voice',
    mood: 'listening',
    caption: 'Talk hands-free while commuting or making tea—Charlie slots your plan cleanly.',
    icon: AudioLines,
    positionClass: 'sm:top-2 sm:left-2',
  },
  {
    id: 'habits',
    label: 'Habits',
    mood: 'celebrating',
    caption: 'Protects daily craft blocks like singing, reading, or workouts right on your clock.',
    icon: RotateCcw,
    positionClass: 'sm:top-2 sm:right-2',
  },
  {
    id: 'checkins',
    label: 'Check-Ins',
    mood: 'empathy',
    caption: 'Checks in gently only when a block is due—zero red overdue guilt.',
    icon: CheckSquare,
    positionClass: 'sm:bottom-2 sm:left-2',
  },
  {
    id: 'rebalance',
    label: 'Auto-Rebalance',
    mood: 'thinking',
    caption: 'Slides flexible work forward smoothly in one tap while meals stay locked.',
    icon: RefreshCw,
    positionClass: 'sm:bottom-2 sm:right-2',
  },
];

export const SystemAndCharlieSection: React.FC<SystemAndCharlieSectionProps> = ({
  onOpenApp,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [deskImgFailed, setDeskImgFailed] = useState(false);

  // Cursor-tracking gaze vector + orbital node state for Charlie Blue
  const [gazeVector, setGazeVector] = useState<{ x: number; y: number } | null>(null);
  const [activeOrbitId, setActiveOrbitId] = useState<'voice' | 'habits' | 'checkins' | 'rebalance'>('voice');
  const charlieStageRef = useRef<HTMLDivElement | null>(null);

  // Single-pass IntersectionObserver for Section 7 SVG path reveal
  const stepperRef = useRef<HTMLDivElement | null>(null);
  const [stepperRevealed, setStepperRevealed] = useState(false);

  useEffect(() => {
    const node = stepperRef.current;
    if (!node || prefersReducedMotion) {
      setStepperRevealed(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStepperRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [prefersReducedMotion]);

  const activeOrbit =
    CHARLIE_ORBIT_PILLS.find((item) => item.id === activeOrbitId) ?? CHARLIE_ORBIT_PILLS[0];

  const handleCharliePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !charlieStageRef.current) return;
    const rect = charlieStageRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    setGazeVector({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    });
  };

  return (
    <>
      {/* 4. AMBITION WITHOUT BURNOUT */}
      <section
        id="system"
        aria-labelledby="system-heading"
        className="px-5 sm:px-8 lg:px-12 py-10 lg:py-12"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Sunlit Desk Illustration */}
          <div className="lg:col-span-6">
            {deskImgFailed ? (
              <div className="aspect-[4/3] rounded-[22px] bg-[#FAF8F2] border border-indigo-950/8 p-8 flex flex-col justify-center">
                <div className="text-base font-extrabold text-[#151628]">
                  Calm rhythms before tasks
                </div>
                <p className="text-xs text-[#52546E] mt-1">
                  Protect morning fuel, focused work windows, and evening recharge.
                </p>
              </div>
            ) : (
              <div className="rounded-[22px] overflow-hidden border border-indigo-950/[0.06] shadow-[0_14px_34px_rgba(21,22,40,0.06)] bg-[#FDFBF7]">
                <img
                  src={deskArtImg}
                  alt="Warm sunlit wooden desk with yellow lamp, open planner notebook, coffee mug, and sneakers"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setDeskImgFailed(true)}
                  className="w-full h-auto block object-cover"
                />
              </div>
            )}
          </div>

          {/* Right Copy + 3 Crisp Checkmark Rows */}
          <div className="lg:col-span-6 space-y-4">
            <h2
              id="system-heading"
              className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-[32px] font-extrabold tracking-[-0.03em] text-[#151628] leading-[1.15] [text-wrap:balance]"
            >
              Ambition without burnout.
            </h2>
            <p className="text-sm sm:text-base text-[#52546E] leading-relaxed max-w-[44ch]">
              Structure your natural rhythms first. Protect sleep, meals, and focus so your day
              never feels like an endless to-do list.
            </p>
            <ul className="space-y-2.5 pt-1">
              {[
                'Protect meals & sleep into realistic blocks',
                'Voice-plan with Charlie Blue',
                'Rebalance your day in one tap',
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 text-sm font-medium text-[#2A2C44]"
                >
                  <Check className="w-4 h-4 text-[#5B4BE7] shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 5. MEET CHARLIE BLUE — INTERACTIVE CURSOR-TRACKING ORBITAL STAGE */}
      <section
        id="charlie-blue"
        aria-labelledby="charlie-heading"
        onPointerMove={handleCharliePointerMove}
        onPointerLeave={() => setGazeVector(null)}
        className="px-5 sm:px-8 lg:px-12 py-10 lg:py-12"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-5 space-y-3.5">
            <h2
              id="charlie-heading"
              className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-[32px] font-extrabold tracking-[-0.03em] text-[#151628] leading-[1.15] [text-wrap:balance]"
            >
              Meet Charlie Blue — your living AI co-pilot.
            </h2>
            <p className="text-sm sm:text-base text-[#52546E] leading-relaxed max-w-[40ch]">
              Charlie listens, learns, and schedules your day hands-free so you can focus on
              execution.
            </p>
            <p
              aria-live="polite"
              className="text-xs sm:text-[13px] font-semibold text-[#5B4BE7] min-h-[38px] leading-relaxed pt-1"
            >
              {activeOrbit.label}: <span className="text-[#52546E] font-medium">{activeOrbit.caption}</span>
            </p>
          </div>

          {/* Right Orbital Charlie Stage */}
          <div
            ref={charlieStageRef}
            className="lg:col-span-7 relative min-h-[250px] sm:min-h-[268px] flex flex-col sm:flex-row items-center justify-center"
          >
            {/* Subtle Dashed Orbital Connectors (Desktop) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 480 260"
              fill="none"
              className="pointer-events-none hidden sm:block absolute inset-0 w-full h-full"
            >
              <path
                d="M118 42 H175 L210 92"
                stroke="#D4D0EC"
                strokeWidth="1.25"
                strokeDasharray="3 4"
              />
              <path
                d="M362 42 H305 L270 92"
                stroke="#D4D0EC"
                strokeWidth="1.25"
                strokeDasharray="3 4"
              />
              <path
                d="M118 218 H175 L210 168"
                stroke="#D4D0EC"
                strokeWidth="1.25"
                strokeDasharray="3 4"
              />
              <path
                d="M362 218 H305 L270 168"
                stroke="#D4D0EC"
                strokeWidth="1.25"
                strokeDasharray="3 4"
              />
            </svg>

            {/* Radial Aura behind Charlie */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute w-44 h-44 rounded-full bg-[radial-gradient(circle,rgba(91,75,231,0.14)_0%,rgba(245,196,67,0.08)_55%,transparent_75%)] blur-lg"
            />

            {/* Interactive Charlie Blue Floating Head */}
            <div className="relative z-10 py-3 sm:py-0">
              <CharlieBlue
                mood={activeOrbit.mood}
                size={138}
                gazeVector={gazeVector}
                interactive
                onTap={() => {
                  const idx = CHARLIE_ORBIT_PILLS.findIndex((p) => p.id === activeOrbitId);
                  const next = CHARLIE_ORBIT_PILLS[(idx + 1) % CHARLIE_ORBIT_PILLS.length];
                  setActiveOrbitId(next.id);
                }}
              />
            </div>

            {/* 4 Orbiting Interactive Capability Pills */}
            <div className="grid grid-cols-2 gap-2.5 w-full mt-3 sm:mt-0 sm:contents">
              {CHARLIE_ORBIT_PILLS.map((pill) => {
                const Icon = pill.icon;
                const isActive = pill.id === activeOrbitId;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setActiveOrbitId(pill.id)}
                    aria-pressed={isActive}
                    data-testid={`charlie-orbit-${pill.id}`}
                    className={`sm:absolute z-10 ${pill.positionClass} min-h-[44px] sm:min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center sm:justify-start gap-2 whitespace-nowrap transition-transform duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5B4BE7] focus-visible:ring-offset-2 ${
                      isActive
                        ? 'bg-[#F5F3FF] text-[#4332C8] border border-[#5B4BE7]/45 shadow-[0_8px_20px_rgba(91,75,231,0.12)] -translate-y-0.5'
                        : 'bg-white text-[#2A2C44] border border-indigo-950/10 shadow-[0_6px_16px_rgba(21,22,40,0.05)] hover:-translate-y-0.5'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isActive ? 'text-[#4B3CD6]' : 'text-[#595B75]'
                      }`}
                    />
                    <span>{pill.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 6. BUILT FOR OVERLOADED LIVES (4 COLOR-BLOCKED PERSONA CARDS) */}
      <section
        id="for-you"
        aria-labelledby="personas-heading"
        className="px-5 sm:px-8 lg:px-12 py-10 lg:py-12"
      >
        <div className="text-center space-y-1.5 mb-7">
          <h2
            id="personas-heading"
            className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#151628]"
          >
            Built For Overloaded Lives
          </h2>
          <p className="text-sm text-[#4A4C66]">
            No matter how many roles you juggle, Prioritize keeps them in harmony.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {PERSONA_CARDS.map((card) => {
            const isLightText = card.textClass.includes('text-white');
            const descriptionClass =
              card.slug === 'student'
                ? 'text-white'
                : isLightText
                  ? 'text-[#D8DAF0]'
                  : 'text-[#23253D]';
            const focusRingClass = isLightText
              ? 'focus-visible:ring-[#F5C443] focus-visible:ring-offset-white'
              : 'focus-visible:ring-[#151628] focus-visible:ring-offset-white';
            return (
              <button
                key={card.slug}
                type="button"
                onClick={() => onOpenApp(buildAppLaunchQuery({ persona: card.slug }))}
                data-testid={`persona-card-${card.slug}`}
                className={`${card.bgClass} ${card.textClass} rounded-[18px] p-5 text-left flex flex-col justify-between min-h-[152px] shadow-[0_10px_24px_rgba(21,22,40,0.06)] hover:-translate-y-1 transition-transform duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${focusRingClass}`}
              >
                <div className="space-y-1.5">
                  <div className="font-['Plus_Jakarta_Sans'] text-[15px] font-extrabold tracking-tight">
                    {card.title}
                  </div>
                  <p className={`text-xs leading-relaxed ${descriptionClass}`}>
                    {card.description}
                  </p>
                </div>
                <div className="pt-4">
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 7. YOUR FIRST 60 SECONDS (4-NODE ANIMATED STEPPER) */}
      <section
        aria-labelledby="first-60-heading"
        className="px-5 sm:px-8 lg:px-12 py-10 lg:py-12"
      >
        <div className="text-center space-y-1.5 mb-8">
          <h2
            id="first-60-heading"
            className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#151628]"
          >
            Your First 60 Seconds
          </h2>
          <p className="text-sm text-[#4A4C66]">
            How Prioritize builds a day tailored to your mind.
          </p>
        </div>

        <div ref={stepperRef} className="relative max-w-4xl mx-auto">
          {/* Desktop Horizontal SVG Draw Line */}
          <svg
            aria-hidden="true"
            viewBox="0 0 800 40"
            preserveAspectRatio="none"
            className="hidden md:block absolute top-1 left-[11%] w-[78%] h-8 pointer-events-none"
          >
            <line
              x1="0"
              y1="20"
              x2="800"
              y2="20"
              stroke="#EAE6F9"
              strokeWidth="2"
            />
            <motion.line
              x1="0"
              y1="20"
              x2="800"
              y2="20"
              stroke="url(#stepper-grad)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="800"
              initial={{ strokeDashoffset: prefersReducedMotion ? 0 : 800 }}
              animate={{ strokeDashoffset: stepperRevealed ? 0 : 800 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            />
            <defs>
              <linearGradient id="stepper-grad" x1="0" y1="0" x2="800" y2="0" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#5B4BE7" />
                <stop offset="55%" stopColor="#8E7DF8" />
                <stop offset="100%" stopColor="#F5C443" />
              </linearGradient>
            </defs>
          </svg>

          <ol className="grid grid-cols-1 md:grid-cols-4 gap-5 md:gap-4 relative z-10">
            {FIRST_60_STEPS.map((step, index) => (
              <motion.li
                key={step.stepNumber}
                initial={prefersReducedMotion ? false : { y: 8 }}
                animate={stepperRevealed ? { y: 0 } : undefined}
                transition={{
                  duration: 0.22,
                  delay: prefersReducedMotion ? 0 : index * 0.08,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="flex md:flex-col items-start md:items-center md:text-center gap-3.5 md:gap-2.5"
              >
                <span
                  aria-hidden="true"
                  className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                    step.tone === 'indigo'
                      ? 'bg-[#EAE6FF] shadow-[0_0_0_5px_rgba(91,75,231,0.08)]'
                      : 'bg-[#FFF3CC] shadow-[0_0_0_5px_rgba(245,196,67,0.14)]'
                  }`}
                >
                  <span
                    className={`w-3.5 h-3.5 rounded-full ${
                      step.tone === 'indigo' ? 'bg-[#5B4BE7]' : 'bg-[#F5C443]'
                    }`}
                  />
                </span>
                <div>
                  <div className="font-['Plus_Jakarta_Sans'] text-sm font-extrabold text-[#151628]">
                    {step.title}
                  </div>
                  <div className="text-xs font-medium text-[#595B75] mt-0.5">{step.subtitle}</div>
                </div>
              </motion.li>
            ))}
          </ol>
        </div>
      </section>
    </>
  );
};
