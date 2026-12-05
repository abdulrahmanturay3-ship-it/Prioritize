import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Download,
  FileText,
  Flame,
  Globe,
  Heart,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  Pencil,
  RefreshCw,
  Repeat,
  Shield,
  ShieldCheck,
  Sliders,
  Sparkles,
  Volume2,
  WifiOff,
} from 'lucide-react';
import type { AlarmSoundStyle, DayCapacitySummary, WorkspaceState } from '../../domain/types';
import type { ExecutionLearningSummary } from '../../domain/executionLearning';
import {
  HOBBY_CATALOG,
  LIKES_CATALOG,
  type PersonalIdentityProfile,
} from '../../domain/userProfile';
import { evaluatePaywallMoment } from '../../domain/paywallTrigger';
import type { TiltAngles } from '../../domain/devicePhysics';
import { computeDashboardAnalytics } from '../../domain/insightsMetrics';
import { formatDurationHuman, formatLocalDateKey, formatMinutesAsClock } from '../../domain/scheduler';
import { ALARM_SOUND_OPTIONS, playStartPingSound } from '../../lib/alarmAudio';
import { PWAInstallCard } from '../PWAInstallCard';
import { BottomSheet } from '../primitives/BottomSheet';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';

export type ProToolId = 'jarvis' | 'habits' | 'routines' | 'insights';

interface ProfileViewProps {
  workspace: WorkspaceState;
  capacity: DayCapacitySummary;
  todayKey: string;
  isAuthenticated: boolean;
  isOnline: boolean;
  pushPermission: NotificationPermission | 'unsupported';
  pushSubscribed: boolean;
  simClockOffsetMinutes: number;
  simOffline: boolean;
  onUpdateSettings: (updates: {
    displayName?: string;
    careerTitle?: string;
    hobbies?: string[];
    likes?: string[];
    motto?: string;
    workStartMinutes?: number;
    workEndMinutes?: number;
    bufferMinutes?: number;
    autopilotEnabled?: boolean;
    alarmSound?: AlarmSoundStyle;
    alarmVibrate?: boolean;
    warnBeforeMinutes?: number;
  }) => Promise<void>;
  onTestStartPing: () => void;
  onEnablePush: () => Promise<void>;
  onTestPush: () => Promise<void>;
  onOpenPaywall: (reason?: string) => void;
  onOpenProTool: (tool: ProToolId) => void;
  onOpenLiveVoice?: () => void;
  onOpenSearchPlan?: () => void;
  onOpenLegal: (tab: 'privacy' | 'terms') => void;
  onOpenFeedback: () => void;
  isPro: boolean;
  canToggleProPreview: boolean;
  proPreviewEnabled: boolean;
  onToggleProPreview: (next: boolean) => void;
  onExportJson: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  authError?: string | null;
  authLoading?: boolean;
  onSetSimClockOffset: (minutes: number) => void;
  onToggleSimOffline: () => void;
  onSimulateOverload: () => void;
  onLoadSampleDay: () => Promise<void>;
  onReplayOnboarding?: () => void;
  learningSummary?: ExecutionLearningSummary;
  identityProfile?: PersonalIdentityProfile;
  onUpdateIdentityProfile?: (next: PersonalIdentityProfile) => void;
  deviceTilt?: TiltAngles;
}

const PRO_TOOLS: Array<{
  id: ProToolId;
  title: string;
  subtitle: string;
  Icon: React.ComponentType<{ className?: string }>;
  accentBg: string;
  accentText: string;
  lockReason: string;
}> = [
  {
    id: 'jarvis',
    title: 'Jarvis Assistant',
    subtitle: 'Replan your day by voice or text',
    Icon: Sparkles,
    accentBg: 'bg-[#ECE9FF]',
    accentText: 'text-[#4332C8]',
    lockReason: 'Unlock Jarvis AI Assistant to add tasks and reorganize your day in plain language.',
  },
  {
    id: 'habits',
    title: 'Daily Habits',
    subtitle: 'Track streaks and recurring goals',
    Icon: Flame,
    accentBg: 'bg-[#FFF3DC]',
    accentText: 'text-[#B86E14]',
    lockReason: 'Unlock Daily Habits to build consistent daily routines and track streaks.',
  },
  {
    id: 'routines',
    title: 'Routines Timetable',
    subtitle: 'Auto-schedule weekly wake-to-sleep blocks',
    Icon: Repeat,
    accentBg: 'bg-[#E6F6EE]',
    accentText: 'text-[#1E7A4F]',
    lockReason: 'Unlock Repeating Routines to automate your daily morning, work, and evening timetable.',
  },
  {
    id: 'insights',
    title: '30-Day Insights',
    subtitle: 'Consistency heatmap and time accuracy',
    Icon: BarChart3,
    accentBg: 'bg-[#FDECEF]',
    accentText: 'text-[#C6365A]',
    lockReason: 'Unlock 30-Day Insights to inspect focus accuracy, peak hours, and consistency heatmaps.',
  },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  workspace,
  capacity,
  todayKey,
  isAuthenticated,
  isOnline,
  pushPermission,
  pushSubscribed,
  simClockOffsetMinutes,
  simOffline,
  onUpdateSettings,
  onTestStartPing,
  onEnablePush,
  onTestPush,
  onOpenPaywall,
  onOpenProTool,
  onOpenLiveVoice,
  onOpenSearchPlan,
  onOpenLegal,
  onOpenFeedback,
  isPro,
  canToggleProPreview,
  proPreviewEnabled,
  onToggleProPreview,
  onExportJson,
  onDeleteAccount,
  onSignOut,
  onSignInGoogle,
  authError,
  authLoading = false,
  onSetSimClockOffset,
  onToggleSimOffline,
  onSimulateOverload,
  onLoadSampleDay,
  onReplayOnboarding,
  learningSummary,
  identityProfile,
  onUpdateIdentityProfile,
  deviceTilt = { rotateX: 0, rotateY: 0 },
}) => {
  const { user } = workspace;

  const analytics = useMemo(
    () => computeDashboardAnalytics(workspace, capacity, todayKey),
    [workspace, capacity, todayKey]
  );

  const todayBlocks = useMemo(
    () =>
      workspace.blocks.filter(
        (b) =>
          b.status !== 'CANCELLED' &&
          formatLocalDateKey(new Date(b.startAt).getTime()) === todayKey
      ),
    [workspace.blocks, todayKey]
  );
  const completedTodayCount = useMemo(
    () => todayBlocks.filter((b) => b.status === 'COMPLETED').length,
    [todayBlocks]
  );
  const openTodayCount = Math.max(0, todayBlocks.length - completedTodayCount);
  const inboxCount = useMemo(
    () => workspace.tasks.filter((t) => t.status === 'INBOX' || t.status === 'READY').length,
    [workspace.tasks]
  );
  const totalCompletedTasks = useMemo(
    () => workspace.tasks.filter((t) => t.status === 'COMPLETED').length,
    [workspace.tasks]
  );
  const customListCount = useMemo(
    () => workspace.projects.filter((p) => !p.isInbox).length,
    [workspace.projects]
  );

  const [selectedDayIdx, setSelectedDayIdx] = useState(
    Math.max(0, analytics.last7DaysHistory.length - 1)
  );
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showWorkModal, setShowWorkModal] = useState(false);
  const [showBufferModal, setShowBufferModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showTestingTools, setShowTestingTools] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [pointerTilt, setPointerTilt] = useState<TiltAngles>({ rotateX: 0, rotateY: 0 });

  const [editName, setEditName] = useState(user.displayName);
  const [editCareer, setEditCareer] = useState(
    identityProfile?.careerRole || user.careerTitle || ''
  );
  const [editHobbies, setEditHobbies] = useState<string[]>(identityProfile?.hobbies ?? []);
  const [editLikes, setEditLikes] = useState<string[]>(identityProfile?.likes ?? []);
  const [editMotto, setEditMotto] = useState(identityProfile?.motto ?? '');
  const [workStartHour, setWorkStartHour] = useState(Math.floor(user.workStartMinutes / 60));
  const [workEndHour, setWorkEndHour] = useState(Math.floor(user.workEndMinutes / 60));
  const [saving, setSaving] = useState(false);

  const paywallMoment = useMemo(
    () =>
      evaluatePaywallMoment({
        isPro,
        completedTasksTotal: totalCompletedTasks,
        totalCheckIns: learningSummary?.totalCheckIns ?? 0,
        customListCount,
        dismissedRecently: nudgeDismissed,
      }),
    [isPro, totalCompletedTasks, learningSummary?.totalCheckIns, customListCount, nudgeDismissed]
  );

  const effectiveTilt: TiltAngles =
    identityProfile?.motionTiltDepth === false
      ? { rotateX: 0, rotateY: 0 }
      : {
          rotateX: deviceTilt.rotateX !== 0 ? deviceTilt.rotateX : pointerTilt.rotateX,
          rotateY: deviceTilt.rotateY !== 0 ? deviceTilt.rotateY : pointerTilt.rotateY,
        };

  const showDevToolsGate =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('dev') === '1';

  const initials =
    user.displayName
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || 'PR';

  const maxHistoryMins = Math.max(
    45,
    ...analytics.last7DaysHistory.map((d) => Math.max(d.plannedMinutes, d.completedMinutes))
  );
  const activeDay =
    analytics.last7DaysHistory[selectedDayIdx] ??
    analytics.last7DaysHistory[analytics.last7DaysHistory.length - 1];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSaving(true);
    try {
      await onUpdateSettings({
        displayName: editName.trim(),
        careerTitle: editCareer.trim() || undefined,
        hobbies: editHobbies,
        likes: editLikes,
        motto: editMotto.trim(),
      });
      if (identityProfile && onUpdateIdentityProfile) {
        onUpdateIdentityProfile({
          ...identityProfile,
          careerRole: editCareer.trim(),
          hobbies: editHobbies,
          likes: editLikes,
          motto: editMotto.trim(),
        });
      }
      setShowProfileModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveWorkWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (workEndHour <= workStartHour) return;
    setSaving(true);
    try {
      await onUpdateSettings({
        workStartMinutes: workStartHour * 60,
        workEndMinutes: workEndHour * 60,
      });
      setShowWorkModal(false);
    } finally {
      setSaving(false);
    }
  };

  const pushStatusLabel =
    pushPermission === 'unsupported'
      ? 'Unsupported in this browser'
      : pushPermission === 'denied'
        ? 'Blocked in browser settings'
        : pushPermission === 'granted'
          ? pushSubscribed
            ? 'Active (Background alerts ready)'
            : 'Allowed (Tap to enable)'
          : 'Not enabled yet';

  return (
    <div className="space-y-4">
      {/* 1. Personalized User Dashboard Hero with Subtle 3D Tilt Physics */}
      <motion.section
        aria-label="User dashboard overview"
        animate={{
          rotateX: effectiveTilt.rotateX,
          rotateY: effectiveTilt.rotateY,
        }}
        transition={{
          rotateX: { type: 'spring', stiffness: 260, damping: 20 },
          rotateY: { type: 'spring', stiffness: 260, damping: 20 },
        }}
        style={{ transformPerspective: 900 }}
        onMouseMove={(e) => {
          if (identityProfile?.motionTiltDepth === false) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
          setPointerTilt({ rotateX: -ny * 4, rotateY: nx * 4 });
        }}
        onMouseLeave={() => setPointerTilt({ rotateX: 0, rotateY: 0 })}
        className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] text-white p-5 shadow-lg shadow-[#5B4BE7]/20"
      >
        <TopographicContourOverlay variant="dashboard" />

        <div className="relative z-10 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-12 h-12 rounded-2xl bg-white/18 border border-white/25 text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-sm">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <h1 className="text-xl font-extrabold tracking-tight leading-tight truncate">
                  {user.displayName}
                </h1>
                <p className="text-xs text-white/90 mt-0.5 truncate font-semibold">
                  {identityProfile?.careerRole || user.careerTitle || 'Personal Planner'}
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={!isOnline}
              onClick={() => {
                setEditName(user.displayName);
                setEditCareer(identityProfile?.careerRole || user.careerTitle || '');
                setEditHobbies(identityProfile?.hobbies ?? []);
                setEditLikes(identityProfile?.likes ?? []);
                setEditMotto(identityProfile?.motto ?? '');
                setShowProfileModal(true);
              }}
              aria-label="Edit personal profile"
              className="min-h-[36px] px-2.5 sm:px-3 rounded-xl bg-white/16 hover:bg-white/24 border border-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Edit</span>
              <span className="hidden sm:inline">Edit Profile</span>
            </button>
          </div>

          <div
            className="flex items-center gap-1.5 min-w-0 text-[11px] font-bold text-white/85"
            title={`${isPro ? 'Prioritize Pro' : 'Free Plan'}${isAuthenticated && user.email ? ` · ${user.email}` : ''}`}
          >
            <span className="shrink-0 whitespace-nowrap">
              {isPro ? 'Prioritize Pro' : 'Free Plan'}
            </span>
            {isAuthenticated && user.email && (
              <>
                <span aria-hidden="true" className="text-white/55 shrink-0">
                  ·
                </span>
                <span className="min-w-0 truncate">{user.email}</span>
              </>
            )}
          </div>

          {/* Personal Identity Strip: Hobbies, Likes & Motto */}
          {identityProfile && (
            <div className="rounded-2xl bg-white/12 border border-white/18 px-3.5 py-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-white/95">
                {identityProfile.hobbies.length > 0 && (
                  <span className="inline-flex items-center gap-1">
                    <Heart className="w-3 h-3 text-[#FBC94A]" />
                    <span>{identityProfile.hobbies.slice(0, 3).join(', ')}</span>
                  </span>
                )}
                {identityProfile.hobbies.length > 0 && identityProfile.likes.length > 0 && (
                  <span className="text-white/50">·</span>
                )}
                {identityProfile.likes.length > 0 && (
                  <span className="text-white/85">
                    Likes: {identityProfile.likes.slice(0, 2).join(', ')}
                  </span>
                )}
              </div>
              {identityProfile.motto && (
                <p className="text-[11px] text-white/80 italic leading-snug">
                  &ldquo;{identityProfile.motto}&rdquo;
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => onOpenPaywall()}
              className="min-h-[38px] bg-[#FBC94A] hover:bg-[#F5BE32] text-[#1A1B2E] font-extrabold text-xs px-3.5 py-2 rounded-xl border-b-[3px] border-[#D49D1F] inline-flex items-center gap-1.5 whitespace-nowrap transition cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span>{isPro ? 'Manage Pro Plan' : 'Upgrade to Pro'}</span>
            </button>

            {/* Clean Free / Pro Preview Toggle when testing locally or before Stripe keys are added */}
            {canToggleProPreview && (
              <div
                role="group"
                aria-label="Switch plan view"
                className="inline-flex items-center rounded-xl bg-black/20 p-0.5 border border-white/20"
              >
                <button
                  type="button"
                  onClick={() => onToggleProPreview(false)}
                  aria-pressed={!proPreviewEnabled}
                  className={`min-h-[32px] px-3 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    !proPreviewEnabled
                      ? 'bg-white text-[#4332C8] shadow-xs'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Free
                </button>
                <button
                  type="button"
                  onClick={() => onToggleProPreview(true)}
                  aria-pressed={proPreviewEnabled}
                  className={`min-h-[32px] px-3 rounded-lg text-[11px] font-extrabold transition cursor-pointer ${
                    proPreviewEnabled
                      ? 'bg-[#FBC94A] text-[#1A1B2E] shadow-xs'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  Pro Preview
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.section>

      {/* Account Authentication & Cloud Sync Card */}
      {!isAuthenticated && (
        <section
          aria-label="Account sign in prompt"
          className="rounded-[22px] bg-white border-2 border-[#DCD6FA] p-4 space-y-2.5 shadow-2xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="w-9 h-9 rounded-xl bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center shrink-0 mt-0.5">
                <ShieldCheck className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm font-extrabold text-[#1A1B2E]">
                  Previewing locally on this device
                </h2>
                <p className="text-xs text-[#52546E] mt-0.5 leading-relaxed">
                  Sign in with Google to save your tasks to your private account, sync across
                  devices, and unlock Live Voice &amp; Web Search planning.
                </p>
              </div>
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl bg-[#FDECEC] border border-[#F8BABA] px-3 py-2 text-xs font-bold text-[#9C2B2B]"
            >
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={authLoading || !isOnline}
            onClick={() => void onSignInGoogle()}
            className="w-full min-h-[44px] rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-60 text-white text-xs font-extrabold transition cursor-pointer"
          >
            {authLoading ? 'Signing in...' : 'Sign in with Google to Save & Sync'}
          </button>
        </section>
      )}

      {/* Smart Contextual Paywall Milestone Card (Value-First Timing) */}
      {paywallMoment.shouldNudge && (
        <section
          aria-label="Pro momentum upgrade suggestion"
          className="rounded-[22px] bg-linear-to-r from-[#FFF8E4] via-[#FFF3D1] to-[#F7F3FF] border border-[#F2DDA3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="min-w-0 space-y-1">
            <div className="flex items-start gap-1.5 text-xs font-extrabold text-[#9E5B08] leading-snug">
              <Crown className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
              <span>{paywallMoment.headline}</span>
            </div>
            <p className="text-xs text-[#52546E] leading-relaxed">{paywallMoment.body}</p>
          </div>
          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-2 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenPaywall(paywallMoment.body)}
              className="min-h-[36px] px-3.5 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold whitespace-nowrap transition cursor-pointer"
            >
              {paywallMoment.ctaLabel}
            </button>
            <button
              type="button"
              onClick={() => setNudgeDismissed(true)}
              className="text-[11px] font-bold text-[#7A7C98] hover:underline whitespace-nowrap cursor-pointer"
            >
              Maybe later
            </button>
          </div>
        </section>
      )}

      {/* 2 & 3. Desktop 2-Column Overview: Task Summary + Pro Power Tools */}
      <div
        data-testid="dashboard-overview-grid"
        className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
      >
      <section
        aria-label="Task execution summary"
        className="lg:col-span-7 bg-white border border-[#E8E6F5] rounded-[24px] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-[#1A1B2E]">Task Summary</h2>
            <p className="text-xs text-[#52546E] mt-0.5">
              Live snapshot of your tasks and completed focus time
            </p>
          </div>
          <span className="text-xs font-extrabold text-[#5B4BE7] tabular-nums shrink-0 whitespace-nowrap pt-0.5">
            {inboxCount} in inbox
          </span>
        </div>

        {/* 3 Real KPI Tiles */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-[#F4F2FF] border border-[#E7E3FA] p-2.5 sm:p-3 min-w-0">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#52546E] min-w-0">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#1E7A4F] shrink-0" />
              <span className="truncate">Done</span>
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-[#1A1B2E] tabular-nums mt-1 truncate">
              {completedTodayCount}
            </div>
          </div>

          <div className="rounded-2xl bg-[#FAF9FF] border border-[#EAE7F8] p-2.5 sm:p-3 min-w-0">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#52546E] min-w-0">
              <Clock className="w-3.5 h-3.5 text-[#5B4BE7] shrink-0" />
              <span className="truncate">Open</span>
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-[#1A1B2E] tabular-nums mt-1 truncate">
              {openTodayCount}
            </div>
          </div>

          <div className="rounded-2xl bg-[#FFF8E6] border border-[#F3E2B5] p-2.5 sm:p-3 min-w-0">
            <div className="flex items-center gap-1 text-[11px] font-bold text-[#9E5B08] min-w-0">
              <Flame className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
              <span className="truncate">7d Focus</span>
            </div>
            <div className="text-lg sm:text-xl font-extrabold text-[#1A1B2E] tabular-nums mt-1 truncate">
              {formatDurationHuman(analytics.totalFocusMinutesLast7)}
            </div>
          </div>
        </div>

        {/* Interactive Last 7 Days Activity Bar Chart */}
        <div className="pt-1 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-[#1A1B2E]">Last 7 Days</span>
            {activeDay && (
              <span className="font-bold text-[#4332C8] tabular-nums">
                {activeDay.isToday ? 'Today' : `${activeDay.weekday} ${activeDay.dayNum}`}:{' '}
                {formatDurationHuman(activeDay.completedMinutes)} done
              </span>
            )}
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-[88px] pt-1">
            {analytics.last7DaysHistory.map((d, idx) => {
              const selected = idx === selectedDayIdx;
              const plannedPct = Math.max(12, Math.round((d.plannedMinutes / maxHistoryMins) * 100));
              const donePct = Math.round((d.completedMinutes / maxHistoryMins) * 100);
              return (
                <button
                  key={d.dateKey}
                  type="button"
                  onClick={() => setSelectedDayIdx(idx)}
                  aria-label={`${d.weekday}: ${d.completedMinutes} minutes done`}
                  className="h-full flex flex-col items-center justify-end gap-1.5 cursor-pointer"
                >
                  <div className="w-full flex-1 flex items-end justify-center gap-1">
                    <div
                      className="w-2 rounded-t-md bg-[#E6E2FA] transition-all"
                      style={{ height: `${plannedPct}%` }}
                    />
                    <div
                      className={`w-2 rounded-t-md transition-all ${
                        d.completedMinutes === 0
                          ? 'bg-[#D7D2F7]'
                          : selected
                            ? 'bg-[#FBC94A]'
                            : 'bg-[#5B4BE7]'
                      }`}
                      style={{
                        height: d.completedMinutes > 0 ? `${Math.max(14, donePct)}%` : '3px',
                      }}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-extrabold ${
                      selected || d.isToday ? 'text-[#4332C8]' : 'text-[#767894]'
                    }`}
                  >
                    {d.isToday ? 'Today' : d.weekday}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Personalized Execution Learning Summary */}
        {learningSummary && (
          <div className="rounded-2xl bg-[#F6F4FF] border border-[#E4DFFA] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4332C8]">
                <Sparkles className="w-3.5 h-3.5 text-[#5B4BE7]" />
                <span>What Prioritize Learned</span>
              </div>
              <span className="text-[11px] font-bold text-[#52546E] tabular-nums">
                {learningSummary.totalCheckIns === 0
                  ? 'No check-ins yet'
                  : `${learningSummary.totalCheckIns} ${
                      learningSummary.totalCheckIns === 1 ? 'check-in' : 'check-ins'
                    }`}
              </span>
            </div>

            {learningSummary.totalCheckIns > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#1A1B2E] tabular-nums">
                <span>On-time starts: {learningSummary.onTimeStartPct}%</span>
                <span className="text-[#C7C2E4]">·</span>
                <span>Pace: {learningSummary.averageDurationMultiplier.toFixed(2)}x</span>
                {learningSummary.topDifficultyLabel && (
                  <>
                    <span className="text-[#C7C2E4]">·</span>
                    <span className="text-[#9E5B08]">
                      Friction: {learningSummary.topDifficultyLabel}
                    </span>
                  </>
                )}
              </div>
            )}

            <p className="text-xs text-[#52546E] leading-relaxed">
              {learningSummary.personalizedTip}
            </p>

            {learningSummary.totalCheckIns > 0 &&
              learningSummary.recommendedBufferMinutes !== user.bufferMinutes && (
                <button
                  type="button"
                  disabled={!isOnline}
                  onClick={() =>
                    void onUpdateSettings({
                      bufferMinutes: learningSummary.recommendedBufferMinutes,
                    })
                  }
                  className="min-h-[34px] px-3 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white text-[11px] font-extrabold transition cursor-pointer"
                >
                  Apply {learningSummary.recommendedBufferMinutes}m break between tasks
                </button>
              )}
          </div>
        )}
      </section>

      {/* 3. Structured Pro Power Tools Hub */}
      <section
        aria-label="Pro power tools"
        className="lg:col-span-5 bg-white border border-[#E8E6F5] rounded-[24px] p-4 sm:p-5 space-y-3.5"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-[#1A1B2E]">Pro Power Tools</h2>
            <p className="text-xs text-[#52546E] mt-0.5">
              {isPro
                ? 'All advanced execution tools unlocked and organized here.'
                : 'Keep Home simple. Unlock advanced tools when you need them.'}
            </p>
          </div>
          <span
            className={`text-[11px] font-extrabold shrink-0 whitespace-nowrap pt-0.5 ${
              isPro ? 'text-[#1E7A4F]' : 'text-[#5B4BE7]'
            }`}
          >
            {isPro ? 'Unlocked' : 'Pro'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
          {onOpenLiveVoice && (
            <button
              type="button"
              onClick={() => {
                if (isPro) {
                  onOpenLiveVoice();
                } else {
                  onOpenPaywall(
                    'Upgrade to Prioritize Pro to talk hands-free with Live Voice planning.'
                  );
                }
              }}
              className="rounded-2xl bg-[#FAF9FF] hover:bg-[#F3F0FF] border border-[#EAE6FA] p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center shrink-0">
                  <Mic className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#1A1B2E] truncate">
                    Live Voice Session
                  </div>
                  <div className="text-[11px] font-medium text-[#52546E] line-clamp-1">
                    Real-time voice planning &amp; task capture
                  </div>
                </div>
              </div>
              {isPro ? (
                <ChevronRight className="w-4 h-4 text-[#5B4BE7] shrink-0" />
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#5B4BE7] shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Pro</span>
                </span>
              )}
            </button>
          )}

          {onOpenSearchPlan && (
            <button
              type="button"
              onClick={() => {
                if (isPro) {
                  onOpenSearchPlan();
                } else {
                  onOpenPaywall(
                    'Upgrade to Prioritize Pro to research live topics and build action plans with Google Search.'
                  );
                }
              }}
              className="rounded-2xl bg-[#FAF9FF] hover:bg-[#F3F0FF] border border-[#EAE6FA] p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center shrink-0">
                  <Globe className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#1A1B2E] truncate">
                    Web Search Plan
                  </div>
                  <div className="text-[11px] font-medium text-[#52546E] line-clamp-1">
                    Live research with sources &amp; task steps
                  </div>
                </div>
              </div>
              {isPro ? (
                <ChevronRight className="w-4 h-4 text-[#5B4BE7] shrink-0" />
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#5B4BE7] shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Pro</span>
                </span>
              )}
            </button>
          )}

          {PRO_TOOLS.map(({ id, title, subtitle, Icon, accentBg, accentText, lockReason }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                if (isPro) {
                  onOpenProTool(id);
                } else {
                  onOpenPaywall(lockReason);
                }
              }}
              className="rounded-2xl bg-[#FAF9FF] hover:bg-[#F3F0FF] border border-[#EAE6FA] p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`w-10 h-10 rounded-xl ${accentBg} ${accentText} flex items-center justify-center shrink-0`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#1A1B2E] truncate">{title}</div>
                  <div className="text-[11px] font-medium text-[#52546E] line-clamp-1">
                    {subtitle}
                  </div>
                </div>
              </div>

              {isPro ? (
                <ChevronRight className="w-4 h-4 text-[#5B4BE7] shrink-0" />
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#5B4BE7] shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Pro</span>
                </span>
              )}
            </button>
          ))}
        </div>
      </section>
      </div>

      {/* 4. Settings & Support 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Column: Reminders & Alarms */}
        <div className="space-y-4">
          <div className="bg-white border border-[#E8E6F5] rounded-[24px] p-5 space-y-4">
            <h2 className="text-base font-extrabold text-[#1A1B2E]">Reminders &amp; Alarms</h2>

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={!isOnline}
                onClick={() => {
                  setWorkStartHour(Math.floor(user.workStartMinutes / 60));
                  setWorkEndHour(Math.floor(user.workEndMinutes / 60));
                  setShowWorkModal(true);
                }}
                className="min-w-0 bg-[#F3F1FF] hover:bg-[#E7E3FF] disabled:opacity-60 rounded-2xl p-3 sm:p-3.5 text-left transition cursor-pointer"
              >
                <div className="text-xs font-bold text-[#52546E] truncate">Active Hours</div>
                <div className="text-[13px] sm:text-sm font-extrabold text-[#4734CE] mt-1 tabular-nums leading-snug">
                  {formatMinutesAsClock(user.workStartMinutes)} –{' '}
                  {formatMinutesAsClock(user.workEndMinutes)}
                </div>
              </button>

              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setShowBufferModal(true)}
                className="min-w-0 bg-[#FFF6DF] hover:bg-[#FDEEC7] disabled:opacity-60 rounded-2xl p-3 sm:p-3.5 text-left transition cursor-pointer"
              >
                <div className="text-xs font-bold text-[#52546E] truncate">Task Buffer</div>
                <div className="text-[13px] sm:text-sm font-extrabold text-[#B86E14] mt-1 tabular-nums leading-snug">
                  {user.bufferMinutes === 0 ? 'None' : `${user.bufferMinutes}m`}
                </div>
              </button>
            </div>

            <div className="divide-y divide-[#F0EFFA] border-t border-[#F0EFFA]">
              <div className="py-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <BellRing className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1A1B2E]">Task Alarms</div>
                      <div className="text-xs text-[#52546E]">
                        Ring when each scheduled task starts and ends
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={user.autopilotEnabled !== false}
                    aria-label="Toggle Task Alarms"
                    disabled={!isOnline}
                    onClick={() =>
                      void onUpdateSettings({
                        autopilotEnabled: !(user.autopilotEnabled !== false),
                      })
                    }
                    className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                      user.autopilotEnabled !== false
                        ? 'bg-[#5B4BE7] justify-end'
                        : 'bg-[#E8E6F5] justify-start'
                    }`}
                  >
                    <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="alarm-sound-select"
                      className="text-xs font-bold text-[#52546E] inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#5B4BE7]" />
                      <span>Alarm sound</span>
                    </label>
                    <button
                      type="button"
                      onClick={onTestStartPing}
                      className="text-[11px] font-extrabold text-[#5B4BE7] hover:underline cursor-pointer"
                    >
                      Test Full Alarm
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      id="alarm-sound-select"
                      data-testid="alarm-sound-dropdown"
                      disabled={!isOnline}
                      value={user.alarmSound ?? 'BELL'}
                      onChange={async (e) => {
                        const nextSound = e.target.value as AlarmSoundStyle;
                        playStartPingSound(nextSound, user.alarmVibrate !== false);
                        await onUpdateSettings({ alarmSound: nextSound });
                      }}
                      className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#F7F6FF] border border-[#DDD7FA] focus:border-[#5B4BE7] focus:bg-white px-3 text-xs font-extrabold text-[#1A1B2E] outline-none cursor-pointer"
                    >
                      <optgroup label="Vibrant & High-Energy">
                        {ALARM_SOUND_OPTIONS.filter((o) => o.group === 'vibrant').map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Classic & Calm">
                        {ALARM_SOUND_OPTIONS.filter((o) => o.group === 'classic').map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                    <button
                      type="button"
                      aria-label="Preview selected alarm sound"
                      onClick={() =>
                        playStartPingSound(user.alarmSound ?? 'BELL', user.alarmVibrate !== false)
                      }
                      className="min-h-[40px] px-3 rounded-xl bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Play</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() =>
                      void onUpdateSettings({ alarmVibrate: !(user.alarmVibrate !== false) })
                    }
                    className={`min-h-[36px] rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold border truncate transition cursor-pointer ${
                      user.alarmVibrate !== false
                        ? 'bg-[#ECE9FF] border-[#C9C1FA] text-[#4332C8]'
                        : 'bg-[#F7F7FC] border-[#E8E6F5] text-[#767894]'
                    }`}
                  >
                    Vibrate: {user.alarmVibrate !== false ? 'On' : 'Off'}
                  </button>
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() =>
                      void onUpdateSettings({
                        warnBeforeMinutes: (user.warnBeforeMinutes ?? 5) > 0 ? 0 : 5,
                      })
                    }
                    className={`min-h-[36px] rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold border truncate transition cursor-pointer ${
                      (user.warnBeforeMinutes ?? 5) > 0
                        ? 'bg-[#ECE9FF] border-[#C9C1FA] text-[#4332C8]'
                        : 'bg-[#F7F7FC] border-[#E8E6F5] text-[#767894]'
                    }`}
                  >
                    Pre-alert: {(user.warnBeforeMinutes ?? 5) > 0 ? '5m early' : 'Off'}
                  </button>
                </div>
              </div>

              <div className="py-3.5 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Bell className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1A1B2E]">Push Notifications</div>
                      <div className="text-xs text-[#52546E]">{pushStatusLabel}</div>
                    </div>
                  </div>
                  {pushPermission !== 'unsupported' && pushPermission !== 'denied' && (
                    <button
                      type="button"
                      disabled={!isOnline}
                      onClick={pushSubscribed ? onTestPush : onEnablePush}
                      className="min-h-[36px] bg-[#ECE9FF] hover:bg-[#DDD8FF] disabled:opacity-50 text-[#5B4BE7] text-xs font-bold px-3.5 py-1.5 rounded-full whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {pushSubscribed ? 'Send Test' : 'Enable Push'}
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-[#767894] leading-relaxed">
                  Background phone alerts work best after installing Prioritize to your home screen.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Install App + Account & Support */}
        <div className="space-y-4">
          <PWAInstallCard />

          <div className="bg-white border border-[#E8E6F5] rounded-[24px] p-5 space-y-2">
            <h2 className="text-base font-extrabold text-[#1A1B2E] mb-1">Account &amp; Support</h2>
            <div className="divide-y divide-[#F0EFFA]">
              <button
                type="button"
                onClick={onOpenFeedback}
                className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0 text-sm font-bold text-[#1A1B2E]">
                  <MessageSquare className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                  <span className="truncate">Report a Bug or Share Idea</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
              </button>

              {onReplayOnboarding && (
                <button
                  type="button"
                  onClick={onReplayOnboarding}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0 text-sm font-bold text-[#1A1B2E]">
                    <RefreshCw className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                    <span className="truncate">Re-run Quick Setup</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
                </button>
              )}

              <button
                type="button"
                onClick={onExportJson}
                className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0 text-sm font-bold text-[#1A1B2E]">
                  <Download className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                  <span className="truncate">Export My Data (JSON)</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0 text-sm font-bold text-[#1A1B2E]">
                  <Shield className="w-4 h-4 text-[#52546E] shrink-0" />
                  <span className="truncate">Privacy Policy</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0 text-sm font-bold text-[#1A1B2E]">
                  <FileText className="w-4 h-4 text-[#52546E] shrink-0" />
                  <span className="truncate">Terms of Service</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
              </button>

              {isAuthenticated && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0 text-sm font-bold text-[#1A1B2E]">
                    <LogOut className="w-4 h-4 text-[#52546E] shrink-0" />
                    <span className="truncate">Sign Out</span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
                </button>
              )}

              <button
                type="button"
                disabled={!isOnline}
                onClick={() => setShowDeleteConfirm(true)}
                className="w-full py-3 flex items-center justify-between gap-3 disabled:opacity-50 text-left cursor-pointer"
              >
                <span className="flex items-center gap-3 min-w-0 text-sm font-bold text-[#C63636]">
                  <AlertTriangle className="w-4 h-4 text-[#C63636] shrink-0" />
                  <span className="truncate">Delete Account &amp; Data</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
              </button>
            </div>
          </div>

          {showDevToolsGate && (
            <div className="bg-white border border-[#E8E6F5] rounded-[24px] p-4 space-y-3">
              <button
                type="button"
                aria-expanded={showTestingTools}
                onClick={() => setShowTestingTools((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#5B4BE7]" />
                  <h2 className="text-sm font-extrabold text-[#1A1B2E]">Developer Diagnostics</h2>
                </div>
                <span className="text-[11px] font-bold text-[#5B4BE7]">
                  {showTestingTools ? 'Hide' : 'Open'}
                </span>
              </button>

              {showTestingTools && (
                <div className="divide-y divide-[#F0EFFA] border-t border-[#F0EFFA]">
                  <div className="py-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1A1B2E]">
                      Clock Shift ({simClockOffsetMinutes}m)
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSetSimClockOffset(simClockOffsetMinutes + 75)}
                        className="px-3 py-1 rounded-full bg-[#ECE9FF] text-[#5B4BE7] text-xs font-bold"
                      >
                        +75m
                      </button>
                      {simClockOffsetMinutes !== 0 && (
                        <button
                          type="button"
                          onClick={() => onSetSimClockOffset(0)}
                          className="px-3 py-1 rounded-full border text-xs font-bold"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1A1B2E]">Simulate Overload</span>
                    <button
                      type="button"
                      onClick={onSimulateOverload}
                      className="px-3 py-1 rounded-full bg-[#FFF3D6] text-[#B86E14] text-xs font-bold"
                    >
                      Inject +4h
                    </button>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-[#1A1B2E]">
                      <WifiOff className="w-3.5 h-3.5" /> Offline Mode
                    </span>
                    <button
                      type="button"
                      onClick={onToggleSimOffline}
                      className="px-3 py-1 rounded-full bg-[#ECE9FF] text-[#5B4BE7] text-xs font-bold"
                    >
                      {simOffline ? 'On' : 'Off'}
                    </button>
                  </div>
                  <div className="py-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1A1B2E]">Reset Sample Day</span>
                    <button
                      type="button"
                      onClick={() => void onLoadSampleDay()}
                      className="px-3 py-1 rounded-full bg-[#ECE9FF] text-[#5B4BE7] text-xs font-bold"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Edit Personal Profile Modal (Name, Career, Hobbies, Likes, Motto) */}
      <BottomSheet
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        title="Edit Personal Profile"
        subtitle="Personalize how Prioritize knows your career, hobbies, and rhythm."
      >
        <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="edit-display-name"
                className="block text-xs font-bold text-[#52546E] mb-1"
              >
                Your name
              </label>
              <input
                id="edit-display-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="e.g., Alex"
                className="w-full rounded-xl bg-[#F7F7FC] border border-[#E8E6F5] px-3.5 py-2.5 text-sm font-semibold text-[#1A1B2E]"
              />
            </div>

            <div>
              <label
                htmlFor="edit-career-role"
                className="flex items-center gap-1 text-xs font-bold text-[#52546E] mb-1"
              >
                <Briefcase className="w-3 h-3 text-[#5B4BE7]" />
                <span>Career or role</span>
              </label>
              <input
                id="edit-career-role"
                type="text"
                value={editCareer}
                onChange={(e) => setEditCareer(e.target.value)}
                placeholder="e.g., Founder, Nurse, Designer"
                className="w-full rounded-xl bg-[#F7F7FC] border border-[#E8E6F5] px-3.5 py-2.5 text-sm font-semibold text-[#1A1B2E]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#52546E]">Hobbies</div>
            <div className="flex flex-wrap gap-1.5">
              {HOBBY_CATALOG.map((hobby) => {
                const active = editHobbies.includes(hobby);
                return (
                  <button
                    key={hobby}
                    type="button"
                    onClick={() =>
                      setEditHobbies((prev) =>
                        prev.includes(hobby)
                          ? prev.filter((h) => h !== hobby)
                          : [...prev, hobby].slice(0, 6)
                      )
                    }
                    className={`min-h-[32px] px-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      active
                        ? 'bg-[#5B4BE7] border-[#5B4BE7] text-white'
                        : 'bg-[#F7F6FF] border-[#E6E2F8] text-[#52546E]'
                    }`}
                  >
                    {hobby}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-bold text-[#52546E]">What keeps you motivated</div>
            <div className="flex flex-wrap gap-1.5">
              {LIKES_CATALOG.map((like) => {
                const active = editLikes.includes(like);
                return (
                  <button
                    key={like}
                    type="button"
                    onClick={() =>
                      setEditLikes((prev) =>
                        prev.includes(like)
                          ? prev.filter((l) => l !== like)
                          : [...prev, like].slice(0, 4)
                      )
                    }
                    className={`min-h-[32px] px-2.5 rounded-xl text-xs font-extrabold border transition cursor-pointer ${
                      active
                        ? 'bg-[#FFF3D1] border-[#FBC94A] text-[#9E5B08]'
                        : 'bg-[#F7F6FF] border-[#E6E2F8] text-[#52546E]'
                    }`}
                  >
                    {like}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="edit-motto" className="block text-xs font-bold text-[#52546E] mb-1">
              Personal motto
            </label>
            <input
              id="edit-motto"
              type="text"
              value={editMotto}
              onChange={(e) => setEditMotto(e.target.value)}
              placeholder="e.g., One calm focus block at a time."
              className="w-full rounded-xl bg-[#F7F7FC] border border-[#E8E6F5] px-3.5 py-2.5 text-sm font-semibold text-[#1A1B2E]"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !editName.trim()}
            className="w-full min-h-[48px] bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white font-extrabold text-sm rounded-2xl cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Personal Profile'}
          </button>
        </form>
      </BottomSheet>

      {/* Active Hours Modal */}
      <BottomSheet
        open={showWorkModal}
        onClose={() => setShowWorkModal(false)}
        title="Active Hours"
      >
        <form onSubmit={(e) => void handleSaveWorkWindow(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="work-start-select" className="block text-xs font-bold text-[#52546E] mb-1">
                Day starts
              </label>
              <select
                id="work-start-select"
                value={workStartHour}
                onChange={(e) => setWorkStartHour(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F7F7FC] border border-[#E8E6F5] px-3 py-2.5 text-sm font-bold text-[#1A1B2E]"
              >
                {[5, 6, 7, 8, 9, 10, 11, 12].map((h) => (
                  <option key={h} value={h}>
                    {formatMinutesAsClock(h * 60)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="work-end-select" className="block text-xs font-bold text-[#52546E] mb-1">
                Day ends
              </label>
              <select
                id="work-end-select"
                value={workEndHour}
                onChange={(e) => setWorkEndHour(Number(e.target.value))}
                className="w-full rounded-xl bg-[#F7F7FC] border border-[#E8E6F5] px-3 py-2.5 text-sm font-bold text-[#1A1B2E]"
              >
                {[14, 15, 16, 17, 18, 19, 20, 21, 22, 23].map((h) => (
                  <option key={h} value={h}>
                    {formatMinutesAsClock(h * 60)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="submit"
            disabled={saving || workEndHour <= workStartHour}
            className="w-full min-h-[48px] bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-50 text-white font-extrabold text-sm rounded-2xl cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Active Hours'}
          </button>
        </form>
      </BottomSheet>

      {/* Break Length Modal */}
      <BottomSheet
        open={showBufferModal}
        onClose={() => setShowBufferModal(false)}
        title="Break Between Tasks"
      >
        <div className="space-y-2.5">
          {[0, 5, 10, 15, 20].map((mins) => {
            const active = user.bufferMinutes === mins;
            return (
              <button
                key={mins}
                type="button"
                onClick={async () => {
                  await onUpdateSettings({ bufferMinutes: mins });
                  setShowBufferModal(false);
                }}
                className={`w-full min-h-[48px] rounded-2xl px-4 flex items-center justify-between font-bold text-sm border transition cursor-pointer ${
                  active
                    ? 'bg-[#ECE9FF] border-[#5B4BE7] text-[#4332C8]'
                    : 'bg-[#F7F7FC] border-[#E8E6F5] text-[#1A1B2E]'
                }`}
              >
                <span>{mins === 0 ? 'No break (back-to-back)' : `${mins} minutes`}</span>
                {active && <Check className="w-4 h-4 text-[#5B4BE7]" />}
              </button>
            );
          })}
        </div>
      </BottomSheet>

      {/* Delete Account Confirmation Modal */}
      <BottomSheet
        open={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        title="Delete Account & Data"
      >
        <div className="space-y-4">
          <p className="text-xs text-[#52546E] leading-relaxed">
            This permanently deletes your tasks, lists, reminders, and account settings. This action cannot be undone.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(false)}
              className="min-h-[46px] rounded-2xl bg-[#F2F1FA] text-[#1A1B2E] text-sm font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                setShowDeleteConfirm(false);
                await onDeleteAccount();
              }}
              className="min-h-[46px] rounded-2xl bg-[#C63636] hover:bg-[#B12A2A] text-white text-sm font-extrabold cursor-pointer"
            >
              Delete Forever
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
};
