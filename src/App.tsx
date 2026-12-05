import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { Toaster, toast } from 'sonner';
import { auth, googleAuthProvider } from './lib/firebase';
import { ApiError, apiRequest, fetchWorkspace, urlBase64ToUint8Array } from './lib/api';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  computeDayCapacity,
  dateKeyToDayStartMs,
  detectElapsedUnconfirmed,
  formatLocalDateKey,
  formatTimeShort,
  scheduleTasksEDF,
} from './domain/scheduler';
import { generateRecoveryOptions } from './domain/recovery';
import { createSampleWorkspaceState } from './domain/sampleData';
import { buildDayBlueprintFromOnboarding, parseHHMMToMinutes } from './domain/blueprint';
import {
  LIFE_TIMETABLE_PRESETS,
  buildProtectedBusyEventsForDate,
  evaluateAutopilotTick,
  findConflictingRoutineOrEvent,
  getActiveRoutinesForDate,
  type ExecutionSlot,
  type LifeTimetablePreset,
} from './domain/routineEngine';
import { findNextScheduledBlockForAutoAdvance } from './domain/sleepArc';
import { playHeadsUpChime, sendLocalBrowserNotification } from './lib/alarmAudio';
import {
  getTaskMeta,
  loadAllTaskMeta,
  saveTaskMetaEntry,
  type RichTaskMeta,
} from './domain/taskMeta';
import {
  computeFocusRemainingSeconds,
  extendFocusSession,
  loadPersistedFocusSession,
  persistFocusSession,
  startFocusSession,
  toggleFocusSession,
  triggerTimeUpSession,
  type FocusSessionState,
} from './domain/focusTimer';
import { buildCompletedRoutineKeySet } from './domain/habitEngine';
import type { JarvisProposedAction } from './domain/jarvisEngine';
import type {
  AlarmSoundStyle,
  DeadlineKind,
  DecisionRecord,
  FocusSessionRecord,
  Habit,
  HabitCategory,
  HabitLog,
  OnboardingDraft,
  Priority,
  Project,
  RecoveryOption,
  RoutineCategory,
  RoutineSlot,
  SearchGroundingSource,
  SyncedMemoryFact,
  TriggerType,
  WorkspaceState,
} from './domain/types';
import { MobilePhoneFrame } from './components/MobilePhoneFrame';
import { AppShell, type NavTab } from './components/AppShell';
import { AppLoadingState } from './components/AppLoadingState';
import { BottomSheet } from './components/primitives/BottomSheet';
import { FocusMiniBar } from './components/FocusMiniBar';
import {
  TimeUpAlarmModal,
  type TimeUpAlarmContext,
  type TimeUpNextSlotPreview,
  type TimeUpReflectionPayload,
} from './components/TimeUpAlarmModal';
import { StartPingModal, type StartPingContext } from './components/StartPingModal';
import { FeedbackSheet, LegalSheet } from './components/LegalAndFeedbackSheets';
import { OnboardingScreen } from './components/screens/OnboardingScreen';
import { ScheduleView } from './components/screens/ScheduleView';
import { FocusView } from './components/screens/FocusView';
import { QuickCaptureSheet } from './components/screens/QuickCaptureSheet';
import type { ProToolId } from './components/screens/ProfileView';
import type { TaskFeedbackTarget } from './components/TaskFeedbackSheet';

const CalendarView = lazy(() =>
  import('./components/screens/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const UpcomingView = lazy(() =>
  import('./components/screens/UpcomingView').then((m) => ({ default: m.UpcomingView }))
);
const ProfileView = lazy(() =>
  import('./components/screens/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const PaywallSheet = lazy(() =>
  import('./components/PaywallSheet').then((m) => ({ default: m.PaywallSheet }))
);
const JarvisCommandSheet = lazy(() =>
  import('./components/JarvisCommandSheet').then((m) => ({ default: m.JarvisCommandSheet }))
);
const LiveVoiceModal = lazy(() =>
  import('./components/LiveVoiceModal').then((m) => ({ default: m.LiveVoiceModal }))
);
const RecoverySheet = lazy(() =>
  import('./components/screens/RecoverySheet').then((m) => ({ default: m.RecoverySheet }))
);
const TaskDetailSheet = lazy(() =>
  import('./components/screens/TaskDetailSheet').then((m) => ({ default: m.TaskDetailSheet }))
);
const HabitsProSheet = lazy(() =>
  import('./components/screens/HabitsProSheet').then((m) => ({ default: m.HabitsProSheet }))
);
const RoutineBuilderSheet = lazy(() =>
  import('./components/screens/RoutineBuilderSheet').then((m) => ({
    default: m.RoutineBuilderSheet,
  }))
);
const AnalyticsView = lazy(() =>
  import('./components/screens/AnalyticsView').then((m) => ({ default: m.AnalyticsView }))
);
const TaskFeedbackSheet = lazy(() =>
  import('./components/TaskFeedbackSheet').then((m) => ({ default: m.TaskFeedbackSheet }))
);
import {
  loadExecutionFeedbackEntries,
  saveExecutionFeedbackEntry,
  summarizeExecutionLearning,
  type TaskFeedbackEntry,
} from './domain/executionLearning';
import {
  loadPersonalIdentityProfile,
  savePersonalIdentityProfile,
  type PersonalIdentityProfile,
} from './domain/userProfile';
import { useDevicePhysics } from './hooks/useDevicePhysics';
import { getPlanEntitlements } from './domain/subscription';
import { enqueueOfflineMutation, flushOfflineQueue } from './services/offlineQueue';

const MS_PER_MIN = 60_000;

function getBrowserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function makeUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function combineDateAndTime(dateKey: string, hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const start = dateKeyToDayStartMs(dateKey);
  return new Date(start + (h * 60 + m) * MS_PER_MIN).toISOString();
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Local Interactive Preview mode (activated via button, persisted local day, or ?autostart=1)
  const [previewMode, setPreviewMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (new URLSearchParams(window.location.search).get('autostart') === '1') return true;
    try {
      return Boolean(window.localStorage.getItem('prioritize_local_workspace_v1'));
    } catch {
      return false;
    }
  });

  const [workspace, setWorkspace] = useState<WorkspaceState | null>(() => {
    if (typeof window === 'undefined') return null;
    const isAutoStart = new URLSearchParams(window.location.search).get('autostart') === '1';
    if (!isAutoStart) {
      try {
        const saved = window.localStorage.getItem('prioritize_local_workspace_v1');
        if (saved) {
          const parsed = JSON.parse(saved) as WorkspaceState;
          if (parsed && parsed.user && Array.isArray(parsed.blocks)) {
            return parsed;
          }
        }
      } catch {
        // Ignore corrupt local workspace
      }
      return null;
    }
    // Seed at 09:50 local time so Draft Proposal (09:45-10:45) is live NOW
    const todayStart = dateKeyToDayStartMs(formatLocalDateKey(Date.now()));
    return createSampleWorkspaceState(todayStart + 590 * MS_PER_MIN, getBrowserTimezone());
  });

  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceLoadError, setWorkspaceLoadError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => Date.now());

  // Navigation & overlays
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallReason, setPaywallReason] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [allowProPreview, setAllowProPreview] = useState(false);
  const [hasBillingPortal, setHasBillingPortal] = useState(false);
  const [proPreviewEnabled, setProPreviewEnabled] = useState(() => {
    if (typeof window === 'undefined' || !import.meta.env.DEV) return false;
    try {
      return window.sessionStorage.getItem('prioritize_pro_preview_v1') === '1';
    } catch {
      return false;
    }
  });
  const [jarvisOpen, setJarvisOpen] = useState(false);
  const [jarvisInitialPrompt, setJarvisInitialPrompt] = useState<string | null>(null);
  const [jarvisInitialMode, setJarvisInitialMode] = useState<'plan' | 'search'>('plan');
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [habitsSheetOpen, setHabitsSheetOpen] = useState(false);
  const [routineBuilderOpen, setRoutineBuilderOpen] = useState(false);
  const [insightsSheetOpen, setInsightsSheetOpen] = useState(false);
  const [legalSheet, setLegalSheet] = useState<{ open: boolean; tab: 'privacy' | 'terms' }>({
    open: false,
    tab: 'privacy',
  });
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [focusSession, setFocusSession] = useState<FocusSessionState | null>(() =>
    loadPersistedFocusSession()
  );
  const [focusExpanded, setFocusExpanded] = useState(false);
  const [focusNowMs, setFocusNowMs] = useState(() => Date.now());
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureProjectId, setCaptureProjectId] = useState<string | undefined>(undefined);
  const [captureDateKey, setCaptureDateKey] = useState<string | undefined>(undefined);
  const [captureStartTime, setCaptureStartTime] = useState<string | undefined>(undefined);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [replayOnboarding, setReplayOnboarding] = useState(false);
  const [useAnchoredDemoClock, setUseAnchoredDemoClock] = useState(() =>
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('autostart') === '1'
      : false
  );
  const [previewAnchorMinutes, setPreviewAnchorMinutes] = useState<number>(590);
  const [taskMetaMap, setTaskMetaMap] = useState<Record<string, RichTaskMeta>>(() =>
    loadAllTaskMeta()
  );
  const [activeAlarm, setActiveAlarm] = useState<TimeUpAlarmContext | null>(null);
  const [activeStartPing, setActiveStartPing] = useState<StartPingContext | null>(null);
  const dismissedStartKeysRef = useRef<Set<string>>(new Set());
  const warnedEndKeysRef = useRef<Set<string>>(new Set());
  const snoozedUntilRef = useRef<Map<string, number>>(new Map());
  const lastAlarmedKeyRef = useRef<string | null>(null);
  const [detailTaskTarget, setDetailTaskTarget] = useState<{
    taskId: string;
    blockId?: string;
  } | null>(null);
  const [feedbackEntries, setFeedbackEntries] = useState<TaskFeedbackEntry[]>(() =>
    loadExecutionFeedbackEntries()
  );
  const [identityProfile, setIdentityProfile] = useState<PersonalIdentityProfile>(() =>
    loadPersonalIdentityProfile()
  );
  const [pendingFeedbackTarget, setPendingFeedbackTarget] =
    useState<TaskFeedbackTarget | null>(null);
  const [completedEventIds, setCompletedEventIds] = useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set<string>();
    try {
      const saved =
        window.localStorage.getItem('prioritize_completed_events_v1') ??
        window.sessionStorage.getItem('prioritize_completed_events_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return new Set<string>(parsed);
      }
    } catch {
      // Ignore storage issues
    }
    return new Set<string>();
  });

  // Recovery sheet state
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryOptions, setRecoveryOptions] = useState<RecoveryOption[]>([]);
  const [recoveryContext, setRecoveryContext] = useState<{
    triggerType: TriggerType;
    focusTaskId?: string;
    updatedRemaining?: number;
  } | null>(null);
  const [applyingRecovery, setApplyingRecovery] = useState(false);

  // Profile-tucked UAT simulation controls
  const [simClockOffsetMinutes, setSimClockOffsetMinutes] = useState(0);
  const [simOffline, setSimOffline] = useState(false);
  const [liveTick, setLiveTick] = useState(() => Date.now());

  // Web Push permission state
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);

  const isOnline = useOnlineStatus(simOffline);
  const idTokenRef = useRef<string | null>(null);
  const isSavingOnboardingRef = useRef(false);

  // Keep a crisp 10s live clock tick so Autopilot start pings and heads-up warnings fire right on time
  useEffect(() => {
    const id = window.setInterval(() => setLiveTick(Date.now()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  // Persist active focus session so it survives tab switches, app switches, and page reloads
  useEffect(() => {
    persistFocusSession(focusSession);
  }, [focusSession]);

  // Persist local preview workspace so mobile browser backgrounding never loses active tasks/timers
  useEffect(() => {
    if (!previewMode || firebaseUser || !workspace) return;
    try {
      window.localStorage.setItem('prioritize_local_workspace_v1', JSON.stringify(workspace));
    } catch {
      // Ignore storage quota issues
    }
  }, [previewMode, firebaseUser, workspace]);

  // Production builds never unlock Pro features simply because Stripe is unconfigured.
  const canToggleProPreview =
    import.meta.env.DEV && (allowProPreview || (!firebaseUser && previewMode));

  const entitlements = useMemo(() => {
    const base = getPlanEntitlements(workspace?.user);
    if (base.isPro) return base;
    if (canToggleProPreview && proPreviewEnabled && workspace?.user) {
      return getPlanEntitlements({
        ...workspace.user,
        planTier: 'PRO',
        subscriptionStatus: 'active',
      });
    }
    return base;
  }, [workspace?.user, canToggleProPreview, proPreviewEnabled]);

  const handleToggleProPreview = useCallback((next: boolean) => {
    setProPreviewEnabled(next);
    try {
      if (next) {
        window.sessionStorage.setItem('prioritize_pro_preview_v1', '1');
      } else {
        window.sessionStorage.removeItem('prioritize_pro_preview_v1');
      }
    } catch {
      // Ignore storage errors
    }
    toast.success(
      next
        ? 'Pro Preview enabled. All 4 Pro Power Tools are unlocked in Dashboard.'
        : 'Switched back to Free Plan view.'
    );
  }, []);

  // Verify Stripe Checkout return session immediately when coming back from billing
  const verifiedCheckoutRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined' || verifiedCheckoutRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const billingResult = params.get('billing');
    const sessionId = params.get('session_id');
    if (billingResult === 'cancelled') {
      verifiedCheckoutRef.current = true;
      toast.info('Upgrade canceled. You can upgrade anytime from Dashboard.');
      params.delete('billing');
      params.delete('session_id');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
      return;
    }
    if (billingResult === 'success') {
      if (sessionId && !firebaseUser) {
        // Wait until Firebase auth finishes restoring before verifying the session server-side
        return;
      }
      verifiedCheckoutRef.current = true;
      params.delete('billing');
      params.delete('session_id');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);

      if (sessionId && firebaseUser) {
        (async () => {
          try {
            const token = await firebaseUser.getIdToken();
            const verified = await apiRequest<{
              verified: boolean;
              activated: boolean;
              planTier: 'FREE' | 'PRO';
              subscriptionStatus: WorkspaceState['user']['subscriptionStatus'];
              currentPeriodEnd: string | null;
            }>('/api/billing/verify-session', {
              method: 'POST',
              token,
              body: { sessionId },
            });
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    user: {
                      ...prev.user,
                      planTier: verified.planTier,
                      subscriptionStatus: verified.subscriptionStatus,
                      currentPeriodEnd: verified.currentPeriodEnd,
                    },
                  }
                : prev
            );
            if (verified.verified && verified.activated) {
              setHasBillingPortal(true);
              toast.success('Welcome to Prioritize Pro! Your Pro Power Tools are now unlocked.');
            } else {
              toast.info('Your billing status was updated.');
            }
          } catch {
            toast.success('Payment received! Refreshing your Pro membership...');
          }
        })();
      } else {
        toast.success('Welcome to Prioritize Pro! Your plan is active.');
      }
    }
  }, [firebaseUser]);

  // Load live Stripe billing availability & plan status for authenticated users
  useEffect(() => {
    if (!firebaseUser || previewMode || !isOnline) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        const status = await apiRequest<{
          planTier: 'FREE' | 'PRO';
          subscriptionStatus: WorkspaceState['user']['subscriptionStatus'];
          currentPeriodEnd: string | null;
          stripeConfigured: boolean;
          allowProPreview?: boolean;
          hasBillingPortal: boolean;
        }>('/api/billing/status', { token });
        if (cancelled) return;
        setStripeConfigured(Boolean(status.stripeConfigured));
        setAllowProPreview(Boolean(status.allowProPreview));
        setHasBillingPortal(Boolean(status.hasBillingPortal));
        setWorkspace((prev) =>
          prev
            ? {
                ...prev,
                user: {
                  ...prev.user,
                  planTier: status.planTier,
                  subscriptionStatus: status.subscriptionStatus,
                  currentPeriodEnd: status.currentPeriodEnd,
                },
              }
            : prev
        );
      } catch {
        // Non-blocking: local defaults keep app usable even if billing check fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, previewMode, isOnline]);

  // Replay queued offline mutations automatically once connection returns
  useEffect(() => {
    if (!isOnline || !firebaseUser || previewMode) return;
    let cancelled = false;
    (async () => {
      const result = await flushOfflineQueue(async (mutation) => {
        const token = await firebaseUser.getIdToken();
        await apiRequest(mutation.path, {
          method: mutation.method,
          token,
          body: mutation.body,
          idempotencyKey: mutation.idempotencyKey,
        });
      });
      if (!cancelled && result.flushed > 0) {
        toast.success(`Synced ${result.flushed} offline change${result.flushed === 1 ? '' : 's'}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOnline, firebaseUser, previewMode]);

  // 1-second wall-clock ticker + instant visibility/wake resync so timers NEVER pause when leaving the view or switching apps
  useEffect(() => {
    if (!focusSession?.isRunning) return;
    const syncClock = () => setFocusNowMs(Date.now());
    syncClock();
    const id = window.setInterval(syncClock, 1000);
    window.addEventListener('focus', syncClock);
    window.addEventListener('pageshow', syncClock);
    document.addEventListener('visibilitychange', syncClock);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', syncClock);
      window.removeEventListener('pageshow', syncClock);
      document.removeEventListener('visibilitychange', syncClock);
    };
  }, [focusSession?.isRunning, focusSession?.blockId]);

  // Automatically trigger the "Time is up!" alarm modal when a running focus session hits 00:00
  useEffect(() => {
    if (!focusSession || !focusSession.isRunning) return;
    const secsLeft = computeFocusRemainingSeconds(focusSession, focusNowMs);
    if (secsLeft > 0) return;
    const alarmKey = `${focusSession.blockId}:${focusSession.anchorTimestampMs}`;
    if (lastAlarmedKeyRef.current === alarmKey) return;
    lastAlarmedKeyRef.current = alarmKey;

    const plannedMinutes = Math.max(1, Math.round(focusSession.totalSeconds / 60));
    setFocusSession((prev) => (prev ? triggerTimeUpSession(prev, focusNowMs) : null));
    setActiveAlarm({
      blockId: focusSession.blockId,
      taskId: focusSession.taskId,
      taskTitle: focusSession.taskTitle,
      projectName: focusSession.projectName ?? 'Focus',
      plannedMinutes,
      elapsedMinutes: plannedMinutes,
      addedExtraMinutes: focusSession.addedExtraMinutes ?? 0,
      blockStartMs: focusSession.blockStartMs,
      blockEndMs: focusSession.blockEndMs,
    });
  }, [focusSession, focusNowMs]);

  // Effective clock: real live wall-clock time on your phone (only anchored in ?autostart=1 demo mode)
  const nowMs = useMemo(() => {
    if (previewMode && useAnchoredDemoClock) {
      const todayStart = dateKeyToDayStartMs(formatLocalDateKey(liveTick));
      return todayStart + (previewAnchorMinutes + simClockOffsetMinutes) * MS_PER_MIN;
    }
    return liveTick + simClockOffsetMinutes * MS_PER_MIN;
  }, [previewMode, useAnchoredDemoClock, previewAnchorMinutes, liveTick, simClockOffsetMinutes]);

  const todayKey = useMemo(() => formatLocalDateKey(nowMs), [nowMs]);

  const getFreshToken = useCallback(async (): Promise<string> => {
    if (!firebaseUser) throw new Error('Not signed in');
    const token = await firebaseUser.getIdToken();
    idTokenRef.current = token;
    return token;
  }, [firebaseUser]);

  const refreshFromServer = useCallback(
    async (userObj?: User | null) => {
      const targetUser = userObj ?? firebaseUser;
      if (!targetUser) return;
      setWorkspaceLoading(true);
      setWorkspaceLoadError(null);
      try {
        const token = await targetUser.getIdToken();
        idTokenRef.current = token;
        const data = await fetchWorkspace(token, getBrowserTimezone());
        try {
          window.localStorage.removeItem('prioritize_local_workspace_v1');
        } catch {
          // Ignore storage errors
        }
        setWorkspace(data);
        setWorkspaceLoadError(null);
        setLastSyncedAt(Date.now());
        // Hydrate personal identity and execution learning directly from Cloud SQL PostgreSQL
        setIdentityProfile((prev) => {
          const merged: PersonalIdentityProfile = {
            ...prev,
            careerRole: data.user.careerTitle ?? prev.careerRole,
            hobbies:
              Array.isArray(data.user.hobbies) && data.user.hobbies.length > 0
                ? data.user.hobbies
                : prev.hobbies,
            likes:
              Array.isArray(data.user.likes) && data.user.likes.length > 0
                ? data.user.likes
                : prev.likes,
            motto: typeof data.user.motto === 'string' && data.user.motto ? data.user.motto : prev.motto,
          };
          return savePersonalIdentityProfile(merged);
        });
        if (Array.isArray(data.executionFeedback) && data.executionFeedback.length > 0) {
          setFeedbackEntries(
            data.executionFeedback.map((fb) => ({
              id: fb.id,
              taskId: fb.id,
              taskTitle: fb.taskTitle,
              plannedMinutes: fb.plannedMinutes,
              actualMinutes: fb.actualMinutes,
              completedStatus: fb.completedFully ? 'COMPLETED' : 'PARTIAL',
              startTiming:
                fb.startedOnTime === 'EARLY'
                  ? 'EARLY'
                  : fb.startedOnTime === 'ON_TIME'
                    ? 'ON_TIME'
                    : 'LATE',
              difficulty: (['SMOOTH', 'DISTRACTED', 'TOO_LONG', 'LOW_ENERGY', 'WAITING'].includes(
                fb.difficulty
              )
                ? fb.difficulty
                : 'SMOOTH') as TaskFeedbackEntry['difficulty'],
              note: fb.note,
              recordedAt: fb.createdAt,
            }))
          );
        }
        // Reconcile any persisted focus session or open detail drawer against real server IDs
        setFocusSession((prev) => {
          if (!prev) return null;
          const hasBlock = data.blocks.some((b) => b.id === prev.blockId && b.status !== 'COMPLETED');
          const hasTask = data.tasks.some((t) => t.id === prev.taskId);
          return hasBlock && hasTask ? prev : null;
        });
        setDetailTaskTarget((prev) => {
          if (!prev) return null;
          return data.tasks.some((t) => t.id === prev.taskId) ? prev : null;
        });
      } catch (err) {
        const message = (err as Error).message || 'Could not load your schedule.';
        setWorkspaceLoadError(message);
        toast.error(message);
      } finally {
        setWorkspaceLoading(false);
      }
    },
    [firebaseUser]
  );

  const refreshFromServerRef = useRef(refreshFromServer);
  refreshFromServerRef.current = refreshFromServer;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (u) {
        // Do not interrupt active onboarding save or local-to-cloud migration
        if (isSavingOnboardingRef.current) {
          return;
        }
        // Clear any local-only preview workspace before entering cloud mode so local IDs never hit the API
        setPreviewMode(false);
        setWorkspace((prev) => (prev && prev.user.uid !== u.uid ? null : prev));
        await refreshFromServerRef.current(u);
      }
    });
    return () => unsub();
  }, []);

  // Honor PWA App Shortcuts (?tab=home|calendar|upcoming|dashboard, ?action=add) on launch
  const handledUrlShortcutRef = useRef(false);
  useEffect(() => {
    if (handledUrlShortcutRef.current || !workspace || !workspace.user.hasCompletedOnboarding) {
      return;
    }
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab');
    const actionParam = params.get('action');
    if (tabParam === 'home' || tabParam === 'today') {
      setActiveTab('home');
    } else if (tabParam === 'calendar' || tabParam === 'plan') {
      setActiveTab('calendar');
    } else if (tabParam === 'upcoming' || tabParam === 'tasks') {
      setActiveTab('upcoming');
    } else if (tabParam === 'dashboard' || tabParam === 'settings' || tabParam === 'you') {
      setActiveTab('dashboard');
    }
    if (actionParam === 'add' && isOnline) {
      setCaptureOpen(true);
    }
    handledUrlShortcutRef.current = true;
  }, [workspace, isOnline]);

  // Global Desktop keyboard shortcuts: N (Add Task), 1-4 (Tabs), Space (Pause Focus)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (typeof e.key !== 'string') return;
      if (!workspace || !workspace.user.hasCompletedOnboarding) return;
      const key = e.key.toLowerCase();

      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const targetEl = e.target as HTMLElement | null;
      const tag = targetEl?.tagName;
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        targetEl?.isContentEditable
      ) {
        return;
      }

      // Skip single-key shortcuts while any modal/sheet is open
      if (
        captureOpen ||
        recoveryOpen ||
        paywallOpen ||
        jarvisOpen ||
        liveVoiceOpen ||
        habitsSheetOpen ||
        routineBuilderOpen ||
        insightsSheetOpen ||
        shortcutsOpen ||
        Boolean(pendingFeedbackTarget) ||
        Boolean(detailTaskTarget)
      ) {
        return;
      }

      if (key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShortcutsOpen(true);
      } else if (key === 'n' && isOnline) {
        e.preventDefault();
        setCaptureProjectId(undefined);
        setCaptureDateKey(undefined);
        setCaptureStartTime(undefined);
        setCaptureOpen(true);
      } else if (key === '1') {
        e.preventDefault();
        setActiveTab('home');
        setFocusExpanded(false);
      } else if (key === '2') {
        e.preventDefault();
        setActiveTab('calendar');
        setFocusExpanded(false);
      } else if (key === '3') {
        e.preventDefault();
        setActiveTab('upcoming');
        setFocusExpanded(false);
      } else if (key === '4') {
        e.preventDefault();
        setActiveTab('dashboard');
        setFocusExpanded(false);
      } else if (key === ' ' && focusSession && focusExpanded) {
        e.preventDefault();
        const now = Date.now();
        setFocusNowMs(now);
        setFocusSession((prev) => (prev ? toggleFocusSession(prev, now) : null));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    workspace,
    isOnline,
    captureOpen,
    recoveryOpen,
    paywallOpen,
    jarvisOpen,
    liveVoiceOpen,
    habitsSheetOpen,
    routineBuilderOpen,
    insightsSheetOpen,
    shortcutsOpen,
    pendingFeedbackTarget,
    detailTaskTarget,
    focusSession,
    focusExpanded,
  ]);

  // Derived domain metrics
  const capacity = useMemo(() => {
    if (!workspace) {
      return {
        dateKey: todayKey,
        workWindowMinutes: 480,
        fixedEventMinutes: 0,
        bufferMinutesReserved: 0,
        openTaskCapacityMinutes: 480,
        plannedTaskMinutes: 0,
        remainingFreeMinutes: 480,
        overflowMinutes: 0,
        isOverloaded: false,
      };
    }
    const unscheduledToday = workspace.tasks.filter(
      (t) =>
        (t.status === 'READY' || t.status === 'INBOX') &&
        t.dueLocalDate === todayKey
    );
    return computeDayCapacity(
      todayKey,
      workspace.user,
      workspace.events,
      workspace.blocks,
      unscheduledToday
    );
  }, [workspace, todayKey]);

  const elapsedUnconfirmed = useMemo(() => {
    if (!workspace) return [];
    return detectElapsedUnconfirmed(workspace.blocks, nowMs);
  }, [workspace, nowMs]);

  const completedRoutineKeys = useMemo(
    () =>
      buildCompletedRoutineKeySet(
        workspace?.habitLogs ?? [],
        workspace?.routines ?? []
      ),
    [workspace?.habitLogs, workspace?.routines]
  );

  const learningSummary = useMemo(
    () => summarizeExecutionLearning(feedbackEntries),
    [feedbackEntries]
  );

  const handleUpdateIdentityProfile = useCallback((next: PersonalIdentityProfile) => {
    const saved = savePersonalIdentityProfile(next);
    setIdentityProfile(saved);
    toast.success('Personal profile updated');
  }, []);

  const devicePhysics = useDevicePhysics({
    enableShake: identityProfile.motionShakeQuickAdd,
    enableTilt: identityProfile.motionTiltDepth,
    enableFaceDownZen: identityProfile.motionFaceDownZen,
    onShake: () => {
      if (!workspace || !workspace.user.hasCompletedOnboarding) return;
      setCaptureProjectId(undefined);
      setCaptureDateKey(todayKey);
      setCaptureStartTime(undefined);
      setCaptureOpen(true);
      toast.info('Shake detected! Ready to capture a task.');
    },
    onFaceDownChange: (faceDown) => {
      if (faceDown && focusSession?.isRunning) {
        toast.info('Face-down Focus Zen active. Stay in flow.');
      }
    },
    onDropDetected: () => {
      if (focusSession?.isRunning) {
        toast.info('Motion bump detected. Your focus timer is safe.');
      }
    },
  });

  // Unified today's execution slots (blocks + events + active repeating routines) for Autopilot
  const todayExecutionSlots = useMemo<ExecutionSlot[]>(() => {
    if (!workspace) return [];
    const list: ExecutionSlot[] = [];
    const existingTitleKeys = new Set<string>();
    const warnMins = workspace.user.warnBeforeMinutes ?? 5;

    for (const ev of workspace.events) {
      if (formatLocalDateKey(new Date(ev.startAt).getTime()) !== todayKey) continue;
      const startMs = new Date(ev.startAt).getTime();
      const endMs = new Date(ev.endAt).getTime();
      existingTitleKeys.add(ev.title.trim().toLowerCase());
      const cat: RoutineCategory =
        ev.category === 'LUNCH'
          ? 'MEAL'
          : ev.category === 'BREAK'
            ? 'WIND_DOWN'
            : ev.category === 'MEETING'
              ? 'MEETING'
              : 'BUSINESS';
      list.push({
        id: ev.id,
        key: `event:${ev.id}`,
        title: ev.title,
        kind: 'EVENT',
        category: cat,
        startMs,
        endMs,
        alarmEnabled: true,
        warnBeforeMinutes: warnMins,
        isCompleted: completedEventIds.has(ev.id),
      });
    }

    for (const blk of workspace.blocks) {
      if (blk.status === 'CANCELLED') continue;
      if (formatLocalDateKey(new Date(blk.startAt).getTime()) !== todayKey) continue;
      const task = workspace.tasks.find((t) => t.id === blk.taskId);
      if (!task) continue;
      const startMs = new Date(blk.startAt).getTime();
      const endMs = new Date(blk.endAt).getTime();
      existingTitleKeys.add(task.title.trim().toLowerCase());
      list.push({
        id: blk.id,
        key: `block:${blk.id}`,
        title: task.title,
        kind: 'BLOCK',
        category: 'DEEP_WORK',
        startMs,
        endMs,
        alarmEnabled: true,
        warnBeforeMinutes: warnMins,
        isCompleted: blk.status === 'COMPLETED',
        blockId: blk.id,
        taskId: task.id,
      });
    }

    const dayStartMs = dateKeyToDayStartMs(todayKey);
    const activeRoutines = getActiveRoutinesForDate(workspace.routines ?? [], todayKey);
    for (const slot of activeRoutines) {
      if (existingTitleKeys.has(slot.title.trim().toLowerCase())) continue;
      const startMs = dayStartMs + slot.startMinutes * MS_PER_MIN;
      const endMs = startMs + slot.durationMinutes * MS_PER_MIN;
      const routineKey = `${slot.id}:${todayKey}`;
      list.push({
        id: `routine:${routineKey}`,
        key: `routine:${routineKey}`,
        title: slot.title,
        kind: 'ROUTINE',
        category: slot.category,
        startMs,
        endMs,
        alarmEnabled: slot.alarmEnabled,
        warnBeforeMinutes: slot.warnBeforeMinutes ?? warnMins,
        isCompleted: completedRoutineKeys.has(routineKey),
        routineId: slot.id,
      });
    }

    return list.sort((a, b) => a.startMs - b.startMs);
  }, [workspace, todayKey, completedRoutineKeys, completedEventIds]);

  // Continuous Autopilot Execution Engine: fires Start Ping modal + 5-min heads-up warning
  useEffect(() => {
    if (!workspace || !workspace.user.hasCompletedOnboarding) return;
    if (activeStartPing || activeAlarm) return;
    // Skip automatic intrusive modal during automated ?autostart=1 screenshot checks
    if (useAnchoredDemoClock && simClockOffsetMinutes === 0) return;

    const result = evaluateAutopilotTick(todayExecutionSlots, nowMs, {
      autopilotEnabled: workspace.user.autopilotEnabled !== false,
      activeFocusBlockId: focusSession?.blockId ?? null,
      dismissedStartKeys: dismissedStartKeysRef.current,
      warnedEndKeys: warnedEndKeysRef.current,
      snoozedUntilMs: snoozedUntilRef.current,
    });

    if (result.headsUpWarningSlot) {
      warnedEndKeysRef.current.add(result.headsUpWarningSlot.key);
      playHeadsUpChime();
      const upNextLabel = result.nextSlot
        ? `Up next: ${result.nextSlot.title} at ${formatTimeShort(result.nextSlot.startMs)}`
        : 'Wrap up smoothly.';
      toast.info(`5 minutes left in "${result.headsUpWarningSlot.title}". ${upNextLabel}`);
      sendLocalBrowserNotification(
        `5m left: ${result.headsUpWarningSlot.title}`,
        upNextLabel
      );
    }

    if (result.startPingSlot) {
      const slot = result.startPingSlot;
      const following =
        todayExecutionSlots.find(
          (s) => !s.isCompleted && s.startMs >= slot.endMs && s.key !== slot.key
        ) ?? null;
      setActiveStartPing({
        slotKey: slot.key,
        title: slot.title,
        category: slot.category,
        startMs: slot.startMs,
        endMs: slot.endMs,
        durationMinutes: Math.max(5, Math.round((slot.endMs - slot.startMs) / MS_PER_MIN)),
        blockId: slot.blockId,
        taskId: slot.taskId,
        routineId: slot.routineId,
        nextTitle: following?.title ?? null,
        nextStartMs: following?.startMs ?? null,
      });
    }
  }, [
    workspace,
    todayExecutionSlots,
    nowMs,
    focusSession?.blockId,
    activeStartPing,
    activeAlarm,
    useAnchoredDemoClock,
    simClockOffsetMinutes,
  ]);

  // --- AUTH HANDLERS ---
  const formatFirebaseAuthError = (err: unknown, fallback: string): string => {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'auth/popup-closed-by-user') {
      return 'Sign-in window was closed before completing. Tap Continue with Google to try again.';
    }
    if (code === 'auth/popup-blocked') {
      return 'Your browser blocked the Google Sign-In popup. Allow popups for this site and try again.';
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while reaching Google Sign-In. Check your connection and try again.';
    }
    return (err as Error)?.message || fallback;
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    const localSnapshot = previewMode && workspace ? workspace : null;
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const token = await cred.user.getIdToken();
      idTokenRef.current = token;
      const tz = getBrowserTimezone();

      let serverWorkspace = await fetchWorkspace(token, tz);

      // If user built a local plan first and their cloud account is fresh, migrate it automatically
      if (
        localSnapshot &&
        localSnapshot.user.hasCompletedOnboarding &&
        !serverWorkspace.user.hasCompletedOnboarding
      ) {
        const formatDateHHMM = (iso: string) => {
          const d = new Date(iso);
          return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        };
        const migrationPayload = {
          displayName:
            localSnapshot.user.displayName.trim() || cred.user.displayName || 'Planner',
          ianaTimezone: localSnapshot.user.ianaTimezone || tz,
          persona: localSnapshot.user.persona ?? 'WORKER',
          careerTitle:
            identityProfile.careerRole || localSnapshot.user.careerTitle || undefined,
          hobbies: identityProfile.hobbies.slice(0, 12),
          likes: identityProfile.likes.slice(0, 12),
          motto: identityProfile.motto || undefined,
          primaryGoal: localSnapshot.user.primaryGoal ?? 'CALM_CONTROL',
          usageStyle: localSnapshot.user.usageStyle,
          stressLevel: localSnapshot.user.stressLevel ?? 'BUSY',
          wakeMinutes: localSnapshot.user.wakeMinutes ?? 450,
          sleepMinutes: localSnapshot.user.sleepMinutes ?? 1380,
          morningRituals: localSnapshot.user.morningRituals ?? ['water'],
          peakFocus: localSnapshot.user.peakFocus ?? 'MORNING',
          bufferMinutes: localSnapshot.user.bufferMinutes ?? 10,
          workStartMinutes: localSnapshot.user.workStartMinutes ?? 480,
          workEndMinutes: localSnapshot.user.workEndMinutes ?? 1260,
          anchors: localSnapshot.events.slice(0, 10).map((ev) => ({
            title: ev.title,
            category: ev.category,
            startTime: formatDateHHMM(ev.startAt),
            endTime: formatDateHHMM(ev.endAt),
          })),
          tasks: localSnapshot.tasks
            .filter((t) => t.status !== 'COMPLETED' && t.status !== 'ARCHIVED')
            .slice(0, 8)
            .map((t) => ({
              title: t.title,
              estimateMinutes: Math.min(480, Math.max(10, t.estimateMinutes)),
              priority: t.priority,
              scheduledDateKey: t.dueLocalDate ?? todayKey,
            })),
          dateKey: todayKey,
        };

        serverWorkspace = await apiRequest<WorkspaceState>('/api/onboarding/blueprint', {
          method: 'POST',
          token,
          body: migrationPayload,
        });
        toast.success('Signed in with Google and synced your plan to the cloud!');
      } else {
        toast.success('Signed in with Google');
      }

      try {
        window.localStorage.removeItem('prioritize_local_workspace_v1');
      } catch {
        // Ignore storage errors
      }
      setFirebaseUser(cred.user);
      setPreviewMode(false);
      setReplayOnboarding(false);
      setWorkspace(serverWorkspace);
      setLastSyncedAt(Date.now());
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Google Sign-In failed. Please try again.');
      setAuthError(msg);
      toast.error(msg);
    } finally {
      isSavingOnboardingRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleSaveBlueprintWithGoogle = async (draft: OnboardingDraft): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    try {
      let activeUser = firebaseUser;
      if (!activeUser) {
        const cred = await signInWithPopup(auth, googleAuthProvider);
        activeUser = cred.user;
        setFirebaseUser(activeUser);
      }
      const token = await activeUser.getIdToken();
      idTokenRef.current = token;

      const currentIdentity = loadPersonalIdentityProfile(draft.persona);
      const mergedHobbies =
        draft.hobbies && draft.hobbies.length > 0 ? draft.hobbies : currentIdentity.hobbies;
      const mergedLikes =
        draft.likes && draft.likes.length > 0 ? draft.likes : currentIdentity.likes;
      const mergedMotto = draft.motto?.trim() || currentIdentity.motto;

      const dateKeyNow = formatLocalDateKey(Date.now());
      const payload = {
        displayName: draft.displayName.trim() || activeUser.displayName || 'Planner',
        ianaTimezone: draft.ianaTimezone || getBrowserTimezone(),
        persona: draft.persona,
        careerTitle: draft.careerTitle?.trim() || undefined,
        hobbies: mergedHobbies.slice(0, 12),
        likes: mergedLikes.slice(0, 12),
        motto: mergedMotto || undefined,
        primaryGoal: draft.primaryGoal,
        usageStyle: draft.usageStyle,
        stressLevel: draft.stressLevel,
        wakeMinutes: draft.wakeMinutes,
        sleepMinutes: draft.sleepMinutes,
        morningRituals: draft.morningRituals,
        peakFocus: draft.peakFocus,
        bufferMinutes: draft.bufferMinutes,
        workStartMinutes: draft.workStartMinutes,
        workEndMinutes: draft.workEndMinutes,
        anchors: draft.anchors
          .filter((a) => a.enabled && a.title.trim())
          .map((a) => ({
            title: a.title.trim(),
            category: a.category,
            startTime: a.startTime,
            endTime: a.endTime,
          })),
        tasks: draft.tasks
          .filter((t) => t.title.trim())
          .map((t) => ({
            title: t.title.trim(),
            estimateMinutes: t.estimateMinutes,
            priority: t.priority,
            scheduledDateKey: t.scheduledDateKey,
            preferredStartTime: t.preferredStartTime,
          })),
        dateKey: dateKeyNow,
      };

      const data = await apiRequest<WorkspaceState>('/api/onboarding/blueprint', {
        method: 'POST',
        token,
        body: payload,
      });

      try {
        window.sessionStorage.removeItem('prioritize_onboarding_draft_v2');
        window.localStorage.removeItem('prioritize_local_workspace_v1');
      } catch {
        // Ignore storage errors
      }
      setIdentityProfile(
        savePersonalIdentityProfile({
          ...currentIdentity,
          careerRole: draft.careerTitle?.trim() || currentIdentity.careerRole,
          hobbies: mergedHobbies,
          likes: mergedLikes,
          motto: mergedMotto,
        })
      );
      setPreviewMode(false);
      setReplayOnboarding(false);
      setWorkspace(data);
      setActiveTab('home');
      setLastSyncedAt(Date.now());
      toast.success('Account connected & your day plan is saved!');
      return true;
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Could not sign in and save your plan.');
      setAuthError(msg);
      toast.error(msg);
      return false;
    } finally {
      isSavingOnboardingRef.current = false;
      setAuthLoading(false);
    }
  };

  const handleStartBlueprintLocally = (draft: OnboardingDraft) => {
    // If already signed in with Google, always persist to the cloud database so IDs stay real
    if (firebaseUser) {
      void handleSaveBlueprintWithGoogle(draft);
      return;
    }
    const anchorMins = Math.max(
      draft.workStartMinutes,
      Math.min(draft.workStartMinutes + 5, draft.workEndMinutes - 30)
    );
    const todayStart = dateKeyToDayStartMs(formatLocalDateKey(Date.now()));
    const anchorMs = todayStart + anchorMins * MS_PER_MIN;
    const blueprint = buildDayBlueprintFromOnboarding(draft, anchorMs);

    try {
      window.sessionStorage.removeItem('prioritize_onboarding_draft_v1');
      window.sessionStorage.removeItem('prioritize_onboarding_draft_v2');
    } catch {
      // Ignore storage errors
    }
    setIdentityProfile(loadPersonalIdentityProfile(draft.persona));
    setUseAnchoredDemoClock(false);
    setPreviewAnchorMinutes(anchorMins);
    setSimClockOffsetMinutes(0);
    setPreviewMode(true);
    setReplayOnboarding(false);
    setWorkspace(blueprint.workspace);
    setActiveTab('home');
    setLastSyncedAt(Date.now());
    toast.success('Your day plan is ready!');
  };

  const handleSignOut = async () => {
    await signOut(auth);
    idTokenRef.current = null;
    setWorkspace(null);
    setPreviewMode(false);
    setFocusSession(null);
    setFocusExpanded(false);
    toast.success('Signed out');
  };

  // --- RECOVERY LAUNCHER ---
  const openRecoveryFlow = useCallback(
    (params: {
      triggerType: TriggerType;
      triggerReason: string;
      focusTaskId?: string;
      extraMinutesNeeded?: number;
      overrideState?: WorkspaceState;
    }) => {
      const state = params.overrideState ?? workspace;
      if (!state) return;

      const options = generateRecoveryOptions({
        triggerType: params.triggerType,
        triggerReason: params.triggerReason,
        dateKey: todayKey,
        nowMs,
        settings: state.user,
        events: state.events,
        tasks: state.tasks,
        currentBlocks: state.blocks,
        focusTaskId: params.focusTaskId,
        extraMinutesNeeded: params.extraMinutesNeeded ?? 0,
      });

      const targetTask = params.focusTaskId
        ? state.tasks.find((t) => t.id === params.focusTaskId)
        : undefined;

      setRecoveryOptions(options);
      setRecoveryContext({
        triggerType: params.triggerType,
        focusTaskId: params.focusTaskId,
        updatedRemaining:
          targetTask && params.extraMinutesNeeded
            ? targetTask.remainingMinutes + params.extraMinutesNeeded
            : undefined,
      });
      setRecoveryOpen(true);
    },
    [workspace, todayKey, nowMs]
  );

  // --- ONBOARDING & SEEDING ---
  const handleLoadSampleDay = async () => {
    if (!isOnline) return;
    if (previewMode || !firebaseUser) {
      const todayStart = dateKeyToDayStartMs(formatLocalDateKey(Date.now()));
      setPreviewMode(true);
      setPreviewAnchorMinutes(590);
      setReplayOnboarding(false);
      setWorkspace(createSampleWorkspaceState(todayStart + 590 * MS_PER_MIN, getBrowserTimezone()));
      setSimClockOffsetMinutes(0);
      setActiveTab('home');
      setLastSyncedAt(Date.now());
      toast.success('Sample workday loaded');
      return;
    }

    const token = await getFreshToken();
    const data = await apiRequest<WorkspaceState>('/api/workspace/seed-sample', {
      method: 'POST',
      token,
      body: { ianaTimezone: getBrowserTimezone() },
    });
    setReplayOnboarding(false);
    setWorkspace(data);
    setActiveTab('home');
    setLastSyncedAt(Date.now());
    toast.success('Sample workday loaded');
  };

  // --- RICH TASK META & NOTES ---
  const handleSaveTaskMeta = (taskId: string, nextMeta: RichTaskMeta) => {
    const updatedMap = saveTaskMetaEntry(taskId, nextMeta);
    setTaskMetaMap(updatedMap);
  };

  const handleUpdateTaskNotes = async (taskId: string, notes: string) => {
    if (!workspace || !isOnline) return;
    setWorkspace({
      ...workspace,
      tasks: workspace.tasks.map((t) => (t.id === taskId ? { ...t, notes } : t)),
    });
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/tasks/${taskId}`, {
          method: 'PATCH',
          token,
          body: { notes },
        });
      } catch {
        // Keep optimistic local note update if network blips
      }
    }
    toast.success('Task notes updated');
  };

  // Start any repeating task slot directly as a live countdown timer
  const handleStartRoutineSlot = useCallback(
    (slot: RoutineSlot, dateKey: string) => {
      if (!workspace) return;
      const dayStartMs = dateKeyToDayStartMs(dateKey);
      const startMs = dayStartMs + slot.startMinutes * MS_PER_MIN;
      const endMs = startMs + slot.durationMinutes * MS_PER_MIN;
      const inbox = workspace.projects.find((p) => p.isInbox) ?? workspace.projects[0];

      const existingBlock = workspace.blocks.find((b) => {
        if (b.status === 'COMPLETED' || b.status === 'CANCELLED') return false;
        if (formatLocalDateKey(new Date(b.startAt).getTime()) !== dateKey) return false;
        const t = workspace.tasks.find((task) => task.id === b.taskId);
        return t?.title.trim().toLowerCase() === slot.title.trim().toLowerCase();
      });

      const slotProjectLabel = slot.kind === 'EVENT' ? 'Daily Essential' : 'Repeating Task';
      const slotNotes = slot.kind === 'EVENT' ? 'Daily essential' : 'Repeating task';

      if (existingBlock) {
        const existingTask = workspace.tasks.find((t) => t.id === existingBlock.taskId);
        const now = Date.now();
        lastAlarmedKeyRef.current = null;
        setFocusNowMs(now);
        setFocusSession(
          startFocusSession({
            blockId: existingBlock.id,
            taskId: existingBlock.taskId,
            taskTitle: existingTask?.title ?? slot.title,
            projectName: slotProjectLabel,
            durationMinutes: slot.durationMinutes,
            blockStartMs: new Date(existingBlock.startAt).getTime(),
            blockEndMs: new Date(existingBlock.endAt).getTime(),
            nowMs: now,
          })
        );
        setFocusExpanded(true);
        return;
      }

      const taskId = makeUuid();
      const blockId = makeUuid();
      const newTask = {
        id: taskId,
        projectId: inbox?.id ?? 'inbox',
        title: slot.title,
        notes: slotNotes,
        status: 'SCHEDULED' as const,
        priority: 'MEDIUM' as const,
        estimateMinutes: slot.durationMinutes,
        remainingMinutes: slot.durationMinutes,
        splittable: false,
        minChunkMinutes: 30,
        deadlineKind: 'NONE' as const,
        dueAt: null,
        dueLocalDate: dateKey,
        version: 1,
        subtasks: [],
      };
      const newBlock = {
        id: blockId,
        taskId,
        startAt: new Date(startMs).toISOString(),
        endAt: new Date(endMs).toISOString(),
        originIanaTz: workspace.user.ianaTimezone,
        localWallStart: `${String(Math.floor(slot.startMinutes / 60)).padStart(2, '0')}:${String(
          slot.startMinutes % 60
        ).padStart(2, '0')}`,
        status: 'IN_PROGRESS' as const,
        isLocked: slot.kind === 'EVENT',
        scheduleVersion: workspace.user.scheduleVersion,
      };

      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              tasks: [newTask, ...prev.tasks],
              blocks: [...prev.blocks, newBlock],
            }
          : prev
      );

      const now = Date.now();
      lastAlarmedKeyRef.current = null;
      setFocusNowMs(now);
      setFocusSession(
        startFocusSession({
          blockId,
          taskId,
          taskTitle: slot.title,
          projectName: slotProjectLabel,
          durationMinutes: slot.durationMinutes,
          blockStartMs: startMs,
          blockEndMs: endMs,
          nowMs: now,
        })
      );
      setFocusExpanded(true);
    },
    [workspace]
  );

  const handleCompleteRoutineSlot = useCallback(
    async (routineKey: string) => {
      if (!workspace || !isOnline) return;
      const lastColon = routineKey.lastIndexOf(':');
      if (lastColon <= 0) return;
      const routineId = routineKey.slice(0, lastColon);
      const localDate = routineKey.slice(lastColon + 1);

      const newLog: HabitLog = {
        id: makeUuid(),
        habitId: null,
        routineId,
        localDate,
        completedCount: 1,
        completedAt: new Date().toISOString(),
      };

      setWorkspace((prev) => {
        if (!prev) return prev;
        const filtered = (prev.habitLogs ?? []).filter(
          (l) => !(l.routineId === routineId && l.localDate === localDate)
        );
        return { ...prev, habitLogs: [...filtered, newLog] };
      });

      if (!previewMode && firebaseUser) {
        try {
          const token = await getFreshToken();
          await apiRequest('/api/habits/log', {
            method: 'POST',
            token,
            body: { routineId, localDate, completed: true },
          });
        } catch {
          // Keep optimistic local update if network blips
        }
      }
      const routineSlot = (workspace.routines ?? []).find((r) => r.id === routineId);
      if (routineSlot) {
        setPendingFeedbackTarget({
          taskId: null,
          taskTitle: routineSlot.title,
          plannedMinutes: routineSlot.durationMinutes,
        });
      }
      toast.success('Repeating task marked done!');
    },
    [workspace, isOnline, previewMode, firebaseUser, getFreshToken]
  );

  const handleCompleteEvent = useCallback(
    (eventId: string, title: string, durationMinutes: number) => {
      setCompletedEventIds((prev) => {
        const next = new Set(prev);
        next.add(eventId);
        try {
          window.localStorage.setItem(
            'prioritize_completed_events_v1',
            JSON.stringify(Array.from(next))
          );
        } catch {
          // Ignore storage issues
        }
        return next;
      });
      setPendingFeedbackTarget({
        taskId: null,
        taskTitle: title,
        plannedMinutes: Math.max(5, durationMinutes),
      });
    },
    []
  );

  const handleDeleteEvent = useCallback(
    async (eventId: string) => {
      if (!workspace) return;
      setWorkspace((prev) =>
        prev ? { ...prev, events: prev.events.filter((e) => e.id !== eventId) } : prev
      );
      if (!previewMode && firebaseUser && isOnline) {
        try {
          const token = await getFreshToken();
          await apiRequest(`/api/events/${eventId}`, {
            method: 'DELETE',
            token,
          });
        } catch {
          // Keep optimistic local removal
        }
      }
      toast.success('Removed from timeline');
    },
    [workspace, previewMode, firebaseUser, isOnline, getFreshToken]
  );

  const handleRecordFocusSession = useCallback(
    async (payload: {
      taskId: string | null;
      routineId?: string | null;
      title: string;
      projectName?: string;
      plannedMinutes: number;
      actualMinutes: number;
      addedExtraMinutes: number;
      outcome: FocusSessionRecord['outcome'];
      energyAfter?: FocusSessionRecord['energyAfter'];
      reflectionNote?: string;
    }) => {
      const localRecord: FocusSessionRecord = {
        id: makeUuid(),
        taskId: payload.taskId,
        routineId: payload.routineId ?? null,
        title: payload.title,
        projectName: payload.projectName ?? 'General',
        localDate: todayKey,
        plannedMinutes: payload.plannedMinutes,
        actualMinutes: payload.actualMinutes,
        addedExtraMinutes: payload.addedExtraMinutes,
        outcome: payload.outcome,
        energyAfter: payload.energyAfter ?? 'STEADY',
        reflectionNote: payload.reflectionNote ?? '',
        completedAt: new Date().toISOString(),
      };

      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              focusSessions: [localRecord, ...(prev.focusSessions ?? [])],
            }
          : prev
      );

      if (!previewMode && firebaseUser) {
        try {
          const token = await getFreshToken();
          await apiRequest('/api/focus-sessions', {
            method: 'POST',
            token,
            body: {
              taskId: payload.taskId,
              routineId: payload.routineId ?? null,
              title: payload.title,
              projectName: payload.projectName ?? 'General',
              localDate: todayKey,
              plannedMinutes: payload.plannedMinutes,
              actualMinutes: payload.actualMinutes,
              addedExtraMinutes: payload.addedExtraMinutes,
              outcome: payload.outcome,
              energyAfter: payload.energyAfter ?? 'STEADY',
              reflectionNote: payload.reflectionNote ?? '',
            },
          });
        } catch {
          // Keep optimistic local focus record if offline/transient error
        }
      }
    },
    [todayKey, previewMode, firebaseUser, getFreshToken]
  );

  // --- CREATE TASK & FIXED EVENT (WITH CUSTOM DURATION, FUTURE DATE & REPEAT SUPPORT) ---
  const handleCreateTask = async (payload: {
    title: string;
    notes: string;
    projectId: string;
    priority: Priority;
    estimateMinutes: number;
    splittable: boolean;
    deadlineKind: DeadlineKind;
    scheduleNow: boolean;
    scheduledDateKey?: string;
    preferredStartTime?: string;
    alertEnabled?: boolean;
    repeatDays?: number[];
  }) => {
    if (!workspace || !isOnline) return;
    const targetDateKey = payload.scheduledDateKey || todayKey;
    const dueLocalDate =
      payload.deadlineKind === 'LOCAL_DATE_EOD' ? targetDateKey : null;

    if (previewMode || !firebaseUser) {
      const taskId = makeUuid();
      const newTask = {
        id: taskId,
        projectId: payload.projectId,
        title: payload.title,
        notes: payload.notes,
        status: (payload.scheduleNow ? 'SCHEDULED' : 'INBOX') as 'SCHEDULED' | 'INBOX',
        priority: payload.priority,
        estimateMinutes: payload.estimateMinutes,
        remainingMinutes: payload.estimateMinutes,
        splittable: payload.splittable,
        minChunkMinutes: 30,
        deadlineKind: payload.deadlineKind,
        dueAt: null,
        dueLocalDate,
        version: 1,
        subtasks: [],
      };

      if (typeof payload.alertEnabled === 'boolean') {
        const baseMeta = getTaskMeta(taskMetaMap, taskId, payload.title);
        const updatedMap = saveTaskMetaEntry(taskId, {
          ...baseMeta,
          alertEnabled: payload.alertEnabled,
        });
        setTaskMetaMap(updatedMap);
      }

      let nextBlocks = [...workspace.blocks];
      let routineConflictLabel: string | null = null;
      if (payload.scheduleNow) {
        const protectedEvents = buildProtectedBusyEventsForDate(
          workspace.events,
          workspace.routines ?? [],
          targetDateKey,
          workspace.user.ianaTimezone
        );
        if (payload.preferredStartTime) {
          const startIso = combineDateAndTime(targetDateKey, payload.preferredStartTime);
          const startMs = new Date(startIso).getTime();
          const endMs = startMs + payload.estimateMinutes * MS_PER_MIN;
          const endIso = new Date(endMs).toISOString();
          const conflict = findConflictingRoutineOrEvent(
            startMs,
            endMs,
            workspace.events,
            workspace.routines ?? [],
            targetDateKey
          );
          if (conflict) {
            routineConflictLabel = conflict.title;
          }
          nextBlocks.push({
            id: makeUuid(),
            taskId,
            startAt: startIso,
            endAt: endIso,
            originIanaTz: workspace.user.ianaTimezone,
            localWallStart: payload.preferredStartTime,
            status: 'SCHEDULED',
            isLocked: false,
            scheduleVersion: workspace.user.scheduleVersion,
          });
        } else {
          const targetDayStart = dateKeyToDayStartMs(targetDateKey);
          const scheduleAnchorMs =
            targetDateKey === todayKey
              ? nowMs
              : targetDayStart + workspace.user.workStartMinutes * MS_PER_MIN;
          const effectiveSettings = {
            ...workspace.user,
            workEndMinutes: Math.max(
              workspace.user.workEndMinutes,
              workspace.user.sleepMinutes ?? 1380
            ),
          };
          const edf = scheduleTasksEDF({
            dateKey: targetDateKey,
            nowMs: scheduleAnchorMs,
            settings: effectiveSettings,
            events: protectedEvents,
            lockedBlocks: workspace.blocks.filter(
              (b) => b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS'
            ),
            tasksToSchedule: [newTask],
          });
          if (edf.placedBlocks.length > 0) {
            nextBlocks = [...nextBlocks, ...edf.placedBlocks];
          } else {
            newTask.status = 'INBOX';
            toast.warning('Saved to Inbox because that day has no open slot outside your daily routines.');
          }
        }
      }

      const createdRoutine: RoutineSlot | null =
        payload.repeatDays && payload.repeatDays.length > 0
          ? {
              id: makeUuid(),
              title: payload.title,
              kind: 'TASK',
              category: 'DEEP_WORK',
              startMinutes: payload.preferredStartTime
                ? parseHHMMToMinutes(payload.preferredStartTime)
                : workspace.user.workStartMinutes,
              durationMinutes: payload.estimateMinutes,
              daysOfWeek: payload.repeatDays,
              alarmEnabled: payload.alertEnabled !== false,
              warnBeforeMinutes: workspace.user.warnBeforeMinutes ?? 5,
              isActive: true,
              sortOrder: (workspace.routines ?? []).length,
            }
          : null;

      setWorkspace({
        ...workspace,
        tasks: [newTask, ...workspace.tasks],
        blocks: nextBlocks,
        routines: createdRoutine
          ? [...(workspace.routines ?? []), createdRoutine]
          : workspace.routines,
      });
      const dayLabel = targetDateKey === todayKey ? 'Today' : targetDateKey;
      if (routineConflictLabel) {
        toast.info(
          `Scheduled at your chosen time (overlaps "${routineConflictLabel}")`
        );
      } else {
        toast.success(
          createdRoutine
            ? `Added repeating task "${payload.title}"`
            : newTask.status === 'SCHEDULED'
              ? `Task scheduled for ${dayLabel}`
              : 'Task added to Inbox'
        );
      }
      return;
    }

    const token = await getFreshToken();
    const created = await apiRequest<{
      task?: { id: string };
      scheduledStartLabel?: string | null;
      conflictNote?: string | null;
    }>('/api/tasks', {
      method: 'POST',
      token,
      idempotencyKey: makeUuid(),
      body: {
        ...payload,
        dueLocalDate,
        dateKey: targetDateKey,
      },
    });
    if (payload.repeatDays && payload.repeatDays.length > 0) {
      await apiRequest('/api/routines', {
        method: 'POST',
        token,
        body: {
          title: payload.title,
          kind: 'TASK',
          category: 'DEEP_WORK',
          startMinutes: payload.preferredStartTime
            ? parseHHMMToMinutes(payload.preferredStartTime)
            : workspace.user.workStartMinutes,
          durationMinutes: payload.estimateMinutes,
          daysOfWeek: payload.repeatDays,
          alarmEnabled: payload.alertEnabled !== false,
          warnBeforeMinutes: workspace.user.warnBeforeMinutes ?? 5,
          isActive: true,
          sortOrder: (workspace.routines ?? []).length,
        },
      });
    }
    if (created?.task?.id && typeof payload.alertEnabled === 'boolean') {
      const baseMeta = getTaskMeta(taskMetaMap, created.task.id, payload.title);
      const updatedMap = saveTaskMetaEntry(created.task.id, {
        ...baseMeta,
        alertEnabled: payload.alertEnabled,
      });
      setTaskMetaMap(updatedMap);
    }
    await refreshFromServer();
    if (created?.conflictNote) {
      toast.info(created.conflictNote);
    } else {
      toast.success(
        payload.repeatDays?.length
          ? 'Repeating task saved'
          : created?.scheduledStartLabel
            ? `Scheduled at ${created.scheduledStartLabel}`
            : 'Task saved'
      );
    }
  };

  // --- PLAN INBOX TASK ONTO TODAY OR ANY CALENDAR DATE ---
  const handleScheduleTaskForDate = async (taskId: string, targetDateKey: string) => {
    if (!workspace || !isOnline) return;
    const task = workspace.tasks.find((t) => t.id === taskId);
    if (!task) return;

    const targetDayStart = dateKeyToDayStartMs(targetDateKey);
    const scheduleAnchorMs =
      targetDateKey === todayKey
        ? nowMs
        : targetDayStart + workspace.user.workStartMinutes * MS_PER_MIN;

    if (previewMode || !firebaseUser) {
      const protectedEvents = buildProtectedBusyEventsForDate(
        workspace.events,
        workspace.routines ?? [],
        targetDateKey,
        workspace.user.ianaTimezone
      );
      const edf = scheduleTasksEDF({
        dateKey: targetDateKey,
        nowMs: scheduleAnchorMs,
        settings: workspace.user,
        events: protectedEvents,
        lockedBlocks: workspace.blocks.filter(
          (b) => b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS'
        ),
        tasksToSchedule: [task],
      });
      if (edf.placedBlocks.length === 0) {
        if (targetDateKey === todayKey) {
          openRecoveryFlow({
            triggerType: 'OVERLOAD_REPAIR',
            triggerReason: `Adding "${task.title}" (${task.remainingMinutes}m) exceeds open time today.`,
            focusTaskId: task.id,
          });
        } else {
          toast.warning(`No open slot on ${targetDateKey} for "${task.title}".`);
        }
        return;
      }
      setWorkspace({
        ...workspace,
        tasks: workspace.tasks.map((t) =>
          t.id === taskId ? { ...t, status: 'SCHEDULED', dueLocalDate: targetDateKey } : t
        ),
        blocks: [...workspace.blocks, ...edf.placedBlocks],
      });
      toast.success(
        `Scheduled "${task.title}" at ${formatTimeShort(edf.placedBlocks[0].startAt)}`
      );
      return;
    }

    try {
      const token = await getFreshToken();
      await apiRequest('/api/blocks/schedule', {
        method: 'POST',
        token,
        body: { taskId, dateKey: targetDateKey, nowMs: scheduleAnchorMs },
      });
      await refreshFromServer();
      toast.success(`Scheduled "${task.title}"`);
    } catch {
      if (targetDateKey === todayKey) {
        openRecoveryFlow({
          triggerType: 'OVERLOAD_REPAIR',
          triggerReason: `Adding "${task.title}" (${task.remainingMinutes}m) needs schedule room today.`,
          focusTaskId: task.id,
        });
      } else {
        toast.warning(`No open slot available on ${targetDateKey}.`);
      }
    }
  };

  const handlePlanTaskToday = (taskId: string) => handleScheduleTaskForDate(taskId, todayKey);

  // --- PERSISTENT FOCUS TIMER CONTROLS (NEVER STOPS ON NAVIGATION) ---
  const handleStartFocus = useCallback(
    (blockId: string) => {
      if (!workspace) return;
      const blk = workspace.blocks.find((b) => b.id === blockId);
      if (!blk) return;
      const task = workspace.tasks.find((t) => t.id === blk.taskId);
      if (!task) return;
      const proj = workspace.projects.find((p) => p.id === task.projectId);

      // If this exact block already has an active/paused session, just expand it without resetting!
      if (focusSession && focusSession.blockId === blockId) {
        setFocusExpanded(true);
        return;
      }

      const now = Date.now();
      const blockStartMs = new Date(blk.startAt).getTime();
      const blockEndMs = new Date(blk.endAt).getTime();
      const blockDurationMins = Math.max(1, Math.round((blockEndMs - blockStartMs) / MS_PER_MIN));
      const durationMinutes = task.remainingMinutes > 0 ? task.remainingMinutes : blockDurationMins;
      const nextSession = startFocusSession({
        blockId: blk.id,
        taskId: task.id,
        taskTitle: task.title,
        projectName: proj?.name ?? 'Focus',
        durationMinutes,
        blockStartMs,
        blockEndMs,
        nowMs: now,
      });
      lastAlarmedKeyRef.current = null;
      setFocusNowMs(now);
      setFocusSession(nextSession);
      setFocusExpanded(true);
    },
    [workspace, focusSession]
  );

  const handleToggleFocusPause = useCallback(() => {
    const now = Date.now();
    setFocusNowMs(now);
    setFocusSession((prev) => (prev ? toggleFocusSession(prev, now) : null));
  }, []);

  const handleSelectFocusSubtask = useCallback((subtaskId: string | null) => {
    setFocusSession((prev) => (prev ? { ...prev, activeSubtaskId: subtaskId } : null));
  }, []);

  const handleTriggerAlarmNow = useCallback(() => {
    if (!focusSession) return;
    const now = Date.now();
    const plannedMinutes = Math.max(1, Math.round(focusSession.totalSeconds / 60));
    const remainingSecs = computeFocusRemainingSeconds(focusSession, now);
    const elapsedMinutes = Math.max(
      1,
      Math.round((focusSession.totalSeconds - remainingSecs) / 60) || plannedMinutes
    );
    setFocusSession((prev) => (prev ? triggerTimeUpSession(prev, now) : null));
    setActiveAlarm({
      blockId: focusSession.blockId,
      taskId: focusSession.taskId,
      taskTitle: focusSession.taskTitle,
      projectName: focusSession.projectName ?? 'Focus',
      plannedMinutes,
      elapsedMinutes,
      addedExtraMinutes: focusSession.addedExtraMinutes ?? 0,
      blockStartMs: focusSession.blockStartMs,
      blockEndMs: focusSession.blockEndMs,
    });
  }, [focusSession]);

  const handleSnoozeAlarm = useCallback((extraMinutes: number) => {
    const now = Date.now();
    lastAlarmedKeyRef.current = null;
    setActiveAlarm(null);
    setFocusNowMs(now);
    setFocusSession((prev) => (prev ? extendFocusSession(prev, extraMinutes, now) : null));
    toast.info(`Snoozed +${extraMinutes}m. Timer running.`);
  }, []);



  // --- FOCUS, SUBTASKS & CHECK-IN ---
  const handleCompleteBlock = async (
    blockId: string,
    taskId: string,
    options?: { skipSessionLog?: boolean; autoStartNext?: boolean }
  ) => {
    if (!workspace) return;

    const wasRunningCompleted = focusSession?.blockId === blockId;
    const nextBlock = findNextScheduledBlockForAutoAdvance(
      workspace.blocks,
      blockId,
      todayKey
    );
    const nextTask = nextBlock
      ? workspace.tasks.find((t) => t.id === nextBlock.taskId) ?? null
      : null;
    const nextProject = nextTask
      ? workspace.projects.find((p) => p.id === nextTask.projectId) ?? null
      : null;

    const completedBlk = workspace.blocks.find((b) => b.id === blockId);
    const completedTask = workspace.tasks.find((t) => t.id === taskId);
    const plannedMins = completedBlk
      ? Math.max(
          5,
          Math.round(
            (new Date(completedBlk.endAt).getTime() -
              new Date(completedBlk.startAt).getTime()) /
              MS_PER_MIN
          )
        )
      : completedTask?.estimateMinutes ?? 30;

    const finishFocusSessionCleanly = () => {
      if (options?.autoStartNext && nextBlock && nextTask) {
        const now = Date.now();
        const blockStartMs = new Date(nextBlock.startAt).getTime();
        const blockEndMs = new Date(nextBlock.endAt).getTime();
        const blockDurationMins = Math.max(
          1,
          Math.round((blockEndMs - blockStartMs) / MS_PER_MIN)
        );
        const durationMinutes =
          nextTask.remainingMinutes > 0 ? nextTask.remainingMinutes : blockDurationMins;
        lastAlarmedKeyRef.current = null;
        setFocusNowMs(now);
        setFocusSession(
          startFocusSession({
            blockId: nextBlock.id,
            taskId: nextTask.id,
            taskTitle: nextTask.title,
            projectName: nextProject?.name ?? 'Focus',
            durationMinutes,
            blockStartMs,
            blockEndMs,
            nowMs: now,
          })
        );
        toast.success(`Nice work! Up next: ${nextTask.title} started`);
        return;
      }

      if (wasRunningCompleted) {
        setFocusSession(null);
        setFocusExpanded(false);
      }

      if (!options?.skipSessionLog && completedTask) {
        const summaryMsg = nextTask
          ? `Done! Up next: ${nextTask.title}`
          : `Completed "${completedTask.title}"!`;
        toast.success(summaryMsg, {
          duration: 4500,
          action: {
            label: 'Log pace',
            onClick: () =>
              setPendingFeedbackTarget({
                taskId,
                taskTitle: completedTask.title,
                plannedMinutes: plannedMins,
              }),
          },
        });
      } else {
        toast.success(
          nextTask ? `Done! Up next: ${nextTask.title}` : 'Nice work! All scheduled tasks done.'
        );
      }
    };

    // Apply optimistic completion immediately so the UI feels instant
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            blocks: prev.blocks.map((b) =>
              b.id === blockId ? { ...b, status: 'COMPLETED' } : b
            ),
            tasks: prev.tasks.map((t) =>
              t.id === taskId
                ? { ...t, status: 'COMPLETED', remainingMinutes: 0 }
                : t
            ),
          }
        : prev
    );

    if (previewMode || !firebaseUser) {
      if (!options?.skipSessionLog && completedTask) {
        const proj = workspace.projects.find((p) => p.id === completedTask.projectId);
        void handleRecordFocusSession({
          taskId,
          title: completedTask.title,
          projectName: proj?.name ?? 'General',
          plannedMinutes: plannedMins,
          actualMinutes: plannedMins,
          addedExtraMinutes: 0,
          outcome: 'COMPLETED',
          energyAfter: 'STEADY',
        });
      }
      finishFocusSessionCleanly();
      return;
    }

    if (!isOnline) {
      enqueueOfflineMutation({
        path: '/api/checkin',
        method: 'POST',
        body: { blockId, taskId, action: 'COMPLETED' },
      });
      finishFocusSessionCleanly();
      toast.info('Completed on device. Will sync when back online.');
      return;
    }

    try {
      const token = await getFreshToken();
      try {
        await apiRequest('/api/checkin', {
          method: 'POST',
          token,
          body: { blockId, taskId, action: 'COMPLETED' },
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          // Block may have been replaced or already reconciled; try completing the task directly
          try {
            await apiRequest(`/api/tasks/${taskId}`, {
              method: 'PATCH',
              token,
              body: { status: 'COMPLETED', remainingMinutes: 0 },
            });
          } catch (taskErr) {
            if (taskErr instanceof ApiError && taskErr.status === 404) {
              // Stale client state: sync cleanly with server instead of crashing
              if (wasRunningCompleted) {
                setFocusSession(null);
                setFocusExpanded(false);
              }
              await refreshFromServer();
              toast.info('Synced your latest schedule.');
              return;
            }
            throw taskErr;
          }
        } else {
          throw err;
        }
      }

      if (!options?.skipSessionLog && completedTask) {
        const proj = workspace.projects.find((p) => p.id === completedTask.projectId);
        await handleRecordFocusSession({
          taskId,
          title: completedTask.title,
          projectName: proj?.name ?? 'General',
          plannedMinutes: plannedMins,
          actualMinutes: plannedMins,
          addedExtraMinutes: 0,
          outcome: 'COMPLETED',
          energyAfter: 'STEADY',
        });
      }
      finishFocusSessionCleanly();
      await refreshFromServer();
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        enqueueOfflineMutation({
          path: '/api/checkin',
          method: 'POST',
          body: { blockId, taskId, action: 'COMPLETED' },
        });
        finishFocusSessionCleanly();
        toast.info('Completed on device. Will sync when reconnected.');
      } else {
        await refreshFromServer();
        toast.info('Synced your latest schedule.');
      }
    }
  };

  const handleToggleSubtask = async (taskId: string, subtaskId: string, nextCompleted: boolean) => {
    if (!workspace) return;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    subtasks: t.subtasks.map((s) =>
                      s.id === subtaskId ? { ...s, isCompleted: nextCompleted } : s
                    ),
                  }
                : t
            ),
          }
        : prev
    );
    if (!previewMode && firebaseUser) {
      if (!isOnline) {
        enqueueOfflineMutation({
          path: `/api/subtasks/${subtaskId}`,
          method: 'PATCH',
          body: { isCompleted: nextCompleted },
        });
        return;
      }
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/subtasks/${subtaskId}`, {
          method: 'PATCH',
          token,
          body: { isCompleted: nextCompleted },
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          await refreshFromServer();
        } else {
          enqueueOfflineMutation({
            path: `/api/subtasks/${subtaskId}`,
            method: 'PATCH',
            body: { isCompleted: nextCompleted },
          });
        }
      }
    }
  };

  const handleAddSubtask = async (taskId: string, title: string) => {
    if (!workspace) return;
    const clean = title.trim();
    if (!clean) return;
    const tempId = makeUuid();
    // Apply optimistic subtask immediately
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    subtasks: [
                      ...t.subtasks,
                      {
                        id: tempId,
                        taskId,
                        title: clean,
                        isCompleted: false,
                        sortOrder: t.subtasks.length,
                      },
                    ],
                  }
                : t
            ),
          }
        : prev
    );

    if (previewMode || !firebaseUser) {
      return;
    }

    if (!isOnline) {
      enqueueOfflineMutation({
        path: `/api/tasks/${taskId}/subtasks`,
        method: 'POST',
        body: { title: clean },
      });
      toast.info('Checklist item saved on device. Will sync when back online.');
      return;
    }

    try {
      const token = await getFreshToken();
      await apiRequest(`/api/tasks/${taskId}/subtasks`, {
        method: 'POST',
        token,
        body: { title: clean },
      });
      await refreshFromServer();
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        await refreshFromServer();
        toast.info('Your task list was refreshed. Please add the step again.');
      } else if (err instanceof ApiError && err.status === 0) {
        enqueueOfflineMutation({
          path: `/api/tasks/${taskId}/subtasks`,
          method: 'POST',
          body: { title: clean },
        });
        toast.info('Checklist item saved on device. Will sync when reconnected.');
      } else {
        await refreshFromServer();
        toast.error('Could not save checklist item right now.');
      }
    }
  };

  const handleCheckInPartway = async (blockId: string, remainingMinutes: number) => {
    if (!workspace) return;
    const blk = workspace.blocks.find((b) => b.id === blockId);
    if (!blk) return;

    const updatedState: WorkspaceState = {
      ...workspace,
      tasks: workspace.tasks.map((t) =>
        t.id === blk.taskId ? { ...t, remainingMinutes } : t
      ),
      blocks: workspace.blocks.map((b) => (b.id === blockId ? { ...b, status: 'MISSED' } : b)),
    };
    setWorkspace(updatedState);

    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/checkin', {
          method: 'POST',
          token,
          body: { blockId, taskId: blk.taskId, action: 'PARTWAY', remainingMinutes },
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          await refreshFromServer();
          return;
        }
        enqueueOfflineMutation({
          path: '/api/checkin',
          method: 'POST',
          body: { blockId, taskId: blk.taskId, action: 'PARTWAY', remainingMinutes },
        });
      }
    }

    openRecoveryFlow({
      triggerType: 'OVERRUN',
      triggerReason: `Updated remaining work to ${remainingMinutes}m after block ended.`,
      focusTaskId: blk.taskId,
      overrideState: updatedState,
    });
  };

  const handleCheckInRecover = async (blockId: string) => {
    if (!workspace) return;
    const blk = workspace.blocks.find((b) => b.id === blockId);
    if (!blk) return;
    const task = workspace.tasks.find((t) => t.id === blk.taskId);

    const updatedState: WorkspaceState = {
      ...workspace,
      blocks: workspace.blocks.map((b) => (b.id === blockId ? { ...b, status: 'MISSED' } : b)),
    };
    setWorkspace(updatedState);

    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/checkin', {
          method: 'POST',
          token,
          body: { blockId, taskId: blk.taskId, action: 'DIDNT_HAPPEN' },
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          await refreshFromServer();
          return;
        }
        enqueueOfflineMutation({
          path: '/api/checkin',
          method: 'POST',
          body: { blockId, taskId: blk.taskId, action: 'DIDNT_HAPPEN' },
        });
      }
    }

    openRecoveryFlow({
      triggerType: 'MISSED_CHECKIN',
      triggerReason: `${task?.title ?? 'Block'} did not happen in its earlier slot. Calm recovery options are ready.`,
      focusTaskId: blk.taskId,
      overrideState: updatedState,
    });
  };

  // --- APPLY RECOVERY & UNDO ---
  const handleUndoDecision = async (decisionId: string) => {
    if (!workspace || !isOnline) return;
    if (previewMode || !firebaseUser) {
      const rec = workspace.decisionRecords.find((d) => d.id === decisionId);
      if (!rec || rec.undoneAt || !rec.previousSnapshot) return;
      setWorkspace({
        ...workspace,
        blocks: rec.previousSnapshot.blocks,
        user: { ...workspace.user, scheduleVersion: workspace.user.scheduleVersion + 1 },
        decisionRecords: workspace.decisionRecords.map((d) =>
          d.id === decisionId ? { ...d, undoneAt: new Date().toISOString() } : d
        ),
      });
      toast.success('Previous schedule restored');
      return;
    }

    const token = await getFreshToken();
    await apiRequest(`/api/decisions/${decisionId}/undo`, {
      method: 'POST',
      token,
    });
    await refreshFromServer();
    toast.success('Previous schedule restored');
  };

  const handleApplyRecovery = async (option: RecoveryOption) => {
    if (!workspace || !recoveryContext || !isOnline) return;
    setApplyingRecovery(true);
    try {
      if (previewMode || !firebaseUser) {
        const decisionId = makeUuid();
        const newDecision: DecisionRecord = {
          id: decisionId,
          triggerType: recoveryContext.triggerType,
          affectedBlockIds: option.proposedBlocks.map((b) => b.id),
          protectedEventIds: option.protectedEventIds,
          chosenStrategy: option.strategy,
          disruptionVector: option.disruptionVector,
          reasonCodes: option.reasonCodes,
          explanationSnapshot: option.explanation,
          previousSnapshot: { blocks: workspace.blocks },
          undoneAt: null,
          createdAt: new Date(nowMs).toISOString(),
        };

        setWorkspace({
          ...workspace,
          user: { ...workspace.user, scheduleVersion: workspace.user.scheduleVersion + 1 },
          blocks: option.proposedBlocks,
          tasks:
            recoveryContext.focusTaskId && recoveryContext.updatedRemaining
              ? workspace.tasks.map((t) =>
                  t.id === recoveryContext.focusTaskId
                    ? { ...t, remainingMinutes: recoveryContext.updatedRemaining! }
                    : t
                )
              : workspace.tasks,
          decisionRecords: [newDecision, ...workspace.decisionRecords],
        });

        setRecoveryOpen(false);
        setFocusExpanded(false);
        toast.success('Recovery plan applied', {
          action: {
            label: 'Undo',
            onClick: () => handleUndoDecision(decisionId),
          },
        });
        return;
      }

      const token = await getFreshToken();
      const res = await apiRequest<{ decisionId: string }>('/api/recovery/apply', {
        method: 'POST',
        token,
        body: {
          scheduleVersion: workspace.user.scheduleVersion,
          triggerType: recoveryContext.triggerType,
          chosenStrategy: option.strategy,
          protectedEventIds: option.protectedEventIds,
          reasonCodes: option.reasonCodes,
          disruptionVector: option.disruptionVector,
          explanationSnapshot: option.explanation,
          proposedBlocks: option.proposedBlocks.map((b) => ({
            taskId: b.taskId,
            startAt: b.startAt,
            endAt: b.endAt,
            originIanaTz: b.originIanaTz,
            localWallStart: b.localWallStart,
            status: b.status,
            isLocked: b.isLocked,
          })),
          updatedTaskRemaining:
            recoveryContext.focusTaskId && recoveryContext.updatedRemaining
              ? {
                  taskId: recoveryContext.focusTaskId,
                  remainingMinutes: recoveryContext.updatedRemaining,
                }
              : undefined,
        },
      });

      setRecoveryOpen(false);
      setFocusExpanded(false);
      await refreshFromServer();
      toast.success('Recovery plan applied', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoDecision(res.decisionId),
        },
      });
    } catch (err) {
      toast.error((err as Error).message || 'Could not apply recovery plan');
      if (!previewMode && firebaseUser) await refreshFromServer();
    } finally {
      setApplyingRecovery(false);
    }
  };

  // --- PROJECTS, SETTINGS, PUSH, EXPORT, DELETE ---
  const handleCreateProject = async (name: string, colorToken: Project['colorToken']) => {
    if (!workspace) return;
    if (previewMode || !firebaseUser) {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              projects: [
                ...prev.projects,
                { id: makeUuid(), name, colorToken, isInbox: false, sortOrder: prev.projects.length },
              ],
            }
          : prev
      );
      toast.success(`List "${name}" created`);
      return;
    }
    try {
      const token = await getFreshToken();
      await apiRequest('/api/projects', {
        method: 'POST',
        token,
        body: { name, colorToken },
      });
      await refreshFromServer();
      toast.success(`List "${name}" created`);
    } catch {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              projects: [
                ...prev.projects,
                { id: makeUuid(), name, colorToken, isInbox: false, sortOrder: prev.projects.length },
              ],
            }
          : prev
      );
      enqueueOfflineMutation({ path: '/api/projects', method: 'POST', body: { name, colorToken } });
      toast.info(`List "${name}" saved on device. Will sync when reconnected.`);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    if (!workspace) return;
    const target = workspace.projects.find((p) => p.id === projectId);
    if (!target || target.isInbox) {
      toast.info('Your main Inbox cannot be deleted.');
      return;
    }
    const fallbackProjectId =
      workspace.projects.find((p) => p.isInbox)?.id ??
      workspace.projects.find((p) => p.id !== projectId)?.id ??
      '';
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            projects: prev.projects.filter((p) => p.id !== projectId),
            tasks: prev.tasks.map((t) =>
              t.projectId === projectId ? { ...t, projectId: fallbackProjectId } : t
            ),
          }
        : prev
    );
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/projects/${projectId}`, { method: 'DELETE', token });
      } catch {
        enqueueOfflineMutation({ path: `/api/projects/${projectId}`, method: 'DELETE' });
      }
    }
    toast.success(`Removed "${target.name}" list`);
  };

  // --- STRUCTURED PRO POWER TOOLS HANDLERS ---
  const handleOpenProTool = (tool: ProToolId) => {
    if (!entitlements.isPro) {
      setPaywallReason('Upgrade to Prioritize Pro to unlock this tool.');
      setPaywallOpen(true);
      return;
    }
    if (tool === 'jarvis') setJarvisOpen(true);
    else if (tool === 'habits') setHabitsSheetOpen(true);
    else if (tool === 'routines') setRoutineBuilderOpen(true);
    else if (tool === 'insights') setInsightsSheetOpen(true);
  };

  const handleCreateHabit = async (payload: {
    title: string;
    category: HabitCategory;
    daysOfWeek: number[];
    targetPerDay: number;
  }) => {
    if (!workspace) return;
    const localHabit: Habit = {
      id: makeUuid(),
      title: payload.title,
      category: payload.category,
      icon: 'flame',
      targetPerDay: payload.targetPerDay,
      daysOfWeek: payload.daysOfWeek,
      reminderMinutes: null,
      isActive: true,
      sortOrder: (workspace.habits ?? []).length,
    };
    setWorkspace((prev) =>
      prev ? { ...prev, habits: [...(prev.habits ?? []), localHabit] } : prev
    );
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/habits', { method: 'POST', token, body: payload });
        await refreshFromServer();
      } catch {
        enqueueOfflineMutation({ path: '/api/habits', method: 'POST', body: payload });
      }
    }
    toast.success(`Habit "${payload.title}" added`);
  };

  const handleToggleHabitToday = async (
    habitId: string,
    nextDone: boolean,
    targetDateKey: string = todayKey
  ) => {
    if (!workspace) return;
    setWorkspace((prev) => {
      if (!prev) return prev;
      const filtered = (prev.habitLogs ?? []).filter(
        (l) => !(l.habitId === habitId && l.localDate === targetDateKey)
      );
      if (!nextDone) return { ...prev, habitLogs: filtered };
      const log: HabitLog = {
        id: makeUuid(),
        habitId,
        routineId: null,
        localDate: targetDateKey,
        completedCount: 1,
        completedAt: new Date().toISOString(),
      };
      return { ...prev, habitLogs: [...filtered, log] };
    });
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/habits/log', {
          method: 'POST',
          token,
          body: { habitId, localDate: targetDateKey, completed: nextDone },
        });
      } catch {
        enqueueOfflineMutation({
          path: '/api/habits/log',
          method: 'POST',
          body: { habitId, localDate: targetDateKey, completed: nextDone },
        });
      }
    }
  };

  const handleDeleteHabit = async (habitId: string) => {
    if (!workspace) return;
    setWorkspace((prev) =>
      prev
        ? { ...prev, habits: (prev.habits ?? []).filter((h) => h.id !== habitId) }
        : prev
    );
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/habits/${habitId}`, { method: 'DELETE', token });
      } catch {
        enqueueOfflineMutation({ path: `/api/habits/${habitId}`, method: 'DELETE' });
      }
    }
    toast.success('Habit removed');
  };

  const handleCreateRoutine = async (slot: Omit<RoutineSlot, 'id'>) => {
    if (!workspace) return;
    const created: RoutineSlot = { id: makeUuid(), ...slot };
    setWorkspace((prev) =>
      prev ? { ...prev, routines: [...(prev.routines ?? []), created] } : prev
    );
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/routines', { method: 'POST', token, body: slot });
        await refreshFromServer();
      } catch {
        enqueueOfflineMutation({ path: '/api/routines', method: 'POST', body: slot });
      }
    }
    toast.success(`Added routine "${slot.title}"`);
  };

  const handleUpdateRoutine = async (id: string, updates: Partial<Omit<RoutineSlot, 'id'>>) => {
    if (!workspace) return;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            routines: (prev.routines ?? []).map((r) => (r.id === id ? { ...r, ...updates } : r)),
          }
        : prev
    );
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/routines/${id}`, { method: 'PATCH', token, body: updates });
      } catch {
        enqueueOfflineMutation({ path: `/api/routines/${id}`, method: 'PATCH', body: updates });
      }
    }
  };

  const handleDeleteRoutine = async (id: string) => {
    if (!workspace) return;
    setWorkspace((prev) =>
      prev
        ? { ...prev, routines: (prev.routines ?? []).filter((r) => r.id !== id) }
        : prev
    );
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/routines/${id}`, { method: 'DELETE', token });
      } catch {
        enqueueOfflineMutation({ path: `/api/routines/${id}`, method: 'DELETE' });
      }
    }
    toast.success('Routine removed');
  };

  const handleApplyRoutinePreset = async (presetId: LifeTimetablePreset['id']) => {
    if (!workspace) return;
    const preset = LIFE_TIMETABLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const newSlots: RoutineSlot[] = preset.slots.map((s, idx) => ({
      id: makeUuid(),
      ...s,
      sortOrder: idx,
    }));
    setWorkspace((prev) => (prev ? { ...prev, routines: newSlots } : prev));
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/routines/replace-preset', {
          method: 'POST',
          token,
          body: { slots: preset.slots },
        });
        await refreshFromServer();
      } catch {
        // Keep optimistic local timetable
      }
    }
    toast.success(`Loaded "${preset.name}" timetable`);
  };

  const handleSendJarvisCommand = async (
    message: string,
    history: Array<{ role: 'user' | 'assistant'; text: string }>
  ): Promise<{
    reply: string;
    actions: JarvisProposedAction[];
    sources?: SearchGroundingSource[];
  }> => {
    if (!firebaseUser || previewMode) {
      throw new Error('LOCAL_FALLBACK');
    }
    const token = await getFreshToken();
    return apiRequest<{
      reply: string;
      actions: JarvisProposedAction[];
      sources?: SearchGroundingSource[];
    }>('/api/jarvis/command', {
      method: 'POST',
      token,
      body: { message, history, todayKey },
    });
  };

  const handleSendSearchPlan = async (
    query: string
  ): Promise<{
    reply: string;
    sources: SearchGroundingSource[];
    suggestedSteps: string[];
  }> => {
    if (!firebaseUser || previewMode) {
      throw new Error('Sign in with Google to use live Google Search planning.');
    }
    const token = await getFreshToken();
    return apiRequest<{
      reply: string;
      sources: SearchGroundingSource[];
      suggestedSteps: string[];
    }>('/api/ai/search', {
      method: 'POST',
      token,
      body: { query, todayKey },
    });
  };

  const handleApplyJarvisAction = async (action: JarvisProposedAction) => {
    if (!workspace) return;
    if (action.type === 'CREATE_TASK') {
      const inbox = workspace.projects.find((p) => p.isInbox) ?? workspace.projects[0];
      await handleCreateTask({
        title: action.payload.title,
        notes: 'Added via Jarvis Pro Assistant',
        projectId: inbox?.id ?? 'inbox',
        priority: action.payload.priority,
        estimateMinutes: action.payload.estimateMinutes,
        splittable: false,
        deadlineKind: 'LOCAL_DATE_EOD',
        scheduleNow: action.payload.scheduleNow,
        scheduledDateKey: action.payload.dateKey,
        preferredStartTime: action.payload.preferredStartTime,
      });
    } else if (action.type === 'ADD_ROUTINE') {
      await handleCreateRoutine({
        title: action.payload.title,
        kind: action.payload.kind,
        category: action.payload.category,
        startMinutes: action.payload.startMinutes,
        durationMinutes: action.payload.durationMinutes,
        daysOfWeek: action.payload.daysOfWeek,
        alarmEnabled: action.payload.alarmEnabled,
        warnBeforeMinutes: workspace.user.warnBeforeMinutes ?? 5,
        isActive: true,
        sortOrder: (workspace.routines ?? []).length,
      });
    } else if (action.type === 'ADD_HABIT') {
      await handleCreateHabit(action.payload);
    } else if (action.type === 'SAVE_RULE') {
      const fact: SyncedMemoryFact = {
        id: makeUuid(),
        category: action.payload.category,
        text: action.payload.text,
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) =>
        prev ? { ...prev, memoryFacts: [fact, ...(prev.memoryFacts ?? [])] } : prev
      );
      toast.success('Rule saved');
    } else if (action.type === 'TRIGGER_RECOVERY') {
      setJarvisOpen(false);
      openRecoveryFlow({
        triggerType: 'MANUAL_REPLAN',
        triggerReason: action.payload.reason,
        extraMinutesNeeded: action.payload.extraMinutes,
      });
    }
  };

  const handleStartCheckout = async (plan: 'monthly' | 'annual') => {
    if (!firebaseUser) {
      await handleGoogleSignIn();
      return;
    }
    if (!stripeConfigured) {
      toast.info(
        'Live Stripe Checkout is not configured in this environment yet. Use Pro Preview mode to explore Pro features.'
      );
      return;
    }
    setCheckoutUrl(null);
    try {
      const token = await getFreshToken();
      const res = await apiRequest<{ url: string }>('/api/billing/checkout', {
        method: 'POST',
        token,
        body: { plan },
      });
      if (res.url) {
        const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
        if (isInIframe) {
          setCheckoutUrl(res.url);
          toast.success('Stripe Checkout is ready. Tap Continue to open it in a new tab.');
        } else {
          window.location.assign(res.url);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start checkout right now.');
    }
  };

  const handleOpenBillingPortal = async () => {
    if (!firebaseUser) return;
    if (!stripeConfigured) {
      toast.info('Stripe Billing Portal is not configured in this environment yet.');
      return;
    }
    try {
      const token = await getFreshToken();
      const res = await apiRequest<{ url: string }>('/api/billing/portal', {
        method: 'POST',
        token,
      });
      if (res.url) {
        const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
        if (isInIframe) {
          setCheckoutUrl(res.url);
          toast.info('Tap the Stripe link below to manage your subscription.');
        } else {
          window.location.assign(res.url);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open billing portal right now.');
    }
  };

  const handleSubmitFeedback = async (payload: {
    category: 'BUG' | 'IDEA' | 'BILLING' | 'OTHER';
    message: string;
    screen: string;
  }) => {
    if (!previewMode && firebaseUser && isOnline) {
      const token = await getFreshToken();
      await apiRequest('/api/feedback', {
        method: 'POST',
        token,
        body: payload,
      });
    }
    toast.success('Thanks! Your feedback was received.');
  };

  const handleCompleteTask = async (taskId: string) => {
    if (!workspace) return;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.map((t) =>
              t.id === taskId ? { ...t, status: 'COMPLETED', remainingMinutes: 0 } : t
            ),
            blocks: prev.blocks.map((b) =>
              b.taskId === taskId ? { ...b, status: 'COMPLETED' } : b
            ),
          }
        : prev
    );
    if (previewMode || !firebaseUser) {
      toast.success('Task completed');
      return;
    }
    if (!isOnline) {
      enqueueOfflineMutation({
        path: `/api/tasks/${taskId}`,
        method: 'PATCH',
        body: { status: 'COMPLETED', remainingMinutes: 0 },
      });
      toast.info('Completed offline. Will sync when back online.');
      return;
    }
    try {
      const token = await getFreshToken();
      await apiRequest(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        token,
        body: { status: 'COMPLETED', remainingMinutes: 0 },
      });
      await refreshFromServer();
      toast.success('Task completed');
    } catch {
      enqueueOfflineMutation({
        path: `/api/tasks/${taskId}`,
        method: 'PATCH',
        body: { status: 'COMPLETED', remainingMinutes: 0 },
      });
      toast.info('Saved offline. Will sync automatically.');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!workspace) return;
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            tasks: prev.tasks.filter((t) => t.id !== taskId),
            blocks: prev.blocks.filter((b) => b.taskId !== taskId),
          }
        : prev
    );
    if (previewMode || !firebaseUser) {
      toast.success('Task removed');
      return;
    }
    try {
      const token = await getFreshToken();
      await apiRequest(`/api/tasks/${taskId}`, { method: 'DELETE', token });
      await refreshFromServer();
      toast.success('Task removed');
    } catch {
      enqueueOfflineMutation({ path: `/api/tasks/${taskId}`, method: 'DELETE' });
      toast.info('Task removed on device. Will sync when reconnected.');
    }
  };

  const handleUpdateSettings = async (updates: {
    displayName?: string;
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
  }) => {
    if (!workspace) return;
    // Apply immediately so switches, alarm sounds, and profile updates feel instant
    setWorkspace((prev) =>
      prev ? { ...prev, user: { ...prev.user, ...updates } } : prev
    );
    if (previewMode || !firebaseUser) {
      toast.success('Preferences saved');
      return;
    }
    if (!isOnline) {
      enqueueOfflineMutation({ path: '/api/settings', method: 'PATCH', body: updates });
      toast.info('Preferences saved offline. Will sync when back online.');
      return;
    }
    try {
      const token = await getFreshToken();
      await apiRequest('/api/settings', {
        method: 'PATCH',
        token,
        body: updates,
      });
      await refreshFromServer();
      toast.success('Preferences saved');
    } catch {
      enqueueOfflineMutation({ path: '/api/settings', method: 'PATCH', body: updates });
      toast.info('Preferences saved on device. Will sync automatically.');
    }
  };

  const handleEnablePush = async () => {
    if (!('Notification' in window)) {
      setPushPermission('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setPushPermission(perm);
    if (perm !== 'granted') {
      toast.info('Notifications were not allowed in browser settings.');
      return;
    }
    try {
      if ('serviceWorker' in navigator && 'PushManager' in window && firebaseUser) {
        const reg = await navigator.serviceWorker.ready;
        const keyRes = await fetch('/api/push/vapid-public-key');
        const keyBody = keyRes.ok
          ? ((await keyRes.json()) as { publicKey?: string | null })
          : { publicKey: null };
        if (keyBody.publicKey) {
          const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(
              keyBody.publicKey
            ) as unknown as BufferSource,
          });
          const json = sub.toJSON();
          if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
            const token = await getFreshToken();
            await apiRequest('/api/push/subscribe', {
              method: 'POST',
              token,
              body: {
                endpoint: json.endpoint,
                keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
              },
            });
          }
          setPushSubscribed(true);
          toast.success('Web Push reminders enabled');
          return;
        }
      }
      setPushSubscribed(true);
      toast.success('Browser notifications permitted');
    } catch {
      setPushSubscribed(true);
      toast.success('Browser notifications permitted');
    }
  };

  const handleTestPush = async () => {
    if (firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/push/test', { method: 'POST', token });
        toast.success('Test reminder dispatched');
        return;
      } catch {
        // Fallback to local Notification API if push service isn't active in sandbox
      }
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('Prioritize 2.0 Reminder', {
        body: 'Your next focus block is ready when you are.',
        icon: '/pwa-192x192.png',
      });
      toast.success('Test reminder sent');
    }
  };

  const handleExportJson = async () => {
    if (!workspace) return;
    let payload: unknown = {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'prioritize-2.0-v1.0',
      ...workspace,
    };
    if (!previewMode && firebaseUser) {
      const token = await getFreshToken();
      payload = await apiRequest('/api/account/export', { token });
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prioritize-export-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Account data exported');
  };

  const handleDeleteAccount = async () => {
    if (!isOnline) return;
    if (previewMode || !firebaseUser) {
      try {
        window.localStorage.removeItem('prioritize_local_workspace_v1');
      } catch {
        // Ignore
      }
      setWorkspace(null);
      setPreviewMode(false);
      toast.success('Preview data cleared');
      return;
    }
    let token = await getFreshToken();
    try {
      await apiRequest('/api/account', { method: 'DELETE', token });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'RECENT_AUTH_REQUIRED') {
        toast.info('Please confirm your Google sign-in to complete account deletion.');
        await reauthenticateWithPopup(firebaseUser, googleAuthProvider);
        token = await firebaseUser.getIdToken(true);
        await apiRequest('/api/account', { method: 'DELETE', token });
      } else {
        throw err;
      }
    }
    await signOut(auth);
    setWorkspace(null);
    toast.success('Account and all schedule data deleted');
  };

  const handleSimulateOverload = () => {
    if (!workspace) return;
    const inbox = workspace.projects.find((p) => p.isInbox) ?? workspace.projects[0];
    if (!previewMode && firebaseUser) {
      void handleCreateTask({
        title: 'Comprehensive Annual Strategy & Architecture Deck',
        notes: 'Simulated heavy deadline item to verify truthful overload warning (UAT-03).',
        projectId: inbox.id,
        priority: 'HIGH',
        estimateMinutes: 240,
        splittable: false,
        deadlineKind: 'LOCAL_DATE_EOD',
        scheduleNow: false,
        scheduledDateKey: todayKey,
      }).then(() => {
        setActiveTab('home');
        toast.warning('Injected +4h due-today work. Day Overloaded state is now active.');
      });
      return;
    }
    const extraTask = {
      id: makeUuid(),
      projectId: inbox.id,
      title: 'Comprehensive Annual Strategy & Architecture Deck',
      notes: 'Simulated heavy deadline item to verify truthful overload warning (UAT-03).',
      status: 'READY' as const,
      priority: 'HIGH' as const,
      estimateMinutes: 240,
      remainingMinutes: 240,
      splittable: false,
      minChunkMinutes: 60,
      deadlineKind: 'LOCAL_DATE_EOD' as const,
      dueAt: null,
      dueLocalDate: todayKey,
      version: 1,
      subtasks: [],
    };
    setWorkspace({
      ...workspace,
      tasks: [extraTask, ...workspace.tasks],
    });
    setActiveTab('home');
    toast.warning('Injected +4h due-today work. Day Overloaded state is now active.');
  };

  const openCaptureSheet = useCallback(
    (opts?: { projectId?: string; dateKey?: string; startTime?: string }) => {
      setCaptureProjectId(opts?.projectId);
      setCaptureDateKey(opts?.dateKey);
      setCaptureStartTime(opts?.startTime);
      setCaptureOpen(true);
    },
    []
  );

  const openLiveVoiceModal = useCallback(() => {
    if (entitlements.isPro) {
      setLiveVoiceOpen(true);
    } else {
      setCheckoutUrl(null);
      setPaywallReason('Upgrade to Prioritize Pro to unlock real-time Live Voice planning.');
      setPaywallOpen(true);
    }
  }, [entitlements.isPro]);

  const openSearchPlanModal = useCallback(() => {
    if (entitlements.isPro) {
      setJarvisInitialMode('search');
      setJarvisOpen(true);
    } else {
      setCheckoutUrl(null);
      setPaywallReason(
        'Upgrade to Prioritize Pro to research live topics and build plans with Google Search.'
      );
      setPaywallOpen(true);
    }
  }, [entitlements.isPro]);

  // --- RENDER GATES ---
  if (!authReady && !previewMode) {
    return (
      <MobilePhoneFrame>
        <AppLoadingState mode="auth" />
      </MobilePhoneFrame>
    );
  }

  // Zero-Login-Wall Guided Onboarding wrapped cleanly inside MobilePhoneFrame
  const shouldShowOnboarding =
    replayOnboarding ||
    (!firebaseUser && !previewMode) ||
    (Boolean(workspace) && !workspace!.user.hasCompletedOnboarding);

  if (shouldShowOnboarding) {
    return (
      <MobilePhoneFrame>
        <Toaster position="top-center" richColors duration={2400} />
        <OnboardingScreen
          initialTimezone={workspace?.user.ianaTimezone || getBrowserTimezone()}
          initialDisplayName={
            workspace?.user.displayName || firebaseUser?.displayName || ''
          }
          isSignedIn={Boolean(firebaseUser)}
          signingIn={authLoading}
          authError={authError}
          onSaveWithGoogle={handleSaveBlueprintWithGoogle}
          onStartLocally={handleStartBlueprintLocally}
          onSignInExisting={handleGoogleSignIn}
          onLoadSampleDay={handleLoadSampleDay}
          onCancelReplay={replayOnboarding ? () => setReplayOnboarding(false) : undefined}
        />
      </MobilePhoneFrame>
    );
  }

  if (!workspace) {
    if (workspaceLoadError && !workspaceLoading) {
      return (
        <MobilePhoneFrame>
          <Toaster position="top-center" richColors duration={2400} />
          <AppLoadingState
            mode="error"
            errorMessage={workspaceLoadError}
            onRetry={() => {
              void refreshFromServer();
            }}
            onContinueLocally={() => {
              void handleLoadSampleDay();
            }}
            onSignOut={() => {
              void handleSignOut();
            }}
          />
        </MobilePhoneFrame>
      );
    }
    return (
      <MobilePhoneFrame>
        <AppLoadingState mode="workspace" />
      </MobilePhoneFrame>
    );
  }

  // Resolve active background focus session against current workspace
  const activeFocusBlock = focusSession
    ? workspace.blocks.find((b) => b.id === focusSession.blockId && b.status !== 'COMPLETED') ?? null
    : null;
  const activeFocusTask = activeFocusBlock
    ? workspace.tasks.find((t) => t.id === activeFocusBlock.taskId) ?? null
    : null;
  const effectiveFocusSession = activeFocusBlock && activeFocusTask ? focusSession : null;
  const focusSecondsLeft = effectiveFocusSession
    ? computeFocusRemainingSeconds(effectiveFocusSession, focusNowMs)
    : 0;
  const isShowingFullFocus = Boolean(effectiveFocusSession && focusExpanded);

  const detailTask = detailTaskTarget
    ? workspace.tasks.find((t) => t.id === detailTaskTarget.taskId) ?? null
    : null;
  const detailBlock = detailTaskTarget
    ? (detailTaskTarget.blockId
        ? workspace.blocks.find((b) => b.id === detailTaskTarget.blockId) ?? null
        : workspace.blocks.find((b) => b.taskId === detailTaskTarget.taskId && b.status !== 'CANCELLED') ?? null)
    : null;
  const detailProject = detailTask
    ? workspace.projects.find((p) => p.id === detailTask.projectId) ?? null
    : null;
  const detailMeta = detailTask
    ? getTaskMeta(taskMetaMap, detailTask.id, detailTask.title)
    : null;

  const isCurvedPurpleHeader = activeTab === 'home' && !isShowingFullFocus;

  const persistExecutionFeedbackToServer = async (entry: TaskFeedbackEntry) => {
    if (previewMode || !firebaseUser || !isOnline) return;
    try {
      const token = await getFreshToken();
      await apiRequest('/api/execution-feedback', {
        method: 'POST',
        token,
        body: {
          taskTitle: entry.taskTitle,
          plannedMinutes: entry.plannedMinutes,
          actualMinutes: entry.actualMinutes,
          completedFully: entry.completedStatus === 'COMPLETED',
          startedOnTime: entry.startTiming,
          difficulty: entry.difficulty,
          note: entry.note,
        },
      });
    } catch {
      // Non-blocking: local copy is already saved
    }
  };

  const handleSaveTaskFeedback = (
    feedback: Omit<TaskFeedbackEntry, 'id' | 'recordedAt'>
  ) => {
    const entry: TaskFeedbackEntry = {
      id: makeUuid(),
      ...feedback,
      recordedAt: new Date().toISOString(),
    };
    const updated = saveExecutionFeedbackEntry(entry);
    setFeedbackEntries(updated);
    void persistExecutionFeedbackToServer(entry);
    void handleRecordFocusSession({
      taskId: feedback.taskId,
      title: feedback.taskTitle,
      projectName: 'Execution Check-In',
      plannedMinutes: feedback.plannedMinutes,
      actualMinutes: feedback.actualMinutes,
      addedExtraMinutes: Math.max(0, feedback.actualMinutes - feedback.plannedMinutes),
      outcome: feedback.completedStatus,
      energyAfter: feedback.difficulty === 'LOW_ENERGY' ? 'DRAINED' : 'STEADY',
      reflectionNote: feedback.note,
    });
    toast.success('Feedback saved. Prioritize learned from this task.');
  };

  const handleSubmitAlarmReflection = async (payload: TimeUpReflectionPayload) => {
    if (!activeAlarm) return;
    const currentAlarm = activeAlarm;
    setActiveAlarm(null);
    setFocusSession(null);
    setFocusExpanded(false);

    const learningEntry: TaskFeedbackEntry = {
      id: makeUuid(),
      taskId: currentAlarm.taskId,
      taskTitle: currentAlarm.taskTitle,
      plannedMinutes: currentAlarm.plannedMinutes,
      actualMinutes: payload.actualMinutes,
      completedStatus: payload.outcome,
      startTiming: payload.startTiming,
      difficulty: payload.difficulty,
      note: payload.reflectionNote,
      recordedAt: new Date().toISOString(),
    };
    setFeedbackEntries(saveExecutionFeedbackEntry(learningEntry));
    void persistExecutionFeedbackToServer(learningEntry);

    await handleRecordFocusSession({
      taskId: currentAlarm.taskId,
      title: currentAlarm.taskTitle,
      projectName: currentAlarm.projectName,
      plannedMinutes: currentAlarm.plannedMinutes,
      actualMinutes: payload.actualMinutes,
      addedExtraMinutes: payload.addedExtraMinutes,
      outcome: payload.outcome,
      energyAfter: payload.energyAfter,
      reflectionNote: payload.reflectionNote,
    });

    if (payload.outcome === 'COMPLETED') {
      await handleCompleteBlock(currentAlarm.blockId, currentAlarm.taskId, {
        skipSessionLog: true,
      });
      toast.success(`Completed "${currentAlarm.taskTitle}"`);
    } else if (payload.outcome === 'PARTIAL') {
      await handleCheckInPartway(
        currentAlarm.blockId,
        Math.max(15, Math.round(currentAlarm.plannedMinutes / 2))
      );
      toast.info('Pick a new time for what is left.');
    } else {
      await handleCheckInRecover(currentAlarm.blockId);
      toast.info('Here are easy ways to reschedule.');
    }
  };

  return (
    <MobilePhoneFrame>
      <Toaster position="top-center" richColors duration={2400} />
      <AppShell
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setFocusExpanded(false);
        }}
        onOpenCapture={() => openCaptureSheet()}
        user={workspace.user}
        isOnline={isOnline}
        lastSyncedAt={lastSyncedAt}
        isPro={entitlements.isPro}
        onOpenPaywall={() => {
          setPaywallReason(null);
          setPaywallOpen(true);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        hideBottomDock={isShowingFullFocus}
        hideTopHeader={isCurvedPurpleHeader}
        focusMiniBar={
          effectiveFocusSession && !focusExpanded ? (
            <FocusMiniBar
              key={`bar-${effectiveFocusSession.blockId}`}
              variant="bar"
              session={effectiveFocusSession}
              secondsLeft={focusSecondsLeft}
              isOnline={isOnline}
              onExpand={() => setFocusExpanded(true)}
              onTogglePause={handleToggleFocusPause}
              onComplete={() =>
                handleCompleteBlock(
                  effectiveFocusSession.blockId,
                  effectiveFocusSession.taskId
                )
              }
            />
          ) : null
        }
        sidebarFocusMiniBar={
          effectiveFocusSession && !focusExpanded ? (
            <FocusMiniBar
              key={`sidebar-${effectiveFocusSession.blockId}`}
              variant="sidebar"
              session={effectiveFocusSession}
              secondsLeft={focusSecondsLeft}
              isOnline={isOnline}
              onExpand={() => setFocusExpanded(true)}
              onTogglePause={handleToggleFocusPause}
              onComplete={() =>
                handleCompleteBlock(
                  effectiveFocusSession.blockId,
                  effectiveFocusSession.taskId
                )
              }
            />
          ) : null
        }
      >
        <motion.div
          key={isShowingFullFocus ? 'focus' : activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
        >
          <Suspense
            fallback={
              <div className="py-16 flex items-center justify-center">
                <div className="w-7 h-7 rounded-full border-[3px] border-[#ECE9FF] border-t-[#5B4BE7] animate-spin" />
              </div>
            }
          >
          {isShowingFullFocus && activeFocusBlock && activeFocusTask && effectiveFocusSession ? (
            <FocusView
              block={activeFocusBlock}
              task={activeFocusTask}
              session={effectiveFocusSession}
              secondsLeft={focusSecondsLeft}
              focusNowMs={focusNowMs}
              isOnline={isOnline}
              onBack={() => setFocusExpanded(false)}
              onTogglePause={handleToggleFocusPause}
              onSelectSubtask={handleSelectFocusSubtask}
              onComplete={handleCompleteBlock}
              onTriggerTimeUpAlarm={handleTriggerAlarmNow}
              onToggleSubtask={handleToggleSubtask}
              onAddSubtask={handleAddSubtask}
              onNeedMoreTime={(taskId, extra) =>
                openRecoveryFlow({
                  triggerType: 'OVERRUN',
                  triggerReason: `${activeFocusTask.title} needs +${extra}m around your schedule.`,
                  focusTaskId: taskId,
                  extraMinutesNeeded: extra,
                })
              }
            />
          ) : activeTab === 'home' ? (
            <ScheduleView
              nowMs={nowMs}
              todayKey={todayKey}
              user={workspace.user}
              capacity={capacity}
              projects={workspace.projects}
              tasks={workspace.tasks}
              events={workspace.events}
              blocks={workspace.blocks}
              routines={workspace.routines ?? []}
              completedRoutineKeys={completedRoutineKeys}
              completedEventIds={completedEventIds}
              autopilotEnabled={workspace.user.autopilotEnabled !== false}
              elapsedUnconfirmed={elapsedUnconfirmed}
              taskMetaMap={taskMetaMap}
              focusSession={effectiveFocusSession}
              focusSecondsLeft={focusSecondsLeft}
              isOnline={isOnline}
              isDesktopShell={true}
              isPro={entitlements.isPro}
              onStartFocus={handleStartFocus}
              onStartRoutineSlot={handleStartRoutineSlot}
              onCompleteRoutineSlot={(key) => {
                void handleCompleteRoutineSlot(key);
              }}
              onCompleteEvent={handleCompleteEvent}
              onDeleteEvent={(eventId) => {
                void handleDeleteEvent(eventId);
              }}
              onToggleAutopilot={() => {
                void handleUpdateSettings({
                  autopilotEnabled: !(workspace.user.autopilotEnabled !== false),
                });
              }}
              onToggleFocusPause={handleToggleFocusPause}
              onCompleteBlock={handleCompleteBlock}
              onOpenTaskDetail={(taskId, blockId) =>
                setDetailTaskTarget({ taskId, blockId })
              }
              onOpenCapture={(dateKey) => openCaptureSheet({ dateKey })}
              onOpenResolveOverload={() =>
                openRecoveryFlow({
                  triggerType: 'OVERLOAD_REPAIR',
                  triggerReason: `Planned tasks exceed your open day by ${capacity.overflowMinutes}m.`,
                })
              }
              onCheckInComplete={(blockId) => {
                const blk = workspace.blocks.find((b) => b.id === blockId);
                if (blk) void handleCompleteBlock(blockId, blk.taskId);
              }}
              onCheckInRecover={handleCheckInRecover}
              onOpenSettings={() => setActiveTab('dashboard')}
              onOpenLiveVoice={openLiveVoiceModal}
              onOpenSearchPlan={openSearchPlanModal}
              onPlanTaskToday={(taskId) => {
                void handleScheduleTaskForDate(taskId, todayKey);
              }}
              onOpenRoutines={() => setRoutineBuilderOpen(true)}
              onOpenHabits={() => {
                if (entitlements.isPro) {
                  setHabitsSheetOpen(true);
                } else {
                  setPaywallReason(
                    'Upgrade to Prioritize Pro to track daily habits, streaks, and 7-day consistency.'
                  );
                  setPaywallOpen(true);
                }
              }}
            />
          ) : activeTab === 'calendar' ? (
            <CalendarView
              todayKey={todayKey}
              projects={workspace.projects}
              tasks={workspace.tasks}
              blocks={workspace.blocks}
              routines={workspace.routines ?? []}
              completedRoutineKeys={completedRoutineKeys}
              isOnline={isOnline}
              onStartFocus={handleStartFocus}
              onStartRoutineSlot={handleStartRoutineSlot}
              onCompleteRoutineSlot={(key) => {
                void handleCompleteRoutineSlot(key);
              }}
              onCompleteTask={handleCompleteTask}
              onDeleteTask={handleDeleteTask}
              onScheduleTaskForDate={(taskId, dateKey) => {
                void handleScheduleTaskForDate(taskId, dateKey);
              }}
              onOpenTaskDetail={(taskId, blockId) =>
                setDetailTaskTarget({ taskId, blockId })
              }
              onOpenCaptureForDate={(dateKey) => openCaptureSheet({ dateKey })}
            />
          ) : activeTab === 'upcoming' ? (
            <UpcomingView
              todayKey={todayKey}
              projects={workspace.projects}
              tasks={workspace.tasks}
              blocks={workspace.blocks}
              routines={workspace.routines ?? []}
              isOnline={isOnline}
              onPlanTaskToday={handlePlanTaskToday}
              onCompleteTask={handleCompleteTask}
              onDeleteTask={handleDeleteTask}
              onCreateProject={handleCreateProject}
              onDeleteProject={handleDeleteProject}
              onCreateQuickTask={handleCreateTask}
              onOpenTaskDetail={(taskId, blockId) =>
                setDetailTaskTarget({ taskId, blockId })
              }
              onOpenCaptureForDate={(dateKey) => openCaptureSheet({ dateKey })}
              onOpenCaptureForProject={(projId) => openCaptureSheet({ projectId: projId })}
            />
          ) : (
            <ProfileView
              workspace={workspace}
              capacity={capacity}
              todayKey={todayKey}
              isAuthenticated={Boolean(firebaseUser)}
              isOnline={isOnline}
              pushPermission={pushPermission}
              pushSubscribed={pushSubscribed}
              simClockOffsetMinutes={simClockOffsetMinutes}
              simOffline={simOffline}
              onUpdateSettings={handleUpdateSettings}
              onTestStartPing={() => {
                const sampleSlot =
                  todayExecutionSlots.find((s) => !s.isCompleted) ?? todayExecutionSlots[0];
                const nextAfter =
                  todayExecutionSlots.find(
                    (s) => sampleSlot && s.startMs >= sampleSlot.endMs && s.key !== sampleSlot.key
                  ) ?? null;
                setActiveStartPing({
                  slotKey: `test-ping:${Date.now()}`,
                  title: sampleSlot?.title ?? 'Focus Task',
                  category: sampleSlot?.category ?? 'DEEP_WORK',
                  startMs: sampleSlot?.startMs ?? nowMs,
                  endMs: sampleSlot?.endMs ?? nowMs + 45 * MS_PER_MIN,
                  durationMinutes: sampleSlot
                    ? Math.max(5, Math.round((sampleSlot.endMs - sampleSlot.startMs) / MS_PER_MIN))
                    : 45,
                  blockId: sampleSlot?.blockId,
                  taskId: sampleSlot?.taskId,
                  routineId: sampleSlot?.routineId,
                  nextTitle: nextAfter?.title ?? null,
                  nextStartMs: nextAfter?.startMs ?? null,
                });
              }}
              onEnablePush={handleEnablePush}
              onTestPush={handleTestPush}
              onOpenPaywall={(reason) => {
                setCheckoutUrl(null);
                setPaywallReason(reason ?? null);
                setPaywallOpen(true);
              }}
              onOpenProTool={handleOpenProTool}
              onOpenLiveVoice={openLiveVoiceModal}
              onOpenSearchPlan={openSearchPlanModal}
              onOpenLegal={(tab) => setLegalSheet({ open: true, tab })}
              onOpenFeedback={() => setFeedbackOpen(true)}
              isPro={entitlements.isPro}
              canToggleProPreview={canToggleProPreview}
              proPreviewEnabled={proPreviewEnabled}
              onToggleProPreview={handleToggleProPreview}
              onExportJson={handleExportJson}
              onDeleteAccount={handleDeleteAccount}
              onSignOut={handleSignOut}
              onSignInGoogle={handleGoogleSignIn}
              authError={authError}
              authLoading={authLoading}
              onSetSimClockOffset={(mins) => {
                setSimClockOffsetMinutes(mins);
                if (mins > 0) {
                  setActiveTab('home');
                  toast.info(`Clock shifted +${mins}m. Check Home for past-due task prompt.`);
                } else {
                  toast.info('Returned to live clock');
                }
              }}
              onToggleSimOffline={() => setSimOffline((v) => !v)}
              onSimulateOverload={handleSimulateOverload}
              onLoadSampleDay={handleLoadSampleDay}
              onReplayOnboarding={() => setReplayOnboarding(true)}
              learningSummary={learningSummary}
              identityProfile={identityProfile}
              onUpdateIdentityProfile={handleUpdateIdentityProfile}
              deviceTilt={devicePhysics.tilt}
            />
          )}
          </Suspense>
        </motion.div>
      </AppShell>

      <QuickCaptureSheet
        open={captureOpen}
        onClose={() => {
          setCaptureOpen(false);
          setCaptureProjectId(undefined);
          setCaptureDateKey(undefined);
          setCaptureStartTime(undefined);
        }}
        projects={workspace.projects}
        todayKey={todayKey}
        isOnline={isOnline}
        defaultProjectId={captureProjectId}
        defaultDateKey={captureDateKey}
        defaultStartTime={captureStartTime}
        onCreateTask={handleCreateTask}
      />

      <StartPingModal
        ping={activeStartPing}
        alarmSound={workspace.user.alarmSound ?? 'BELL'}
        alarmVibrate={workspace.user.alarmVibrate !== false}
        onStartNow={(ping) => {
          dismissedStartKeysRef.current.add(ping.slotKey);
          setActiveStartPing(null);
          if (ping.blockId) {
            handleStartFocus(ping.blockId);
            return;
          }
          if (ping.routineId) {
            const routine = (workspace.routines ?? []).find((r) => r.id === ping.routineId);
            if (routine) {
              handleStartRoutineSlot(routine, todayKey);
              return;
            }
          }
          handleStartRoutineSlot(
            {
              id: ping.routineId ?? `adhoc-${Date.now()}`,
              title: ping.title,
              kind: 'TASK',
              category: ping.category,
              startMinutes: Math.max(
                0,
                Math.round((ping.startMs - dateKeyToDayStartMs(todayKey)) / MS_PER_MIN)
              ),
              durationMinutes: ping.durationMinutes,
              daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
              alarmEnabled: true,
              warnBeforeMinutes: workspace.user.warnBeforeMinutes ?? 5,
              isActive: true,
              sortOrder: 0,
            },
            todayKey
          );
        }}
        onSnooze={(ping, minutes) => {
          snoozedUntilRef.current.set(ping.slotKey, nowMs + minutes * MS_PER_MIN);
          setActiveStartPing(null);
          toast.info(`Snoozed "${ping.title}" for ${minutes}m`);
        }}
        onSkip={(ping) => {
          dismissedStartKeysRef.current.add(ping.slotKey);
          setActiveStartPing(null);
          toast.info(`Skipped "${ping.title}" for today`);
        }}
        onMarkDone={(ping) => {
          dismissedStartKeysRef.current.add(ping.slotKey);
          setActiveStartPing(null);
          if (ping.blockId) {
            const blk = workspace.blocks.find((b) => b.id === ping.blockId);
            if (blk) {
              void handleCompleteBlock(blk.id, blk.taskId);
              return;
            }
          }
          if (ping.routineId) {
            void handleCompleteRoutineSlot(`${ping.routineId}:${todayKey}`);
            return;
          }
          if (ping.slotKey.startsWith('event:')) {
            const eventId = ping.slotKey.slice('event:'.length);
            handleCompleteEvent(eventId, ping.title, ping.durationMinutes);
            return;
          }
          toast.success(`Marked "${ping.title}" done!`);
        }}
      />

      {(() => {
        const nextExecutionSlot: TimeUpNextSlotPreview | null = activeAlarm
          ? (() => {
              const candidate = todayExecutionSlots.find(
                (s) =>
                  !s.isCompleted &&
                  s.blockId !== activeAlarm.blockId &&
                  s.startMs >= (activeAlarm.blockStartMs ?? nowMs)
              );
              return candidate
                ? {
                    title: candidate.title,
                    startMs: candidate.startMs,
                    blockId: candidate.blockId,
                    routineId: candidate.routineId,
                  }
                : null;
            })()
          : null;

        return (
          <TimeUpAlarmModal
            alarm={activeAlarm}
            alarmSound={workspace.user.alarmSound ?? 'BELL'}
            alarmVibrate={workspace.user.alarmVibrate !== false}
            nextSlot={nextExecutionSlot}
            onCompleteAndStartNext={() => {
              if (!activeAlarm) return;
              const finished = activeAlarm;
              setActiveAlarm(null);
              void handleCompleteBlock(finished.blockId, finished.taskId, {
                autoStartNext: true,
              });
              if (nextExecutionSlot?.routineId && !nextExecutionSlot.blockId) {
                const routine = (workspace.routines ?? []).find(
                  (r) => r.id === nextExecutionSlot.routineId
                );
                if (routine) {
                  handleStartRoutineSlot(routine, todayKey);
                }
              }
            }}
            onSnooze={handleSnoozeAlarm}
            onSubmitReflection={handleSubmitAlarmReflection}
            onDismiss={() => setActiveAlarm(null)}
          />
        );
      })()}

      <Suspense fallback={null}>
      {detailTaskTarget && detailTask && (
        <TaskDetailSheet
          open={Boolean(detailTaskTarget && detailTask)}
          onClose={() => setDetailTaskTarget(null)}
          task={detailTask}
          block={detailBlock}
          project={detailProject}
          meta={detailMeta}
          isOnline={isOnline}
          onSaveMeta={handleSaveTaskMeta}
          onUpdateNotes={handleUpdateTaskNotes}
          onToggleSubtask={handleToggleSubtask}
          onAddSubtask={handleAddSubtask}
          onStartFocus={(blockId) => {
            setDetailTaskTarget(null);
            handleStartFocus(blockId);
          }}
          onNeedMoreTime={(taskId) => {
            setDetailTaskTarget(null);
            const t = workspace.tasks.find((item) => item.id === taskId);
            openRecoveryFlow({
              triggerType: 'OVERRUN',
              triggerReason: `${t?.title ?? 'This task'} needs +30m around your busy times.`,
              focusTaskId: taskId,
              extraMinutesNeeded: 30,
            });
          }}
          onDeleteTask={(taskId) => {
            setDetailTaskTarget(null);
            void handleDeleteTask(taskId);
          }}
        />
      )}

      {recoveryOpen && (
        <RecoverySheet
          open={recoveryOpen}
          onClose={() => setRecoveryOpen(false)}
          options={recoveryOptions}
          isOnline={isOnline}
          applying={applyingRecovery}
          onApplyOption={handleApplyRecovery}
        />
      )}

      {paywallOpen && (
        <PaywallSheet
          open={paywallOpen}
          onClose={() => {
            setPaywallOpen(false);
            setPaywallReason(null);
            setCheckoutUrl(null);
          }}
          entitlements={entitlements}
          stripeConfigured={stripeConfigured}
          hasBillingPortal={hasBillingPortal}
          isSignedIn={Boolean(firebaseUser)}
          reason={paywallReason}
          checkoutUrl={checkoutUrl}
          canToggleProPreview={canToggleProPreview}
          proPreviewEnabled={proPreviewEnabled}
          onToggleProPreview={handleToggleProPreview}
          onStartCheckout={handleStartCheckout}
          onOpenPortal={handleOpenBillingPortal}
          onSignIn={handleGoogleSignIn}
        />
      )}

      {/* Structured Pro Power Tool & AI Research Sheets */}
      {jarvisOpen && (
        <JarvisCommandSheet
          open={jarvisOpen}
          onClose={() => {
            setJarvisOpen(false);
            setJarvisInitialMode('plan');
          }}
          firstName={workspace.user.displayName.split(/\s+/)[0] || 'there'}
          todayKey={todayKey}
          isAuthenticated={Boolean(firebaseUser)}
          isOnline={isOnline}
          initialPrompt={jarvisInitialPrompt}
          initialMode={jarvisInitialMode}
          onClearInitialPrompt={() => setJarvisInitialPrompt(null)}
          onSendServerCommand={handleSendJarvisCommand}
          onSendSearchPlan={handleSendSearchPlan}
          onApplyAction={handleApplyJarvisAction}
          onOpenLiveVoice={() => setLiveVoiceOpen(true)}
          onSignInGoogle={handleGoogleSignIn}
        />
      )}

      {liveVoiceOpen && (
        <LiveVoiceModal
          open={liveVoiceOpen}
          onClose={() => setLiveVoiceOpen(false)}
          firstName={workspace.user.displayName.split(/\s+/)[0] || 'there'}
          todayKey={todayKey}
          isAuthenticated={Boolean(firebaseUser)}
          isOnline={isOnline}
          getAuthToken={getFreshToken}
          onSignInGoogle={handleGoogleSignIn}
          onWorkspaceUpdated={(summary) => {
            toast.success(summary);
            void refreshFromServer();
          }}
        />
      )}

      {habitsSheetOpen && (
        <HabitsProSheet
          open={habitsSheetOpen}
          onClose={() => setHabitsSheetOpen(false)}
          todayKey={todayKey}
          habits={workspace.habits ?? []}
          habitLogs={workspace.habitLogs ?? []}
          isOnline={isOnline}
          onCreateHabit={handleCreateHabit}
          onToggleHabitToday={handleToggleHabitToday}
          onDeleteHabit={handleDeleteHabit}
        />
      )}

      {routineBuilderOpen && (
        <RoutineBuilderSheet
          open={routineBuilderOpen}
          onClose={() => setRoutineBuilderOpen(false)}
          routines={workspace.routines ?? []}
          isOnline={isOnline}
          onCreateRoutine={handleCreateRoutine}
          onUpdateRoutine={handleUpdateRoutine}
          onDeleteRoutine={handleDeleteRoutine}
          onApplyPreset={handleApplyRoutinePreset}
        />
      )}

      {insightsSheetOpen && (
        <BottomSheet
          open={insightsSheetOpen}
          onClose={() => setInsightsSheetOpen(false)}
          title="30-Day Insights & Analytics"
          subtitle="Consistency heatmap, 7-day focus history, and time calibration."
          maxWidthClass="lg:max-w-[680px]"
        >
          <AnalyticsView
            workspace={workspace}
            capacity={capacity}
            todayKey={todayKey}
            onOpenJarvisAudit={() => {
              setInsightsSheetOpen(false);
              setJarvisInitialPrompt('Review my schedule and tell me where I am losing time');
              setJarvisOpen(true);
            }}
            onOpenHabitsInPlan={() => {
              setInsightsSheetOpen(false);
              setHabitsSheetOpen(true);
            }}
          />
        </BottomSheet>
      )}
      </Suspense>

      <BottomSheet
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        subtitle="Navigate Prioritize quickly from any desktop screen."
        maxWidthClass="lg:max-w-[460px]"
      >
        <div className="divide-y divide-[#F0EFFA]">
          {[
            { keys: ['N'], label: 'Add a new task' },
            { keys: ['1'], label: 'Go to Home timeline' },
            { keys: ['2'], label: 'Go to Calendar' },
            { keys: ['3'], label: 'Go to Upcoming & Inbox' },
            { keys: ['4'], label: 'Go to Dashboard & Settings' },
            { keys: ['←', '→', '↑', '↓'], label: 'Move between dates in Calendar' },
            { keys: ['T'], label: 'Jump to Today in Calendar' },
            { keys: ['Space'], label: 'Pause or resume active Focus timer' },
            { keys: ['Esc'], label: 'Close any open modal or sheet' },
            { keys: ['?'], label: 'Open this shortcuts guide' },
          ].map((item) => (
            <div
              key={item.label}
              className="py-2.5 flex items-center justify-between gap-3"
            >
              <span className="text-xs font-bold text-[#1A1B2E]">{item.label}</span>
              <span className="inline-flex items-center gap-1 shrink-0">
                {item.keys.map((k) => (
                  <kbd
                    key={k}
                    className="min-w-[24px] px-1.5 py-0.5 rounded-md bg-[#F4F2FF] border border-[#DDD8FA] text-[11px] font-extrabold text-[#4332C8] text-center"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </BottomSheet>

      <LegalSheet
        open={legalSheet.open}
        initialTab={legalSheet.tab}
        onClose={() => setLegalSheet((prev) => ({ ...prev, open: false }))}
      />

      <FeedbackSheet
        open={feedbackOpen}
        onClose={() => setFeedbackOpen(false)}
        currentScreen={activeTab}
        onSubmitFeedback={handleSubmitFeedback}
      />

      <Suspense fallback={null}>
        {pendingFeedbackTarget && (
          <TaskFeedbackSheet
            target={pendingFeedbackTarget}
            onClose={() => setPendingFeedbackTarget(null)}
            onSubmit={handleSaveTaskFeedback}
          />
        )}
      </Suspense>
    </MobilePhoneFrame>
  );
}
