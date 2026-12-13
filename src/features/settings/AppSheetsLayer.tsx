import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { BottomSheet } from '../../components/primitives/BottomSheet';
import { FeedbackSheet, LegalSheet } from '../../components/LegalAndFeedbackSheets';
import { InstallPrioritizeModal } from '../../components/InstallPrioritizeModal';
import { AuthAccountModal } from '../../components/AuthAccountModal';
import { getContextualAuthCopy } from '../../domain/guestAuthPrompt';
import { EventEditSheet } from '../timeline/EventEditSheet';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';

function useHasEverOpened(isOpen: boolean): boolean {
  const [everOpened, setEverOpened] = useState(isOpen);
  useEffect(() => {
    if (isOpen) setEverOpened(true);
  }, [isOpen]);
  return isOpen || everOpened;
}

const QuickCaptureSheet = lazy(() =>
  import('../../components/screens/QuickCaptureSheet').then((m) => ({
    default: m.QuickCaptureSheet,
  }))
);
const TaskDetailSheet = lazy(() =>
  import('../../components/screens/TaskDetailSheet').then((m) => ({
    default: m.TaskDetailSheet,
  }))
);
const RecoverySheet = lazy(() =>
  import('../../components/screens/RecoverySheet').then((m) => ({
    default: m.RecoverySheet,
  }))
);
const PaywallSheet = lazy(() =>
  import('../../components/PaywallSheet').then((m) => ({ default: m.PaywallSheet }))
);
const HabitsProSheet = lazy(() =>
  import('../../components/screens/HabitsProSheet').then((m) => ({
    default: m.HabitsProSheet,
  }))
);
const RoutineBuilderSheet = lazy(() =>
  import('../../components/screens/RoutineBuilderSheet').then((m) => ({
    default: m.RoutineBuilderSheet,
  }))
);
const AnalyticsView = lazy(() =>
  import('../../components/screens/AnalyticsView').then((m) => ({
    default: m.AnalyticsView,
  }))
);
const TaskFeedbackSheet = lazy(() =>
  import('../../components/TaskFeedbackSheet').then((m) => ({
    default: m.TaskFeedbackSheet,
  }))
);

const SHORTCUT_ITEMS: ReadonlyArray<{ keys: string[]; label: string }> = [
  { keys: ['N'], label: 'Add a new task or event' },
  { keys: ['Ctrl / ⌘', 'Z'], label: 'Undo last edit, delete, or completion' },
  { keys: ['Ctrl / ⌘', 'Shift', 'Z'], label: 'Redo undone change' },
  { keys: ['1'], label: 'Go to Today timeline' },
  { keys: ['2'], label: 'Go to Calendar' },
  { keys: ['3'], label: 'Go to Inbox & Upcoming' },
  { keys: ['4'], label: 'Go to Dashboard' },
  { keys: ['←', '→', '↑', '↓'], label: 'Move between dates in Calendar' },
  { keys: ['T'], label: 'Jump to Today in Calendar' },
  { keys: ['Space'], label: 'Pause or resume active Focus timer' },
  { keys: ['Esc'], label: 'Close any open modal or sheet' },
  { keys: ['?'], label: 'Open this shortcuts guide' },
];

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

  // Cache the last active task/event so closing TaskDetailSheet / EventEditSheet glides down cleanly
  const lastDetailRef = useRef({
    task: app.detailTask,
    block: app.detailBlock,
    project: app.detailProject,
    meta: app.detailMeta,
  });
  if (app.detailTask) {
    lastDetailRef.current = {
      task: app.detailTask,
      block: app.detailBlock,
      project: app.detailProject,
      meta: app.detailMeta,
    };
  }
  const lastEventRef = useRef(app.editingEvent);
  if (app.editingEvent) {
    lastEventRef.current = app.editingEvent;
  }

  if (!workspace) return null;

  const activeOrLastDetail = app.detailTask ? lastDetailRef.current : lastDetailRef.current;
  const activeOrLastEvent = app.editingEvent ?? lastEventRef.current;

  return (
    <>
      <Suspense fallback={null}>
        {mountCapture && (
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
        )}

        {mountDetail && activeOrLastDetail.task && (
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
        )}

        {mountEventEdit && activeOrLastEvent && (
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
        )}

        {mountRecovery && (
          <RecoverySheet
            open={app.recoveryOpen}
            onClose={() => app.setRecoveryOpen(false)}
            options={app.recoveryOptions}
            isOnline={app.isOnline}
            applying={app.applyingRecovery}
            onApplyOption={app.handleApplyRecovery}
          />
        )}

        {mountPaywall && (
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
        )}

        {mountHabits && (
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
        )}

        {mountRoutines && (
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
        )}

        {mountInsights && (
          <BottomSheet
            open={app.insightsSheetOpen}
            onClose={() => app.setInsightsSheetOpen(false)}
            title="30-Day Insights & Analytics"
            subtitle="Consistency heatmap, 7-day focus history, and time calibration."
            maxWidthClass="lg:max-w-[680px]"
          >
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
          </BottomSheet>
        )}

        {app.pendingFeedbackTarget && (
          <TaskFeedbackSheet
            target={app.pendingFeedbackTarget}
            onClose={() => app.setPendingFeedbackTarget(null)}
            onSubmit={app.handleSaveTaskFeedback}
          />
        )}
      </Suspense>

      <BottomSheet
        open={app.shortcutsOpen}
        onClose={() => app.setShortcutsOpen(false)}
        title="Keyboard Shortcuts"
        subtitle="Navigate Prioritize quickly from any desktop screen."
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

      <LegalSheet
        open={app.legalSheet.open}
        initialTab={app.legalSheet.tab}
        onClose={() => app.setLegalSheet((prev) => ({ ...prev, open: false }))}
      />

      <FeedbackSheet
        open={app.feedbackOpen}
        onClose={() => app.setFeedbackOpen(false)}
        currentScreen={app.activeTab}
        onSubmitFeedback={app.handleSubmitFeedback}
      />

      <InstallPrioritizeModal
        open={app.installModalOpen}
        onClose={() => app.setInstallModalOpen(false)}
      />

      {(() => {
        const authCopy = getContextualAuthCopy(
          app.authPromptReason,
          app.workspace?.user.displayName
        );
        return (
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
        );
      })()}
    </>
  );
};
