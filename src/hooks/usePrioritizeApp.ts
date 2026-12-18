import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { toast } from 'sonner';
import {
  auth,
  facebookAuthProvider,
  googleAuthProvider,
  sendPasswordReset,
  signInWithEmailPassword,
  signUpWithEmailPassword,
} from '../lib/firebase';
import { playSfx } from '../lib/appSfx';
import {
  classifyCompletionOutcome,
  type CompletionCelebrationEvent,
} from '../domain/sfxFeedback';
import { ApiError, apiRequest, fetchWorkspace, urlBase64ToUint8Array } from '../lib/api';
import { useOnlineStatus } from './useOnlineStatus';
import { useSurfaceRouter } from './useSurfaceRouter';
import { useAppOverlayState } from './useAppOverlayState';
import { STORAGE_KEYS, readStorageJson, readStorageString } from '../domain/storageKeys';
import {
  clearExecutionSession,
  hydrateExecutionRefsFromSession,
  isStaleRequestSeq,
  persistExecutionRefsToSession,
} from '../domain/executionSessionCache';
import {
  computeDayCapacity,
  dateKeyToDayStartMs,
  detectElapsedUnconfirmed,
  formatLocalDateKey,
  formatTimeShort,
  scheduleTasksEDF,
} from '../domain/scheduler';
import { generateRecoveryOptions } from '../domain/recovery';
import { createSampleWorkspaceState } from '../domain/sampleData';
import {
  buildDayBlueprintFromOnboarding,
  formatMinutesToHHMM,
  parseHHMMToMinutes,
} from '../domain/blueprint';
import type { AuthPromptReason } from '../domain/guestAuthPrompt';
import {
  LIFE_TIMETABLE_PRESETS,
  buildProtectedBusyEventsForDate,
  evaluateAutopilotTick,
  findConflictingRoutineOrEvent,
  getActiveRoutinesForDate,
  type ExecutionSlot,
  type LifeTimetablePreset,
} from '../domain/routineEngine';
import {
  buildDayBoundaryAnchors,
  classifyTimelineItemType,
  shouldAllowFocusTimer,
} from '../domain/timelineCategories';
import { findNextScheduledBlockForAutoAdvance } from '../domain/sleepArc';
import { playHeadsUpChime, sendLocalBrowserNotification } from '../lib/alarmAudio';
import {
  getTaskMeta,
  loadAllTaskMeta,
  saveTaskMetaEntry,
  type RichTaskMeta,
} from '../domain/taskMeta';
import {
  applyTaskEditToBlocks,
  canStartTimelineItem,
  filterCheckInEligibleBlocks,
  formatMissedReasonMemoryText,
} from '../domain/timelineExecution';
import {
  computeFocusRemainingSeconds,
  extendFocusSession,
  loadPersistedFocusSession,
  persistFocusSession,
  startFocusSession,
  toggleFocusSession,
  triggerTimeUpSession,
  type FocusSessionState,
} from '../domain/focusTimer';
import { buildCompletedRoutineKeySet, encodeHabitIconMeta } from '../domain/habitEngine';
import {
  buildCloudAuthoritativeIdentity,
  purgeAllUserScopedStorage,
  reconcileAccountStorageOwner,
} from '../domain/accountStorage';
import {
  canRedo as canRedoHistory,
  canUndo as canUndoHistory,
  createEmptyHistory,
  peekRedoLabel,
  peekUndoLabel,
  pushHistoryEntry,
  stepRedo,
  stepUndo,
  type HistoryStack,
} from '../domain/undoHistory';
import {
  applyEventEditToList,
  computeQuickRescheduleSlot,
  type QuickMovePreset,
} from '../domain/quickReschedule';
import type { EventEditPayload } from '../features/timeline/EventEditSheet';
import type { JarvisProposedAction } from '../domain/jarvisEngine';
import type { TaskEditPayload } from '../components/screens/TaskDetailSheet';
import type {
  AlarmSoundStyle,
  DeadlineKind,
  DecisionRecord,
  EventCategory,
  FixedEvent,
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
} from '../domain/types';
import type { NavTab } from '../components/AppShell';
import type { CharlieScheduleContext } from '../domain/charlieBehavior';
import type {
  TimeUpAlarmContext,
  TimeUpReflectionPayload,
} from '../components/TimeUpAlarmModal';
import type { StartPingContext } from '../components/StartPingModal';
import { useAppTheme } from './useAppTheme';
import type { ProToolId } from '../components/screens/ProfileView';
import type { TaskFeedbackTarget } from '../components/TaskFeedbackSheet';
import {
  analyzeRoutineDifficultyAndPrepSteps,
  buildSubtasksFromPrepSteps,
  hydrateRoutinesWithPrepSteps,
  removeRoutinePrepSteps,
  removeRoutineScheduleRules,
  saveRoutinePrepSteps,
  saveRoutineScheduleRules,
} from '../domain/routinePrepSteps';
import {
  loadExecutionFeedbackEntries,
  saveExecutionFeedbackEntry,
  summarizeExecutionLearning,
  type TaskFeedbackEntry,
} from '../domain/executionLearning';
import {
  createDefaultIdentityProfile,
  loadPersonalIdentityProfile,
  savePersonalIdentityProfile,
  type PersonalIdentityProfile,
} from '../domain/userProfile';
import { useDevicePhysics } from './useDevicePhysics';
import { getPlanEntitlements } from '../domain/subscription';
import { enqueueOfflineMutation, flushOfflineQueue, writeOfflineQueue } from '../services/offlineQueue';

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

function hydrateWorkspaceData(data: WorkspaceState): WorkspaceState {
  return {
    ...data,
    routines: hydrateRoutinesWithPrepSteps(data.routines ?? []),
  };
}

export function usePrioritizeApp() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Local Interactive Preview mode (activated via button, persisted local day, or ?autostart=1)
  const [previewMode, setPreviewMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    if (new URLSearchParams(window.location.search).get('autostart') === '1') return true;
    return Boolean(readStorageString(STORAGE_KEYS.LOCAL_WORKSPACE, 'local'));
  });

  const [workspace, setWorkspace] = useState<WorkspaceState | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const isAutoStart = params.get('autostart') === '1';
    const forceReset = params.get('reset') === '1';
    if (!forceReset) {
      const parsed = readStorageJson<WorkspaceState | null>(STORAGE_KEYS.LOCAL_WORKSPACE, null, 'local');
      if (parsed && parsed.user && Array.isArray(parsed.blocks)) {
        return {
          ...parsed,
          routines: hydrateRoutinesWithPrepSteps(parsed.routines ?? []),
        };
      }
    }
    if (!isAutoStart) {
      return null;
    }
    // Seed at 09:50 local time so Draft Proposal (09:45-10:45) is live NOW
    const todayStart = dateKeyToDayStartMs(formatLocalDateKey(Date.now()));
    const seeded = createSampleWorkspaceState(todayStart + 590 * MS_PER_MIN, getBrowserTimezone());
    return {
      ...seeded,
      routines: hydrateRoutinesWithPrepSteps(seeded.routines ?? []),
    };
  });

  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceLoadError, setWorkspaceLoadError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(() => Date.now());

  // Navigation, modals, and sheets (extracted into dedicated overlay state hook)
  const {
    activeTab,
    setActiveTab,
    paywallOpen,
    setPaywallOpen,
    paywallReason,
    setPaywallReason,
    checkoutUrl,
    setCheckoutUrl,
    stripeConfigured,
    setStripeConfigured,
    hasBillingPortal,
    setHasBillingPortal,
    jarvisOpen,
    setJarvisOpen,
    charlieTab,
    setCharlieTab,
    authModalOpen,
    setAuthModalOpen,
    authPromptReason,
    setAuthPromptReason,
    completionCelebration,
    setCompletionCelebration,
    jarvisInitialPrompt,
    setJarvisInitialPrompt,
    liveVoiceOpen,
    setLiveVoiceOpen,
    habitsSheetOpen,
    setHabitsSheetOpen,
    routineBuilderOpen,
    setRoutineBuilderOpen,
    insightsSheetOpen,
    setInsightsSheetOpen,
    legalSheet,
    setLegalSheet,
    feedbackOpen,
    setFeedbackOpen,
    installModalOpen,
    setInstallModalOpen,
    captureOpen,
    setCaptureOpen,
    captureProjectId,
    setCaptureProjectId,
    captureDateKey,
    setCaptureDateKey,
    captureStartTime,
    setCaptureStartTime,
    shortcutsOpen,
    setShortcutsOpen,
    replayOnboarding,
    setReplayOnboarding,
    detailTaskTarget,
    setDetailTaskTarget,
    editingEventId,
    setEditingEventId,
    pendingFeedbackTarget,
    setPendingFeedbackTarget,
    recoveryOpen,
    setRecoveryOpen,
    recoveryOptions,
    setRecoveryOptions,
    recoveryContext,
    setRecoveryContext,
    applyingRecovery,
    setApplyingRecovery,
  } = useAppOverlayState();

  const pendingGuestActionRef = useRef<(() => void) | null>(null);
  const exitSavePromptShownRef = useRef(false);
  const momentumSavePromptShownRef = useRef(
    readStorageString(STORAGE_KEYS.GUEST_MOMENTUM_PROMPTED, 'session') === '1'
  );
  const [focusSession, setFocusSession] = useState<FocusSessionState | null>(() =>
    loadPersistedFocusSession()
  );
  const [focusExpanded, setFocusExpanded] = useState(false);
  const [focusNowMs, setFocusNowMs] = useState(() => Date.now());

  // Surface routing (website / app / founder monitor)
  const { activeSurface, setActiveSurface, openPromoWebsite, openAppSurface } = useSurfaceRouter();

  const {
    preference: themePreference,
    resolved: resolvedTheme,
    setPreference: setThemePreference,
    toggleQuickTheme,
  } = useAppTheme(activeSurface === 'founder_monitor' ? 'founder' : activeSurface);

  interface UndoableSnapshot {
    tasks: WorkspaceState['tasks'];
    blocks: WorkspaceState['blocks'];
    events: WorkspaceState['events'];
    habitLogs: NonNullable<WorkspaceState['habitLogs']>;
    completedEventIds: string[];
    missedRoutineKeys: string[];
    missedEventIds: string[];
  }
  const [undoHistory, setUndoHistory] = useState<HistoryStack<UndoableSnapshot>>(() =>
    createEmptyHistory<UndoableSnapshot>(30)
  );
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
  const initialExecRefs = useRef<ReturnType<typeof hydrateExecutionRefsFromSession> | null>(null);
  if (initialExecRefs.current === null) {
    initialExecRefs.current = hydrateExecutionRefsFromSession(
      formatLocalDateKey(Date.now()),
      Date.now()
    );
  }
  const dismissedStartKeysRef = useRef<Set<string>>(initialExecRefs.current.dismissedStartKeys);
  const dismissedEndKeysRef = useRef<Set<string>>(initialExecRefs.current.dismissedEndKeys);
  const warnedEndKeysRef = useRef<Set<string>>(initialExecRefs.current.warnedEndKeys);
  const snoozedUntilRef = useRef<Map<string, number>>(initialExecRefs.current.snoozedUntil);
  const lastAlarmedKeyRef = useRef<string | null>(initialExecRefs.current.lastAlarmedKey);
  const [hasLiveActiveSlot, setHasLiveActiveSlot] = useState(false);
  const [feedbackEntries, setFeedbackEntries] = useState<TaskFeedbackEntry[]>(() =>
    loadExecutionFeedbackEntries()
  );
  const [identityProfile, setIdentityProfile] = useState<PersonalIdentityProfile>(() =>
    loadPersonalIdentityProfile()
  );
  const [completedEventIds, setCompletedEventIds] = useState<Set<string>>(() => {
    const savedLocal = readStorageJson<string[] | null>(STORAGE_KEYS.COMPLETED_EVENTS, null, 'local');
    const savedSession = readStorageJson<string[] | null>(STORAGE_KEYS.COMPLETED_EVENTS, null, 'session');
    const list = Array.isArray(savedLocal) ? savedLocal : Array.isArray(savedSession) ? savedSession : [];
    return new Set<string>(list);
  });
  const [missedRoutineKeys, setMissedRoutineKeys] = useState<Set<string>>(() => {
    const list = readStorageJson<string[]>(STORAGE_KEYS.MISSED_ROUTINES, [], 'local');
    return new Set<string>(Array.isArray(list) ? list : []);
  });
  const [missedEventIds, setMissedEventIds] = useState<Set<string>>(() => {
    const list = readStorageJson<string[]>(STORAGE_KEYS.MISSED_EVENTS, [], 'local');
    return new Set<string>(Array.isArray(list) ? list : []);
  });

  const [liveTick, setLiveTick] = useState(() => Date.now());
  const nowMsRef = useRef<number>(Date.now());

  const triggerCompletionCelebration = useCallback(
    (params: { taskTitle: string; scheduledEndMs?: number | null }) => {
      const outcome = classifyCompletionOutcome({
        nowMs: nowMsRef.current,
        scheduledEndMs: params.scheduledEndMs,
        taskTitle: params.taskTitle,
      });
      playSfx(outcome.kind === 'finished_late' ? 'completeLate' : 'complete');
      setCompletionCelebration({
        id: Date.now() + Math.floor(Math.random() * 1000),
        ...outcome,
      });
    },
    []
  );

  const handleDismissCelebration = useCallback(() => {
    setCompletionCelebration(null);
  }, []);

  // Web Push permission state
  const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);

  const isOnline = useOnlineStatus(false);
  const idTokenRef = useRef<string | null>(null);
  const isSavingOnboardingRef = useRef(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);
  const previewModeRef = useRef(previewMode);
  previewModeRef.current = previewMode;
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const refreshSeqRef = useRef(0);
  const refreshAbortRef = useRef<AbortController | null>(null);
  const todayKeyRef = useRef<string>(formatLocalDateKey(Date.now()));

  const persistExecutionSession = useCallback(() => {
    persistExecutionRefsToSession(
      todayKeyRef.current,
      {
        dismissedStartKeys: dismissedStartKeysRef.current,
        dismissedEndKeys: dismissedEndKeysRef.current,
        warnedEndKeys: warnedEndKeysRef.current,
        snoozedUntil: snoozedUntilRef.current,
        lastAlarmedKey: lastAlarmedKeyRef.current,
      },
      nowMsRef.current
    );
  }, []);

  const clearTransientExecutionState = useCallback(() => {
    setFocusSession(null);
    setFocusExpanded(false);
    setActiveAlarm(null);
    setActiveStartPing(null);
    setPendingFeedbackTarget(null);
    dismissedStartKeysRef.current = new Set();
    dismissedEndKeysRef.current = new Set();
    warnedEndKeysRef.current = new Set();
    snoozedUntilRef.current = new Map();
    lastAlarmedKeyRef.current = null;
    clearExecutionSession();
    persistFocusSession(null);
  }, []);

  const resetAllUserStateInMemory = useCallback(() => {
    clearTransientExecutionState();
    writeOfflineQueue([]);
    setIdentityProfile(createDefaultIdentityProfile());
    setFeedbackEntries([]);
    setTaskMetaMap({});
    setCompletedEventIds(new Set());
    setMissedRoutineKeys(new Set());
    setMissedEventIds(new Set());
    setUndoHistory(createEmptyHistory(30));
    setDetailTaskTarget(null);
    setEditingEventId(null);
    setJarvisOpen(false);
    setLiveVoiceOpen(false);
    setHabitsSheetOpen(false);
    setRoutineBuilderOpen(false);
    setInsightsSheetOpen(false);
  }, [clearTransientExecutionState]);

  // Only tick at 1s when an active countdown timer is visible; use a calm 15s clock otherwise
  useEffect(() => {
    if (activeSurface !== 'app') return;
    const needsPerSecondTick =
      !replayOnboarding &&
      Boolean(workspace?.user.hasCompletedOnboarding) &&
      (Boolean(focusSession?.isRunning) || (activeTab === 'home' && hasLiveActiveSlot));
    const intervalMs = needsPerSecondTick ? 1_000 : 15_000;
    setLiveTick(Date.now());
    const tick = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      setLiveTick(Date.now());
    };
    const id = window.setInterval(tick, intervalMs);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        setLiveTick(Date.now());
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [
    activeSurface,
    activeTab,
    replayOnboarding,
    workspace?.user.hasCompletedOnboarding,
    focusSession?.isRunning,
    hasLiveActiveSlot,
  ]);

  // Persist active focus session so it survives tab switches, app switches, and page reloads
  useEffect(() => {
    persistFocusSession(focusSession);
  }, [focusSession]);

  // Debounce local preview workspace serialization so rapid taps never stall the main thread
  useEffect(() => {
    if (!previewMode || firebaseUser || !workspace) return;
    const writeLocalWorkspace = () => {
      try {
        window.localStorage.setItem('prioritize_local_workspace_v1', JSON.stringify(workspace));
      } catch {
        // Ignore storage quota issues
      }
    };
    const timer = window.setTimeout(writeLocalWorkspace, 400);
    window.addEventListener('pagehide', writeLocalWorkspace);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', writeLocalWorkspace);
    };
  }, [previewMode, firebaseUser, workspace]);

  // All tools are currently included for free as built-in add-ons for every user.
  const entitlements = useMemo(() => {
    const base = getPlanEntitlements(workspace?.user);
    return {
      ...base,
      isPro: true,
      hasUnlimitedAi: true,
      hasCalendarSync: true,
      hasCloudBackup: true,
      hasAdvancedRecovery: true,
    };
  }, [workspace?.user]);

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
          hasBillingPortal: boolean;
        }>('/api/billing/status', { token });
        if (cancelled) return;
        setStripeConfigured(Boolean(status.stripeConfigured));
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

  // Automatically trigger the "Time is up!" alarm modal ONLY when an active focus session
  // belonging to the current completed workspace hits 00:00 (never from stale localStorage state or during onboarding)
  useEffect(() => {
    if (activeSurface !== 'app' || replayOnboarding || savingOnboarding) return;
    if (!workspace || !workspace.user.hasCompletedOnboarding) return;
    if (!focusSession || !focusSession.isRunning) return;
    const matchingBlock = workspace.blocks.find(
      (b) => b.id === focusSession.blockId && b.status !== 'COMPLETED' && b.status !== 'CANCELLED'
    );
    const matchingTask = matchingBlock
      ? workspace.tasks.find((t) => t.id === focusSession.taskId)
      : null;
    if (!matchingBlock || !matchingTask) return;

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
  }, [
    activeSurface,
    replayOnboarding,
    savingOnboarding,
    workspace,
    focusSession,
    focusNowMs,
  ]);

  // Effective clock: real live wall-clock time on your phone (only anchored in ?autostart=1 demo mode)
  const nowMs = useMemo(() => {
    if (previewMode && useAnchoredDemoClock) {
      const todayStart = dateKeyToDayStartMs(formatLocalDateKey(liveTick));
      return todayStart + previewAnchorMinutes * MS_PER_MIN;
    }
    return liveTick;
  }, [previewMode, useAnchoredDemoClock, previewAnchorMinutes, liveTick]);
  nowMsRef.current = nowMs;

  const nowMinuteMs = Math.floor(nowMs / MS_PER_MIN) * MS_PER_MIN;
  const todayKey = useMemo(() => formatLocalDateKey(nowMinuteMs), [nowMinuteMs]);
  todayKeyRef.current = todayKey;

  // Re-hydrate day-scoped alarm dismissals cleanly if the local calendar day rolls over
  const hydratedDayKeyRef = useRef<string>(todayKey);
  useEffect(() => {
    if (hydratedDayKeyRef.current === todayKey) return;
    hydratedDayKeyRef.current = todayKey;
    const next = hydrateExecutionRefsFromSession(todayKey, nowMsRef.current);
    dismissedStartKeysRef.current = next.dismissedStartKeys;
    dismissedEndKeysRef.current = next.dismissedEndKeys;
    warnedEndKeysRef.current = next.warnedEndKeys;
    snoozedUntilRef.current = next.snoozedUntil;
    lastAlarmedKeyRef.current = next.lastAlarmedKey;
  }, [todayKey]);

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
      const { switchedAccount } = reconcileAccountStorageOwner(targetUser.uid);
      if (switchedAccount) {
        resetAllUserStateInMemory();
      }
      refreshAbortRef.current?.abort();
      const abortController = typeof AbortController !== 'undefined' ? new AbortController() : null;
      refreshAbortRef.current = abortController;
      const seq = ++refreshSeqRef.current;

      const isInitialHydration = !workspaceRef.current || switchedAccount;
      if (isInitialHydration) {
        setWorkspaceLoading(true);
      }
      setWorkspaceLoadError(null);
      try {
        const token = await targetUser.getIdToken();
        if (isStaleRequestSeq(seq, refreshSeqRef.current) || abortController?.signal.aborted) {
          return;
        }
        idTokenRef.current = token;
        const data = await fetchWorkspace(token, getBrowserTimezone(), abortController?.signal);
        if (isStaleRequestSeq(seq, refreshSeqRef.current) || abortController?.signal.aborted) {
          return;
        }
        try {
          window.localStorage.removeItem('prioritize_local_workspace_v1');
        } catch {
          // Ignore storage errors
        }
        setWorkspace(hydrateWorkspaceData(data));
        setWorkspaceLoadError(null);
        setLastSyncedAt(Date.now());
        // Cloud-authoritative identity hydration: NEVER inherit avatarUrl/bio/etc. from previous user or deleted cache
        setIdentityProfile((prev) =>
          savePersonalIdentityProfile(buildCloudAuthoritativeIdentity(data.user, prev))
        );
        // Strictly replace feedback entries with this user's own cloud records (even when empty)
        setFeedbackEntries(
          Array.isArray(data.executionFeedback)
            ? data.executionFeedback.map((fb) => ({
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
            : []
        );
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
        if (
          isStaleRequestSeq(seq, refreshSeqRef.current) ||
          (err instanceof ApiError && err.code === 'ABORTED')
        ) {
          return;
        }
        const message = (err as Error).message || 'Could not load your schedule.';
        setWorkspaceLoadError(message);
        toast.error(message);
      } finally {
        if (!isStaleRequestSeq(seq, refreshSeqRef.current)) {
          setWorkspaceLoading(false);
        }
      }
    },
    [firebaseUser, resetAllUserStateInMemory]
  );

  const refreshFromServerRef = useRef(refreshFromServer);
  refreshFromServerRef.current = refreshFromServer;

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      // Never mutate auth state or unmount OnboardingScreen while an onboarding save/migration is in flight
      if (isSavingOnboardingRef.current) {
        setAuthReady(true);
        return;
      }
      setFirebaseUser(u);
      setAuthReady(true);
      if (u) {
        const { switchedAccount } = reconcileAccountStorageOwner(u.uid);
        if (switchedAccount) {
          resetAllUserStateInMemory();
        }
        // Clear any local-only preview workspace before entering cloud mode so local IDs never hit the API
        setPreviewMode(false);
        setWorkspace((prev) => (prev && prev.user.uid !== u.uid ? null : prev));
        await refreshFromServerRef.current(u);
      } else if (!previewModeRef.current) {
        // Clear stale cloud workspace and user-scoped caches if session ended externally
        reconcileAccountStorageOwner(null);
        resetAllUserStateInMemory();
        idTokenRef.current = null;
        setWorkspace(null);
      }
    });
    return () => unsub();
  }, [resetAllUserStateInMemory]);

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

      // Universal Undo / Redo keyboard shortcuts (Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z, Ctrl+Y)
      if ((e.metaKey || e.ctrlKey) && !e.altKey) {
        if (key === 'z' && !e.shiftKey) {
          e.preventDefault();
          void handleUndoRef.current();
          return;
        }
        if ((key === 'z' && e.shiftKey) || key === 'y') {
          e.preventDefault();
          void handleRedoRef.current();
          return;
        }
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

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
        Boolean(detailTaskTarget) ||
        Boolean(editingEventId)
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
    editingEventId,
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
    const taskById = new Map(workspace.tasks.map((t) => [t.id, t]));
    return filterCheckInEligibleBlocks(
      detectElapsedUnconfirmed(workspace.blocks, nowMs),
      taskById,
      todayKey
    );
  }, [workspace, nowMs, todayKey]);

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

  // Keep local identity cache strictly synced to cloud user (including cleared/deleted avatars)
  useEffect(() => {
    if (!workspace || previewMode) return;
    setIdentityProfile((prev) =>
      savePersonalIdentityProfile(buildCloudAuthoritativeIdentity(workspace.user, prev))
    );
  }, [
    workspace?.user.uid,
    workspace?.user.careerTitle,
    workspace?.user.bio,
    workspace?.user.avatarUrl,
    workspace?.user.motto,
    previewMode,
  ]);

  const handleUpdateIdentityProfile = useCallback(
    (next: PersonalIdentityProfile) => {
      const saved = savePersonalIdentityProfile(next);
      setIdentityProfile(saved);
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              user: {
                ...prev.user,
                bio: saved.bio ?? '',
                avatarUrl: saved.avatarUrl ?? '',
                careerTitle: saved.careerRole ?? '',
                hobbies: saved.hobbies.slice(0, 12),
                likes: saved.likes.slice(0, 12),
                motto: saved.motto ?? '',
              },
            }
          : prev
      );
      if (firebaseUser && !previewMode && isOnline) {
        void (async () => {
          try {
            const token = await getFreshToken();
            const updatedUser = await apiRequest<WorkspaceState['user']>('/api/settings', {
              method: 'PATCH',
              token,
              body: {
                bio: saved.bio ?? '',
                avatarUrl: saved.avatarUrl ?? '',
                careerTitle: saved.careerRole ?? '',
                hobbies: saved.hobbies.slice(0, 12),
                likes: saved.likes.slice(0, 12),
                motto: saved.motto ?? '',
              },
            });
            setWorkspace((prev) => (prev ? { ...prev, user: updatedUser } : prev));
          } catch {
            // Local profile already saved immediately
          }
        })();
      }
      toast.success('Personal profile updated');
    },
    [firebaseUser, previewMode, isOnline, getFreshToken]
  );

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

  // Unified today's execution slots (day anchors + tasks + lifestyle routines) for Autopilot
  const todayExecutionSlots = useMemo<ExecutionSlot[]>(() => {
    if (!workspace) return [];
    const list: ExecutionSlot[] = [];
    const existingTitleKeys = new Set<string>();
    const warnMins = workspace.user.warnBeforeMinutes ?? 5;

    // 1. Sleek Day Boundary Anchors (Wake Up & Wind Down & Sleep) — gentle Reminder Ping only
    const boundaryAnchors = buildDayBoundaryAnchors(workspace.user, todayKey);
    for (const anchor of boundaryAnchors) {
      list.push({
        id: anchor.id,
        key: anchor.id,
        title: anchor.title,
        kind: 'ROUTINE',
        category: anchor.anchorRole === 'sleep' ? 'WIND_DOWN' : 'OTHER',
        itemType: 'anchor',
        startMs: anchor.timeMs,
        endMs: anchor.timeMs,
        alarmEnabled: true,
        warnBeforeMinutes: 0,
        isCompleted: false,
        isMissed: false,
      });
    }

    for (const ev of workspace.events) {
      if (formatLocalDateKey(new Date(ev.startAt).getTime()) !== todayKey) continue;
      const itemType = classifyTimelineItemType({
        title: ev.title,
        kind: 'EVENT',
        category: ev.category,
        explicitType: ev.itemType,
      });
      // Wake Up & Sleep live exclusively as single-timestamp Day Boundary Anchors
      if (itemType === 'anchor') continue;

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
        itemType,
        startMs,
        endMs,
        alarmEnabled: itemType === 'task',
        warnBeforeMinutes: itemType === 'task' ? warnMins : 0,
        isCompleted: completedEventIds.has(ev.id),
        isMissed: itemType === 'task' ? missedEventIds.has(ev.id) : false,
      });
    }

    for (const blk of workspace.blocks) {
      if (blk.status === 'CANCELLED') continue;
      if (formatLocalDateKey(new Date(blk.startAt).getTime()) !== todayKey) continue;
      const task = workspace.tasks.find((t) => t.id === blk.taskId);
      if (!task) continue;
      const inferredItemType = classifyTimelineItemType({
        title: task.title,
        kind: 'BLOCK',
      });
      // Legacy Wake Up / Sleep blocks must never trigger task alarms or missed check-ins
      if (inferredItemType === 'anchor') continue;

      const startMs = new Date(blk.startAt).getTime();
      const endMs = new Date(blk.endAt).getTime();
      existingTitleKeys.add(task.title.trim().toLowerCase());
      const meta = getTaskMeta(taskMetaMap, task.id, task.title);
      list.push({
        id: blk.id,
        key: `block:${blk.id}`,
        title: task.title,
        kind: 'BLOCK',
        category: 'DEEP_WORK',
        itemType: inferredItemType,
        startMs,
        endMs,
        alarmEnabled: inferredItemType === 'task' ? meta.alertEnabled !== false : false,
        warnBeforeMinutes: inferredItemType === 'task' ? warnMins : 0,
        isCompleted: blk.status === 'COMPLETED' || task.status === 'COMPLETED',
        isMissed: inferredItemType === 'task' ? blk.status === 'MISSED' : false,
        blockId: blk.id,
        taskId: task.id,
      });
    }

    const dayStartMs = dateKeyToDayStartMs(todayKey);
    const activeRoutines = getActiveRoutinesForDate(workspace.routines ?? [], todayKey);
    for (const slot of activeRoutines) {
      const itemType = classifyTimelineItemType({
        title: slot.title,
        kind: slot.kind,
        category: slot.category,
        explicitType: slot.itemType,
      });
      if (itemType === 'anchor') continue;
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
        itemType,
        startMs,
        endMs,
        alarmEnabled: itemType === 'task' ? slot.alarmEnabled : false,
        warnBeforeMinutes: itemType === 'task' ? (slot.warnBeforeMinutes ?? warnMins) : 0,
        isCompleted: completedRoutineKeys.has(routineKey),
        isMissed: itemType === 'task' ? missedRoutineKeys.has(routineKey) : false,
        routineId: slot.id,
      });
    }

    return list.sort((a, b) => a.startMs - b.startMs);
  }, [workspace, todayKey, taskMetaMap, completedRoutineKeys, completedEventIds, missedRoutineKeys, missedEventIds]);

  useEffect(() => {
    const activeNow = todayExecutionSlots.some(
      (s) =>
        (s.itemType ?? 'task') === 'task' &&
        !s.isCompleted &&
        !s.isMissed &&
        nowMinuteMs >= s.startMs &&
        nowMinuteMs < s.endMs
    );
    setHasLiveActiveSlot((prev) => (prev === activeNow ? prev : activeNow));
  }, [todayExecutionSlots, nowMinuteMs]);

  const charlieScheduleContext = useMemo<CharlieScheduleContext | null>(() => {
    if (!workspace) return null;
    const nowHour = new Date(nowMinuteMs).getHours();
    // Only count Focus Tasks toward daily task progress & overdue alerts (exclude anchors & lifestyle routines)
    const focusTaskSlots = todayExecutionSlots.filter((s) => (s.itemType ?? 'task') === 'task');
    const totalTodayCount = focusTaskSlots.length;
    const completedTodayCount = focusTaskSlots.filter((s) => s.isCompleted).length;
    const overdueCount = focusTaskSlots.filter(
      (s) => !s.isCompleted && !s.isMissed && s.endMs < nowMinuteMs
    ).length;
    const inboxCount = workspace.tasks.filter(
      (t) => t.status === 'INBOX' || t.status === 'READY'
    ).length;
    const nextUpcoming =
      focusTaskSlots.find(
        (s) => !s.isCompleted && !s.isMissed && s.startMs > nowMinuteMs
      ) ?? null;
    const nextBlockStartsInMinutes = nextUpcoming
      ? Math.max(1, Math.round((nextUpcoming.startMs - nowMinuteMs) / MS_PER_MIN))
      : null;

    return {
      nowHour,
      totalTodayCount,
      completedTodayCount,
      overdueCount,
      inboxCount,
      remainingFreeMinutes: capacity.remainingFreeMinutes,
      nextBlockTitle: nextUpcoming?.title ?? null,
      nextBlockStartsInMinutes,
      isFocusActive: Boolean(focusSession),
      activeTab,
    };
  }, [workspace, todayExecutionSlots, nowMinuteMs, capacity.remainingFreeMinutes, focusSession, activeTab]);

  // Continuous 24-Hour Autopilot Execution Engine: fires Start Alarm + End-of-Slot Banking Alarm + 5-min heads-up
  useEffect(() => {
    if (activeSurface !== 'app' || replayOnboarding || savingOnboarding) return;
    if (!workspace || !workspace.user.hasCompletedOnboarding) return;
    if (activeStartPing || activeAlarm) return;
    // Skip automatic intrusive modal during automated ?autostart=1 screenshot checks
    if (useAnchoredDemoClock) return;

    const result = evaluateAutopilotTick(todayExecutionSlots, nowMs, {
      autopilotEnabled: workspace.user.autopilotEnabled !== false,
      activeFocusBlockId: focusSession?.blockId ?? null,
      dismissedStartKeys: dismissedStartKeysRef.current,
      dismissedEndKeys: dismissedEndKeysRef.current,
      warnedEndKeys: warnedEndKeysRef.current,
      snoozedUntilMs: snoozedUntilRef.current,
    });

    if (result.headsUpWarningSlot) {
      warnedEndKeysRef.current.add(result.headsUpWarningSlot.key);
      persistExecutionSession();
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

    const alarmSlot = result.startPingSlot ?? result.endAlarmSlot;
    if (alarmSlot) {
      const mode: 'START' | 'END' = result.startPingSlot ? 'START' : 'END';
      const resolvedItemType = alarmSlot.itemType ?? 'task';
      const following =
        todayExecutionSlots.find(
          (s) =>
            (s.itemType ?? 'task') === 'task' &&
            !s.isCompleted &&
            !s.isMissed &&
            s.startMs >= alarmSlot.endMs &&
            s.key !== alarmSlot.key
        ) ?? null;
      setActiveStartPing({
        slotKey: alarmSlot.key,
        mode,
        itemType: resolvedItemType,
        title: alarmSlot.title,
        category: alarmSlot.category,
        startMs: alarmSlot.startMs,
        endMs: alarmSlot.endMs,
        durationMinutes:
          resolvedItemType === 'anchor'
            ? 0
            : Math.max(5, Math.round((alarmSlot.endMs - alarmSlot.startMs) / MS_PER_MIN)),
        blockId: alarmSlot.blockId,
        taskId: alarmSlot.taskId,
        routineId: alarmSlot.routineId,
        nextTitle: following?.title ?? null,
        nextStartMs: following?.startMs ?? null,
      });
    }
  }, [
    activeSurface,
    replayOnboarding,
    savingOnboarding,
    workspace,
    todayExecutionSlots,
    nowMs,
    focusSession?.blockId,
    activeStartPing,
    activeAlarm,
    useAnchoredDemoClock,
    persistExecutionSession,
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
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Incorrect email or password. Please check your details and try again.';
    }
    if (code === 'auth/weak-password') {
      return 'Please choose a stronger password (at least 6 characters).';
    }
    if (code === 'auth/account-exists-with-different-credential') {
      return 'An account already exists with this email using a different sign-in method (such as Google or Email).';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'This sign-in method is being enabled for this project. Use Google or Email & Password for now.';
    }
    if (code === 'auth/unauthorized-domain') {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Sign-in is not yet authorized for ${host}. Add it under Firebase Console → Authentication → Settings → Authorized domains.`;
    }
    if (code === 'auth/network-request-failed') {
      return 'Network error while reaching sign-in. Check your connection and try again.';
    }
    return (err as Error)?.message || fallback;
  };

  const buildSanitizedOnboardingPayload = (
    draft: OnboardingDraft,
    fallbackDisplayName: string | null | undefined,
    mergedHobbies: string[],
    mergedLikes: string[],
    mergedMotto: string | undefined
  ) => {
    const cleanStringList = (items: string[]) =>
      items
        .map((s) => s.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 12);
    const nowInstant = Date.now();
    return {
      displayName: (draft.displayName.trim() || fallbackDisplayName || 'Planner').slice(0, 80),
      ianaTimezone: draft.ianaTimezone || getBrowserTimezone(),
      persona: draft.persona,
      careerTitle: draft.careerTitle?.trim().slice(0, 80) || undefined,
      hobbies: cleanStringList(mergedHobbies),
      likes: cleanStringList(mergedLikes),
      motto: mergedMotto?.trim().slice(0, 180) || undefined,
      primaryGoal: draft.primaryGoal,
      usageStyle: draft.usageStyle,
      stressLevel: draft.stressLevel,
      wakeMinutes: draft.wakeMinutes,
      sleepMinutes: draft.sleepMinutes,
      morningRituals: draft.morningRituals.slice(0, 10),
      peakFocus: draft.peakFocus,
      bufferMinutes: draft.bufferMinutes,
      workStartMinutes: draft.workStartMinutes,
      workEndMinutes: draft.workEndMinutes,
      anchors: draft.anchors
        .filter((a) => a.enabled && a.title.trim())
        .slice(0, 10)
        .map((a) => ({
          title: a.title.trim().slice(0, 80),
          category: a.category,
          startTime: a.startTime,
          endTime: a.endTime,
        })),
      tasks: draft.tasks
        .filter((t) => t.title.trim())
        .slice(0, 8)
        .map((t) => ({
          title: t.title.trim().slice(0, 140),
          estimateMinutes: Math.min(480, Math.max(10, Math.round(t.estimateMinutes))),
          priority: t.priority,
          scheduledDateKey: t.scheduledDateKey,
          preferredStartTime: t.preferredStartTime,
        })),
      dateKey: formatLocalDateKey(nowInstant),
      nowMs: nowInstant,
    };
  };

  const completeAuthenticatedSignIn = async (
    user: User,
    providerLabel: string,
    explicitDisplayName?: string
  ): Promise<boolean> => {
    const localSnapshot = previewMode && workspace ? workspace : null;
    const { switchedAccount } = reconcileAccountStorageOwner(user.uid);
    if (switchedAccount) {
      resetAllUserStateInMemory();
    }

    const token = await user.getIdToken();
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
      const nowInstant = Date.now();
      const migrationPayload = {
        displayName: (
          explicitDisplayName?.trim() ||
          localSnapshot.user.displayName.trim() ||
          user.displayName ||
          'Planner'
        ).slice(0, 80),
        ianaTimezone: localSnapshot.user.ianaTimezone || tz,
        persona: localSnapshot.user.persona ?? 'WORKER',
        careerTitle:
          (identityProfile.careerRole || localSnapshot.user.careerTitle || '').trim().slice(0, 80) ||
          undefined,
        hobbies: identityProfile.hobbies
          .map((s) => s.trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 12),
        likes: identityProfile.likes
          .map((s) => s.trim().slice(0, 40))
          .filter(Boolean)
          .slice(0, 12),
        motto: identityProfile.motto?.trim().slice(0, 180) || undefined,
        primaryGoal: localSnapshot.user.primaryGoal ?? 'CALM_CONTROL',
        usageStyle: localSnapshot.user.usageStyle,
        stressLevel: localSnapshot.user.stressLevel ?? 'BUSY',
        wakeMinutes: localSnapshot.user.wakeMinutes ?? 450,
        sleepMinutes: localSnapshot.user.sleepMinutes ?? 1380,
        morningRituals: (localSnapshot.user.morningRituals ?? ['water']).slice(0, 10),
        peakFocus: localSnapshot.user.peakFocus ?? 'MORNING',
        bufferMinutes: localSnapshot.user.bufferMinutes ?? 10,
        workStartMinutes: localSnapshot.user.workStartMinutes ?? 480,
        workEndMinutes: localSnapshot.user.workEndMinutes ?? 1260,
        anchors: [
          ...localSnapshot.events.map((ev) => ({
            title: ev.title.trim().slice(0, 80),
            category: ev.category,
            startTime: formatDateHHMM(ev.startAt),
            endTime: formatDateHHMM(ev.endAt),
          })),
          ...(localSnapshot.routines ?? [])
            .filter((r) => r.isActive)
            .map((r) => ({
              title: r.title.trim().slice(0, 80),
              category: (r.category === 'MEAL' ? 'LUNCH' : 'BREAK') as EventCategory,
              startTime: formatMinutesToHHMM(r.startMinutes),
              endTime: formatMinutesToHHMM(Math.min(1435, r.startMinutes + r.durationMinutes)),
            })),
        ].slice(0, 10),
        tasks: localSnapshot.tasks
          .filter((t) => t.status !== 'COMPLETED' && t.status !== 'ARCHIVED')
          .slice(0, 8)
          .map((t) => {
            const pinnedBlock = localSnapshot.blocks.find(
              (b) => b.taskId === t.id && b.isLocked && b.status !== 'CANCELLED'
            );
            return {
              title: t.title.trim().slice(0, 140),
              estimateMinutes: Math.min(480, Math.max(10, Math.round(t.estimateMinutes))),
              priority: t.priority,
              scheduledDateKey: t.dueLocalDate ?? todayKey,
              ...(pinnedBlock ? { preferredStartTime: formatDateHHMM(pinnedBlock.startAt) } : {}),
            };
          }),
        dateKey: formatLocalDateKey(nowInstant),
        nowMs: nowInstant,
      };

      serverWorkspace = await apiRequest<WorkspaceState>('/api/onboarding/blueprint', {
        method: 'POST',
        token,
        body: migrationPayload,
      });
      toast.success(`Signed in with ${providerLabel} and synced your plan to the cloud!`);
    } else {
      toast.success(`Signed in with ${providerLabel}`);
    }

    try {
      window.localStorage.removeItem('prioritize_local_workspace_v1');
    } catch {
      // Ignore storage errors
    }
    clearTransientExecutionState();
    setIdentityProfile((prev) =>
      savePersonalIdentityProfile(buildCloudAuthoritativeIdentity(serverWorkspace.user, prev))
    );
    setFeedbackEntries(
      Array.isArray(serverWorkspace.executionFeedback)
        ? serverWorkspace.executionFeedback.map((fb) => ({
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
        : []
    );
    setFirebaseUser(user);
    setPreviewMode(false);
    setReplayOnboarding(false);
    setAuthModalOpen(false);
    setActiveSurface('app');
    setWorkspace(hydrateWorkspaceData(serverWorkspace));
    setLastSyncedAt(Date.now());
    return true;
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    setSavingOnboarding(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await completeAuthenticatedSignIn(cred.user, 'Google');
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Google Sign-In failed. Please try again.');
      setAuthError(msg);
      toast.error(msg);
    } finally {
      isSavingOnboardingRef.current = false;
      setSavingOnboarding(false);
      setAuthLoading(false);
    }
  };

  const handleFacebookSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    setSavingOnboarding(true);
    try {
      const cred = await signInWithPopup(auth, facebookAuthProvider);
      await completeAuthenticatedSignIn(cred.user, 'Facebook');
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Facebook Sign-In failed. Please try again.');
      setAuthError(msg);
      toast.error(msg);
    } finally {
      isSavingOnboardingRef.current = false;
      setSavingOnboarding(false);
      setAuthLoading(false);
    }
  };

  const handleEmailSignInOrSignUp = async (credentials: {
    displayName?: string;
    email: string;
    password: string;
    mode: 'signup' | 'signin';
  }) => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    setSavingOnboarding(true);
    try {
      const cred =
        credentials.mode === 'signup'
          ? await signUpWithEmailPassword(
              credentials.email,
              credentials.password,
              credentials.displayName?.trim() || undefined
            )
          : await signInWithEmailPassword(credentials.email, credentials.password);
      await completeAuthenticatedSignIn(
        cred.user,
        credentials.mode === 'signup' ? 'your new account' : 'Email',
        credentials.displayName
      );
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Could not complete email sign-in.');
      setAuthError(msg);
      toast.error(msg);
    } finally {
      isSavingOnboardingRef.current = false;
      setSavingOnboarding(false);
      setAuthLoading(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    try {
      await sendPasswordReset(email);
      toast.success('Password reset link sent to your email.');
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Could not send reset email.');
      setAuthError(msg);
      toast.error(msg);
    }
  };

  const handleSaveBlueprintWithGoogle = async (draft: OnboardingDraft): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    setSavingOnboarding(true);
    try {
      let activeUser = firebaseUser ?? auth.currentUser;
      if (!activeUser) {
        const cred = await signInWithPopup(auth, googleAuthProvider);
        activeUser = cred.user;
      }
      const token = await activeUser.getIdToken();
      idTokenRef.current = token;

      const currentIdentity = loadPersonalIdentityProfile(draft.persona);
      const mergedHobbies =
        draft.hobbies && draft.hobbies.length > 0 ? draft.hobbies : currentIdentity.hobbies;
      const mergedLikes =
        draft.likes && draft.likes.length > 0 ? draft.likes : currentIdentity.likes;
      const mergedMotto = draft.motto?.trim() || currentIdentity.motto;

      const payload = buildSanitizedOnboardingPayload(
        draft,
        activeUser.displayName,
        mergedHobbies,
        mergedLikes,
        mergedMotto
      );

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
      reconcileAccountStorageOwner(activeUser.uid);
      setIdentityProfile((prev) =>
        savePersonalIdentityProfile(buildCloudAuthoritativeIdentity(data.user, prev))
      );
      clearTransientExecutionState();
      setFirebaseUser(activeUser);
      setPreviewMode(false);
      setReplayOnboarding(false);
      setActiveSurface('app');
      setWorkspace(hydrateWorkspaceData(data));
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
      setSavingOnboarding(false);
      setAuthLoading(false);
    }
  };

  const handleSaveBlueprintWithFacebook = async (draft: OnboardingDraft): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    setSavingOnboarding(true);
    try {
      let activeUser = firebaseUser ?? auth.currentUser;
      if (!activeUser) {
        const cred = await signInWithPopup(auth, facebookAuthProvider);
        activeUser = cred.user;
      }
      reconcileAccountStorageOwner(activeUser.uid);
      const token = await activeUser.getIdToken();
      idTokenRef.current = token;

      const payload = buildSanitizedOnboardingPayload(
        draft,
        activeUser.displayName,
        draft.hobbies ?? [],
        draft.likes ?? [],
        draft.motto?.trim()
      );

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
      setIdentityProfile((prev) =>
        savePersonalIdentityProfile(buildCloudAuthoritativeIdentity(data.user, prev))
      );
      clearTransientExecutionState();
      setFirebaseUser(activeUser);
      setPreviewMode(false);
      setReplayOnboarding(false);
      setActiveSurface('app');
      setWorkspace(hydrateWorkspaceData(data));
      setActiveTab('home');
      setLastSyncedAt(Date.now());
      toast.success('Facebook connected & your day plan is saved!');
      return true;
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Could not sign in with Facebook.');
      setAuthError(msg);
      toast.error(msg);
      return false;
    } finally {
      isSavingOnboardingRef.current = false;
      setSavingOnboarding(false);
      setAuthLoading(false);
    }
  };

  const handleSaveBlueprintWithEmailPassword = async (
    draft: OnboardingDraft,
    credentials: { displayName?: string; email: string; password: string; mode: 'signup' | 'signin' }
  ): Promise<boolean> => {
    setAuthLoading(true);
    setAuthError(null);
    isSavingOnboardingRef.current = true;
    setSavingOnboarding(true);
    try {
      const desiredName = credentials.displayName?.trim() || draft.displayName.trim() || undefined;
      const cred =
        credentials.mode === 'signup'
          ? await signUpWithEmailPassword(credentials.email, credentials.password, desiredName)
          : await signInWithEmailPassword(credentials.email, credentials.password);

      const activeUser = cred.user;
      reconcileAccountStorageOwner(activeUser.uid);
      const token = await activeUser.getIdToken();
      idTokenRef.current = token;

      const payload = buildSanitizedOnboardingPayload(
        { ...draft, displayName: desiredName || draft.displayName },
        activeUser.displayName,
        draft.hobbies ?? [],
        draft.likes ?? [],
        draft.motto?.trim()
      );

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
      setIdentityProfile((prev) =>
        savePersonalIdentityProfile(buildCloudAuthoritativeIdentity(data.user, prev))
      );
      clearTransientExecutionState();
      setFirebaseUser(activeUser);
      setPreviewMode(false);
      setReplayOnboarding(false);
      setActiveSurface('app');
      setWorkspace(hydrateWorkspaceData(data));
      setActiveTab('home');
      setLastSyncedAt(Date.now());
      playSfx('complete');
      toast.success(
        credentials.mode === 'signup'
          ? 'Account created & your day plan is synced!'
          : 'Signed in & synced your plan!'
      );
      return true;
    } catch (err) {
      const msg = formatFirebaseAuthError(err, 'Could not complete email sign-in.');
      setAuthError(msg);
      toast.error(msg);
      return false;
    } finally {
      isSavingOnboardingRef.current = false;
      setSavingOnboarding(false);
      setAuthLoading(false);
    }
  };

  const handleStartBlueprintLocally = (
    draft: OnboardingDraft,
    options?: { forceLocal?: boolean }
  ) => {
    // If already signed in with Google/Email, persist to the cloud database unless user explicitly chose local fallback
    if (firebaseUser && !options?.forceLocal) {
      void handleSaveBlueprintWithGoogle(draft);
      return;
    }
    // Use real wall-clock time so mid-day/evening onboarding schedules new tasks ahead of NOW (never in the past)
    const nowInstant = Date.now();
    const blueprint = buildDayBlueprintFromOnboarding(draft, nowInstant);
    const hydrated = hydrateWorkspaceData(blueprint.workspace);

    clearTransientExecutionState();
    try {
      window.sessionStorage.removeItem('prioritize_onboarding_draft_v1');
      window.sessionStorage.removeItem('prioritize_onboarding_draft_v2');
      window.localStorage.setItem('prioritize_local_workspace_v1', JSON.stringify(hydrated));
    } catch {
      // Ignore storage errors
    }
    const baseIdentity = loadPersonalIdentityProfile(draft.persona);
    setIdentityProfile(
      savePersonalIdentityProfile({
        ...baseIdentity,
        careerRole: draft.careerTitle?.trim() || baseIdentity.careerRole,
        hobbies:
          draft.hobbies && draft.hobbies.length > 0
            ? draft.hobbies.slice(0, 12)
            : baseIdentity.hobbies,
        likes:
          draft.likes && draft.likes.length > 0 ? draft.likes.slice(0, 12) : baseIdentity.likes,
        motto: draft.motto?.trim() || baseIdentity.motto,
      })
    );
    setUseAnchoredDemoClock(false);
    setPreviewMode(true);
    setReplayOnboarding(false);
    setActiveSurface('app');
    setWorkspace(hydrated);
    setActiveTab('home');
    setLastSyncedAt(nowInstant);
    toast.success('Your day plan is ready!');
  };

  const handleSignOut = async () => {
    await signOut(auth);
    purgeAllUserScopedStorage();
    resetAllUserStateInMemory();
    idTokenRef.current = null;
    setWorkspace(null);
    setPreviewMode(false);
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

  const openRecoveryWithOptions = useCallback(
    (options: RecoveryOption[], triggerType: TriggerType) => {
      setRecoveryOptions(options);
      setRecoveryContext({ triggerType });
      setRecoveryOpen(true);
    },
    []
  );

  // --- ONBOARDING & SEEDING ---
  const handleLoadSampleDay = async () => {
    if (!isOnline) return;
    if (previewMode || !firebaseUser) {
      const todayStart = dateKeyToDayStartMs(formatLocalDateKey(Date.now()));
      setPreviewMode(true);
      setPreviewAnchorMinutes(590);
      setReplayOnboarding(false);
      setWorkspace(
        hydrateWorkspaceData(
          createSampleWorkspaceState(todayStart + 590 * MS_PER_MIN, getBrowserTimezone())
        )
      );
      setActiveTab('home');
      setLastSyncedAt(Date.now());
      toast.success('Sample workday loaded');
      return;
    }

    try {
      const token = await getFreshToken();
      const data = await apiRequest<WorkspaceState>('/api/workspace/seed-sample', {
        method: 'POST',
        token,
        body: { ianaTimezone: getBrowserTimezone() },
      });
      setReplayOnboarding(false);
      setWorkspace(hydrateWorkspaceData(data));
      setActiveTab('home');
      setLastSyncedAt(Date.now());
      toast.success('Sample workday loaded');
    } catch (err) {
      console.warn('[sample-day] seed failed:', err);
      toast.error((err as Error).message || 'Could not load sample workday right now.');
    }
  };

  // --- UNIVERSAL UNDO / REDO SNAPSHOT ENGINE & TASK EDITING ---
  const captureUndoSnapshot = useCallback(
    (
      ws: WorkspaceState,
      overrides?: Partial<{
        tasks: WorkspaceState['tasks'];
        blocks: WorkspaceState['blocks'];
        events: WorkspaceState['events'];
        habitLogs: NonNullable<WorkspaceState['habitLogs']>;
        completedEventIds: string[];
        missedRoutineKeys: string[];
        missedEventIds: string[];
      }>
    ): UndoableSnapshot => ({
      tasks: overrides?.tasks ?? ws.tasks,
      blocks: overrides?.blocks ?? ws.blocks,
      events: overrides?.events ?? ws.events,
      habitLogs: overrides?.habitLogs ?? ws.habitLogs ?? [],
      completedEventIds: overrides?.completedEventIds ?? Array.from(completedEventIds),
      missedRoutineKeys: overrides?.missedRoutineKeys ?? Array.from(missedRoutineKeys),
      missedEventIds: overrides?.missedEventIds ?? Array.from(missedEventIds),
    }),
    [completedEventIds, missedRoutineKeys, missedEventIds]
  );

  const syncSnapshotDiffToServer = useCallback(
    async (fromSnap: UndoableSnapshot, toSnap: UndoableSnapshot) => {
      if (previewMode || !firebaseUser || !isOnline) return;
      const fromTaskMap = new Map(fromSnap.tasks.map((t) => [t.id, t]));
      const toTaskMap = new Map(toSnap.tasks.map((t) => [t.id, t]));
      const upsertTasks = toSnap.tasks.filter((t) => {
        const prev = fromTaskMap.get(t.id);
        return !prev || JSON.stringify(prev) !== JSON.stringify(t);
      });
      const deleteTaskIds = fromSnap.tasks
        .filter((t) => !toTaskMap.has(t.id))
        .map((t) => t.id);

      const fromBlockMap = new Map(fromSnap.blocks.map((b) => [b.id, b]));
      const toBlockMap = new Map(toSnap.blocks.map((b) => [b.id, b]));
      const upsertBlocks = toSnap.blocks.filter((b) => {
        const prev = fromBlockMap.get(b.id);
        return !prev || JSON.stringify(prev) !== JSON.stringify(b);
      });
      const deleteBlockIds = fromSnap.blocks
        .filter((b) => !toBlockMap.has(b.id))
        .map((b) => b.id);

      const fromEventMap = new Map(fromSnap.events.map((e) => [e.id, e]));
      const toEventMap = new Map(toSnap.events.map((e) => [e.id, e]));
      const upsertEvents = toSnap.events.filter((e) => {
        const prev = fromEventMap.get(e.id);
        return !prev || JSON.stringify(prev) !== JSON.stringify(e);
      });
      const deleteEventIds = fromSnap.events
        .filter((e) => !toEventMap.has(e.id))
        .map((e) => e.id);

      if (
        upsertTasks.length === 0 &&
        deleteTaskIds.length === 0 &&
        upsertBlocks.length === 0 &&
        deleteBlockIds.length === 0 &&
        upsertEvents.length === 0 &&
        deleteEventIds.length === 0
      ) {
        return;
      }

      try {
        const token = await getFreshToken();
        await apiRequest('/api/workspace/restore-snapshot', {
          method: 'POST',
          token,
          body: {
            upsertTasks,
            deleteTaskIds,
            upsertBlocks,
            deleteBlockIds,
            upsertEvents,
            deleteEventIds,
          },
        });
      } catch {
        // Local undo/redo state already applied immediately
      }
    },
    [previewMode, firebaseUser, isOnline, getFreshToken]
  );

  const applyUndoSnapshot = useCallback(
    (target: UndoableSnapshot, currentForDiff: UndoableSnapshot) => {
      setWorkspace((prev) =>
        prev
          ? {
              ...prev,
              tasks: target.tasks,
              blocks: target.blocks,
              events: target.events,
              habitLogs: target.habitLogs,
            }
          : prev
      );
      setCompletedEventIds(new Set(target.completedEventIds));
      setMissedRoutineKeys(new Set(target.missedRoutineKeys));
      setMissedEventIds(new Set(target.missedEventIds));
      try {
        window.localStorage.setItem(
          'prioritize_completed_events_v1',
          JSON.stringify(target.completedEventIds)
        );
        window.localStorage.setItem(
          'prioritize_missed_routines_v1',
          JSON.stringify(target.missedRoutineKeys)
        );
        window.localStorage.setItem(
          'prioritize_missed_events_v1',
          JSON.stringify(target.missedEventIds)
        );
      } catch {
        // Ignore storage errors
      }
      void syncSnapshotDiffToServer(currentForDiff, target);
    },
    [syncSnapshotDiffToServer]
  );

  const handleUndo = useCallback(() => {
    if (!workspace) return;
    const stepped = stepUndo(undoHistory);
    if (!stepped) return;
    playSfx('undo');
    const currentSnap = captureUndoSnapshot(workspace);
    setUndoHistory(stepped.nextStack);
    applyUndoSnapshot(stepped.entry.before, currentSnap);
    toast.info(`Undid: ${stepped.entry.label}`, {
      action: {
        label: 'Redo',
        onClick: () => handleRedoRef.current(),
      },
    });
  }, [workspace, undoHistory, captureUndoSnapshot, applyUndoSnapshot]);

  const handleRedo = useCallback(() => {
    if (!workspace) return;
    const stepped = stepRedo(undoHistory);
    if (!stepped) return;
    const currentSnap = captureUndoSnapshot(workspace);
    setUndoHistory(stepped.nextStack);
    applyUndoSnapshot(stepped.entry.after, currentSnap);
    toast.success(`Redid: ${stepped.entry.label}`, {
      action: {
        label: 'Undo',
        onClick: () => handleUndoRef.current(),
      },
    });
  }, [workspace, undoHistory, captureUndoSnapshot, applyUndoSnapshot]);

  const handleUndoRef = useRef<() => void>(() => {});
  const handleRedoRef = useRef<() => void>(() => {});
  handleUndoRef.current = handleUndo;
  handleRedoRef.current = handleRedo;

  const recordUndoableChange = useCallback(
    (label: string, before: UndoableSnapshot, after: UndoableSnapshot) => {
      setUndoHistory((prev) => pushHistoryEntry(prev, { label, before, after }));
    },
    []
  );

  const handleEditTask = async (taskId: string, payload: TaskEditPayload) => {
    if (!workspace || !isOnline) return;
    const existingTask = workspace.tasks.find((t) => t.id === taskId);
    if (!existingTask) return;

    const beforeSnap = captureUndoSnapshot(workspace);
    const isTaskCompleted = existingTask.status === 'COMPLETED';
    const { nextBlocks, updatedBlock, createdBlock, reactivatedFromMissed } =
      applyTaskEditToBlocks({
        blocks: workspace.blocks,
        taskId,
        targetBlockId: payload.blockId ?? null,
        isTaskCompleted,
        estimateMinutes: payload.estimateMinutes,
        scheduledDateKey: payload.scheduledDateKey,
        startHHMM: payload.startHHMM,
        fallbackDateKey: todayKey,
        createNewBlock: ({ startAt, endAt, localWallStart }) => ({
          id: makeUuid(),
          taskId,
          startAt,
          endAt,
          originIanaTz: workspace.user.ianaTimezone,
          localWallStart,
          status: 'SCHEDULED',
          isLocked: false,
          scheduleVersion: workspace.user.scheduleVersion,
        }),
      });

    const activeEditedBlock = updatedBlock ?? createdBlock;
    const nextTaskStatus = isTaskCompleted
      ? 'COMPLETED'
      : activeEditedBlock
        ? 'SCHEDULED'
        : existingTask.status === 'MISSED'
          ? 'READY'
          : existingTask.status;

    const nextTasks = workspace.tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            title: payload.title,
            status: nextTaskStatus,
            priority: payload.priority,
            estimateMinutes: payload.estimateMinutes,
            remainingMinutes: isTaskCompleted ? 0 : payload.estimateMinutes,
            notes: payload.notes,
            dueLocalDate: payload.scheduledDateKey ?? t.dueLocalDate,
          }
        : t
    );

    if (activeEditedBlock) {
      const slotKey = `block:${activeEditedBlock.id}`;
      dismissedStartKeysRef.current.delete(slotKey);
      dismissedEndKeysRef.current.delete(slotKey);
      warnedEndKeysRef.current.delete(slotKey);

      const newStartMs = new Date(activeEditedBlock.startAt).getTime();
      const newEndMs = new Date(activeEditedBlock.endAt).getTime();
      if (
        focusSession?.blockId === activeEditedBlock.id &&
        !(nowMs >= newStartMs && nowMs < newEndMs)
      ) {
        setFocusSession(null);
      }
    }

    const afterSnap = captureUndoSnapshot(workspace, { tasks: nextTasks, blocks: nextBlocks });
    setWorkspace((prev) => (prev ? { ...prev, tasks: nextTasks, blocks: nextBlocks } : prev));
    recordUndoableChange(`Edited "${payload.title}"`, beforeSnap, afterSnap);

    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/tasks/${taskId}`, {
          method: 'PATCH',
          token,
          body: {
            title: payload.title,
            status: nextTaskStatus,
            priority: payload.priority,
            estimateMinutes: payload.estimateMinutes,
            remainingMinutes: isTaskCompleted ? 0 : payload.estimateMinutes,
            notes: payload.notes,
            dueLocalDate: payload.scheduledDateKey ?? existingTask.dueLocalDate,
          },
        });
        if (updatedBlock) {
          await apiRequest(`/api/blocks/${updatedBlock.id}`, {
            method: 'PATCH',
            token,
            body: {
              startAt: updatedBlock.startAt,
              endAt: updatedBlock.endAt,
              localWallStart: updatedBlock.localWallStart,
              status: updatedBlock.status,
            },
          });
        } else if (createdBlock) {
          const persisted = await apiRequest<{ id: string }>('/api/blocks', {
            method: 'POST',
            token,
            body: {
              taskId,
              startAt: createdBlock.startAt,
              endAt: createdBlock.endAt,
              localWallStart: createdBlock.localWallStart,
            },
          });
          if (persisted?.id && persisted.id !== createdBlock.id) {
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    blocks: prev.blocks.map((b) =>
                      b.id === createdBlock.id ? { ...b, id: persisted.id } : b
                    ),
                  }
                : prev
            );
          }
        }
      } catch (err) {
        console.warn('[Prioritize] Task edit sync failed:', err);
        toast.error('Saved locally, but server sync failed. Check your connection.');
      }
    }

    const editedStartMs = activeEditedBlock ? new Date(activeEditedBlock.startAt).getTime() : 0;
    const editedEndMs = activeEditedBlock ? new Date(activeEditedBlock.endAt).getTime() : 0;
    const isNowLive = Boolean(
      activeEditedBlock &&
        !isTaskCompleted &&
        nowMs >= editedStartMs &&
        nowMs < editedEndMs
    );

    const toastMessage = isNowLive
      ? `"${payload.title}" is now live on your timeline`
      : reactivatedFromMissed && activeEditedBlock
        ? `Rescheduled "${payload.title}" to ${formatTimeShort(editedStartMs)}`
        : `Updated "${payload.title}"`;

    toast.success(toastMessage, {
      action: {
        label: 'Undo',
        onClick: () => handleUndoRef.current(),
      },
    });
  };

  const handleQuickRescheduleTask = async (
    taskId: string,
    preset: QuickMovePreset,
    blockId?: string
  ) => {
    if (!workspace || !isOnline) return;
    const existingTask = workspace.tasks.find((t) => t.id === taskId);
    if (!existingTask || existingTask.status === 'COMPLETED') return;

    const existingBlock =
      (blockId ? workspace.blocks.find((b) => b.id === blockId) : undefined) ??
      workspace.blocks.find((b) => b.taskId === taskId && b.status !== 'CANCELLED') ??
      null;

    const slot = computeQuickRescheduleSlot({
      preset,
      nowMs,
      durationMinutes: existingTask.estimateMinutes,
      wakeMinutes: workspace.user.wakeMinutes ?? 420,
      sleepMinutes: workspace.user.sleepMinutes ?? 1380,
      currentBlock: existingBlock,
      blocks: workspace.blocks,
      events: workspace.events,
    });

    await handleEditTask(taskId, {
      title: existingTask.title,
      priority: existingTask.priority,
      estimateMinutes: existingTask.estimateMinutes,
      notes: existingTask.notes,
      scheduledDateKey: slot.scheduledDateKey,
      startHHMM: slot.startHHMM,
      blockId: existingBlock?.id,
    });
  };

  // --- RICH TASK META & NOTES ---
  const handleSaveTaskMeta = (taskId: string, nextMeta: RichTaskMeta) => {
    const updatedMap = saveTaskMetaEntry(taskId, nextMeta);
    setTaskMetaMap(updatedMap);
  };

  const handleUpdateTaskNotes = async (taskId: string, notes: string) => {
    if (!workspace || !isOnline) return;
    const beforeSnap = captureUndoSnapshot(workspace);
    const nextTasks = workspace.tasks.map((t) => (t.id === taskId ? { ...t, notes } : t));
    const afterSnap = captureUndoSnapshot(workspace, { tasks: nextTasks });
    setWorkspace({
      ...workspace,
      tasks: nextTasks,
    });
    recordUndoableChange('Updated task notes', beforeSnap, afterSnap);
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
    toast.success('Task notes updated', {
      action: {
        label: 'Undo',
        onClick: () => handleUndoRef.current(),
      },
    });
  };

  // Start any repeating task slot directly as a live countdown timer (strictly Focus Tasks only & time-gated)
  const handleStartRoutineSlot = useCallback(
    (slot: RoutineSlot, dateKey: string) => {
      if (!workspace) return;
      const slotItemType = classifyTimelineItemType({
        title: slot.title,
        kind: slot.kind,
        category: slot.category,
        explicitType: slot.itemType,
      });
      if (!shouldAllowFocusTimer(slotItemType)) {
        return;
      }

      const dayStartMs = dateKeyToDayStartMs(dateKey);
      const startMs = dayStartMs + slot.startMinutes * MS_PER_MIN;
      const endMs = startMs + slot.durationMinutes * MS_PER_MIN;

      if (!canStartTimelineItem({ startMs, endMs, isCompleted: false }, nowMs)) {
        if (nowMs < startMs) {
          toast.info(
            `"${slot.title}" starts at ${formatTimeShort(startMs)} — your alarm is armed and will start automatically when due.`
          );
        } else {
          toast.info(`"${slot.title}" already passed — check it in or move it to a new time.`);
        }
        return;
      }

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
        if (
          existingTask &&
          (!existingTask.subtasks || existingTask.subtasks.length === 0) &&
          slot.prepSteps &&
          slot.prepSteps.length > 0
        ) {
          const hydratedSubtasks = buildSubtasksFromPrepSteps(existingTask.id, slot.prepSteps);
          setWorkspace((prev) =>
            prev
              ? {
                  ...prev,
                  tasks: prev.tasks.map((t) =>
                    t.id === existingTask.id ? { ...t, subtasks: hydratedSubtasks } : t
                  ),
                }
              : prev
          );
        }
        const now = nowMs;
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
        subtasks: buildSubtasksFromPrepSteps(taskId, slot.prepSteps),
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

      const now = nowMs;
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
    [workspace, nowMs]
  );

  const handleCompleteRoutineSlot = useCallback(
    async (routineKey: string) => {
      if (!workspace || !isOnline) return;
      const lastColon = routineKey.lastIndexOf(':');
      if (lastColon <= 0) return;
      const routineId = routineKey.slice(0, lastColon);
      const localDate = routineKey.slice(lastColon + 1);

      const routineSlot = (workspace.routines ?? []).find((r) => r.id === routineId);
      const slotItemType = routineSlot
        ? classifyTimelineItemType({
            title: routineSlot.title,
            kind: routineSlot.kind,
            category: routineSlot.category,
            explicitType: routineSlot.itemType,
          })
        : 'routine';

      const alreadyCompleted = (workspace.habitLogs ?? []).some(
        (l) => l.routineId === routineId && l.localDate === localDate && l.completedCount > 0
      );

      const beforeSnap = captureUndoSnapshot(workspace);

      // Support gentle 1-tap toggle off when tapping an already-enjoyed routine
      if (alreadyCompleted) {
        const nextLogs = (workspace.habitLogs ?? []).filter(
          (l) => !(l.routineId === routineId && l.localDate === localDate)
        );
        const afterSnap = captureUndoSnapshot(workspace, { habitLogs: nextLogs });
        recordUndoableChange(
          routineSlot ? `Unmarked "${routineSlot.title}"` : 'Unmarked routine',
          beforeSnap,
          afterSnap
        );
        setWorkspace((prev) => (prev ? { ...prev, habitLogs: nextLogs } : prev));
        if (!previewMode && firebaseUser) {
          try {
            const token = await getFreshToken();
            await apiRequest('/api/habits/log', {
              method: 'POST',
              token,
              body: { routineId, localDate, completed: false },
            });
          } catch {
            // Keep optimistic local update if network blips
          }
        }
        return;
      }

      const newLog: HabitLog = {
        id: makeUuid(),
        habitId: null,
        routineId,
        localDate,
        completedCount: 1,
        completedAt: new Date().toISOString(),
      };

      const filteredLogs = (workspace.habitLogs ?? []).filter(
        (l) => !(l.routineId === routineId && l.localDate === localDate)
      );
      const nextLogs = [...filteredLogs, newLog];
      const nextMissedRoutines = Array.from(missedRoutineKeys).filter((k) => k !== routineKey);
      const afterSnap = captureUndoSnapshot(workspace, {
        habitLogs: nextLogs,
        missedRoutineKeys: nextMissedRoutines,
      });

      recordUndoableChange(
        routineSlot
          ? slotItemType === 'routine'
            ? `Enjoyed "${routineSlot.title}"`
            : `Completed "${routineSlot.title}"`
          : 'Completed routine',
        beforeSnap,
        afterSnap
      );

      setWorkspace((prev) => (prev ? { ...prev, habitLogs: nextLogs } : prev));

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

      setMissedRoutineKeys(new Set(nextMissedRoutines));
      try {
        window.localStorage.setItem(
          'prioritize_missed_routines_v1',
          JSON.stringify(nextMissedRoutines)
        );
      } catch {
        // Ignore storage issues
      }

      // Lifestyle routines stay calm: 1-tap gentle toggle only (no celebration modal or feedback popup)
      if (slotItemType === 'routine') {
        playSfx('complete');
        toast.success(routineSlot ? `Enjoyed ${routineSlot.title}` : 'Marked enjoyed', {
          action: {
            label: 'Undo',
            onClick: () => handleUndoRef.current(),
          },
        });
        return;
      }

      const routineEndMs = routineSlot
        ? dateKeyToDayStartMs(localDate) +
          (routineSlot.startMinutes + routineSlot.durationMinutes) * MS_PER_MIN
        : null;
      triggerCompletionCelebration({
        taskTitle: routineSlot?.title ?? 'Daily task',
        scheduledEndMs: routineEndMs,
      });
      toast.success('Banked as done!', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    },
    [
      workspace,
      isOnline,
      previewMode,
      firebaseUser,
      getFreshToken,
      missedRoutineKeys,
      captureUndoSnapshot,
      recordUndoableChange,
      triggerCompletionCelebration,
    ]
  );

  const handleMarkMissedRoutine = useCallback(
    (routineKey: string, title?: string) => {
      const nextArr = Array.from(new Set([...missedRoutineKeys, routineKey]));
      if (workspace) {
        recordUndoableChange(
          title ? `Set "${title}" aside` : 'Set routine aside',
          captureUndoSnapshot(workspace),
          captureUndoSnapshot(workspace, { missedRoutineKeys: nextArr })
        );
      }
      setMissedRoutineKeys(new Set(nextArr));
      try {
        window.localStorage.setItem('prioritize_missed_routines_v1', JSON.stringify(nextArr));
      } catch {
        // Ignore storage issues
      }
      toast.info(title ? `Set "${title}" aside for today` : 'Set aside for today', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    },
    [workspace, missedRoutineKeys, captureUndoSnapshot, recordUndoableChange]
  );

  const handleCompleteEvent = useCallback(
    (eventId: string, title: string, durationMinutes: number) => {
      const matchedEvent = workspace?.events.find((ev) => ev.id === eventId);
      const eventItemType = classifyTimelineItemType({
        title,
        kind: 'EVENT',
        category: matchedEvent?.category,
        explicitType: matchedEvent?.itemType,
      });
      const alreadyDone = completedEventIds.has(eventId);

      // Gentle 1-tap toggle off for lifestyle routines stored as legacy events
      if (alreadyDone && eventItemType === 'routine') {
        const nextCompleted = Array.from(completedEventIds).filter((id) => id !== eventId);
        if (workspace) {
          recordUndoableChange(
            `Unmarked "${title}"`,
            captureUndoSnapshot(workspace),
            captureUndoSnapshot(workspace, { completedEventIds: nextCompleted })
          );
        }
        setCompletedEventIds(new Set(nextCompleted));
        try {
          window.localStorage.setItem(
            'prioritize_completed_events_v1',
            JSON.stringify(nextCompleted)
          );
        } catch {
          // Ignore storage issues
        }
        return;
      }

      const nextCompleted = Array.from(new Set([...completedEventIds, eventId]));
      const nextMissed = Array.from(missedEventIds).filter((id) => id !== eventId);
      if (workspace) {
        recordUndoableChange(
          eventItemType === 'routine' ? `Enjoyed "${title}"` : `Completed "${title}"`,
          captureUndoSnapshot(workspace),
          captureUndoSnapshot(workspace, {
            completedEventIds: nextCompleted,
            missedEventIds: nextMissed,
          })
        );
      }
      setCompletedEventIds(new Set(nextCompleted));
      setMissedEventIds(new Set(nextMissed));
      try {
        window.localStorage.setItem(
          'prioritize_completed_events_v1',
          JSON.stringify(nextCompleted)
        );
        window.localStorage.setItem('prioritize_missed_events_v1', JSON.stringify(nextMissed));
      } catch {
        // Ignore storage issues
      }

      if (eventItemType === 'routine') {
        playSfx('complete');
        toast.success(`Enjoyed ${title}`, {
          action: {
            label: 'Undo',
            onClick: () => handleUndoRef.current(),
          },
        });
        return;
      }

      triggerCompletionCelebration({
        taskTitle: title,
        scheduledEndMs: matchedEvent ? new Date(matchedEvent.endAt).getTime() : null,
      });
      toast.success(`Completed "${title}"`, {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    },
    [
      workspace,
      completedEventIds,
      missedEventIds,
      captureUndoSnapshot,
      recordUndoableChange,
      triggerCompletionCelebration,
    ]
  );

  const handleMarkMissedEvent = useCallback(
    (eventId: string, title?: string) => {
      const nextArr = Array.from(new Set([...missedEventIds, eventId]));
      if (workspace) {
        recordUndoableChange(
          title ? `Set "${title}" aside` : 'Set item aside',
          captureUndoSnapshot(workspace),
          captureUndoSnapshot(workspace, { missedEventIds: nextArr })
        );
      }
      setMissedEventIds(new Set(nextArr));
      try {
        window.localStorage.setItem('prioritize_missed_events_v1', JSON.stringify(nextArr));
      } catch {
        // Ignore storage issues
      }
      toast.info(title ? `Set "${title}" aside for today` : 'Set aside for today', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    },
    [workspace, missedEventIds, captureUndoSnapshot, recordUndoableChange]
  );

  const handleDeleteEvent = useCallback(
    async (eventId: string) => {
      if (!workspace) return;
      playSfx('delete');
      const targetEv = workspace.events.find((e) => e.id === eventId);
      const beforeSnap = captureUndoSnapshot(workspace);
      const nextEvents = workspace.events.filter((e) => e.id !== eventId);
      const afterSnap = captureUndoSnapshot(workspace, { events: nextEvents });
      setWorkspace((prev) => (prev ? { ...prev, events: nextEvents } : prev));
      recordUndoableChange(
        targetEv ? `Removed "${targetEv.title}"` : 'Removed timeline item',
        beforeSnap,
        afterSnap
      );
      if (!previewMode && firebaseUser && isOnline) {
        try {
          const token = await getFreshToken();
          await apiRequest(`/api/events/${eventId}`, {
            method: 'DELETE',
            token,
          });
        } catch (err) {
          console.warn('[Prioritize] Event delete sync failed:', err);
          toast.error('Removed locally, but server sync failed.');
        }
      }
      toast.success('Removed from timeline', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    },
    [
      workspace,
      previewMode,
      firebaseUser,
      isOnline,
      getFreshToken,
      captureUndoSnapshot,
      recordUndoableChange,
    ]
  );

  const handleEditEvent = useCallback(
    async (eventId: string, payload: EventEditPayload) => {
      if (!workspace || !isOnline) return;
      const existing = workspace.events.find((e) => e.id === eventId);
      if (!existing) return;

      const startIso = combineDateAndTime(payload.dateKey, payload.startHHMM);
      const startMs = new Date(startIso).getTime();
      const endIso = new Date(startMs + Math.max(5, payload.durationMinutes) * MS_PER_MIN).toISOString();
      const updatedEvent: FixedEvent = {
        ...existing,
        title: payload.title.trim(),
        category: payload.category,
        startAt: startIso,
        endAt: endIso,
        localWallStart: payload.startHHMM,
      };

      const beforeSnap = captureUndoSnapshot(workspace);
      const nextEvents = applyEventEditToList(workspace.events, updatedEvent);
      const afterSnap = captureUndoSnapshot(workspace, { events: nextEvents });
      setWorkspace((prev) => (prev ? { ...prev, events: nextEvents } : prev));
      recordUndoableChange(`Edited event "${updatedEvent.title}"`, beforeSnap, afterSnap);

      if (!previewMode && firebaseUser) {
        try {
          const token = await getFreshToken();
          await apiRequest(`/api/events/${eventId}`, {
            method: 'PATCH',
            token,
            body: {
              title: updatedEvent.title,
              category: updatedEvent.category,
              startAt: updatedEvent.startAt,
              endAt: updatedEvent.endAt,
              originIanaTz: updatedEvent.originIanaTz,
              localWallStart: updatedEvent.localWallStart,
            },
          });
        } catch (err) {
          console.warn('[Prioritize] Event update sync failed:', err);
          toast.error(
            err instanceof Error ? err.message : 'Saved locally, but server sync failed.'
          );
          return;
        }
      }

      toast.success(`Updated "${updatedEvent.title}" · ${formatTimeShort(startMs)}`, {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    },
    [
      workspace,
      previewMode,
      firebaseUser,
      isOnline,
      getFreshToken,
      captureUndoSnapshot,
      recordUndoableChange,
    ]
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
    subtasks?: string[];
  }) => {
    if (!workspace || !isOnline) return;
    playSfx('create');
    const targetDateKey = payload.scheduledDateKey || todayKey;
    const dueLocalDate =
      payload.deadlineKind === 'LOCAL_DATE_EOD' ? targetDateKey : null;

    if (previewMode || !firebaseUser) {
      const taskId = makeUuid();
      const createdAtIso = new Date().toISOString();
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
        subtasks: (payload.subtasks ?? []).map((title, idx) => ({
          id: makeUuid(),
          taskId,
          title,
          isCompleted: false,
          sortOrder: idx,
        })),
        createdAt: createdAtIso,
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
            createdAt: createdAtIso,
          });
        } else {
          const targetDayStart = dateKeyToDayStartMs(targetDateKey);
          const scheduleAnchorMs =
            targetDateKey === todayKey
              ? nowMs
              : targetDayStart + workspace.user.workStartMinutes * MS_PER_MIN;
          const rawSleep = workspace.user.sleepMinutes ?? 1380;
          const rawWake = workspace.user.wakeMinutes ?? 420;
          const sameDaySleepCutoff = rawSleep <= rawWake ? 1410 : rawSleep;
          const effectiveSettings = {
            ...workspace.user,
            workEndMinutes: Math.max(
              workspace.user.workEndMinutes,
              sameDaySleepCutoff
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
            nextBlocks = [
              ...nextBlocks,
              ...edf.placedBlocks.map((b) => ({ ...b, createdAt: createdAtIso })),
            ];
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
      if (targetDateKey > todayKey) {
        openContextualAuth('schedule_future');
      } else {
        maybePromptFirstMomentumAuth();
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

  // --- CREATE FIXED EVENT / APPOINTMENT (CONNECTED ACROSS HOME, CALENDAR & SCHEDULED) ---
  const handleCreateEvent = async (payload: {
    title: string;
    category: EventCategory;
    dateKey: string;
    startTime: string;
    durationMinutes: number;
    notes?: string;
  }) => {
    if (!workspace || !isOnline) return;
    playSfx('create');
    const startIso = combineDateAndTime(payload.dateKey, payload.startTime);
    const startMs = new Date(startIso).getTime();
    const endMs = startMs + Math.max(5, payload.durationMinutes) * MS_PER_MIN;
    const endIso = new Date(endMs).toISOString();
    const originIanaTz = workspace.user.ianaTimezone;

    if (previewMode || !firebaseUser) {
      const newEvent: FixedEvent = {
        id: makeUuid(),
        title: payload.title.trim(),
        category: payload.category,
        startAt: startIso,
        endAt: endIso,
        originIanaTz,
        localWallStart: payload.startTime,
        isLocked: true,
        createdAt: new Date().toISOString(),
      };
      const beforeSnap = captureUndoSnapshot(workspace);
      const nextEvents = [...workspace.events, newEvent].sort(
        (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime()
      );
      const afterSnap = captureUndoSnapshot(workspace, { events: nextEvents });
      recordUndoableChange(`Added event "${newEvent.title}"`, beforeSnap, afterSnap);
      setWorkspace((prev) => (prev ? { ...prev, events: nextEvents } : prev));
      const dayLabel = payload.dateKey === todayKey ? 'Today' : payload.dateKey;
      toast.success(`Event scheduled for ${dayLabel}`, {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
      // Psychological Promise Land trigger: right after adding a new fixed event, invite guest to save it
      setAuthPromptReason('add_event');
      pendingGuestActionRef.current = null;
      setAuthModalOpen(true);
      return;
    }

    const token = await getFreshToken();
    await apiRequest('/api/events', {
      method: 'POST',
      token,
      idempotencyKey: makeUuid(),
      body: {
        title: payload.title.trim(),
        category: payload.category,
        startAt: startIso,
        endAt: endIso,
        originIanaTz,
        localWallStart: payload.startTime,
      },
    });
    await refreshFromServer();
    const dayLabel = payload.dateKey === todayKey ? 'Today' : payload.dateKey;
    toast.success(`Event scheduled for ${dayLabel}`);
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
      const blockCreatedAt = new Date().toISOString();
      setWorkspace({
        ...workspace,
        tasks: workspace.tasks.map((t) =>
          t.id === taskId ? { ...t, status: 'SCHEDULED', dueLocalDate: targetDateKey } : t
        ),
        blocks: [
          ...workspace.blocks,
          ...edf.placedBlocks.map((b) => ({ ...b, createdAt: blockCreatedAt })),
        ],
      });
      toast.success(
        `Scheduled "${task.title}" at ${formatTimeShort(edf.placedBlocks[0].startAt)}`
      );
      if (targetDateKey > todayKey) {
        openContextualAuth('schedule_future');
      }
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

      const blockStartMs = new Date(blk.startAt).getTime();
      const blockEndMs = new Date(blk.endAt).getTime();
      if (
        !canStartTimelineItem(
          {
            startMs: blockStartMs,
            endMs: blockEndMs,
            isCompleted: blk.status === 'COMPLETED' || task.status === 'COMPLETED',
            isMissed: blk.status === 'MISSED',
          },
          nowMs
        )
      ) {
        if (nowMs < blockStartMs) {
          toast.info(
            `"${task.title}" starts at ${formatTimeShort(blockStartMs)} — your alarm is armed and will start automatically when due.`
          );
        } else {
          toast.info(`"${task.title}" already passed — check it in or move it to a new time.`);
        }
        return;
      }

      const now = nowMs;
      const blockDurationMins = Math.max(1, Math.round((blockEndMs - blockStartMs) / MS_PER_MIN));
      const isLiveInWindow = now >= blockStartMs && now < blockEndMs;
      const liveRemainingMins = isLiveInWindow
        ? Math.max(1, Math.ceil((blockEndMs - now) / MS_PER_MIN))
        : null;
      const durationMinutes =
        liveRemainingMins ?? (task.remainingMinutes > 0 ? task.remainingMinutes : blockDurationMins);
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
    [workspace, focusSession, nowMs]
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

    // Apply optimistic completion immediately & record reversible Undo entry
    const beforeSnap = captureUndoSnapshot(workspace);
    const nextBlocks = workspace.blocks.map((b) =>
      b.id === blockId ? { ...b, status: 'COMPLETED' as const } : b
    );
    const nextTasks = workspace.tasks.map((t) =>
      t.id === taskId ? { ...t, status: 'COMPLETED' as const, remainingMinutes: 0 } : t
    );
    const afterSnap = captureUndoSnapshot(workspace, { blocks: nextBlocks, tasks: nextTasks });
    recordUndoableChange(
      completedTask ? `Completed "${completedTask.title}"` : 'Completed task',
      beforeSnap,
      afterSnap
    );

    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            blocks: nextBlocks,
            tasks: nextTasks,
          }
        : prev
    );
    triggerCompletionCelebration({
      taskTitle: completedTask?.title ?? 'Task',
      scheduledEndMs: completedBlk ? new Date(completedBlk.endAt).getTime() : null,
    });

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
      maybePromptFirstMomentumAuth();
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

  const handleMarkMissedBlock = async (blockId: string) => {
    if (!workspace) return;
    const blk = workspace.blocks.find((b) => b.id === blockId);
    if (!blk) return;
    const task = workspace.tasks.find((t) => t.id === blk.taskId);

    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            blocks: prev.blocks.map((b) =>
              b.id === blockId ? { ...b, status: 'MISSED' } : b
            ),
          }
        : prev
    );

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

    toast.info(`Set "${task?.title ?? 'Task'}" aside for today`);
  };

  const persistExecutionFeedbackToServer = useCallback(
    async (entry: TaskFeedbackEntry) => {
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
    },
    [previewMode, firebaseUser, isOnline, getFreshToken]
  );

  const handleRecordMissedReason = useCallback(
    (payload: {
      title: string;
      startMs: number;
      durationMinutes: number;
      reason: string;
      customNote: string;
      taskId?: string;
      blockId?: string;
    }) => {
      const memoryText = formatMissedReasonMemoryText(
        payload.title,
        payload.startMs,
        payload.reason,
        payload.customNote
      ).slice(0, 240);

      const newFact: SyncedMemoryFact = {
        id: makeUuid(),
        category: 'RHYTHM',
        text: memoryText,
        createdAt: new Date().toISOString(),
      };
      setWorkspace((prev) =>
        prev ? { ...prev, memoryFacts: [newFact, ...(prev.memoryFacts ?? [])] } : prev
      );

      const learningEntry: TaskFeedbackEntry = {
        id: makeUuid(),
        taskId: payload.taskId ?? null,
        taskTitle: payload.title,
        plannedMinutes: Math.max(5, payload.durationMinutes),
        actualMinutes: 0,
        completedStatus: 'DEFERRED',
        startTiming: 'LATE',
        difficulty: payload.reason === 'Low energy' ? 'LOW_ENERGY' : 'WAITING',
        note: [payload.reason, payload.customNote].filter(Boolean).join(' — '),
        recordedAt: new Date().toISOString(),
      };
      setFeedbackEntries(saveExecutionFeedbackEntry(learningEntry));
      void persistExecutionFeedbackToServer(learningEntry);

      if (!previewMode && firebaseUser && isOnline) {
        void (async () => {
          try {
            const token = await getFreshToken();
            await apiRequest('/api/memory-facts', {
              method: 'POST',
              token,
              body: {
                category: 'RHYTHM',
                text: memoryText,
              },
            });
          } catch {
            // Local workspace memory already updated immediately
          }
        })();
      }
    },
    [previewMode, firebaseUser, isOnline, getFreshToken, persistExecutionFeedbackToServer]
  );

  // --- APPLY RECOVERY & UNDO ---
  const handleUndoDecision = async (decisionId: string) => {
    if (!isOnline) return;
    if (previewMode || !firebaseUser) {
      let restored = false;
      setWorkspace((prev) => {
        if (!prev) return prev;
        const rec = prev.decisionRecords.find((d) => d.id === decisionId);
        if (!rec || rec.undoneAt || !rec.previousSnapshot) return prev;
        restored = true;
        return {
          ...prev,
          blocks: rec.previousSnapshot.blocks,
          user: { ...prev.user, scheduleVersion: prev.user.scheduleVersion + 1 },
          decisionRecords: prev.decisionRecords.map((d) =>
            d.id === decisionId ? { ...d, undoneAt: new Date().toISOString() } : d
          ),
        };
      });
      if (restored) {
        playSfx('undo');
        toast.success('Previous schedule restored');
      }
      return;
    }

    const token = await getFreshToken();
    await apiRequest(`/api/decisions/${decisionId}/undo`, {
      method: 'POST',
      token,
    });
    await refreshFromServer();
    playSfx('undo');
    toast.success('Previous schedule restored');
  };

  const handleApplyRecovery = async (
    option: RecoveryOption,
    contextOverride?: {
      triggerType: TriggerType;
      focusTaskId?: string;
      updatedRemaining?: number;
    }
  ) => {
    const effectiveContext = contextOverride ?? recoveryContext;
    if (!workspace || !effectiveContext || !isOnline) return;
    setApplyingRecovery(true);
    try {
      if (previewMode || !firebaseUser) {
        const beforeSnap = captureUndoSnapshot(workspace);
        const decisionId = makeUuid();
        const newDecision: DecisionRecord = {
          id: decisionId,
          triggerType: effectiveContext.triggerType,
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

        const nextTasks =
          effectiveContext.focusTaskId && effectiveContext.updatedRemaining
            ? workspace.tasks.map((t) =>
                t.id === effectiveContext.focusTaskId
                  ? { ...t, remainingMinutes: effectiveContext.updatedRemaining! }
                  : t
              )
            : workspace.tasks;

        const nextWorkspace: WorkspaceState = {
          ...workspace,
          user: { ...workspace.user, scheduleVersion: workspace.user.scheduleVersion + 1 },
          blocks: option.proposedBlocks,
          tasks: nextTasks,
          decisionRecords: [newDecision, ...workspace.decisionRecords],
        };

        const afterSnap = captureUndoSnapshot(nextWorkspace);
        recordUndoableChange('Schedule rescue', beforeSnap, afterSnap);
        setWorkspace(nextWorkspace);

        setRecoveryOpen(false);
        setFocusExpanded(false);
        toast.success('Schedule rescued cleanly', {
          description: option.explanation.whatChanged,
          action: {
            label: 'Undo',
            onClick: () => handleUndoRef.current(),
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
          triggerType: effectiveContext.triggerType,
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
            effectiveContext.focusTaskId && effectiveContext.updatedRemaining
              ? {
                  taskId: effectiveContext.focusTaskId,
                  remainingMinutes: effectiveContext.updatedRemaining,
                }
              : undefined,
        },
      });

      setRecoveryOpen(false);
      setFocusExpanded(false);
      await refreshFromServer();
      toast.success('Schedule rescued cleanly', {
        description: option.explanation.whatChanged,
        action: {
          label: 'Undo',
          onClick: () => void handleUndoDecision(res.decisionId),
        },
      });
    } catch (err) {
      toast.error((err as Error).message || 'Could not apply schedule rescue');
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
    playSfx('delete');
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

  const openContextualAuth = useCallback(
    (reason: AuthPromptReason = 'default', onContinueLocal?: () => void) => {
      setAuthPromptReason(reason);
      pendingGuestActionRef.current = onContinueLocal ?? null;
      setAuthModalOpen(true);
    },
    []
  );

  const maybePromptFirstMomentumAuth = useCallback(() => {
    if (firebaseUser && !previewMode) return;
    if (useAnchoredDemoClock) return;
    if (momentumSavePromptShownRef.current) return;
    momentumSavePromptShownRef.current = true;
    try {
      window.sessionStorage?.setItem('prioritize_guest_momentum_prompted', '1');
    } catch {
      // Ignore storage quota / private mode restrictions
    }
    openContextualAuth('first_momentum');
  }, [firebaseUser, previewMode, useAnchoredDemoClock, openContextualAuth]);

  const handleContinueAuthLocally = useCallback(() => {
    setAuthModalOpen(false);
    const deferred = pendingGuestActionRef.current;
    pendingGuestActionRef.current = null;
    deferred?.();
  }, []);

  // --- OPTIONAL ADD-ONS & TOOLS HANDLERS ---
  const openCharlieHub = useCallback(
    (tab: 'talk' | 'habits' | 'routines' | 'insights' = 'talk') => {
      if (!firebaseUser && tab === 'talk') {
        openContextualAuth('charlie_blue', () => {
          setCharlieTab(tab);
          setJarvisOpen(true);
        });
        return;
      }
      setCharlieTab(tab);
      setJarvisOpen(true);
    },
    [firebaseUser, openContextualAuth]
  );

  const handleOpenProTool = (tool: ProToolId) => {
    if (tool === 'jarvis') openCharlieHub('talk');
    else if (tool === 'habits') openCharlieHub('habits');
    else if (tool === 'routines') openCharlieHub('routines');
    else if (tool === 'insights') openCharlieHub('insights');
  };

  const handleCreateHabit = async (payload: {
    title: string;
    category: HabitCategory;
    daysOfWeek: number[];
    targetPerDay: number;
    reminderMinutes?: number | null;
    durationMinutes?: number | null;
    goalDays?: number | null;
  }) => {
    if (!workspace) return;
    const encodedIcon = encodeHabitIconMeta('flame', payload.durationMinutes, payload.goalDays);
    const reminderMinutes =
      typeof payload.reminderMinutes === 'number' && Number.isFinite(payload.reminderMinutes)
        ? Math.max(0, Math.min(1439, Math.round(payload.reminderMinutes)))
        : null;

    const localHabit: Habit = {
      id: makeUuid(),
      title: payload.title,
      category: payload.category,
      icon: encodedIcon,
      targetPerDay: payload.targetPerDay,
      daysOfWeek: payload.daysOfWeek,
      reminderMinutes,
      durationMinutes: payload.durationMinutes ?? null,
      goalDays: payload.goalDays ?? null,
      isActive: true,
      sortOrder: (workspace.habits ?? []).length,
    };
    setWorkspace((prev) =>
      prev ? { ...prev, habits: [...(prev.habits ?? []), localHabit] } : prev
    );
    const apiBody = {
      title: payload.title,
      category: payload.category,
      icon: encodedIcon,
      daysOfWeek: payload.daysOfWeek,
      targetPerDay: payload.targetPerDay,
      reminderMinutes,
    };
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/habits', { method: 'POST', token, body: apiBody });
        await refreshFromServer();
      } catch {
        enqueueOfflineMutation({ path: '/api/habits', method: 'POST', body: apiBody });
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
    if (slot.prepSteps && slot.prepSteps.length > 0) {
      saveRoutinePrepSteps(created.id, slot.title, slot.prepSteps);
    }
    if (
      (slot.dayOverrides && Object.keys(slot.dayOverrides).length > 0) ||
      (slot.excludedDates && slot.excludedDates.length > 0)
    ) {
      saveRoutineScheduleRules(created.id, slot.title, {
        dayOverrides: slot.dayOverrides,
        excludedDates: slot.excludedDates,
      });
    }
    setWorkspace((prev) =>
      prev ? { ...prev, routines: [...(prev.routines ?? []), created] } : prev
    );
    if (!previewMode && firebaseUser) {
      const {
        prepSteps: _localPrepSteps,
        dayOverrides: _localOverrides,
        excludedDates: _localExcluded,
        ...apiBody
      } = slot;
      try {
        const token = await getFreshToken();
        await apiRequest('/api/routines', { method: 'POST', token, body: apiBody });
        await refreshFromServer();
      } catch {
        enqueueOfflineMutation({ path: '/api/routines', method: 'POST', body: apiBody });
      }
    }
    toast.success(
      slot.prepSteps && slot.prepSteps.length > 0
        ? `Added "${slot.title}" with ${slot.prepSteps.length} prep-steps`
        : `Added routine "${slot.title}"`
    );
  };

  const handleUpdateRoutine = async (id: string, updates: Partial<Omit<RoutineSlot, 'id'>>) => {
    if (!workspace) return;
    const existingSlot = (workspace.routines ?? []).find((r) => r.id === id);
    const nextTitle = updates.title ?? existingSlot?.title ?? '';
    if (updates.prepSteps !== undefined) {
      saveRoutinePrepSteps(id, nextTitle, updates.prepSteps);
    }
    if (
      updates.dayOverrides !== undefined ||
      updates.excludedDates !== undefined ||
      updates.title !== undefined
    ) {
      saveRoutineScheduleRules(id, nextTitle, {
        dayOverrides:
          updates.dayOverrides !== undefined ? updates.dayOverrides : existingSlot?.dayOverrides,
        excludedDates:
          updates.excludedDates !== undefined ? updates.excludedDates : existingSlot?.excludedDates,
      });
    }
    if (
      updates.startMinutes !== undefined ||
      updates.durationMinutes !== undefined ||
      updates.dayOverrides !== undefined ||
      updates.excludedDates !== undefined
    ) {
      const todayRoutineKey = `${id}:${todayKey}`;
      if (missedRoutineKeys.has(todayRoutineKey)) {
        const nextArr = Array.from(missedRoutineKeys).filter((k) => k !== todayRoutineKey);
        setMissedRoutineKeys(new Set(nextArr));
        try {
          window.localStorage.setItem('prioritize_missed_routines_v1', JSON.stringify(nextArr));
        } catch {
          // Ignore storage quota errors
        }
      }
      dismissedStartKeysRef.current.delete(`routine:${todayRoutineKey}`);
      dismissedEndKeysRef.current.delete(`routine:${todayRoutineKey}`);
      warnedEndKeysRef.current.delete(`routine:${todayRoutineKey}`);
      persistExecutionSession();
    }
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            routines: (prev.routines ?? []).map((r) => (r.id === id ? { ...r, ...updates } : r)),
          }
        : prev
    );
    const {
      prepSteps: _localPrepSteps,
      dayOverrides: _localOverrides,
      excludedDates: _localExcluded,
      ...apiUpdates
    } = updates;
    if (!previewMode && firebaseUser && Object.keys(apiUpdates).length > 0) {
      try {
        const token = await getFreshToken();
        await apiRequest(`/api/routines/${id}`, { method: 'PATCH', token, body: apiUpdates });
      } catch {
        enqueueOfflineMutation({ path: `/api/routines/${id}`, method: 'PATCH', body: apiUpdates });
      }
    }
  };

  const handleDeleteRoutine = async (id: string) => {
    if (!workspace) return;
    playSfx('delete');
    const existingSlot = (workspace.routines ?? []).find((r) => r.id === id);
    removeRoutinePrepSteps(id, existingSlot?.title);
    removeRoutineScheduleRules(id, existingSlot?.title);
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
    const newSlots: RoutineSlot[] = preset.slots.map((s, idx) => {
      const id = makeUuid();
      const analysis = analyzeRoutineDifficultyAndPrepSteps(
        {
          title: s.title,
          category: s.category,
          durationMinutes: s.durationMinutes,
          startMinutes: s.startMinutes,
        },
        feedbackEntries,
        learningSummary
      );
      const autoPrep = analysis.shouldAutoPopulate
        ? analysis.suggestedSteps.map((step) => step.title)
        : undefined;
      if (autoPrep && autoPrep.length > 0) {
        saveRoutinePrepSteps(id, s.title, autoPrep);
      }
      return {
        id,
        ...s,
        sortOrder: idx,
        prepSteps: autoPrep,
      };
    });
    setWorkspace((prev) => (prev ? { ...prev, routines: newSlots } : prev));
    if (!previewMode && firebaseUser) {
      try {
        const token = await getFreshToken();
        await apiRequest('/api/routines', {
          method: 'PUT',
          token,
          body: {
            routines: preset.slots.map((s, idx) => ({ ...s, sortOrder: idx })),
          },
        });
        await refreshFromServer();
      } catch {
        // Keep optimistic local timetable
      }
    }
    const autoCount = newSlots.filter((s) => (s.prepSteps?.length ?? 0) > 0).length;
    toast.success(
      autoCount > 0
        ? `Loaded "${preset.name}" · Auto-added prep-steps to ${autoCount} high-difficulty ${autoCount === 1 ? 'slot' : 'slots'}`
        : `Loaded "${preset.name}" timetable`
    );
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

  const handleApplyJarvisAction = async (action: JarvisProposedAction) => {
    if (!workspace) return;
    if (action.type === 'CREATE_TASK') {
      const inbox = workspace.projects.find((p) => p.isInbox) ?? workspace.projects[0];
      await handleCreateTask({
        title: action.payload.title,
        notes: 'Added via Charlie Blue',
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
    const targetTask = workspace.tasks.find((t) => t.id === taskId);
    const beforeSnap = captureUndoSnapshot(workspace);
    const nextTasks = workspace.tasks.map((t) =>
      t.id === taskId ? { ...t, status: 'COMPLETED' as const, remainingMinutes: 0 } : t
    );
    const nextBlocks = workspace.blocks.map((b) =>
      b.taskId === taskId ? { ...b, status: 'COMPLETED' as const } : b
    );
    const afterSnap = captureUndoSnapshot(workspace, { tasks: nextTasks, blocks: nextBlocks });
    recordUndoableChange(
      targetTask ? `Completed "${targetTask.title}"` : 'Completed task',
      beforeSnap,
      afterSnap
    );
    setWorkspace((prev) => (prev ? { ...prev, tasks: nextTasks, blocks: nextBlocks } : prev));
    if (previewMode || !firebaseUser) {
      toast.success('Task completed', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
      maybePromptFirstMomentumAuth();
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
      toast.success('Task completed', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    } catch {
      enqueueOfflineMutation({
        path: `/api/tasks/${taskId}`,
        method: 'PATCH',
        body: { status: 'COMPLETED', remainingMinutes: 0 },
      });
      toast.info('Saved offline. Will sync automatically.');
    }
  };

  const handleClearTaskFromTimeline = async (taskId: string, blockId?: string) => {
    if (!workspace) return;
    const targetTask = workspace.tasks.find((t) => t.id === taskId);
    const matchingBlocks = workspace.blocks.filter(
      (b) =>
        b.taskId === taskId &&
        b.status !== 'CANCELLED' &&
        b.status !== 'COMPLETED' &&
        (!blockId || b.id === blockId)
    );
    if (matchingBlocks.length === 0 && !targetTask) return;

    const beforeSnap = captureUndoSnapshot(workspace);
    const matchingIds = new Set(matchingBlocks.map((b) => b.id));
    const nextBlocks = workspace.blocks.map((b) =>
      matchingIds.has(b.id) ? { ...b, status: 'CANCELLED' as const } : b
    );
    const stillHasActiveBlock = nextBlocks.some(
      (b) => b.taskId === taskId && (b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS')
    );
    const nextTasks = workspace.tasks.map((t) =>
      t.id === taskId && !stillHasActiveBlock
        ? { ...t, status: 'INBOX' as const, dueLocalDate: null }
        : t
    );
    const afterSnap = captureUndoSnapshot(workspace, { tasks: nextTasks, blocks: nextBlocks });
    recordUndoableChange(
      targetTask ? `Cleared "${targetTask.title}" from timeline` : 'Cleared task from timeline',
      beforeSnap,
      afterSnap
    );
    if (focusSession && matchingIds.has(focusSession.blockId)) {
      setFocusSession(null);
      setFocusExpanded(false);
    }
    setWorkspace((prev) => (prev ? { ...prev, tasks: nextTasks, blocks: nextBlocks } : prev));

    if (previewMode || !firebaseUser) {
      toast.success('Cleared from timeline · Saved in Inbox', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
      return;
    }

    try {
      const token = await getFreshToken();
      for (const blk of matchingBlocks) {
        await apiRequest(`/api/blocks/${blk.id}`, {
          method: 'PATCH',
          token,
          body: { status: 'CANCELLED' },
        });
      }
      if (!stillHasActiveBlock) {
        await apiRequest(`/api/tasks/${taskId}`, {
          method: 'PATCH',
          token,
          body: { status: 'INBOX', dueLocalDate: null },
        });
      }
      await refreshFromServer();
      toast.success('Cleared from timeline · Saved in Inbox', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    } catch {
      for (const blk of matchingBlocks) {
        enqueueOfflineMutation({
          path: `/api/blocks/${blk.id}`,
          method: 'PATCH',
          body: { status: 'CANCELLED' },
        });
      }
      if (!stillHasActiveBlock) {
        enqueueOfflineMutation({
          path: `/api/tasks/${taskId}`,
          method: 'PATCH',
          body: { status: 'INBOX', dueLocalDate: null },
        });
      }
      toast.info('Cleared on device. Will sync when reconnected.');
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!workspace) return;
    playSfx('delete');
    const targetTask = workspace.tasks.find((t) => t.id === taskId);
    const beforeSnap = captureUndoSnapshot(workspace);
    const nextTasks = workspace.tasks.filter((t) => t.id !== taskId);
    const nextBlocks = workspace.blocks.filter((b) => b.taskId !== taskId);
    const afterSnap = captureUndoSnapshot(workspace, { tasks: nextTasks, blocks: nextBlocks });
    recordUndoableChange(
      targetTask ? `Deleted "${targetTask.title}"` : 'Deleted task',
      beforeSnap,
      afterSnap
    );
    setWorkspace((prev) => (prev ? { ...prev, tasks: nextTasks, blocks: nextBlocks } : prev));
    if (previewMode || !firebaseUser) {
      toast.success('Task removed', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
      return;
    }
    try {
      const token = await getFreshToken();
      await apiRequest(`/api/tasks/${taskId}`, { method: 'DELETE', token });
      await refreshFromServer();
      toast.success('Task removed', {
        action: {
          label: 'Undo',
          onClick: () => handleUndoRef.current(),
        },
      });
    } catch {
      enqueueOfflineMutation({ path: `/api/tasks/${taskId}`, method: 'DELETE' });
      toast.info('Task removed on device. Will sync when reconnected.');
    }
  };

  const handleUpdateSettings = async (updates: {
    displayName?: string;
    careerTitle?: string;
    bio?: string;
    avatarUrl?: string;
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
      new Notification('Prioritize Reminder', {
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
      schemaVersion: 'prioritize-v1.0',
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
      purgeAllUserScopedStorage();
      resetAllUserStateInMemory();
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
    purgeAllUserScopedStorage();
    resetAllUserStateInMemory();
    idTokenRef.current = null;
    setWorkspace(null);
    toast.success('Account and all schedule data deleted');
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
    if (!firebaseUser) {
      openContextualAuth('charlie_blue');
      return;
    }
    setLiveVoiceOpen(true);
  }, [firebaseUser, openContextualAuth]);

  // Respectful once-per-session exit-intent save prompt for guests exploring their Promise Land
  useEffect(() => {
    if (firebaseUser || !previewMode || !workspace?.user.hasCompletedOnboarding) return;
    const armedAt = Date.now() + 8000;
    const handleMouseLeave = (e: MouseEvent) => {
      if (exitSavePromptShownRef.current) return;
      if (Date.now() < armedAt) return;
      if (e.clientY <= 4 && !authModalOpen && !captureOpen && !jarvisOpen && !liveVoiceOpen) {
        exitSavePromptShownRef.current = true;
        openContextualAuth('exit_save');
      }
    };
    document.addEventListener('mouseleave', handleMouseLeave);
    return () => document.removeEventListener('mouseleave', handleMouseLeave);
  }, [
    firebaseUser,
    previewMode,
    workspace?.user.hasCompletedOnboarding,
    authModalOpen,
    captureOpen,
    jarvisOpen,
    liveVoiceOpen,
    openContextualAuth,
  ]);


  const shouldShowOnboarding =
    replayOnboarding ||
    savingOnboarding ||
    (!firebaseUser && !previewMode) ||
    (Boolean(workspace) && !workspace!.user.hasCompletedOnboarding);

  // Resolve active background focus session against current workspace
  const activeFocusBlock = focusSession
    ? (workspace?.blocks ?? []).find((b) => b.id === focusSession.blockId && b.status !== 'COMPLETED') ?? null
    : null;
  const activeFocusTask = activeFocusBlock
    ? (workspace?.tasks ?? []).find((t) => t.id === activeFocusBlock.taskId) ?? null
    : null;
  const effectiveFocusSession = activeFocusBlock && activeFocusTask ? focusSession : null;
  const focusSecondsLeft = effectiveFocusSession
    ? computeFocusRemainingSeconds(effectiveFocusSession, focusNowMs)
    : 0;
  const isShowingFullFocus = Boolean(effectiveFocusSession && focusExpanded);

  const detailTask = detailTaskTarget
    ? (workspace?.tasks ?? []).find((t) => t.id === detailTaskTarget.taskId) ?? null
    : null;
  const detailBlock = detailTaskTarget
    ? (detailTaskTarget.blockId
        ? (workspace?.blocks ?? []).find((b) => b.id === detailTaskTarget.blockId) ?? null
        : (workspace?.blocks ?? []).find((b) => b.taskId === detailTaskTarget.taskId && b.status !== 'CANCELLED') ?? null)
    : null;
  const detailProject = detailTask
    ? (workspace?.projects ?? []).find((p) => p.id === detailTask.projectId) ?? null
    : null;
  const detailMeta = detailTask
    ? getTaskMeta(taskMetaMap, detailTask.id, detailTask.title)
    : null;

  const isCurvedPurpleHeader = activeTab === 'home' && !isShowingFullFocus;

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
    dismissedStartKeysRef.current.add(`block:${currentAlarm.blockId}`);
    dismissedEndKeysRef.current.add(`block:${currentAlarm.blockId}`);
    persistExecutionSession();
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
      if (payload.reflectionNote) {
        handleRecordMissedReason({
          title: currentAlarm.taskTitle,
          startMs: currentAlarm.blockStartMs ?? nowMs,
          durationMinutes: currentAlarm.plannedMinutes,
          reason: payload.reflectionNote,
          customNote: '',
          taskId: currentAlarm.taskId,
          blockId: currentAlarm.blockId,
        });
      }
      await handleCheckInRecover(currentAlarm.blockId);
      toast.info('Pick a new time for later today.');
    } else {
      if (payload.reflectionNote) {
        handleRecordMissedReason({
          title: currentAlarm.taskTitle,
          startMs: currentAlarm.blockStartMs ?? nowMs,
          durationMinutes: currentAlarm.plannedMinutes,
          reason: payload.reflectionNote,
          customNote: '',
          taskId: currentAlarm.taskId,
          blockId: currentAlarm.blockId,
        });
      }
      await handleMarkMissedBlock(currentAlarm.blockId);
    }
  };


  return {
    firebaseUser, authReady, authLoading, authError,
    previewMode, workspace, workspaceLoading, workspaceLoadError, lastSyncedAt,
    activeSurface, openPromoWebsite, openAppSurface,
    replayOnboarding, setReplayOnboarding, shouldShowOnboarding,
    themePreference, resolvedTheme, setThemePreference, toggleQuickTheme, isOnline,
    activeTab, setActiveTab,
    paywallOpen, setPaywallOpen, paywallReason, setPaywallReason,
    checkoutUrl, setCheckoutUrl, stripeConfigured, hasBillingPortal, entitlements,
    jarvisOpen, setJarvisOpen, jarvisInitialPrompt, setJarvisInitialPrompt,
    charlieTab, setCharlieTab, openCharlieHub,
    authModalOpen, setAuthModalOpen, authPromptReason, openContextualAuth, handleContinueAuthLocally,
    liveVoiceOpen, setLiveVoiceOpen,
    habitsSheetOpen, setHabitsSheetOpen,
    routineBuilderOpen, setRoutineBuilderOpen,
    insightsSheetOpen, setInsightsSheetOpen,
    legalSheet, setLegalSheet,
    feedbackOpen, setFeedbackOpen,
    installModalOpen, setInstallModalOpen,
    captureOpen, setCaptureOpen,
    captureProjectId, setCaptureProjectId,
    captureDateKey, setCaptureDateKey,
    captureStartTime, setCaptureStartTime,
    shortcutsOpen, setShortcutsOpen,
    recoveryOpen, setRecoveryOpen, recoveryOptions, applyingRecovery,
    focusExpanded, setFocusExpanded, focusNowMs,
    activeFocusBlock, activeFocusTask, effectiveFocusSession,
    focusSecondsLeft, isShowingFullFocus, isCurvedPurpleHeader,
    activeAlarm, setActiveAlarm, activeStartPing, setActiveStartPing,
    dismissedStartKeysRef, dismissedEndKeysRef, snoozedUntilRef, persistExecutionSession,
    completionCelebration, handleDismissCelebration,
    charlieScheduleContext, todayExecutionSlots,
    detailTaskTarget, setDetailTaskTarget, detailTask, detailBlock, detailProject, detailMeta,
    editingEventId, setEditingEventId,
    editingEvent: editingEventId
      ? (workspace?.events ?? []).find((e) => e.id === editingEventId) ?? null
      : null,
    pendingFeedbackTarget, setPendingFeedbackTarget,
    feedbackEntries, learningSummary, identityProfile, devicePhysics,
    taskMetaMap, capacity, elapsedUnconfirmed,
    completedRoutineKeys, completedEventIds, missedRoutineKeys, missedEventIds,
    nowMs, todayKey, pushPermission, pushSubscribed,
    canUndo: canUndoHistory(undoHistory),
    canRedo: canRedoHistory(undoHistory),
    undoLabel: peekUndoLabel(undoHistory),
    redoLabel: peekRedoLabel(undoHistory),
    handleUndo, handleRedo,
    getBrowserTimezone, getFreshToken, refreshFromServer,
    handleGoogleSignIn, handleFacebookSignIn, handleEmailSignInOrSignUp,
    handleSendPasswordReset,
    handleSaveBlueprintWithGoogle, handleSaveBlueprintWithFacebook,
    handleSaveBlueprintWithEmailPassword, handleStartBlueprintLocally,
    handleSignOut, handleLoadSampleDay,
    openCaptureSheet, openLiveVoiceModal, openRecoveryFlow, openRecoveryWithOptions,
    handleStartFocus, handleStartRoutineSlot, handleToggleFocusPause,
    handleSelectFocusSubtask, handleCompleteBlock, handleTriggerAlarmNow,
    handleToggleSubtask, handleAddSubtask,
    handleCompleteRoutineSlot, handleMarkMissedRoutine,
    handleCompleteEvent, handleMarkMissedEvent, handleMarkMissedBlock,
    handleRecordMissedReason, handleDeleteEvent, handleEditEvent, handleUpdateSettings,
    handleCheckInRecover, handleScheduleTaskForDate, handlePlanTaskToday,
    handleCompleteTask, handleClearTaskFromTimeline, handleDeleteTask, handleCreateProject, handleDeleteProject,
    handleCreateTask, handleCreateEvent, handleSaveTaskMeta,
    handleUpdateTaskNotes, handleEditTask, handleQuickRescheduleTask, handleApplyRecovery,
    handleStartCheckout, handleOpenBillingPortal,
    handleSendJarvisCommand, handleApplyJarvisAction,
    handleCreateHabit, handleToggleHabitToday, handleDeleteHabit,
    handleCreateRoutine, handleUpdateRoutine, handleDeleteRoutine,
    handleApplyRoutinePreset, handleSubmitFeedback,
    handleEnablePush, handleTestPush, handleOpenProTool,
    handleExportJson, handleDeleteAccount,
    handleUpdateIdentityProfile, handleSnoozeAlarm,
    handleSaveTaskFeedback, handleSubmitAlarmReflection,
  };
}

export type PrioritizeAppController = ReturnType<typeof usePrioritizeApp>;
