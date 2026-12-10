import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BarChart3,
  Check,
  Flame,
  Mic,
  Quote,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { CharlieBlue } from '../CharlieBlue';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';
import { SPRING_SNAPPY } from '../../lib/microInteractions';

interface WebsiteStorySectionsProps {
  onOpenApp: () => void;
}

const CHARLIE_CAN_DO = [
  {
    title: 'Turn messy thoughts into a real timeline',
    detail:
      'Drop what is weighing on you and Charlie slots each task cleanly inside your actual Wake Up and Wind Down hours.',
  },
  {
    title: 'Rebalance your day when life interrupts',
    detail:
      'Overslept or stuck in a long meeting? Charlie calmly reflows flexible tasks without touching your locked boundaries.',
  },
  {
    title: 'Run 2-second shame-free check-ins',
    detail:
      'When a block passes, tap Done, Move, or Skip—no red overdue clutter or guilt lectures.',
  },
  {
    title: 'Learn your real daily rhythm',
    detail:
      'Spots repeating routines and peak energy windows so your schedule starts fitting you automatically.',
  },
] as const;

const CHARLIE_CANNOT_DO = [
  {
    title: 'Never overwrites your locked boundaries',
    detail:
      'Your sleep, meals, family time, and fixed commitments stay protected unless you explicitly move them.',
  },
  {
    title: 'Cannot do the deep work for you',
    detail:
      'Charlie removes planning friction and decision fatigue, while keeping you firmly in the driver’s seat.',
  },
  {
    title: 'Never traps you in endless AI chat',
    detail:
      'No generic motivational fluff or blank prompt boxes—every interaction maps directly to real blocks on your clock.',
  },
  {
    title: 'Never snoops or acts behind your back',
    detail:
      'Every schedule edit is transparent, reversible with instant Undo, and private to your workspace.',
  },
] as const;

interface DemoHabit {
  id: string;
  title: string;
  anchor: string;
  streak: number;
  done: boolean;
}

const INITIAL_DEMO_HABITS: DemoHabit[] = [
  { id: 'h-hydrate', title: 'Morning glass of water', anchor: 'After Wake Up', streak: 12, done: true },
  { id: 'h-move', title: '25m walk or workout', anchor: 'Protected break', streak: 9, done: true },
  { id: 'h-read', title: 'Read 10 pages', anchor: 'Afternoon reset', streak: 6, done: false },
  { id: 'h-winddown', title: 'Screens off before sleep', anchor: 'Before Wind Down', streak: 14, done: false },
];

export const WebsiteStorySections: React.FC<WebsiteStorySectionsProps> = ({ onOpenApp }) => {
  const [demoHabits, setDemoHabits] = useState<DemoHabit[]>(INITIAL_DEMO_HABITS);

  const completedHabits = demoHabits.filter((h) => h.done).length;
  const habitPct = Math.round((completedHabits / demoHabits.length) * 100);

  const toggleDemoHabit = (id: string) => {
    setDemoHabits((prev) =>
      prev.map((habit) =>
        habit.id === id
          ? {
              ...habit,
              done: !habit.done,
              streak: habit.done ? Math.max(0, habit.streak - 1) : habit.streak + 1,
            }
          : habit
      )
    );
  };

  return (
    <>
      {/* SECTION A: MEET CHARLIE BLUE — WHAT HE CAN DO, WHAT HE CANNOT DO, & ADD-ONS */}
      <section
        id="meet-charlie"
        data-testid="website-charlie-section"
        className="border-t border-[#E6E4F4] bg-[#FAF9FE] py-16 lg:py-24"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 space-y-12">
          {/* Header Row with Live Charlie Blue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-3">
              <div className="text-xs font-bold text-[#4F40E8]">
                Meet Charlie Blue · Your calm execution companion
              </div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151628] [text-wrap:balance]">
                Honest help for real days—with clear rules on what Charlie does and doesn&apos;t do.
              </h2>
              <p className="text-sm sm:text-base text-[#4B4D6B] leading-relaxed max-w-[60ch]">
                Most AI assistants try to talk your ear off or take over your calendar. Charlie Blue
                is different: a quiet, schedule-aware companion built to protect your energy, clear
                mental clutter, and stay strictly within your boundaries.
              </p>
            </div>

            <div className="lg:col-span-4 flex lg:justify-end">
              <div className="rounded-[26px] bg-white border border-[#E6E4F4] px-5 py-4 shadow-[0_14px_36px_rgba(79,64,232,0.08)] flex items-center gap-4 w-full sm:w-auto">
                <div className="w-16 h-16 rounded-2xl bg-[#F4F2FF] border border-[#E3DDFB] flex items-center justify-center shrink-0">
                  <CharlieBlue
                    size={54}
                    mood="greeting"
                    interactive={false}
                    ariaLabel="Charlie Blue companion"
                  />
                </div>
                <div className="min-w-0">
                  <div className="font-['Plus_Jakarta_Sans'] text-base font-extrabold text-[#151628]">
                    Charlie Blue
                  </div>
                  <p className="text-xs font-medium text-[#52546E] leading-snug mt-0.5">
                    Built into Prioritize to plan, rebalance, and reflect with zero guilt.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Transparent Side-by-Side: What Charlie Blue Can Do vs. Cannot Do */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Can Do */}
            <div className="rounded-[28px] bg-white border border-[#E6E4F4] p-6 sm:p-8 space-y-5 shadow-[0_10px_30px_rgba(21,22,40,0.04)]">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#F0EFFA]">
                <div>
                  <div className="text-xs font-extrabold text-[#4F40E8]">Built for momentum</div>
                  <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#151628] mt-0.5">
                    What Charlie Blue can do
                  </h3>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#ECEAFE] text-[#4F40E8] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </span>
              </div>

              <ul className="space-y-4">
                {CHARLIE_CAN_DO.map((item) => (
                  <li key={item.title} className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-[#E6F6EE] text-[#1E7A4F] flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                    <div className="space-y-0.5">
                      <div className="text-sm font-extrabold text-[#151628]">{item.title}</div>
                      <p className="text-xs sm:text-[13px] text-[#52546E] leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            {/* Cannot Do */}
            <div className="rounded-[28px] bg-white border border-[#E6E4F4] p-6 sm:p-8 space-y-5 shadow-[0_10px_30px_rgba(21,22,40,0.04)]">
              <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#F0EFFA]">
                <div>
                  <div className="text-xs font-extrabold text-[#5C5E7A]">Clear human guardrails</div>
                  <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#151628] mt-0.5">
                    What Charlie Blue cannot do
                  </h3>
                </div>
                <span className="w-9 h-9 rounded-xl bg-[#F3F2FA] text-[#4B4D6B] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </span>
              </div>

              <ul className="space-y-4">
                {CHARLIE_CANNOT_DO.map((item) => (
                  <li key={item.title} className="flex items-start gap-3">
                    <span className="w-5 h-5 rounded-full bg-[#F2F1FA] text-[#5C5E7A] flex items-center justify-center shrink-0 mt-0.5">
                      <X className="w-3 h-3" strokeWidth={2.8} />
                    </span>
                    <div className="space-y-0.5">
                      <div className="text-sm font-extrabold text-[#151628]">{item.title}</div>
                      <p className="text-xs sm:text-[13px] text-[#52546E] leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Charlie Blue Add-Ons: Live Voice & Conversational Day Analytics */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-['Plus_Jakarta_Sans'] text-xl sm:text-2xl font-extrabold text-[#151628]">
                Charlie Blue Add-Ons
              </h3>
              <span className="text-xs font-bold text-[#5C5E7A]">
                Two flagship ways Charlie keeps your day effortless
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Add-On 1: Live Voice */}
              <div
                data-testid="website-addon-live-voice"
                className="relative overflow-hidden rounded-[28px] bg-[#151628] text-white p-6 sm:p-8 flex flex-col justify-between gap-6 border border-[#25284A]"
              >
                <TopographicContourOverlay variant="card" className="opacity-55" />
                <div className="relative z-10 space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#FFE484]">
                    <Mic className="w-4 h-4" />
                    <span>Live Voice · Hands-Free Planning</span>
                  </div>
                  <h4 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-tight">
                    Talk through your day. Watch your timeline build itself.
                  </h4>
                  <p className="text-sm text-white/80 leading-relaxed">
                    Speak naturally while making coffee, walking, or commuting—&ldquo;Move my client
                    call to 2 PM and protect dinner at 7.&rdquo; Charlie Blue listens in real time,
                    responds in voice, and updates your schedule cleanly without a single tap.
                  </p>
                </div>

                {/* Live Voice Waveform Visual */}
                <div className="relative z-10 rounded-2xl bg-white/8 border border-white/14 p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#FFE484]">
                      &ldquo;I overslept—shift my morning work to 11:30.&rdquo;
                    </div>
                    <div className="text-xs text-white/75 mt-1">
                      Charlie adjusts your blocks live while keeping lunch &amp; sleep locked.
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                    {[14, 24, 32, 20, 28, 16].map((h, i) => (
                      <span
                        key={i}
                        style={{ height: `${h}px` }}
                        className="w-1 rounded-full bg-[#FBC94A]"
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Add-On 2: Conversational Day Analytics */}
              <div
                data-testid="website-addon-day-analytics"
                className="rounded-[28px] bg-white border border-[#E2DCFA] p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-[0_12px_32px_rgba(79,64,232,0.07)]"
              >
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 text-xs font-extrabold text-[#4F40E8]">
                    <BarChart3 className="w-4 h-4" />
                    <span>Conversational Day Analytics · 30-Day Insights</span>
                  </div>
                  <h4 className="font-['Plus_Jakarta_Sans'] text-2xl font-extrabold tracking-tight text-[#151628]">
                    Day analytics that actually talk to you like a human.
                  </h4>
                  <p className="text-sm text-[#4B4D6B] leading-relaxed">
                    Instead of dumping cold spreadsheets on you, Charlie Blue turns your check-ins
                    and focus sessions into plain-English daily debriefs—showing when you finish your
                    best work, why blocks slip, and how much margin keeps you calm.
                  </p>
                </div>

                {/* Plain-English Analytics Preview Card */}
                <div className="rounded-2xl bg-[#F6F4FF] border border-[#E2DCFA] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-extrabold text-[#3F31B5]">
                    <span>Charlie&apos;s Weekly Rhythm Readout</span>
                    <span className="tabular-nums text-[#4F40E8]">86% calm follow-through</span>
                  </div>
                  <p className="text-xs font-medium text-[#4B4D6B] leading-relaxed">
                    &ldquo;You complete 9 out of 10 focus blocks scheduled before 1:00 PM. Keeping a
                    30-minute lunch buffer cut afternoon reschedules in half this week.&rdquo;
                  </p>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {[
                      { label: 'Peak window', value: '9 AM – 12 PM' },
                      { label: 'Avg focus', value: '3h 20m / day' },
                      { label: 'Boundaries kept', value: '6 of 7 days' },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-xl bg-white border border-[#E7E3FA] px-2.5 py-2"
                      >
                        <div className="text-[10px] font-bold text-[#6E708D]">{stat.label}</div>
                        <div className="text-xs font-extrabold text-[#151628] tabular-nums mt-0.5">
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION B: HABITS SHOWCASE (WEBSITE ONLY) */}
      <section
        id="habits"
        data-testid="website-habits-section"
        className="border-t border-[#E6E4F4] bg-white py-16 lg:py-24"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-5 space-y-5">
              <div className="text-xs font-bold text-[#4F40E8]">
                Daily Habits · Quiet consistency
              </div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-3xl sm:text-4xl font-extrabold tracking-tight text-[#151628] [text-wrap:balance]">
                Build steady daily habits without turning life into another checklist.
              </h2>
              <p className="text-sm sm:text-base text-[#4B4D6B] leading-relaxed">
                Prioritize pairs your visual timeline with a dedicated Habits rhythm—so small,
                life-giving routines like hydration, movement, reading, and screen-free wind-downs
                grow quietly alongside your work without ever cluttering your focus queue.
              </p>

              <ul className="space-y-2.5 text-xs sm:text-sm font-semibold text-[#31334D]">
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#ECEAFE] text-[#4F40E8] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                  Anchor habits to natural moments like Wake Up, Lunch, or Wind Down
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#ECEAFE] text-[#4F40E8] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                  Track calm streaks that celebrate showing up, not perfection
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#ECEAFE] text-[#4F40E8] flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" strokeWidth={3} />
                  </span>
                  Keep habits separate from heavy tasks so your day stays breathable
                </li>
              </ul>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#4F40E8] hover:bg-[#3F31D4] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_10px_24px_rgba(79,64,232,0.22)] transition cursor-pointer"
                >
                  <span>Build Your Daily Habits</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Interactive Habit Preview Card */}
            <div className="lg:col-span-7">
              <div className="rounded-[28px] bg-[#FAF9FE] border border-[#E6E4F4] p-5 sm:p-7 space-y-5 shadow-[0_18px_48px_rgba(79,64,232,0.08)]">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#ECE9F8]">
                  <div>
                    <div className="text-[11px] font-extrabold text-[#4F40E8]">
                      Interactive Preview · Tap any habit
                    </div>
                    <h3 className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold text-[#151628] mt-0.5">
                      Today&apos;s Habit Rhythm
                    </h3>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#4F40E8] tabular-nums">
                      {habitPct}%
                    </div>
                    <div className="text-[11px] font-bold text-[#6E708D] tabular-nums">
                      {completedHabits} of {demoHabits.length} done
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="h-2 w-full rounded-full bg-[#EAE6FA] overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-linear-to-r from-[#4F40E8] to-[#7D68FA]"
                    animate={{ width: `${Math.max(8, habitPct)}%` }}
                    transition={SPRING_SNAPPY}
                  />
                </div>

                <div className="space-y-2.5">
                  {demoHabits.map((habit) => (
                    <motion.button
                      key={habit.id}
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => toggleDemoHabit(habit.id)}
                      aria-pressed={habit.done}
                      className={`w-full rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 text-left transition cursor-pointer ${
                        habit.done
                          ? 'bg-[#F4F1FF] border-[#CFC6FA]'
                          : 'bg-white border-[#E6E4F4] hover:border-[#BDB3F5]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                            habit.done
                              ? 'bg-[#4F40E8] border-[#4F40E8] text-white'
                              : 'bg-white border-[#C8C2EC] text-transparent'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                        <div className="min-w-0">
                          <div
                            className={`text-sm font-extrabold truncate ${
                              habit.done ? 'text-[#3F31B5]' : 'text-[#151628]'
                            }`}
                          >
                            {habit.title}
                          </div>
                          <div className="text-[11px] font-semibold text-[#6E708D]">
                            {habit.anchor}
                          </div>
                        </div>
                      </div>

                      <span className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#E6E2F8] px-2.5 py-1 text-xs font-extrabold text-[#4F40E8] tabular-nums shrink-0">
                        <Flame className="w-3.5 h-3.5 text-[#F59E0B]" />
                        <span>{habit.streak}d</span>
                      </span>
                    </motion.button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION C: MEET THE FOUNDER */}
      <section
        id="meet-the-founder"
        data-testid="website-founder-section"
        className="border-t border-[#E6E4F4] bg-[#FAF9FE] py-16 lg:py-24"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="rounded-[32px] bg-white border border-[#E6E4F4] p-7 sm:p-10 lg:p-12 shadow-[0_20px_56px_rgba(79,64,232,0.08)] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left: Founder Identity Card */}
            <div className="lg:col-span-4 space-y-5">
              <div className="relative overflow-hidden rounded-[26px] bg-linear-to-br from-[#4332C8] via-[#5B4BE7] to-[#745CF5] text-white p-6 space-y-5 shadow-[0_16px_38px_rgba(79,64,232,0.24)]">
                <TopographicContourOverlay variant="hero" className="opacity-55" />
                <div className="relative z-10 flex items-center gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-white/16 border border-white/25 backdrop-blur-xs flex items-center justify-center font-['Plus_Jakarta_Sans'] text-xl font-extrabold tracking-tight text-[#FFE484] shrink-0">
                    AT
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#FFE484] tracking-wide">
                      Founder &amp; CEO
                    </div>
                    <div className="font-['Plus_Jakarta_Sans'] text-lg font-extrabold leading-tight mt-0.5">
                      Abdulrahman Turay
                    </div>
                    <div className="text-xs font-medium text-white/80 mt-0.5">
                      Creator of Prioritize
                    </div>
                  </div>
                </div>

                <div className="relative z-10 pt-4 border-t border-white/18 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-white/70 font-semibold">Core belief</div>
                    <div className="font-extrabold text-white mt-0.5">Human boundaries first</div>
                  </div>
                  <div>
                    <div className="text-white/70 font-semibold">Built for</div>
                    <div className="font-extrabold text-white mt-0.5">Real, imperfect days</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Founder Story & Philosophy */}
            <div className="lg:col-span-8 space-y-5">
              <div className="text-xs font-bold text-[#4F40E8]">Meet the Founder</div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl lg:text-[34px] font-extrabold tracking-tight text-[#151628] leading-[1.16] [text-wrap:balance]">
                &ldquo;I built Prioritize because productivity apps kept punishing me for being
                human.&rdquo;
              </h2>

              <div className="space-y-3.5 text-sm sm:text-[15px] text-[#4B4D6B] leading-relaxed">
                <p>
                  Like so many builders, students, and busy professionals, I tried every checklist and
                  calendar on the market. They all worked great on a fantasy day where nothing went
                  wrong—and fell apart the moment you overslept, took care of family, or needed a
                  breather. Suddenly your screen was covered in angry red overdue badges.
                </p>
                <p>
                  Prioritize was created from a simpler promise: your sleep, meals, and peace of mind
                  come first, and your focus wraps around them. With one calm visual timeline,
                  repeatable daily habits, and Charlie Blue ready to rebalance the day without
                  judgment, you spend less time managing lists and more time actually living and
                  shipping what matters.
                </p>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-4 border-t border-[#F0EFFA]">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-[#3F31B5]">
                  <span className="inline-flex items-center gap-2">
                    <Quote className="w-4 h-4 text-[#4F40E8]" />
                    <span>Abdulrahman Turay · Founder &amp; CEO, Prioritize</span>
                  </span>
                  <span aria-hidden="true" className="text-[#C7C2E4]">
                    ·
                  </span>
                  <a
                    href="mailto:useprioritize@gmail.com"
                    className="text-[#4F40E8] hover:underline"
                  >
                    useprioritize@gmail.com
                  </a>
                </div>
                <button
                  type="button"
                  onClick={onOpenApp}
                  className="text-xs font-extrabold text-[#4F40E8] hover:text-[#3A2BBF] inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <span>Claim Free Beta Access</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
};
