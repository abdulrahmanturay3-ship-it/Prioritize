import React from 'react';
import { toast } from 'sonner';
import { StartPingModal } from '../../components/StartPingModal';
import {
  TimeUpAlarmModal,
  type TimeUpNextSlotPreview,
} from '../../components/TimeUpAlarmModal';
import { CompletionCelebrationOverlay } from '../../components/CompletionCelebrationOverlay';
import { dateKeyToDayStartMs } from '../../domain/scheduler';
import type { PrioritizeAppController } from '../../hooks/usePrioritizeApp';

const MS_PER_MIN = 60_000;

interface FocusOverlaysProps {
  app: PrioritizeAppController;
}

export const FocusOverlays: React.FC<FocusOverlaysProps> = ({ app }) => {
  const workspace = app.workspace;
  if (!workspace) return null;

  const nextExecutionSlot: TimeUpNextSlotPreview | null = app.activeAlarm
    ? (() => {
        const candidate = app.todayExecutionSlots.find(
          (s) =>
            (s.itemType ?? 'task') === 'task' &&
            !s.isCompleted &&
            s.blockId !== app.activeAlarm!.blockId &&
            s.startMs >= (app.activeAlarm!.blockStartMs ?? app.nowMs)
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
    <>
      <StartPingModal
        ping={app.activeStartPing}
        alarmSound={workspace.user.alarmSound ?? 'BELL'}
        alarmVibrate={workspace.user.alarmVibrate !== false}
        onAcknowledgeStart={(ping) => {
          app.dismissedStartKeysRef.current.add(ping.slotKey);
          app.setActiveStartPing(null);
          if (ping.itemType === 'anchor') {
            toast.info(`${ping.title} reminder dismissed`);
          } else {
            toast.info(`"${ping.title}" is running on your timeline`);
          }
        }}
        onStartNow={(ping) => {
          app.dismissedStartKeysRef.current.add(ping.slotKey);
          app.setActiveStartPing(null);
          // Anchors and lifestyle routines NEVER launch the Focus Timer
          if (ping.itemType === 'anchor' || ping.itemType === 'routine') {
            return;
          }
          if (ping.blockId) {
            app.handleStartFocus(ping.blockId);
            return;
          }
          if (ping.routineId) {
            const routine = (workspace.routines ?? []).find(
              (r) => r.id === ping.routineId
            );
            if (routine) {
              app.handleStartRoutineSlot(routine, app.todayKey);
              return;
            }
          }
          app.handleStartRoutineSlot(
            {
              id: ping.routineId ?? `adhoc-${Date.now()}`,
              title: ping.title,
              kind: 'TASK',
              category: ping.category,
              itemType: 'task',
              startMinutes: Math.max(
                0,
                Math.round((ping.startMs - dateKeyToDayStartMs(app.todayKey)) / MS_PER_MIN)
              ),
              durationMinutes: ping.durationMinutes,
              daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
              alarmEnabled: true,
              warnBeforeMinutes: workspace.user.warnBeforeMinutes ?? 5,
              isActive: true,
              sortOrder: 0,
            },
            app.todayKey
          );
        }}
        onSnooze={(ping, minutes) => {
          const snoozeKey = ping.mode === 'END' ? `end:${ping.slotKey}` : ping.slotKey;
          app.snoozedUntilRef.current.set(snoozeKey, app.nowMs + minutes * MS_PER_MIN);
          app.setActiveStartPing(null);
          toast.info(`Snoozed "${ping.title}" for ${minutes}m`);
        }}
        onSkip={(ping) => {
          app.dismissedStartKeysRef.current.add(ping.slotKey);
          app.dismissedEndKeysRef.current.add(ping.slotKey);
          app.setActiveStartPing(null);
        }}
        onMarkMissed={(ping, reason, customNote) => {
          app.dismissedStartKeysRef.current.add(ping.slotKey);
          app.dismissedEndKeysRef.current.add(ping.slotKey);
          app.setActiveStartPing(null);
          if (reason || customNote) {
            app.handleRecordMissedReason({
              title: ping.title,
              startMs: ping.startMs,
              durationMinutes: ping.durationMinutes,
              reason: reason ?? '',
              customNote: customNote ?? '',
              taskId: ping.taskId,
              blockId: ping.blockId,
            });
          }
          if (ping.blockId) {
            void app.handleMarkMissedBlock(ping.blockId);
            return;
          }
          if (ping.routineId) {
            app.handleMarkMissedRoutine(`${ping.routineId}:${app.todayKey}`, ping.title);
            return;
          }
          if (ping.slotKey.startsWith('event:')) {
            const eventId = ping.slotKey.slice('event:'.length);
            app.handleMarkMissedEvent(eventId, ping.title);
            return;
          }
          toast.info(`Set "${ping.title}" aside for today`);
        }}
        onMarkDone={(ping) => {
          app.dismissedStartKeysRef.current.add(ping.slotKey);
          app.dismissedEndKeysRef.current.add(ping.slotKey);
          app.setActiveStartPing(null);
          if (ping.blockId) {
            const blk = workspace.blocks.find((b) => b.id === ping.blockId);
            if (blk) {
              void app.handleCompleteBlock(blk.id, blk.taskId);
              return;
            }
          }
          if (ping.routineId) {
            void app.handleCompleteRoutineSlot(`${ping.routineId}:${app.todayKey}`);
            return;
          }
          if (ping.slotKey.startsWith('event:')) {
            const eventId = ping.slotKey.slice('event:'.length);
            app.handleCompleteEvent(eventId, ping.title, ping.durationMinutes);
            return;
          }
          toast.success(`Banked "${ping.title}" as done!`);
        }}
      />

      <TimeUpAlarmModal
        alarm={app.activeAlarm}
        alarmSound={workspace.user.alarmSound ?? 'BELL'}
        alarmVibrate={workspace.user.alarmVibrate !== false}
        nextSlot={nextExecutionSlot}
        onCompleteAndStartNext={
          nextExecutionSlot && nextExecutionSlot.startMs <= app.nowMs
            ? () => {
                if (!app.activeAlarm) return;
                const finished = app.activeAlarm;
                app.setActiveAlarm(null);
                void app.handleCompleteBlock(finished.blockId, finished.taskId, {
                  autoStartNext: true,
                });
                if (nextExecutionSlot.routineId && !nextExecutionSlot.blockId) {
                  const routine = (workspace.routines ?? []).find(
                    (r) => r.id === nextExecutionSlot.routineId
                  );
                  if (routine) {
                    app.handleStartRoutineSlot(routine, app.todayKey);
                  }
                }
              }
            : undefined
        }
        onSnooze={app.handleSnoozeAlarm}
        onSubmitReflection={app.handleSubmitAlarmReflection}
        onDismiss={() => app.setActiveAlarm(null)}
      />

      <CompletionCelebrationOverlay
        event={app.completionCelebration}
        onDismiss={app.handleDismissCelebration}
      />
    </>
  );
};
