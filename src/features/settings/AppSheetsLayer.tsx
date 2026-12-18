import React, { Suspense, useEffect, useState } from 'react';
import { BottomSheet } from '../../components/primitives/BottomSheet';
import { getContextualAuthCopy } from '../../domain/guestAuthPrompt';
import type { FixedEvent, Project, ScheduleBlock, Task } from '../../domain/types';
import type { RichTaskMeta } from '../../domain/taskMeta';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';
import { lazyWithRetry } from '../../lib/lazyWithRetry';

function useHasEverOpened(isOpen: boolean): boolean {
  const [everOpened, setEverOpened] = useState(isOpen);
  useEffect(() => {
    if (isOpen) setEverOpened(true);
  }, [isOpen]);
  return isOpen || everOpened;
}

const QuickCaptureSheet = lazyWithRetry(() =>
  import('../../components/screens/QuickCaptureSheet').then((m) => ({
    default: m.QuickCaptureSheet,
  }))
);
const TaskDetailSheet = lazyWithRetry(() =>
  import('../../components/screens/TaskDetailSheet').then((m) => ({
    default: m.TaskDetailSheet,
  }))
);
const EventEditSheet = lazyWithRetry(() =>
  import('../timeline/EventEditSheet').then((m) => ({
    default: m.EventEditSheet,
  }))
);
const RecoverySheet = lazyWithRetry(() =>
  import('../../components/screens/RecoverySheet').then((m) => ({
    default: m.RecoverySheet,
  }))
);
const PaywallSheet = lazyWithRetry(() =>
  import('../../components/PaywallSheet').then((m) => ({ default: m.PaywallSheet }))
);
const HabitsProSheet = lazyWithRetry(() =>
  import('../../components/screens/HabitsProSheet').then((m) => ({
    default: m.HabitsProSheet,
  }))
);
const RoutineBuilderSheet = lazyWithRetry(() =>
  import('../../components/screens/RoutineBuilderSheet').then((m) => ({
    default: m.RoutineBuilderSheet,
  }))
);
const AnalyticsView = lazyWithRetry(() =>
  import('../../components/screens/AnalyticsView').then((m) => ({
    default: m.AnalyticsView,
  }))
);
const TaskFeedbackSheet = lazyWithRetry(() =>
  import('../../components/TaskFeedbackSheet').then((m) => ({
    default: m.TaskFeedbackSheet,
  }))
);
const LegalSheet = lazyWithRetry(() =>
  import('../../components/LegalAndFeedbackSheets').then((m) => ({
    default: m.LegalSheet,
  }))
);
const FeedbackSheet = lazyWithRetry(() =>
  import('../../components/LegalAndFeedbackSheets').then((m) => ({
    default: m.FeedbackSheet,
  }))
);
const InstallPrioritizeModal = lazyWithRetry(() =>
  import('../../components/InstallPrioritizeModal').then((m) => ({
    default: m.InstallPrioritizeModal,
  }))
);
const AuthAccountModal = lazyWithRetry(() =>
  import('../../components/AuthAccountModal').then((m) => ({
    default: m.AuthAccountModal,
  }))
);

const SHORTCUT_ITEMS: ReadonlyArray<{ keys: string[]; label: string }> = [
  { keys: ['N'], label: 'Add a new task or event' },
  { keys: ['Ctrl / ⌘', 'Z'], label: 'Undo last edit, delete, or completion' },
  { keys: ['Ctrl / ⌘', 'Shift', 'Z'], label: 'Redo undone change' },
  { keys: ['1'], label: "Go to Today's plan" },
  { keys: ['2'], label: 'Go to Calendar' },
  { keys: ['3'], label: 'Go to Waiting List & Next 7 Days' },
  { keys: ['4'], label: 'Go to Dashboard' },
  { keys: ['←', '→', '↑', '↓'], label: 'Move between dates in Calendar' },
  { keys: ['T'], label: 'Jump to Today in Calendar' },
  { keys: ['Space'], label: 'Pause or resume active Focus timer' },
  { keys: ['Esc'], label: 'Close any open window' },
  { keys: ['?'], label: 'Open this shortcuts guide' },
];

interface CachedTaskDetail {
  task: Task | null;
  block: ScheduleBlock | null;
  project: Project | null;
  meta: RichTaskMeta | null;
}

interface AppSheetsLayerProps {
  app: PrioritizeAppController;
}

export const AppSheetsLayer: React.FC<AppSheetsLayerProps> = ({ app }) => {
  const workspace = app.workspace;

  const mountCapture = useHasEverOpened(app.captureOpen);
  const detailOpen = Boolean(app.detailTaskTarget && app.detailTask);
  const mountDetail = useHasEverOpened(detailOpen);
  const eventEditOpen = Boolean(app.editingEvent);
  const mountEventEdit = useHasEverOpened(eventEditOpen);
  const mountRecovery = useHasEverOpened(app.recoveryOpen);
  const mountPaywall = useHasEverOpened(app.paywallOpen);
  const mountHabits = useHasEverOpened(app.habitsSheetOpen);
  const mountRoutines = useHasEverOpened(app.routineBuilderOpen);
  const mountInsights = useHasEverOpened(app.insightsSheetOpen);
  const mountLegal = useHasEverOpened(app.legalSheet.open);
  const mountFeedback = useHasEverOpened(app.feedbackOpen);
  const mountInstall = useHasEverOpened(app.installModalOpen);
  const mountAuth = useHasEverOpened(app.authModalOpen);

  // Cache the last open task/event in state via effect so closing animations stay smooth
  // without mutating refs during render.
  const [cachedDetail, setCachedDetail] = useState<CachedTaskDetail>({
    task: app.detailTask,
    block: app.detailBlock,
    project: app.detailProject,
    meta: app.detailMeta,
  });
  useEffect(() => {
    if (app.detailTask) {
      setCachedDetail({
        task: app.detailTask,
        block: app.detailBlock,
        project: app.detailProject,
        meta: app.detailMeta,
      });
    }
  }, [app.detailTask, app.detailBlock, app.detailProject, app.detailMeta]);

  const [cachedEvent, setCachedEvent] = useState<FixedEvent | null>(app.editingEvent);
  useEffect(() => {
    if (app.editingEvent) {
      setCachedEvent(app.editingEvent);
    }
  }, [app.editingEvent]);

  if (!workspace) return null;

  const activeOrLastDetail: CachedTaskDetail = app.detailTask
    ? {
        task: app.detailTask,
        block: app.detailBlock,
        project: app.detailProject,
        meta: app.detailMeta,
      }
    : cachedDetail;
  const activeOrLastEvent = app.editingEvent ?? cachedEvent;
  const authCopy = mountAuth
    ? getContextualAuthCopy(app.authPromptReason, app.workspace?.user.displayName)
    : null;

  return (
    <>
      {mountCapture && (
        <Suspense fallback={null}>
          <QuickCaptureSheet
            open={app.captureOpen}
            onClose={() => {
              app.setCaptureOpen(false);
              app.setCaptureProjectId(undefined);
              app.setCaptureDateKey(undefined);
              app.setCaptureStartTime(undefined);
            }}
            projects={workspace.projects}
            todayKey={app.todayKey}
            isOnline={app.isOnline}
            defaultProjectId={app.captureProjectId}
            defaultDateKey={app.captureDateKey}
            defaultStartTime={app.captureStartTime}
            onCreateTask={app.handleCreateTask}
            onCreateEvent={app.handleCreateEvent}
          />
        </Suspense>
      )}

      {mountDetail && activeOrLastDetail.task && (
        <Suspense fallback={null}>
          <TaskDetailSheet
            open={detailOpen}
            onClose={() => app.setDetailTaskTarget(null)}
            task={activeOrLastDetail.task}
            block={activeOrLastDetail.block}
            project={activeOrLastDetail.project}
            meta={activeOrLastDetail.meta}
            nowMs={app.nowMs}
            isOnline={app.isOnline}
            onSaveMeta={app.handleSaveTaskMeta}
            onUpdateNotes={app.handleUpdateTaskNotes}
            onEditTask={app.handleEditTask}
            onQuickReschedule={app.handleQuickRescheduleTask}
            onToggleSubtask={app.handleToggleSubtask}
            onAddSubtask={app.handleAddSubtask}
            onStartFocus={(blockId) => {
              app.setDetailTaskTarget(null);
              app.handleStartFocus(blockId);
            }}
            onNeedMoreTime={(taskId) => {
              app.setDetailTaskTarget(null);
              const t = workspace.tasks.find((item) => item.id === taskId);
              app.openRecoveryFlow({
                triggerType: 'OVERRUN',
                triggerReason: `${t?.title ?? 'This task'} needs +30m around your busy times.`,
                focusTaskId: taskId,
                extraMinutesNeeded: 30,
              });
            }}
            onClearFromTimeline={(taskId, blockId) => {
              app.setDetailTaskTarget(null);
              void app.handleClearTaskFromTimeline(taskId, blockId);
            }}
            onDeleteTask={(taskId) => {
              app.setDetailTaskTarget(null);
              void app.handleDeleteTask(taskId);
            }}
          />
        </Suspense>
      )}

      {mountEventEdit && activeOrLastEvent && (
        <Suspense fallback={null}>
          <EventEditSheet
            open={eventEditOpen}
            onClose={() => app.setEditingEventId(null)}
            event={activeOrLastEvent}
            todayKey={app.todayKey}
            isOnline={app.isOnline}
            isCompleted={app.completedEventIds.has(activeOrLastEvent.id)}
            onSave={app.handleEditEvent}
            onComplete={app.handleCompleteEvent}
            onDelete={(eventId) => {
              void app.handleDeleteEvent(eventId);
            }}
          />
        </Suspense>
      )}

      {mountRecovery && (
        <Suspense fallback={null}>
          <RecoverySheet
            open={app.recoveryOpen}
            onClose={() => app.setRecoveryOpen(false)}
            options={app.recoveryOptions}
            isOnline={app.isOnline}
            applying={app.applyingRecovery}
            onApplyOption={app.handleApplyRecovery}
          />
        </Suspense>
      )}

      {mountPaywall && (
        <Suspense fallback={null}>
          <PaywallSheet
            open={app.paywallOpen}
            onClose={() => {
              app.setPaywallOpen(false);
              app.setPaywallReason(null);
              app.setCheckoutUrl(null);
            }}
            entitlements={app.entitlements}
            stripeConfigured={app.stripeConfigured}
            hasBillingPortal={app.hasBillingPortal}
            isSignedIn={Boolean(app.firebaseUser)}
            reason={app.paywallReason}
            checkoutUrl={app.checkoutUrl}
            onStartCheckout={app.handleStartCheckout}
            onOpenPortal={app.handleOpenBillingPortal}
            onSignIn={app.handleGoogleSignIn}
          />
        </Suspense>
      )}

      {mountHabits && (
        <Suspense fallback={null}>
          <HabitsProSheet
            open={app.habitsSheetOpen}
            onClose={() => app.setHabitsSheetOpen(false)}
            todayKey={app.todayKey}
            habits={workspace.habits ?? []}
            habitLogs={workspace.habitLogs ?? []}
            persona={workspace.user.persona}
            isOnline={app.isOnline}
            onCreateHabit={app.handleCreateHabit}
            onToggleHabitToday={app.handleToggleHabitToday}
            onDeleteHabit={app.handleDeleteHabit}
          />
        </Suspense>
      )}

      {mountRoutines && (
        <Suspense fallback={null}>
          <RoutineBuilderSheet
            open={app.routineBuilderOpen}
            onClose={() => app.setRoutineBuilderOpen(false)}
            routines={workspace.routines ?? []}
            habits={workspace.habits ?? []}
            habitLogs={workspace.habitLogs ?? []}
            focusSessions={workspace.focusSessions ?? []}
            wakeMinutes={workspace.user.wakeMinutes}
            todayKey={app.todayKey}
            isOnline={app.isOnline}
            feedbackEntries={app.feedbackEntries}
            learningSummary={app.learningSummary}
            onCreateRoutine={app.handleCreateRoutine}
            onUpdateRoutine={app.handleUpdateRoutine}
            onDeleteRoutine={app.handleDeleteRoutine}
            onApplyPreset={app.handleApplyRoutinePreset}
          />
        </Suspense>
      )}

      {mountInsights && (
        <BottomSheet
          open={app.insightsSheetOpen}
          onClose={() => app.setInsightsSheetOpen(false)}
          title="Your 30-Day Progress"
          subtitle="Your streak, last 7 days, and how long tasks really take."
          maxWidthClass="lg:max-w-[680px]"
        >
          <Suspense fallback={null}>
            <AnalyticsView
              workspace={workspace}
              capacity={app.capacity}
              todayKey={app.todayKey}
              feedbackEntries={app.feedbackEntries}
              onOpenJarvisAudit={() => {
                app.setInsightsSheetOpen(false);
                app.setJarvisInitialPrompt(
                  'Review my schedule and tell me where I am losing time'
                );
                app.openCharlieHub('talk');
              }}
              onOpenHabitsInPlan={() => {
                app.setInsightsSheetOpen(false);
                app.openCharlieHub('habits');
              }}
            />
          </Suspense>
        </BottomSheet>
      )}

      {app.pendingFeedbackTarget && (
        <Suspense fallback={null}>
          <TaskFeedbackSheet
            target={app.pendingFeedbackTarget}
            onClose={() => app.setPendingFeedbackTarget(null)}
            onSubmit={app.handleSaveTaskFeedback}
          />
        </Suspense>
      )}

      {mountLegal && (
        <Suspense fallback={null}>
          <LegalSheet
            open={app.legalSheet.open}
            initialTab={app.legalSheet.tab}
            onClose={() => app.setLegalSheet((prev) => ({ ...prev, open: false }))}
          />
        </Suspense>
      )}

      {mountFeedback && (
        <Suspense fallback={null}>
          <FeedbackSheet
            open={app.feedbackOpen}
            onClose={() => app.setFeedbackOpen(false)}
            currentScreen={app.activeTab}
            onSubmitFeedback={app.handleSubmitFeedback}
          />
        </Suspense>
      )}

      {mountInstall && (
        <Suspense fallback={null}>
          <InstallPrioritizeModal
            open={app.installModalOpen}
            onClose={() => app.setInstallModalOpen(false)}
          />
        </Suspense>
      )}

      {mountAuth && authCopy && (
        <Suspense fallback={null}>
          <AuthAccountModal
            open={app.authModalOpen}
            onClose={() => app.setAuthModalOpen(false)}
            title={authCopy.title}
            subtitle={authCopy.subtitle}
            badgeText={authCopy.badgeText}
            signingIn={app.authLoading}
            authError={app.authError}
            onGoogleAuth={async () => {
              await app.handleGoogleSignIn();
            }}
            onFacebookAuth={async () => {
              await app.handleFacebookSignIn();
            }}
            onEmailAuth={async (creds) => {
              await app.handleEmailSignInOrSignUp(creds);
            }}
            onForgotPassword={app.handleSendPasswordReset}
            onContinueWithoutAccount={
              !app.firebaseUser ? app.handleContinueAuthLocally : undefined
            }
            continueWithoutAccountLabel={authCopy.dismissLabel}
          />
        </Suspense>
      )}

      {app.shortcutsOpen && (
        <BottomSheet
          open={app.shortcutsOpen}
          onClose={() => app.setShortcutsOpen(false)}
          title="Keyboard Shortcuts"
          subtitle="Move around Prioritize quickly from your keyboard."
          maxWidthClass="lg:max-w-[460px]"
        >
          <div className="divide-y divide-[#F0EFFA]">
            {SHORTCUT_ITEMS.map((item) => (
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
      )}
    </>
  );
};
