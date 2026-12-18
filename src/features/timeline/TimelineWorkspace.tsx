import React, { Component, Suspense, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { FocusMiniBar } from '../../components/FocusMiniBar';
import { CharlieTimelineCompanion } from '../../components/charlie/CharlieTimelineCompanion';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { scheduleIdlePrefetch } from '../../lib/routePrefetch';

import { ScheduleView } from '../../components/screens/ScheduleView';

const FocusView = lazyWithRetry(() =>
  import('../../components/screens/FocusView').then((m) => ({ default: m.FocusView }))
);
const CalendarView = lazyWithRetry(() =>
  import('../../components/screens/CalendarView').then((m) => ({ default: m.CalendarView }))
);
const UpcomingView = lazyWithRetry(() =>
  import('../../components/screens/UpcomingView').then((m) => ({ default: m.UpcomingView }))
);
const ProfileView = lazyWithRetry(() =>
  import('../../components/screens/ProfileView').then((m) => ({ default: m.ProfileView }))
);

const MS_PER_MIN = 60_000;

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class WorkspaceErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering error in this view.',
    };
  }

  componentDidUpdate(prevProps: { resetKey: string }): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[WorkspaceErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="rounded-3xl bg-white dark:bg-[#151624] border border-[#E7E4F8] dark:border-[#2C2F47] p-6 text-center space-y-3 my-4"
        >
          <div className="w-11 h-11 rounded-2xl bg-[#FFF4DC] dark:bg-[#2B2214] text-[#B86E14] dark:text-[#FBC94A] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#1A1B2E] dark:text-[#F4F5FF]">
              Something went wrong loading this view
            </h2>
            <p className="text-xs font-medium text-[#52546E] dark:text-[#A4A8C7] max-w-sm mx-auto">
              Your tasks and schedule are safe. Tap below to reload this panel.
            </p>
          </div>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="min-h-[40px] px-4 rounded-xl bg-[#5B4BE7] hover:bg-[#4938D6] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload View</span>
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface TimelineWorkspaceProps {
  app: PrioritizeAppController;
}

export const TimelineWorkspace: React.FC<TimelineWorkspaceProps> = ({ app }) => {
  const workspace = app.workspace;
  const hasWorkspace = Boolean(workspace);

  useEffect(() => {
    if (!hasWorkspace) return;
    return scheduleIdlePrefetch();
  }, [hasWorkspace]);

  if (!workspace) return null;

  // Never let a stale local preview avatar bleed into an authenticated cloud account
  const safeAvatarUrl =
    app.firebaseUser && !app.previewMode
      ? workspace.user.avatarUrl || ''
      : workspace.user.avatarUrl || app.identityProfile.avatarUrl;

  return (
    <AppShell
      activeTab={app.activeTab}
      onSelectTab={(tab) => {
        app.setActiveTab(tab);
        app.setFocusExpanded(false);
      }}
      onOpenCapture={() => app.openCaptureSheet()}
      captureOpen={app.captureOpen}
      user={workspace.user}
      avatarUrl={safeAvatarUrl}
      isOnline={app.isOnline}
      lastSyncedAt={app.lastSyncedAt}
      isPro={app.entitlements.isPro}
      onOpenShortcuts={() => app.setShortcutsOpen(true)}
      onOpenFeedback={() => app.setFeedbackOpen(true)}
      onOpenInstallGuide={() => app.setInstallModalOpen(true)}
      hideBottomDock={app.isShowingFullFocus}
      hideTopHeader={app.isCurvedPurpleHeader}
      focusMiniBar={
        app.effectiveFocusSession && !app.focusExpanded ? (
          <FocusMiniBar
            key={`bar-${app.effectiveFocusSession.blockId}`}
            variant="bar"
            session={app.effectiveFocusSession}
            secondsLeft={app.focusSecondsLeft}
            isOnline={app.isOnline}
            onExpand={() => app.setFocusExpanded(true)}
            onTogglePause={app.handleToggleFocusPause}
            onComplete={() =>
              app.handleCompleteBlock(
                app.effectiveFocusSession!.blockId,
                app.effectiveFocusSession!.taskId
              )
            }
          />
        ) : null
      }
      sidebarFocusMiniBar={
        app.effectiveFocusSession && !app.focusExpanded ? (
          <FocusMiniBar
            key={`sidebar-${app.effectiveFocusSession.blockId}`}
            variant="sidebar"
            session={app.effectiveFocusSession}
            secondsLeft={app.focusSecondsLeft}
            isOnline={app.isOnline}
            onExpand={() => app.setFocusExpanded(true)}
            onTogglePause={app.handleToggleFocusPause}
            onComplete={() =>
              app.handleCompleteBlock(
                app.effectiveFocusSession!.blockId,
                app.effectiveFocusSession!.taskId
              )
            }
          />
        ) : null
      }
      canUndo={app.canUndo}
      canRedo={app.canRedo}
      undoLabel={app.undoLabel}
      redoLabel={app.redoLabel}
      onUndo={app.handleUndo}
      onRedo={app.handleRedo}
      resolvedTheme={app.resolvedTheme}
      onToggleTheme={app.toggleQuickTheme}
      isGuest={!app.firebaseUser || app.previewMode}
      onOpenAuth={() => app.openContextualAuth('save_plan')}
    >
      <WorkspaceErrorBoundary resetKey={app.isShowingFullFocus ? 'focus' : app.activeTab}>
        <Suspense
          fallback={
            <div className="space-y-3 py-4" role="status" aria-label="Loading view">
              <div className="h-24 rounded-3xl bg-[#ECE9FF]/70 dark:bg-[#1E213C] animate-pulse" />
              <div className="h-16 rounded-2xl bg-white dark:bg-[#17192D] border border-[#EAE7F8] dark:border-[#2B2F52] animate-pulse" />
              <div className="h-16 rounded-2xl bg-white dark:bg-[#17192D] border border-[#EAE7F8] dark:border-[#2B2F52] animate-pulse" />
            </div>
          }
        >
          {app.isShowingFullFocus &&
          app.activeFocusBlock &&
          app.activeFocusTask &&
          app.effectiveFocusSession ? (
            <FocusView
              block={app.activeFocusBlock}
              task={app.activeFocusTask}
              session={app.effectiveFocusSession}
              secondsLeft={app.focusSecondsLeft}
              focusNowMs={app.focusNowMs}
              isOnline={app.isOnline}
              onBack={() => app.setFocusExpanded(false)}
              onTogglePause={app.handleToggleFocusPause}
              onSelectSubtask={app.handleSelectFocusSubtask}
              onComplete={app.handleCompleteBlock}
              onTriggerTimeUpAlarm={app.handleTriggerAlarmNow}
              onToggleSubtask={app.handleToggleSubtask}
              onAddSubtask={app.handleAddSubtask}
              onNeedMoreTime={(taskId, extra) =>
                app.openRecoveryFlow({
                  triggerType: 'OVERRUN',
                  triggerReason: `${app.activeFocusTask!.title} needs +${extra}m around your schedule.`,
                  focusTaskId: taskId,
                  extraMinutesNeeded: extra,
                })
              }
            />
          ) : app.activeTab === 'home' ? (
            <ScheduleView
              nowMs={app.nowMs}
              todayKey={app.todayKey}
              user={workspace.user}
              avatarUrl={safeAvatarUrl}
              capacity={app.capacity}
              projects={workspace.projects}
              tasks={workspace.tasks}
              events={workspace.events}
              blocks={workspace.blocks}
              routines={workspace.routines ?? []}
              habits={workspace.habits ?? []}
              habitLogs={workspace.habitLogs ?? []}
              onToggleHabitToday={app.handleToggleHabitToday}
              completedRoutineKeys={app.completedRoutineKeys}
              completedEventIds={app.completedEventIds}
              missedRoutineKeys={app.missedRoutineKeys}
              missedEventIds={app.missedEventIds}
              autopilotEnabled={workspace.user.autopilotEnabled !== false}
              elapsedUnconfirmed={app.elapsedUnconfirmed}
              taskMetaMap={app.taskMetaMap}
              focusSession={app.effectiveFocusSession}
              focusSecondsLeft={app.focusSecondsLeft}
              isOnline={app.isOnline}
              isDesktopShell={true}
              isPro={app.entitlements.isPro}
              onStartFocus={app.handleStartFocus}
              onStartRoutineSlot={app.handleStartRoutineSlot}
              onCompleteRoutineSlot={(key) => {
                void app.handleCompleteRoutineSlot(key);
              }}
              onMarkMissedRoutine={app.handleMarkMissedRoutine}
              onCompleteEvent={app.handleCompleteEvent}
              onMarkMissedEvent={app.handleMarkMissedEvent}
              onMarkMissedBlock={(blockId) => {
                void app.handleMarkMissedBlock(blockId);
              }}
              onRecordMissedReason={app.handleRecordMissedReason}
              onDeleteEvent={(eventId) => {
                void app.handleDeleteEvent(eventId);
              }}
              onOpenEventEdit={(eventId) => app.setEditingEventId(eventId)}
              onToggleAutopilot={() => {
                const toggleLocal = () => {
                  void app.handleUpdateSettings({
                    autopilotEnabled: !(workspace.user.autopilotEnabled !== false),
                  });
                };
                if (!app.firebaseUser || app.previewMode) {
                  app.openContextualAuth('reminders', toggleLocal);
                  return;
                }
                toggleLocal();
              }}
              onToggleFocusPause={app.handleToggleFocusPause}
              onCompleteBlock={app.handleCompleteBlock}
              onOpenTaskDetail={(taskId, blockId) =>
                app.setDetailTaskTarget({ taskId, blockId })
              }
              onOpenCapture={(dateKey) => app.openCaptureSheet({ dateKey })}
              onOpenResolveOverload={() =>
                app.openRecoveryFlow({
                  triggerType: 'OVERLOAD_REPAIR',
                  triggerReason: `Planned tasks exceed your open day by ${app.capacity.overflowMinutes}m.`,
                })
              }
              onCheckInComplete={(blockId) => {
                const blk = workspace.blocks.find((b) => b.id === blockId);
                if (blk) void app.handleCompleteBlock(blockId, blk.taskId);
              }}
              onCheckInRecover={app.handleCheckInRecover}
              onQuickRescheduleTask={app.handleQuickRescheduleTask}
              onEditTask={app.handleEditTask}
              onOpenSettings={() => app.setActiveTab('dashboard')}
              onUpdateDayBounds={(next) => app.handleUpdateSettings(next)}
              onOpenLiveVoice={app.openLiveVoiceModal}
              onPlanTaskToday={(taskId) => {
                void app.handleScheduleTaskForDate(taskId, app.todayKey);
              }}
              onOpenRoutines={() => app.openCharlieHub('routines')}
              onUpdateRoutine={app.handleUpdateRoutine}
              onDeleteRoutine={app.handleDeleteRoutine}
              onOpenHabits={() => app.openCharlieHub('habits')}
              isGuest={!app.firebaseUser}
              onPromptSaveAccount={() => app.openContextualAuth('save_plan')}
              canUndo={app.canUndo}
              canRedo={app.canRedo}
              undoLabel={app.undoLabel}
              redoLabel={app.redoLabel}
              onUndo={app.handleUndo}
              onRedo={app.handleRedo}
              applyingRecovery={app.applyingRecovery}
              onApplyQuietRescue={(option, triggerType) =>
                app.handleApplyRecovery(option, { triggerType })
              }
              onOpenRecoveryWithOptions={app.openRecoveryWithOptions}
            />
          ) : app.activeTab === 'calendar' ? (
            <CalendarView
              todayKey={app.todayKey}
              nowMs={app.nowMs}
              projects={workspace.projects}
              tasks={workspace.tasks}
              events={workspace.events}
              blocks={workspace.blocks}
              routines={workspace.routines ?? []}
              completedRoutineKeys={app.completedRoutineKeys}
              completedEventIds={app.completedEventIds}
              isOnline={app.isOnline}
              onStartFocus={app.handleStartFocus}
              onStartRoutineSlot={app.handleStartRoutineSlot}
              onCompleteRoutineSlot={(key) => {
                void app.handleCompleteRoutineSlot(key);
              }}
              onCompleteEvent={app.handleCompleteEvent}
              onDeleteEvent={(eventId) => {
                void app.handleDeleteEvent(eventId);
              }}
              onOpenEventEdit={(eventId) => app.setEditingEventId(eventId)}
              onOpenRoutines={() => app.openCharlieHub('routines')}
              onCompleteTask={app.handleCompleteTask}
              onDeleteTask={app.handleDeleteTask}
              onScheduleTaskForDate={(taskId, dateKey) => {
                void app.handleScheduleTaskForDate(taskId, dateKey);
              }}
              onOpenTaskDetail={(taskId, blockId) =>
                app.setDetailTaskTarget({ taskId, blockId })
              }
              onOpenCaptureForDate={(dateKey) => app.openCaptureSheet({ dateKey })}
            />
          ) : app.activeTab === 'upcoming' ? (
            <UpcomingView
              todayKey={app.todayKey}
              projects={workspace.projects}
              tasks={workspace.tasks}
              events={workspace.events}
              blocks={workspace.blocks}
              routines={workspace.routines ?? []}
              completedEventIds={app.completedEventIds}
              isOnline={app.isOnline}
              onPlanTaskToday={app.handlePlanTaskToday}
              onCompleteTask={app.handleCompleteTask}
              onClearTaskFromTimeline={(taskId, blockId) => {
                void app.handleClearTaskFromTimeline(taskId, blockId);
              }}
              onDeleteTask={app.handleDeleteTask}
              onCompleteEvent={app.handleCompleteEvent}
              onDeleteEvent={(eventId) => {
                void app.handleDeleteEvent(eventId);
              }}
              onOpenEventEdit={(eventId) => app.setEditingEventId(eventId)}
              onOpenRoutines={() => app.openCharlieHub('routines')}
              onCreateProject={app.handleCreateProject}
              onDeleteProject={app.handleDeleteProject}
              onCreateQuickTask={app.handleCreateTask}
              onOpenTaskDetail={(taskId, blockId) =>
                app.setDetailTaskTarget({ taskId, blockId })
              }
              onOpenCaptureForDate={(dateKey) => app.openCaptureSheet({ dateKey })}
              onOpenCaptureForProject={(projId) =>
                app.openCaptureSheet({ projectId: projId })
              }
            />
          ) : (
            <ProfileView
              workspace={workspace}
              capacity={app.capacity}
              todayKey={app.todayKey}
              isAuthenticated={Boolean(app.firebaseUser)}
              isOnline={app.isOnline}
              pushPermission={app.pushPermission}
              pushSubscribed={app.pushSubscribed}
              onUpdateSettings={app.handleUpdateSettings}
              onTestStartPing={() => {
                const sampleSlot =
                  app.todayExecutionSlots.find((s) => !s.isCompleted) ??
                  app.todayExecutionSlots[0];
                const nextAfter =
                  app.todayExecutionSlots.find(
                    (s) =>
                      sampleSlot &&
                      s.startMs >= sampleSlot.endMs &&
                      s.key !== sampleSlot.key
                  ) ?? null;
                app.setActiveStartPing({
                  slotKey: `test-ping:${Date.now()}`,
                  title: sampleSlot?.title ?? 'Focus Task',
                  category: sampleSlot?.category ?? 'DEEP_WORK',
                  startMs: sampleSlot?.startMs ?? app.nowMs,
                  endMs: sampleSlot?.endMs ?? app.nowMs + 45 * MS_PER_MIN,
                  durationMinutes: sampleSlot
                    ? Math.max(
                        5,
                        Math.round((sampleSlot.endMs - sampleSlot.startMs) / MS_PER_MIN)
                      )
                    : 45,
                  blockId: sampleSlot?.blockId,
                  taskId: sampleSlot?.taskId,
                  routineId: sampleSlot?.routineId,
                  nextTitle: nextAfter?.title ?? null,
                  nextStartMs: nextAfter?.startMs ?? null,
                });
              }}
              onEnablePush={app.handleEnablePush}
              onTestPush={app.handleTestPush}
              onOpenPaywall={(reason) => {
                app.setCheckoutUrl(null);
                app.setPaywallReason(reason ?? null);
                app.setPaywallOpen(true);
              }}
              onOpenProTool={app.handleOpenProTool}
              onOpenLiveVoice={app.openLiveVoiceModal}
              onOpenLegal={(tab) => app.setLegalSheet({ open: true, tab })}
              onOpenFeedback={() => app.setFeedbackOpen(true)}
              isPro={app.entitlements.isPro}
              onExportJson={app.handleExportJson}
              onDeleteAccount={app.handleDeleteAccount}
              onSignOut={app.handleSignOut}
              onSignInGoogle={app.handleGoogleSignIn}
              onOpenAuthModal={() => app.setAuthModalOpen(true)}
              authError={app.authError}
              authLoading={app.authLoading}
              onLoadSampleDay={app.handleLoadSampleDay}
              learningSummary={app.learningSummary}
              identityProfile={app.identityProfile}
              onUpdateIdentityProfile={app.handleUpdateIdentityProfile}
              deviceTilt={app.devicePhysics.tilt}
              themePreference={app.themePreference}
              resolvedTheme={app.resolvedTheme}
              onChangeTheme={app.setThemePreference}
            />
          )}
        </Suspense>
      </WorkspaceErrorBoundary>
      <CharlieTimelineCompanion
        firstName={workspace.user.displayName}
        hasCompletedOnboarding={workspace.user.hasCompletedOnboarding}
        isDemoAutostart={
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('autostart') === '1'
        }
        hidden={
          app.activeTab !== 'home' ||
          app.isShowingFullFocus ||
          app.jarvisOpen ||
          app.liveVoiceOpen ||
          app.captureOpen ||
          app.authModalOpen
        }
        rescueReady={app.elapsedUnconfirmed.length > 0 || app.capacity.isOverloaded}
        onOpenCharlie={() => app.openCharlieHub('talk')}
      />
    </AppShell>
  );
};
