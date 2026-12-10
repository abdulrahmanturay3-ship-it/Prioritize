import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  Briefcase,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Flame,
  Heart,
  LogOut,
  Mail,
  MessageSquare,
  Mic,
  Monitor,
  Moon,
  Pencil,
  Repeat,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { AlarmSoundStyle, DayCapacitySummary, WorkspaceState } from '../../domain/types';
import type { ResolvedTheme, ThemePreference } from '../../domain/theme';
import type { ExecutionLearningSummary } from '../../domain/executionLearning';
import {
  HOBBY_CATALOG,
  LIKES_CATALOG,
  type PersonalIdentityProfile,
} from '../../domain/userProfile';
import type { TiltAngles } from '../../domain/devicePhysics';
import { computeDashboardAnalytics } from '../../domain/insightsMetrics';
import { OFFICIAL_APP_EMAIL } from '../../domain/appRoutes';
import { formatDurationHuman, formatLocalDateKey, formatMinutesAsClock } from '../../domain/scheduler';
import { formatMinutesTo12h } from '../../domain/blueprint';
import { ALARM_SOUND_OPTIONS, playStartPingSound } from '../../lib/alarmAudio';
import { isSfxEnabled, playSfx, setSfxEnabled } from '../../lib/appSfx';
import { processAvatarImageFile } from '../../lib/avatarUpload';
import { PWAInstallCard } from '../PWAInstallCard';
import { BottomSheet } from '../primitives/BottomSheet';
import { CharlieBlue } from '../CharlieBlue';
import { TopographicContourOverlay } from '../artwork/TopographicHeroCanvas';
import { DayBoundsSheet } from '../../features/timeline/DayBoundsSheet';

export type ProToolId = 'jarvis' | 'habits' | 'routines' | 'insights';

interface ProfileViewProps {
  workspace: WorkspaceState;
  capacity: DayCapacitySummary;
  todayKey: string;
  isAuthenticated: boolean;
  isOnline: boolean;
  pushPermission: NotificationPermission | 'unsupported';
  pushSubscribed: boolean;
  onUpdateSettings: (updates: {
    displayName?: string;
    bio?: string;
    avatarUrl?: string;
    careerTitle?: string;
    hobbies?: string[];
    likes?: string[];
    motto?: string;
    wakeMinutes?: number;
    sleepMinutes?: number;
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
  onOpenLegal: (tab: 'privacy' | 'terms') => void;
  onOpenFeedback: () => void;
  isPro: boolean;
  onExportJson: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onOpenAuthModal?: () => void;
  authError?: string | null;
  authLoading?: boolean;
  onLoadSampleDay: () => Promise<void>;
  onReplayOnboarding?: () => void;
  learningSummary?: ExecutionLearningSummary;
  identityProfile?: PersonalIdentityProfile;
  onUpdateIdentityProfile?: (next: PersonalIdentityProfile) => void;
  deviceTilt?: TiltAngles;
  themePreference?: ThemePreference;
  resolvedTheme?: ResolvedTheme;
  onChangeTheme?: (next: ThemePreference) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  workspace,
  capacity,
  todayKey,
  isAuthenticated,
  isOnline,
  pushPermission,
  pushSubscribed,
  onUpdateSettings,
  onTestStartPing,
  onEnablePush,
  onTestPush,
  onOpenProTool,
  onOpenLiveVoice,
  onOpenLegal,
  onOpenFeedback,
  onExportJson,
  onDeleteAccount,
  onSignOut,
  onSignInGoogle,
  onOpenAuthModal,
  authError,
  authLoading = false,
  onLoadSampleDay,
  onReplayOnboarding,
  learningSummary,
  identityProfile,
  onUpdateIdentityProfile,
  deviceTilt = { rotateX: 0, rotateY: 0 },
  themePreference = 'light',
  resolvedTheme = 'light',
  onChangeTheme,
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
  const [selectedDayIdx, setSelectedDayIdx] = useState(
    Math.max(0, analytics.last7DaysHistory.length - 1)
  );
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showDayBoundsModal, setShowDayBoundsModal] = useState(false);
  const [showWorkModal, setShowWorkModal] = useState(false);
  const [showBufferModal, setShowBufferModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [sfxEnabled, setSfxEnabledState] = useState<boolean>(() => isSfxEnabled());

  const effectiveAvatarUrl = isAuthenticated
    ? user.avatarUrl || ''
    : user.avatarUrl || identityProfile?.avatarUrl || '';
  const effectiveBio = isAuthenticated
    ? (user.bio ?? '').trim()
    : (user.bio ?? identityProfile?.bio ?? '').trim();

  const quickAvatarInputRef = useRef<HTMLInputElement | null>(null);
  const modalAvatarInputRef = useRef<HTMLInputElement | null>(null);

  const [editName, setEditName] = useState(user.displayName);
  const [editBio, setEditBio] = useState(effectiveBio);
  const [editAvatarUrl, setEditAvatarUrl] = useState(effectiveAvatarUrl);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [editCareer, setEditCareer] = useState(
    identityProfile?.careerRole || user.careerTitle || ''
  );
  const [editHobbies, setEditHobbies] = useState<string[]>(identityProfile?.hobbies ?? []);
  const [editLikes, setEditLikes] = useState<string[]>(identityProfile?.likes ?? []);
  const [editMotto, setEditMotto] = useState(identityProfile?.motto ?? '');
  const [workStartHour, setWorkStartHour] = useState(Math.floor(user.workStartMinutes / 60));
  const [workEndHour, setWorkEndHour] = useState(Math.floor(user.workEndMinutes / 60));
  const [saving, setSaving] = useState(false);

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

  const handleQuickAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarUploading(true);
    try {
      const dataUrl = await processAvatarImageFile(file);
      setEditAvatarUrl(dataUrl);
      await onUpdateSettings({ avatarUrl: dataUrl });
      if (identityProfile && onUpdateIdentityProfile) {
        onUpdateIdentityProfile({
          ...identityProfile,
          avatarUrl: dataUrl,
        });
      }
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Could not upload profile picture.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleModalAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarError(null);
    setAvatarUploading(true);
    try {
      const dataUrl = await processAvatarImageFile(file);
      setEditAvatarUrl(dataUrl);
    } catch (err) {
      setAvatarError(err instanceof Error ? err.message : 'Could not upload profile picture.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSaving(true);
    try {
      await onUpdateSettings({
        displayName: editName.trim(),
        bio: editBio.trim(),
        avatarUrl: editAvatarUrl,
        careerTitle: editCareer.trim() || undefined,
        hobbies: editHobbies,
        likes: editLikes,
        motto: editMotto.trim(),
      });
      if (identityProfile && onUpdateIdentityProfile) {
        onUpdateIdentityProfile({
          ...identityProfile,
          bio: editBio.trim(),
          avatarUrl: editAvatarUrl,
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
      {/* 1. Executive Profile & Settings Hero */}
      <section
        aria-label="User settings overview"
        className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#4332C8] via-[#5B4BE7] to-[#7D5FF6] text-white p-5 shadow-lg shadow-[#5B4BE7]/20"
      >
        <TopographicContourOverlay variant="dashboard" />

        <div className="relative z-10 flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="relative shrink-0">
                <input
                  ref={quickAvatarInputRef}
                  type="file"
                  accept="image/*"
                  aria-label="Upload profile picture"
                  onChange={(e) => void handleQuickAvatarFile(e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={!isOnline || avatarUploading}
                  onClick={() => quickAvatarInputRef.current?.click()}
                  aria-label="Change profile picture"
                  title="Upload profile picture"
                  className="relative w-14 h-14 rounded-2xl bg-white/18 hover:bg-white/25 border-2 border-white/35 text-white font-extrabold text-base flex items-center justify-center shrink-0 shadow-sm overflow-hidden transition cursor-pointer group"
                >
                  {effectiveAvatarUrl ? (
                    <img
                      src={effectiveAvatarUrl}
                      alt={`${user.displayName} profile photo`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{initials}</span>
                  )}
                  <span className="absolute bottom-0.5 right-0.5 w-5 h-5 rounded-full bg-[#FBC94A] text-[#1A1B2E] flex items-center justify-center shadow-xs ring-2 ring-[#4734CE]">
                    <Camera className="w-2.5 h-2.5" strokeWidth={2.5} />
                  </span>
                </button>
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
                setEditBio(effectiveBio);
                setEditAvatarUrl(effectiveAvatarUrl);
                setAvatarError(null);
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

          {avatarError && !showProfileModal && (
            <div
              role="alert"
              className="rounded-xl bg-black/25 border border-white/25 px-3 py-1.5 text-[11px] font-bold text-[#FFE49B]"
            >
              {avatarError}
            </div>
          )}

          {/* Biography Display */}
          {effectiveBio ? (
            <p
              data-testid="profile-bio-text"
              className="text-xs text-white/95 leading-relaxed bg-white/10 border border-white/18 rounded-2xl px-3.5 py-2.5 whitespace-pre-line"
            >
              {effectiveBio}
            </p>
          ) : (
            <button
              type="button"
              disabled={!isOnline}
              onClick={() => {
                setEditName(user.displayName);
                setEditBio('');
                setEditAvatarUrl(effectiveAvatarUrl);
                setAvatarError(null);
                setEditCareer(identityProfile?.careerRole || user.careerTitle || '');
                setEditHobbies(identityProfile?.hobbies ?? []);
                setEditLikes(identityProfile?.likes ?? []);
                setEditMotto(identityProfile?.motto ?? '');
                setShowProfileModal(true);
              }}
              className="text-left text-xs text-white/80 hover:text-white bg-white/10 hover:bg-white/16 border border-dashed border-white/30 rounded-2xl px-3.5 py-2.5 transition cursor-pointer"
            >
              + Add a short biography about yourself
            </button>
          )}

          <div
            className="flex items-center gap-1.5 min-w-0 text-[11px] font-bold text-white/85"
            title={`Founding Tester Pass · All tools included${isAuthenticated && user.email ? ` · ${user.email}` : ''}`}
          >
            <span className="shrink-0 whitespace-nowrap">
              Founding Tester Pass · All tools included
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
        </div>
      </section>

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
                  Create a free account or sign in with Email, Google, or Facebook to keep your
                  schedule private, synced across devices, and connected to Charlie Blue.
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
            data-testid="settings-open-auth-btn"
            disabled={authLoading || !isOnline}
            onClick={() => (onOpenAuthModal ? onOpenAuthModal() : void onSignInGoogle())}
            className="w-full min-h-[44px] rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-60 text-white text-xs font-extrabold transition cursor-pointer"
          >
            {authLoading ? 'Signing in...' : 'Create Account or Sign In'}
          </button>
        </section>
      )}

      {/* 2 & 3. Desktop 2-Column Overview: Task Summary + Add-Ons & Tools */}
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

      {/* 3. Founding Tester Pass Price-Anchor + Add-Ons Hub */}
      <section
        aria-label="Add-ons and tools"
        className="lg:col-span-5 bg-white border border-[#E8E6F5] rounded-[24px] p-4 sm:p-5 space-y-3.5"
      >
        {/* Founding 50 Price-Anchor Reveal Card */}
        <div
          data-testid="profile-founding-pass-card"
          className="rounded-2xl bg-[#151628] text-white p-4 space-y-2.5 border border-[#2B2F55]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold text-[#FBC94A]">
              Prioritize Beta · Founding Cohort (50 Spots)
            </span>
          </div>

          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-white">Prioritize Pro</div>
              <div className="text-[11px] font-medium text-white/75">
                AI Voice &amp; Unlimited Smart Rebalancing
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-xs font-bold text-white/50 line-through tabular-nums">
                $6.99/mo
              </div>
              <div className="text-lg font-extrabold text-[#FBC94A] tabular-nums leading-tight">
                $0.00
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-white/12 flex items-center justify-between gap-2">
            <p className="text-[11px] text-white/80 leading-snug">
              <span className="font-extrabold text-white">Founding Tester Pass</span> — Pro
              unlocked for life in exchange for honest feedback.
            </p>
            <button
              type="button"
              onClick={onOpenFeedback}
              className="min-h-[32px] px-2.5 rounded-lg bg-white/12 hover:bg-white/20 text-white text-[11px] font-extrabold shrink-0 transition cursor-pointer whitespace-nowrap"
            >
              Give Feedback
            </button>
          </div>
        </div>

        <div className="flex items-start justify-between gap-2.5 pt-0.5">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-extrabold text-[#1A1B2E]">Charlie Blue Hub</h2>
            <p className="text-xs text-[#52546E] mt-0.5">
              Voice planning, daily habits, learned routines &amp; 30-day insights in one place.
            </p>
          </div>
          <span className="text-[11px] font-extrabold shrink-0 whitespace-nowrap pt-0.5 text-[#1E7A4F]">
            Unlocked
          </span>
        </div>

        {/* Single Unified Flagship Charlie Blue Pro Hub Card */}
        <div
          data-testid="settings-charlie-hub-card"
          className="rounded-2xl bg-linear-to-br from-[#F4F2FF] via-[#FAF9FF] to-[#EEF4FF] border-2 border-[#DCD6FA] p-4 space-y-3.5"
        >
          <button
            type="button"
            data-testid="settings-open-charlie-hub-btn"
            onClick={() => onOpenProTool('jarvis')}
            className="w-full flex items-center justify-between gap-3 text-left cursor-pointer group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-12 h-12 rounded-2xl bg-[#E8F1FF] border border-[#CFE0FF] flex items-center justify-center shrink-0 overflow-visible">
                <CharlieBlue size={44} mood="greeting" interactive={false} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#1A1B2E] group-hover:text-[#4332C8] transition">
                  Charlie Blue · AI Hub
                </div>
                <div className="text-[11px] font-semibold text-[#52546E] leading-snug mt-0.5">
                  Voice planning, daily habits, learned routines &amp; 30-day patterns.
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#5B4BE7] shrink-0" />
          </button>

          {/* Direct 1-tap shortcuts into each tab of Charlie Blue */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E6E2FA]">
            <button
              type="button"
              data-testid="settings-hub-voice-btn"
              onClick={() => (onOpenLiveVoice ? onOpenLiveVoice() : onOpenProTool('jarvis'))}
              className="min-h-[42px] px-2.5 py-2 rounded-xl bg-white hover:bg-[#ECE9FF] border border-[#E2DDF8] flex items-center gap-2 text-left transition cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-[#ECE9FF] text-[#4332C8] flex items-center justify-center shrink-0">
                <Mic className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1A1B2E]">Voice</div>
                <div className="text-[10px] font-semibold text-[#6A6C89]">Live session</div>
              </div>
            </button>

            <button
              type="button"
              data-testid="settings-hub-habits-btn"
              onClick={() => onOpenProTool('habits')}
              className="min-h-[42px] px-2.5 py-2 rounded-xl bg-white hover:bg-[#FFF6E5] border border-[#E2DDF8] flex items-center gap-2 text-left transition cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-[#FFF3DC] text-[#B86E14] flex items-center justify-center shrink-0">
                <Flame className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1A1B2E]">Habits</div>
                <div className="text-[10px] font-semibold text-[#6A6C89] tabular-nums">
                  {(workspace.habits ?? []).filter((h) => h.isActive).length} active
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="settings-hub-routines-btn"
              onClick={() => onOpenProTool('routines')}
              className="min-h-[42px] px-2.5 py-2 rounded-xl bg-white hover:bg-[#EAF8F1] border border-[#E2DDF8] flex items-center gap-2 text-left transition cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-[#E6F6EE] text-[#1E7A4F] flex items-center justify-center shrink-0">
                <Repeat className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1A1B2E]">Routines</div>
                <div className="text-[10px] font-semibold text-[#6A6C89] tabular-nums">
                  {(workspace.routines ?? []).filter((r) => r.isActive).length} slots
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="settings-hub-insights-btn"
              onClick={() => onOpenProTool('insights')}
              className="min-h-[42px] px-2.5 py-2 rounded-xl bg-white hover:bg-[#FDECEF] border border-[#E2DDF8] flex items-center gap-2 text-left transition cursor-pointer"
            >
              <span className="w-7 h-7 rounded-lg bg-[#FDECEF] text-[#C6365A] flex items-center justify-center shrink-0">
                <BarChart3 className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-[#1A1B2E]">Insights</div>
                <div className="text-[10px] font-semibold text-[#6A6C89] tabular-nums">
                  {analytics.currentStreakDays}d streak
                </div>
              </div>
            </button>
          </div>
        </div>
      </section>
      </div>

      {/* 4. Settings & Support 2-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Left Column: Appearance + Reminders & Alarms */}
        <div className="space-y-4">
          {onChangeTheme && (
            <div
              data-testid="profile-theme-card"
              className="bg-white border border-[#E8E6F5] rounded-[24px] p-5 space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-[#1A1B2E]">Appearance</h2>
                  <p className="text-xs text-[#52546E] mt-0.5">
                    Switch between crisp Light and Obsidian Midnight dark mode.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#4332C8] shrink-0">
                  {resolvedTheme === 'dark' ? 'Obsidian' : 'Light'}
                </span>
              </div>

              <div
                role="radiogroup"
                aria-label="App theme mode"
                className="grid grid-cols-3 gap-2"
              >
                {(
                  [
                    {
                      id: 'light',
                      label: 'Light',
                      hint: 'Bright day',
                      Icon: Sun,
                    },
                    {
                      id: 'dark',
                      label: 'Obsidian',
                      hint: 'Midnight gold',
                      Icon: Moon,
                    },
                    {
                      id: 'system',
                      label: 'System',
                      hint: 'Auto match',
                      Icon: Monitor,
                    },
                  ] as const
                ).map(({ id, label, hint, Icon }) => {
                  const selected = themePreference === id;
                  const isObsidianBtn = id === 'dark';
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => onChangeTheme(id)}
                      className={`min-h-[62px] rounded-2xl p-2.5 border text-left transition flex flex-col justify-between gap-1.5 cursor-pointer ${
                        selected
                          ? isObsidianBtn
                            ? 'bg-[#151628] border-[#FBC94A] text-white shadow-sm'
                            : 'bg-[#5B4BE7] border-[#4938D6] text-white shadow-sm'
                          : 'bg-[#F6F4FF] border-[#E8E6F5] hover:border-[#5B4BE7]/45 text-[#1A1B2E]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${
                          selected
                            ? isObsidianBtn
                              ? 'text-[#FBC94A]'
                              : 'text-white'
                            : isObsidianBtn
                              ? 'text-[#5B4BE7]'
                              : 'text-[#52546E]'
                        }`}
                      />
                      <div>
                        <div className="text-xs font-extrabold leading-tight">{label}</div>
                        <div
                          className={`text-[10px] font-semibold leading-tight mt-0.5 ${
                            selected ? 'text-white/75' : 'text-[#767894]'
                          }`}
                        >
                          {hint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#E8E6F5] rounded-[24px] p-5 space-y-4">
            <h2 className="text-base font-extrabold text-[#1A1B2E]">Day Rhythm &amp; Reminders</h2>

            {/* Dedicated Wake Up & Sleep Boundary Control */}
            <button
              type="button"
              data-testid="profile-wake-sleep-btn"
              disabled={!isOnline}
              onClick={() => setShowDayBoundsModal(true)}
              className="w-full rounded-2xl bg-linear-to-r from-[#FFF9EB] via-[#FAF7FF] to-[#F3F0FF] hover:from-[#FFF3D6] hover:to-[#EAE4FF] border border-[#E6E0F8] disabled:opacity-60 p-3.5 flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-xl bg-white border border-[#EAE4FA] text-[#B86E14] flex items-center justify-center shrink-0 shadow-2xs">
                  <Sunrise className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#52546E]">Wake Up &amp; Sleep</div>
                  <div
                    data-testid="profile-wake-sleep-value"
                    className="text-sm font-extrabold text-[#1A1B2E] mt-0.5 tabular-nums truncate"
                  >
                    {formatMinutesTo12h(user.wakeMinutes ?? 420)} –{' '}
                    {formatMinutesTo12h(user.sleepMinutes ?? 1380)}
                    {(user.sleepMinutes ?? 1380) <= (user.wakeMinutes ?? 420)
                      ? ' (next day)'
                      : ''}
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#4734CE] bg-white border border-[#DFDAFA] px-2.5 py-1 rounded-xl shrink-0">
                <Pencil className="w-3 h-3" />
                <span>Edit</span>
              </span>
            </button>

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
                <div className="text-xs font-bold text-[#52546E] truncate">Focus Hours</div>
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
                      <div className="text-sm font-bold text-[#1A1B2E]">In-App Focus Pings</div>
                      <div className="text-xs text-[#52546E]">
                        Gentle sound chimes when a scheduled block starts or finishes while Prioritize is open
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={user.autopilotEnabled !== false}
                    aria-label="Toggle In-App Focus Pings"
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
                      <span>Focus ping sound</span>
                    </label>
                    <button
                      type="button"
                      onClick={onTestStartPing}
                      className="text-[11px] font-extrabold text-[#5B4BE7] hover:underline cursor-pointer"
                    >
                      Test Focus Ping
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

              {/* Tactile App Sound Effects (SFX) Toggle */}
              <div className="py-3.5 space-y-2" data-testid="profile-sfx-setting">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Sparkles className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#1A1B2E]">App Sound Effects (SFX)</div>
                      <div className="text-xs text-[#52546E]">
                        Tactile chimes on completion &amp; Charlie Blue reactions
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => playSfx('complete', { force: true })}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[#ECE9FF] hover:bg-[#DFDAFF] text-[#4332C8] text-[11px] font-extrabold transition cursor-pointer"
                    >
                      Test SFX
                    </button>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sfxEnabled}
                      aria-label="Toggle App Sound Effects"
                      onClick={() => {
                        const next = !sfxEnabled;
                        setSfxEnabledState(next);
                        setSfxEnabled(next);
                        if (next) playSfx('tap', { force: true });
                      }}
                      className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center shrink-0 cursor-pointer ${
                        sfxEnabled
                          ? 'bg-[#5B4BE7] justify-end'
                          : 'bg-[#E8E6F5] justify-start'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                    </button>
                  </div>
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
                  Prioritize delivers Web Push notifications and in-app focus pings. Because web
                  apps cannot act as OS wake-up alarms when your browser is closed, install
                  Prioritize to your Home Screen for the most reliable notifications.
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

              <a
                href={`mailto:${OFFICIAL_APP_EMAIL}`}
                className="w-full py-3 flex items-center justify-between gap-3 text-left"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Mail className="w-4 h-4 text-[#5B4BE7] shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-sm font-bold text-[#1A1B2E] truncate">
                      Contact Prioritize Support
                    </span>
                    <span className="block text-[11px] font-semibold text-[#52546E] truncate">
                      {OFFICIAL_APP_EMAIL}
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#767894] shrink-0" />
              </a>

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
        </div>
      </div>

      {/* Edit Personal Profile Modal (Profile Picture, Name, Biography, Career, Hobbies, Likes, Motto) */}
      <BottomSheet
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        title="Edit Personal Profile"
        subtitle="Update your profile photo, name, biography, and daily preferences."
      >
        <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
          {/* Profile Picture Upload */}
          <div className="rounded-2xl bg-[#F7F6FF] border border-[#E6E2F8] p-3.5 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-2xl bg-[#4734CE] text-white font-extrabold text-lg flex items-center justify-center shrink-0 overflow-hidden border-2 border-[#DCD6FA] shadow-xs">
              {editAvatarUrl ? (
                <img
                  src={editAvatarUrl}
                  alt="Profile preview"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{initials}</span>
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-xs font-extrabold text-[#1A1B2E]">Profile Picture</div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={modalAvatarInputRef}
                  id="edit-avatar-upload"
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleModalAvatarFile(e)}
                  className="sr-only"
                />
                <button
                  type="button"
                  disabled={avatarUploading}
                  onClick={() => modalAvatarInputRef.current?.click()}
                  className="min-h-[34px] px-3 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{avatarUploading ? 'Processing...' : editAvatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                </button>
                {editAvatarUrl && (
                  <button
                    type="button"
                    onClick={() => setEditAvatarUrl('')}
                    className="min-h-[34px] px-3 rounded-xl bg-white hover:bg-[#FDECEC] border border-[#E6E2F8] text-[#9C2B2B] text-xs font-bold inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              {avatarError && (
                <p role="alert" className="text-[11px] font-bold text-[#9C2B2B]">
                  {avatarError}
                </p>
              )}
            </div>
          </div>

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

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="edit-bio" className="block text-xs font-bold text-[#52546E]">
                Biography
              </label>
              <span className="text-[11px] font-semibold text-[#7A7C98] tabular-nums">
                {editBio.length}/280
              </span>
            </div>
            <textarea
              id="edit-bio"
              rows={3}
              maxLength={280}
              value={editBio}
              onChange={(e) => setEditBio(e.target.value)}
              placeholder="Write a short bio about yourself, what you're working on, or your daily goals..."
              className="w-full rounded-xl bg-[#F7F7FC] border border-[#E8E6F5] px-3.5 py-2.5 text-sm font-medium text-[#1A1B2E] resize-none leading-relaxed"
            />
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

      {/* Wake Up & Sleep Boundaries Modal */}
      <DayBoundsSheet
        open={showDayBoundsModal}
        onClose={() => setShowDayBoundsModal(false)}
        wakeMinutes={user.wakeMinutes ?? 420}
        sleepMinutes={user.sleepMinutes ?? 1380}
        disabled={!isOnline}
        onSave={async (next) => {
          await onUpdateSettings(next);
        }}
      />

      {/* Focus Hours Modal */}
      <BottomSheet
        open={showWorkModal}
        onClose={() => setShowWorkModal(false)}
        title="Focus Hours"
        subtitle="Preferred window for auto-scheduling work & study blocks."
      >
        <form onSubmit={(e) => void handleSaveWorkWindow(e)} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="work-start-select" className="block text-xs font-bold text-[#52546E] mb-1">
                Focus starts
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
                Focus ends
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
            {saving ? 'Saving...' : 'Save Focus Hours'}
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
