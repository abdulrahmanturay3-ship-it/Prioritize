import { useState } from 'react';
import type { NavTab } from '../components/AppShell';
import type { CompletionCelebrationEvent } from '../domain/sfxFeedback';
import type { TaskFeedbackTarget } from '../components/TaskFeedbackSheet';
import type { AuthPromptReason } from '../domain/guestAuthPrompt';
import type { RecoveryOption, TriggerType } from '../domain/types';

export interface LegalSheetState {
  open: boolean;
  tab: 'privacy' | 'terms';
}

export interface DetailTaskTarget {
  taskId: string;
  blockId?: string;
}

export interface RecoveryContextState {
  triggerType: TriggerType;
  focusTaskId?: string;
  updatedRemaining?: number;
}

/**
 * Encapsulates navigation tab and modal/sheet overlay state so UI chrome toggles
 * stay decoupled from workspace data fetching and domain mutations.
 */
export function useAppOverlayState() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [paywallReason, setPaywallReason] = useState<string | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [hasBillingPortal, setHasBillingPortal] = useState(false);
  const [jarvisOpen, setJarvisOpen] = useState(false);
  const [charlieTab, setCharlieTab] = useState<'talk' | 'habits' | 'routines' | 'insights'>('talk');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authPromptReason, setAuthPromptReason] = useState<AuthPromptReason>('default');
  const [completionCelebration, setCompletionCelebration] =
    useState<CompletionCelebrationEvent | null>(null);
  const [jarvisInitialPrompt, setJarvisInitialPrompt] = useState<string | null>(null);
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [habitsSheetOpen, setHabitsSheetOpen] = useState(false);
  const [routineBuilderOpen, setRoutineBuilderOpen] = useState(false);
  const [insightsSheetOpen, setInsightsSheetOpen] = useState(false);
  const [legalSheet, setLegalSheet] = useState<LegalSheetState>({
    open: false,
    tab: 'privacy',
  });
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureProjectId, setCaptureProjectId] = useState<string | undefined>(undefined);
  const [captureDateKey, setCaptureDateKey] = useState<string | undefined>(undefined);
  const [captureStartTime, setCaptureStartTime] = useState<string | undefined>(undefined);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [replayOnboarding, setReplayOnboarding] = useState(false);
  const [detailTaskTarget, setDetailTaskTarget] = useState<DetailTaskTarget | null>(null);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [pendingFeedbackTarget, setPendingFeedbackTarget] =
    useState<TaskFeedbackTarget | null>(null);

  // Recovery sheet state
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [recoveryOptions, setRecoveryOptions] = useState<RecoveryOption[]>([]);
  const [recoveryContext, setRecoveryContext] = useState<RecoveryContextState | null>(null);
  const [applyingRecovery, setApplyingRecovery] = useState(false);

  return {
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
  };
}
