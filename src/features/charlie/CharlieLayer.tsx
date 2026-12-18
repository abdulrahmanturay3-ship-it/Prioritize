import React, { Suspense, useEffect, useState } from 'react';
import { toast } from 'sonner';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';
import { lazyWithRetry } from '../../lib/lazyWithRetry';
import { prefetchCharlieHub } from '../../lib/routePrefetch';

const JarvisCommandSheet = lazyWithRetry(() =>
  import('../../components/JarvisCommandSheet').then((m) => ({
    default: m.JarvisCommandSheet,
  }))
);
const LiveVoiceModal = lazyWithRetry(() =>
  import('../../components/LiveVoiceModal').then((m) => ({ default: m.LiveVoiceModal }))
);
const HabitsTrackerContent = lazyWithRetry(() =>
  import('../../components/screens/HabitsProSheet').then((m) => ({
    default: m.HabitsTrackerContent,
  }))
);
const RoutineBuilderContent = lazyWithRetry(() =>
  import('../../components/screens/RoutineBuilderSheet').then((m) => ({
    default: m.RoutineBuilderContent,
  }))
);
const AnalyticsView = lazyWithRetry(() =>
  import('../../components/screens/AnalyticsView').then((m) => ({
    default: m.AnalyticsView,
  }))
);

const CharlieTabSkeleton: React.FC = () => (
  <div className="space-y-3 py-2" aria-label="Loading panel" role="status">
    <div className="h-20 rounded-2xl bg-[#F4F2FF] dark:bg-[#1E213C] animate-pulse" />
    <div className="h-14 rounded-2xl bg-[#F8F7FE] dark:bg-[#191C34] animate-pulse" />
    <div className="h-14 rounded-2xl bg-[#F8F7FE] dark:bg-[#191C34] animate-pulse" />
  </div>
);

interface CharlieLayerProps {
  app: PrioritizeAppController;
}

export const CharlieLayer: React.FC<CharlieLayerProps> = ({ app }) => {
  const workspace = app.workspace;
  const [hasOpenedJarvis, setHasOpenedJarvis] = useState(false);
  const [hasOpenedVoice, setHasOpenedVoice] = useState(false);

  useEffect(() => {
    if (app.jarvisOpen) {
      setHasOpenedJarvis(true);
      prefetchCharlieHub();
    }
  }, [app.jarvisOpen]);

  useEffect(() => {
    if (app.liveVoiceOpen) {
      setHasOpenedVoice(true);
    }
  }, [app.liveVoiceOpen]);

  if (!workspace) return null;

  const firstName = workspace.user.displayName.split(/\s+/)[0] || 'there';

  return (
    <Suspense fallback={null}>
      {(app.jarvisOpen || hasOpenedJarvis) && (
        <JarvisCommandSheet
          open={app.jarvisOpen}
          onClose={() => app.setJarvisOpen(false)}
          firstName={firstName}
          todayKey={app.todayKey}
          isAuthenticated={Boolean(app.firebaseUser)}
          isOnline={app.isOnline}
          initialPrompt={app.jarvisInitialPrompt}
          scheduleContext={app.charlieScheduleContext}
          onClearInitialPrompt={() => app.setJarvisInitialPrompt(null)}
          onSendServerCommand={app.handleSendJarvisCommand}
          onApplyAction={app.handleApplyJarvisAction}
          onOpenLiveVoice={() => app.setLiveVoiceOpen(true)}
          onSignInGoogle={app.handleGoogleSignIn}
          onOpenAuthModal={() => app.setAuthModalOpen(true)}
          activeTab={app.charlieTab}
          onChangeTab={app.setCharlieTab}
          habitsTabContent={
            <Suspense fallback={<CharlieTabSkeleton />}>
              <HabitsTrackerContent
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
          }
          routinesTabContent={
            <Suspense fallback={<CharlieTabSkeleton />}>
              <RoutineBuilderContent
                embedded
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
          }
          insightsTabContent={
            <Suspense fallback={<CharlieTabSkeleton />}>
              <AnalyticsView
                workspace={workspace}
                capacity={app.capacity}
                todayKey={app.todayKey}
                feedbackEntries={app.feedbackEntries}
                onOpenJarvisAudit={() => {
                  app.setCharlieTab('talk');
                  app.setJarvisInitialPrompt(
                    'Review my schedule and tell me where I am losing time'
                  );
                }}
                onOpenHabitsInPlan={() => app.setCharlieTab('habits')}
              />
            </Suspense>
          }
        />
      )}

      {(app.liveVoiceOpen || hasOpenedVoice) && (
        <LiveVoiceModal
          open={app.liveVoiceOpen}
          onClose={() => app.setLiveVoiceOpen(false)}
          firstName={firstName}
          todayKey={app.todayKey}
          persona={workspace.user.persona}
          careerRole={app.identityProfile.careerRole || workspace.user.careerTitle}
          isAuthenticated={Boolean(app.firebaseUser)}
          isOnline={app.isOnline}
          getAuthToken={app.getFreshToken}
          onSignInGoogle={app.handleGoogleSignIn}
          onOpenAuthModal={() => app.setAuthModalOpen(true)}
          onWorkspaceUpdated={(summary) => {
            toast.success(summary);
            void app.refreshFromServer();
          }}
        />
      )}
    </Suspense>
  );
};
