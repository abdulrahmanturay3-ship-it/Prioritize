import { and, asc, desc, eq, inArray, lt } from 'drizzle-orm';
import { db } from './index.ts';
import { logStructured } from '../server/lifecycle.ts';
import {
  decisionRecords,
  events,
  executionFeedback,
  feedbackReports,
  focusSessions,
  habitLogs,
  habits,
  idempotencyKeys,
  memoryFacts,
  projects,
  pushDispatchLogs,
  pushSubscriptions,
  routineTemplates,
  scheduleBlocks,
  subtasks,
  tasks,
  timeAllocations,
  users,
} from './schema.ts';
import type {
  AlarmSoundStyle,
  DecisionExplanation,
  DecisionRecord,
  DisruptionVector,
  ExecutionFeedbackRecord,
  FixedEvent,
  FocusSessionRecord,
  Habit,
  HabitCategory,
  HabitLog,
  PlanTier,
  Project,
  RoutineCategory,
  RoutineSlot,
  ScheduleBlock,
  SubscriptionStatus,
  SyncedMemoryFact,
  Task,
  UsageStyle,
  UserSettings,
  WorkspaceState,
} from '../domain/types.ts';
import { createSampleWorkspaceState } from '../domain/sampleData.ts';
import { buildDayBlueprintFromOnboarding, parseHHMMToMinutes } from '../domain/blueprint.ts';
import {
  buildProtectedBusyEventsForDate,
  findConflictingRoutineOrEvent,
} from '../domain/routineEngine.ts';
import {
  formatDateKeyInTimezone,
  formatTimeShort,
  formatTimeShortInTimezone,
  hasTimeOverlap,
  scheduleTasksEDF,
  zonedDateKeyToDayStartMs,
} from '../domain/scheduler.ts';

function wrapDbError(context: string, error: unknown): never {
  console.error(`DB error [${context}]:`, error);
  throw new Error('Unable to complete database operation. Please try again.', { cause: error });
}

export async function getOrBootstrapUser(
  uid: string,
  email: string,
  displayName?: string,
  ianaTimezone = 'UTC'
): Promise<UserSettings> {
  try {
    const safeName = displayName?.trim() || email.split('@')[0] || 'Friend';
    const [row] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: safeName,
        ianaTimezone,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();

    // Ensure built-in Inbox project exists
    const existingProjects = await db
      .select()
      .from(projects)
      .where(and(eq(projects.ownerUid, uid), eq(projects.isInbox, true)));

    if (existingProjects.length === 0) {
      await db.insert(projects).values({
        ownerUid: uid,
        name: 'Inbox',
        colorToken: 'periwinkle',
        isInbox: true,
        sortOrder: 0,
      });
    }

    return mapUserRow(row);
  } catch (error) {
    wrapDbError('getOrBootstrapUser', error);
  }
}

function mapUserRow(row: typeof users.$inferSelect): UserSettings {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    bio: row.bio || '',
    avatarUrl: row.avatarUrl || '',
    careerTitle: row.careerTitle || undefined,
    hobbies: Array.isArray(row.hobbies) ? row.hobbies : [],
    likes: Array.isArray(row.likes) ? row.likes : [],
    motto: row.motto || '',
    usageStyle: (row.usageStyle as UsageStyle) || 'TIMELINE',
    ianaTimezone: row.ianaTimezone,
    bufferMinutes: row.bufferMinutes,
    workStartMinutes: row.workStartMinutes,
    workEndMinutes: row.workEndMinutes,
    workDays: Array.isArray(row.workDays) ? row.workDays : [1, 2, 3, 4, 5],
    persona: (row.persona as UserSettings['persona']) ?? 'WORKER',
    primaryGoal: (row.primaryGoal as UserSettings['primaryGoal']) ?? 'CALM_CONTROL',
    stressLevel: (row.stressLevel as UserSettings['stressLevel']) ?? 'BUSY',
    wakeMinutes: row.wakeMinutes ?? 450,
    sleepMinutes: row.sleepMinutes ?? 1350,
    peakFocus: (row.peakFocus as UserSettings['peakFocus']) ?? 'MORNING',
    morningRituals: Array.isArray(row.morningRituals)
      ? (row.morningRituals as UserSettings['morningRituals'])
      : ['water', 'coffee'],
    autopilotEnabled: row.autopilotEnabled ?? true,
    alarmSound: (row.alarmSound as AlarmSoundStyle) ?? 'BELL',
    alarmVibrate: row.alarmVibrate ?? true,
    warnBeforeMinutes: row.warnBeforeMinutes ?? 5,
    hasCompletedOnboarding: row.hasCompletedOnboarding,
    scheduleVersion: row.scheduleVersion,
    planTier: (row.planTier as PlanTier) || 'FREE',
    subscriptionStatus: (row.subscriptionStatus as SubscriptionStatus) || 'inactive',
    currentPeriodEnd: row.currentPeriodEnd ? row.currentPeriodEnd.toISOString() : null,
  };
}

function mapRoutineRow(row: typeof routineTemplates.$inferSelect): RoutineSlot {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind === 'EVENT' ? 'EVENT' : 'TASK',
    category: (row.category as RoutineCategory) || 'DEEP_WORK',
    startMinutes: row.startMinutes,
    durationMinutes: row.durationMinutes,
    daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
    alarmEnabled: row.alarmEnabled,
    warnBeforeMinutes: row.warnBeforeMinutes,
    isActive: row.isActive,
    sortOrder: row.sortOrder,
  };
}

export async function getWorkspaceState(
  uid: string,
  email: string,
  displayName?: string,
  ianaTimezone?: string
): Promise<WorkspaceState> {
  try {
    const user = await getOrBootstrapUser(uid, email, displayName, ianaTimezone || 'UTC');

    const [
      projRows,
      taskRows,
      subRows,
      eventRows,
      blockRows,
      decRows,
      routineRows,
      habitRows,
      habitLogRows,
      sessionRows,
      factRows,
      execFeedbackRows,
    ] = await Promise.all([
      db
        .select()
        .from(projects)
        .where(eq(projects.ownerUid, uid))
        .orderBy(asc(projects.sortOrder), asc(projects.createdAt)),
      db
        .select()
        .from(tasks)
        .where(eq(tasks.ownerUid, uid))
        .orderBy(desc(tasks.createdAt))
        .limit(500),
      db
        .select()
        .from(subtasks)
        .where(eq(subtasks.ownerUid, uid))
        .orderBy(asc(subtasks.sortOrder), asc(subtasks.createdAt))
        .limit(1500),
      db
        .select()
        .from(events)
        .where(eq(events.ownerUid, uid))
        .orderBy(desc(events.startAt))
        .limit(400),
      db
        .select()
        .from(scheduleBlocks)
        .where(eq(scheduleBlocks.ownerUid, uid))
        .orderBy(desc(scheduleBlocks.startAt))
        .limit(500),
      db
        .select()
        .from(decisionRecords)
        .where(eq(decisionRecords.ownerUid, uid))
        .orderBy(desc(decisionRecords.createdAt))
        .limit(40),
      db
        .select()
        .from(routineTemplates)
        .where(eq(routineTemplates.ownerUid, uid))
        .orderBy(asc(routineTemplates.startMinutes), asc(routineTemplates.sortOrder)),
      db
        .select()
        .from(habits)
        .where(eq(habits.ownerUid, uid))
        .orderBy(asc(habits.sortOrder), asc(habits.createdAt)),
      db
        .select()
        .from(habitLogs)
        .where(eq(habitLogs.ownerUid, uid))
        .orderBy(desc(habitLogs.completedAt))
        .limit(400),
      db
        .select()
        .from(focusSessions)
        .where(eq(focusSessions.ownerUid, uid))
        .orderBy(desc(focusSessions.completedAt))
        .limit(150),
      db
        .select()
        .from(memoryFacts)
        .where(eq(memoryFacts.ownerUid, uid))
        .orderBy(desc(memoryFacts.createdAt))
        .limit(100),
      db
        .select()
        .from(executionFeedback)
        .where(eq(executionFeedback.ownerUid, uid))
        .orderBy(desc(executionFeedback.createdAt))
        .limit(80),
    ]);

    const subByTask = new Map<string, Task['subtasks']>();
    for (const s of subRows) {
      const list = subByTask.get(s.taskId) ?? [];
      list.push({
        id: s.id,
        taskId: s.taskId,
        title: s.title,
        isCompleted: s.isCompleted,
        sortOrder: s.sortOrder,
      });
      subByTask.set(s.taskId, list);
    }

    const mappedProjects: Project[] = projRows
      .filter((p) => !p.archivedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        colorToken: (p.colorToken as Project['colorToken']) || 'white',
        isInbox: p.isInbox,
        sortOrder: p.sortOrder,
      }));

    const mappedTasks: Task[] = taskRows.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      title: t.title,
      notes: t.notes,
      status: t.status as Task['status'],
      priority: t.priority as Task['priority'],
      estimateMinutes: t.estimateMinutes,
      remainingMinutes: t.remainingMinutes,
      splittable: t.splittable,
      minChunkMinutes: t.minChunkMinutes,
      deadlineKind: t.deadlineKind as Task['deadlineKind'],
      dueAt: t.dueAt ? t.dueAt.toISOString() : null,
      dueLocalDate: t.dueLocalDate ?? null,
      version: t.version,
      subtasks: subByTask.get(t.id) ?? [],
    }));

    const mappedEvents: FixedEvent[] = eventRows.map((e) => ({
      id: e.id,
      title: e.title,
      category: e.category as FixedEvent['category'],
      startAt: e.startAt.toISOString(),
      endAt: e.endAt.toISOString(),
      originIanaTz: e.originIanaTz,
      localWallStart: e.localWallStart,
      isLocked: e.isLocked,
    }));

    const mappedBlocks: ScheduleBlock[] = blockRows.map((b) => ({
      id: b.id,
      taskId: b.taskId,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt.toISOString(),
      originIanaTz: b.originIanaTz,
      localWallStart: b.localWallStart,
      status: b.status as ScheduleBlock['status'],
      isLocked: b.isLocked,
      scheduleVersion: b.scheduleVersion,
    }));

    const mappedDecisions: DecisionRecord[] = decRows.map((d) => ({
      id: d.id,
      triggerType: d.triggerType as DecisionRecord['triggerType'],
      affectedBlockIds: Array.isArray(d.affectedBlockIds) ? d.affectedBlockIds : [],
      protectedEventIds: Array.isArray(d.protectedEventIds) ? d.protectedEventIds : [],
      chosenStrategy: d.chosenStrategy as DecisionRecord['chosenStrategy'],
      disruptionVector: d.disruptionVector as DisruptionVector,
      reasonCodes: Array.isArray(d.reasonCodes) ? d.reasonCodes : [],
      explanationSnapshot: d.explanationSnapshot as DecisionExplanation,
      previousSnapshot: (d.previousSnapshot as DecisionRecord['previousSnapshot']) ?? null,
      undoneAt: d.undoneAt ? d.undoneAt.toISOString() : null,
      createdAt: d.createdAt.toISOString(),
    }));

    const mappedRoutines: RoutineSlot[] = routineRows.map(mapRoutineRow);

    const mappedHabits: Habit[] = habitRows.map((h) => ({
      id: h.id,
      title: h.title,
      category: (h.category as HabitCategory) || 'HEALTH',
      icon: h.icon || 'flame',
      targetPerDay: h.targetPerDay,
      daysOfWeek: Array.isArray(h.daysOfWeek) ? h.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: h.reminderMinutes ?? null,
      isActive: h.isActive,
      sortOrder: h.sortOrder,
    }));

    const mappedHabitLogs: HabitLog[] = habitLogRows.map((l) => ({
      id: l.id,
      habitId: l.habitId ?? null,
      routineId: l.routineId ?? null,
      localDate: l.localDate,
      completedCount: l.completedCount,
      completedAt: l.completedAt.toISOString(),
    }));

    const mappedFocusSessions: FocusSessionRecord[] = sessionRows.map((s) => ({
      id: s.id,
      taskId: s.taskId ?? null,
      routineId: s.routineId ?? null,
      title: s.title,
      projectName: s.projectName,
      localDate: s.localDate,
      plannedMinutes: s.plannedMinutes,
      actualMinutes: s.actualMinutes,
      addedExtraMinutes: s.addedExtraMinutes,
      outcome: (s.outcome as FocusSessionRecord['outcome']) || 'COMPLETED',
      energyAfter: (s.energyAfter as FocusSessionRecord['energyAfter']) || 'STEADY',
      reflectionNote: s.reflectionNote,
      completedAt: s.completedAt.toISOString(),
    }));

    const mappedMemoryFacts: SyncedMemoryFact[] = factRows.map((f) => ({
      id: f.id,
      category: (f.category as SyncedMemoryFact['category']) || 'FOCUS',
      text: f.text,
      createdAt: f.createdAt.toISOString(),
    }));

    const mappedExecutionFeedback: ExecutionFeedbackRecord[] = execFeedbackRows.map((ef) => ({
      id: ef.id,
      taskTitle: ef.taskTitle,
      plannedMinutes: ef.plannedMinutes,
      actualMinutes: ef.actualMinutes,
      completedFully: ef.completedFully,
      startedOnTime: (ef.startedOnTime as ExecutionFeedbackRecord['startedOnTime']) || 'ON_TIME',
      difficulty: ef.difficulty,
      note: ef.note,
      createdAt: ef.createdAt.toISOString(),
    }));

    return {
      user,
      projects: mappedProjects,
      tasks: mappedTasks,
      events: mappedEvents,
      blocks: mappedBlocks,
      routines: mappedRoutines,
      habits: mappedHabits,
      habitLogs: mappedHabitLogs,
      focusSessions: mappedFocusSessions,
      memoryFacts: mappedMemoryFacts,
      executionFeedback: mappedExecutionFeedback,
      decisionRecords: mappedDecisions,
    };
  } catch (error) {
    wrapDbError('getWorkspaceState', error);
  }
}

export async function lookupIdempotency(uid: string, key: string) {
  try {
    const [row] = await db
      .select()
      .from(idempotencyKeys)
      .where(and(eq(idempotencyKeys.ownerUid, uid), eq(idempotencyKeys.idempotencyKey, key)));
    return row ?? null;
  } catch (error) {
    wrapDbError('lookupIdempotency', error);
  }
}

export async function saveIdempotency(
  uid: string,
  key: string,
  status: number,
  body: unknown
) {
  try {
    await db
      .insert(idempotencyKeys)
      .values({
        ownerUid: uid,
        idempotencyKey: key,
        responseStatus: status,
        responseBody: body as Record<string, unknown>,
      })
      .onConflictDoNothing();

    // Opportunistically prune stale idempotency entries older than 7 days
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    await db
      .delete(idempotencyKeys)
      .where(and(eq(idempotencyKeys.ownerUid, uid), lt(idempotencyKeys.createdAt, cutoff)))
      .catch(() => {});
  } catch (error) {
    wrapDbError('saveIdempotency', error);
  }
}

export async function getInboxProjectId(uid: string): Promise<string> {
  const [inbox] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.ownerUid, uid), eq(projects.isInbox, true)));
  if (inbox) return inbox.id;

  const [created] = await db
    .insert(projects)
    .values({
      ownerUid: uid,
      name: 'Inbox',
      colorToken: 'periwinkle',
      isInbox: true,
      sortOrder: 0,
    })
    .returning();
  return created.id;
}

export async function saveOnboardingBlueprintInDb(
  uid: string,
  email: string,
  payload: {
    displayName: string;
    careerTitle?: string;
    hobbies?: string[];
    likes?: string[];
    motto?: string;
    usageStyle?: 'TIMELINE' | 'TIMERS' | 'RECOVERY';
    ianaTimezone: string;
    persona: 'WORKER' | 'FREELANCER' | 'ARTIST' | 'STUDENT' | 'FOUNDER' | 'CUSTOM';
    primaryGoal?: 'CALM_CONTROL' | 'DEEP_FOCUS' | 'WORK_LIFE' | 'BUILD_ROUTINE';
    stressLevel?: 'CALM' | 'BUSY' | 'OVERWHELMED';
    wakeMinutes: number;
    sleepMinutes: number;
    morningRituals: Array<'water' | 'stretch' | 'coffee' | 'walk' | 'review'>;
    peakFocus: 'MORNING' | 'MIDDAY' | 'EVENING';
    bufferMinutes: number;
    workStartMinutes: number;
    workEndMinutes: number;
    anchors: Array<{
      title: string;
      category: 'MEETING' | 'CLASS_WORK' | 'LUNCH' | 'BREAK' | 'OTHER';
      startTime: string;
      endTime: string;
    }>;
    tasks: Array<{
      title: string;
      estimateMinutes: number;
      priority: 'LOW' | 'MEDIUM' | 'HIGH';
      scheduledDateKey?: string;
      preferredStartTime?: string;
    }>;
    dateKey: string;
    nowMs?: number;
  }
) {
  try {
    await getOrBootstrapUser(uid, email, payload.displayName, payload.ianaTimezone);

    // Anchor server blueprint scheduling at the user's real live clock (never hardcoded 9:00 AM UTC!)
    // so mid-day and evening onboarding always places tasks ahead of NOW in the user's timezone.
    const serverNowMs = Date.now();
    const effectiveNowMs =
      typeof payload.nowMs === 'number' &&
      Number.isFinite(payload.nowMs) &&
      Math.abs(payload.nowMs - serverNowMs) < 24 * 60 * 60_000
        ? payload.nowMs
        : serverNowMs;

    const { workspace } = buildDayBlueprintFromOnboarding(
      {
        displayName: payload.displayName,
        careerTitle: payload.careerTitle,
        usageStyle: payload.usageStyle,
        ianaTimezone: payload.ianaTimezone,
        locationLabel: payload.ianaTimezone,
        persona: payload.persona,
        primaryGoal: payload.primaryGoal ?? 'CALM_CONTROL',
        stressLevel: payload.stressLevel ?? 'BUSY',
        wakeMinutes: payload.wakeMinutes,
        sleepMinutes: payload.sleepMinutes,
        morningRituals: payload.morningRituals,
        peakFocus: payload.peakFocus,
        dailyFocusHours: Math.max(
          2,
          Math.round((payload.workEndMinutes - payload.workStartMinutes) / 60)
        ),
        bufferMinutes: payload.bufferMinutes,
        workStartMinutes: payload.workStartMinutes,
        workEndMinutes: payload.workEndMinutes,
        anchors: payload.anchors.map((a, idx) => ({
          id: `a-${idx + 1}`,
          ...a,
          enabled: true,
        })),
        tasks: payload.tasks.map((t, idx) => ({
          id: `t-${idx + 1}`,
          ...t,
        })),
      },
      effectiveNowMs,
      { uid, email },
      { useUserTimezone: true }
    );

    await db.transaction(async (tx) => {
      await tx.delete(timeAllocations).where(eq(timeAllocations.ownerUid, uid));
      await tx.delete(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));
      await tx.delete(events).where(eq(events.ownerUid, uid));
      await tx.delete(subtasks).where(eq(subtasks.ownerUid, uid));
      await tx.delete(tasks).where(eq(tasks.ownerUid, uid));
      await tx.delete(projects).where(eq(projects.ownerUid, uid));
      await tx.delete(decisionRecords).where(eq(decisionRecords.ownerUid, uid));
      await tx.delete(routineTemplates).where(eq(routineTemplates.ownerUid, uid));

      await tx
        .update(users)
        .set({
          displayName: workspace.user.displayName,
          careerTitle: payload.careerTitle?.trim() || '',
          ...(payload.hobbies ? { hobbies: payload.hobbies } : {}),
          ...(payload.likes ? { likes: payload.likes } : {}),
          ...(payload.motto !== undefined ? { motto: payload.motto.trim() } : {}),
          usageStyle: payload.usageStyle ?? 'TIMELINE',
          ianaTimezone: workspace.user.ianaTimezone,
          bufferMinutes: workspace.user.bufferMinutes,
          workStartMinutes: workspace.user.workStartMinutes,
          workEndMinutes: workspace.user.workEndMinutes,
          persona: payload.persona,
          primaryGoal: payload.primaryGoal ?? 'CALM_CONTROL',
          stressLevel: payload.stressLevel ?? 'BUSY',
          wakeMinutes: payload.wakeMinutes,
          sleepMinutes: payload.sleepMinutes,
          peakFocus: payload.peakFocus,
          morningRituals: payload.morningRituals,
          autopilotEnabled: true,
          alarmSound: 'BELL',
          alarmVibrate: true,
          warnBeforeMinutes: 5,
          hasCompletedOnboarding: true,
          scheduleVersion: 1,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid));

      for (const r of workspace.routines ?? []) {
        await tx.insert(routineTemplates).values({
          ownerUid: uid,
          title: r.title,
          kind: r.kind,
          category: r.category,
          startMinutes: r.startMinutes,
          durationMinutes: r.durationMinutes,
          daysOfWeek: r.daysOfWeek,
          alarmEnabled: r.alarmEnabled,
          warnBeforeMinutes: r.warnBeforeMinutes,
          isActive: r.isActive,
          sortOrder: r.sortOrder,
        });
      }

      const projectIdMap = new Map<string, string>();
      for (const p of workspace.projects) {
        const [inserted] = await tx
          .insert(projects)
          .values({
            ownerUid: uid,
            name: p.name,
            colorToken: p.colorToken,
            isInbox: p.isInbox,
            sortOrder: p.sortOrder,
          })
          .returning();
        projectIdMap.set(p.id, inserted.id);
      }

      const taskIdMap = new Map<string, string>();
      for (const t of workspace.tasks) {
        const [inserted] = await tx
          .insert(tasks)
          .values({
            ownerUid: uid,
            projectId: projectIdMap.get(t.projectId)!,
            title: t.title,
            notes: t.notes,
            status: t.status,
            priority: t.priority,
            estimateMinutes: t.estimateMinutes,
            remainingMinutes: t.remainingMinutes,
            splittable: t.splittable,
            minChunkMinutes: t.minChunkMinutes,
            deadlineKind: t.deadlineKind,
            dueAt: t.dueAt ? new Date(t.dueAt) : null,
            dueLocalDate: t.dueLocalDate,
            version: 1,
          })
          .returning();
        taskIdMap.set(t.id, inserted.id);
      }

      const eventIdMap = new Map<string, string>();
      for (const e of workspace.events) {
        const [inserted] = await tx
          .insert(events)
          .values({
            ownerUid: uid,
            title: e.title,
            category: e.category,
            startAt: new Date(e.startAt),
            endAt: new Date(e.endAt),
            originIanaTz: e.originIanaTz,
            localWallStart: e.localWallStart,
            isLocked: true,
          })
          .returning();
        eventIdMap.set(e.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(e.startAt),
          endAt: new Date(e.endAt),
          kind: 'FIXED_EVENT',
          eventId: inserted.id,
          isActive: true,
        });
      }

      const blockIdMap = new Map<string, string>();
      for (const b of workspace.blocks) {
        const [inserted] = await tx
          .insert(scheduleBlocks)
          .values({
            ownerUid: uid,
            taskId: taskIdMap.get(b.taskId)!,
            startAt: new Date(b.startAt),
            endAt: new Date(b.endAt),
            originIanaTz: b.originIanaTz,
            localWallStart: b.localWallStart,
            status: b.status,
            isLocked: b.isLocked,
            scheduleVersion: 1,
          })
          .returning();
        blockIdMap.set(b.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(b.startAt),
          endAt: new Date(b.endAt),
          kind: 'TASK_BLOCK',
          scheduleBlockId: inserted.id,
          isActive: true,
        });
      }

      for (const dec of workspace.decisionRecords) {
        await tx.insert(decisionRecords).values({
          ownerUid: uid,
          triggerType: dec.triggerType,
          affectedBlockIds: dec.affectedBlockIds
            .map((oldId) => blockIdMap.get(oldId))
            .filter((x): x is string => Boolean(x)),
          protectedEventIds: dec.protectedEventIds
            .map((oldId) => eventIdMap.get(oldId))
            .filter((x): x is string => Boolean(x)),
          chosenStrategy: dec.chosenStrategy,
          disruptionVector: dec.disruptionVector,
          reasonCodes: dec.reasonCodes,
          explanationSnapshot: dec.explanationSnapshot,
          previousSnapshot: null,
        });
      }
    });
  } catch (error) {
    wrapDbError('saveOnboardingBlueprintInDb', error);
  }
}

export async function seedSampleWorkdayInDb(
  uid: string,
  email: string,
  displayName: string,
  ianaTimezone: string
) {
  try {
    const sample = createSampleWorkspaceState(Date.now(), ianaTimezone, {
      uid,
      email,
      displayName,
    });

    await db.transaction(async (tx) => {
      // Clear existing user items so sample day is crisp and conflict-free
      await tx.delete(timeAllocations).where(eq(timeAllocations.ownerUid, uid));
      await tx.delete(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));
      await tx.delete(events).where(eq(events.ownerUid, uid));
      await tx.delete(subtasks).where(eq(subtasks.ownerUid, uid));
      await tx.delete(tasks).where(eq(tasks.ownerUid, uid));
      await tx.delete(projects).where(eq(projects.ownerUid, uid));
      await tx.delete(decisionRecords).where(eq(decisionRecords.ownerUid, uid));

      await tx
        .update(users)
        .set({
          ianaTimezone,
          hasCompletedOnboarding: true,
          bufferMinutes: 10,
          workStartMinutes: 540,
          workEndMinutes: 1020,
          scheduleVersion: 1,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid));

      const projectIdMap = new Map<string, string>();
      for (const p of sample.projects) {
        const [inserted] = await tx
          .insert(projects)
          .values({
            ownerUid: uid,
            name: p.name,
            colorToken: p.colorToken,
            isInbox: p.isInbox,
            sortOrder: p.sortOrder,
          })
          .returning();
        projectIdMap.set(p.id, inserted.id);
      }

      const taskIdMap = new Map<string, string>();
      for (const t of sample.tasks) {
        const [inserted] = await tx
          .insert(tasks)
          .values({
            ownerUid: uid,
            projectId: projectIdMap.get(t.projectId)!,
            title: t.title,
            notes: t.notes,
            status: t.status,
            priority: t.priority,
            estimateMinutes: t.estimateMinutes,
            remainingMinutes: t.remainingMinutes,
            splittable: t.splittable,
            minChunkMinutes: t.minChunkMinutes,
            deadlineKind: t.deadlineKind,
            dueAt: t.dueAt ? new Date(t.dueAt) : null,
            dueLocalDate: t.dueLocalDate,
            version: 1,
          })
          .returning();
        taskIdMap.set(t.id, inserted.id);

        for (const sub of t.subtasks) {
          await tx.insert(subtasks).values({
            ownerUid: uid,
            taskId: inserted.id,
            title: sub.title,
            isCompleted: sub.isCompleted,
            sortOrder: sub.sortOrder,
          });
        }
      }

      const eventIdMap = new Map<string, string>();
      for (const e of sample.events) {
        const [inserted] = await tx
          .insert(events)
          .values({
            ownerUid: uid,
            title: e.title,
            category: e.category,
            startAt: new Date(e.startAt),
            endAt: new Date(e.endAt),
            originIanaTz: e.originIanaTz,
            localWallStart: e.localWallStart,
            isLocked: true,
          })
          .returning();
        eventIdMap.set(e.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(e.startAt),
          endAt: new Date(e.endAt),
          kind: 'FIXED_EVENT',
          eventId: inserted.id,
          isActive: true,
        });
      }

      const blockIdMap = new Map<string, string>();
      for (const b of sample.blocks) {
        const [inserted] = await tx
          .insert(scheduleBlocks)
          .values({
            ownerUid: uid,
            taskId: taskIdMap.get(b.taskId)!,
            startAt: new Date(b.startAt),
            endAt: new Date(b.endAt),
            originIanaTz: b.originIanaTz,
            localWallStart: b.localWallStart,
            status: b.status,
            isLocked: b.isLocked,
            scheduleVersion: 1,
          })
          .returning();
        blockIdMap.set(b.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(b.startAt),
          endAt: new Date(b.endAt),
          kind: 'TASK_BLOCK',
          scheduleBlockId: inserted.id,
          isActive: true,
        });
      }

      for (const d of sample.decisionRecords) {
        await tx.insert(decisionRecords).values({
          ownerUid: uid,
          triggerType: d.triggerType,
          affectedBlockIds: d.affectedBlockIds.map((id) => blockIdMap.get(id) ?? id),
          protectedEventIds: d.protectedEventIds.map((id) => eventIdMap.get(id) ?? id),
          chosenStrategy: d.chosenStrategy,
          disruptionVector: d.disruptionVector,
          reasonCodes: d.reasonCodes,
          explanationSnapshot: d.explanationSnapshot,
        });
      }
    });
  } catch (error) {
    wrapDbError('seedSampleWorkdayInDb', error);
  }
}

export async function completeOnboardingInDb(
  uid: string,
  payload: {
    title: string;
    estimateMinutes: number;
    isFixedTime: boolean;
    fixedStartAt?: string;
    fixedEndAt?: string;
    ianaTimezone?: string;
  }
) {
  try {
    const inboxId = await getInboxProjectId(uid);
    const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
    const user = mapUserRow(userRow);
    const tz = payload.ianaTimezone || user.ianaTimezone || 'UTC';
    const nowMs = Date.now();
    const todayKey = formatDateKeyInTimezone(nowMs, tz);

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          hasCompletedOnboarding: true,
          ianaTimezone: tz,
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid));

      const [newTask] = await tx
        .insert(tasks)
        .values({
          ownerUid: uid,
          projectId: inboxId,
          title: payload.title,
          notes: '',
          status: 'SCHEDULED',
          priority: 'HIGH',
          estimateMinutes: payload.estimateMinutes,
          remainingMinutes: payload.estimateMinutes,
          splittable: false,
          minChunkMinutes: 30,
          deadlineKind: 'NONE',
        })
        .returning();

      let startAt: Date;
      let endAt: Date;
      if (payload.isFixedTime && payload.fixedStartAt && payload.fixedEndAt) {
        startAt = new Date(payload.fixedStartAt);
        endAt = new Date(payload.fixedEndAt);
      } else {
        const existingEvents = await tx
          .select()
          .from(events)
          .where(eq(events.ownerUid, uid));
        const edf = scheduleTasksEDF({
          dateKey: todayKey,
          nowMs,
          settings: { ...user, ianaTimezone: tz },
          events: existingEvents.map((e) => ({
            id: e.id,
            title: e.title,
            category: e.category as FixedEvent['category'],
            startAt: e.startAt.toISOString(),
            endAt: e.endAt.toISOString(),
            originIanaTz: e.originIanaTz,
            localWallStart: e.localWallStart,
            isLocked: e.isLocked,
          })),
          lockedBlocks: [],
          tasksToSchedule: [
            {
              id: newTask.id,
              projectId: inboxId,
              title: newTask.title,
              notes: '',
              status: 'READY',
              priority: 'HIGH',
              estimateMinutes: payload.estimateMinutes,
              remainingMinutes: payload.estimateMinutes,
              splittable: false,
              minChunkMinutes: 30,
              deadlineKind: 'NONE',
              dueAt: null,
              dueLocalDate: null,
              version: 1,
              subtasks: [],
            },
          ],
          timezone: tz,
        });

        if (edf.placedBlocks[0]) {
          startAt = new Date(edf.placedBlocks[0].startAt);
          endAt = new Date(edf.placedBlocks[0].endAt);
        } else {
          const rounded = Math.ceil(nowMs / (5 * 60_000)) * 5 * 60_000;
          startAt = new Date(rounded);
          endAt = new Date(rounded + payload.estimateMinutes * 60_000);
        }
      }

      const [block] = await tx
        .insert(scheduleBlocks)
        .values({
          ownerUid: uid,
          taskId: newTask.id,
          startAt,
          endAt,
          originIanaTz: tz,
          localWallStart: formatTimeShortInTimezone(startAt.getTime(), tz),
          status: 'SCHEDULED',
          isLocked: payload.isFixedTime,
          scheduleVersion: user.scheduleVersion,
        })
        .returning();

      await tx.insert(timeAllocations).values({
        ownerUid: uid,
        startAt,
        endAt,
        kind: 'TASK_BLOCK',
        scheduleBlockId: block.id,
        isActive: true,
      });
    });
  } catch (error) {
    wrapDbError('completeOnboardingInDb', error);
  }
}

export async function createProjectInDb(
  uid: string,
  name: string,
  colorToken: Project['colorToken']
) {
  try {
    const existing = await db.select().from(projects).where(eq(projects.ownerUid, uid));
    const [created] = await db
      .insert(projects)
      .values({
        ownerUid: uid,
        name,
        colorToken,
        isInbox: false,
        sortOrder: existing.length,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('createProjectInDb', error);
  }
}

export async function createTaskInDb(
  uid: string,
  input: {
    title: string;
    notes: string;
    projectId?: string;
    priority: Task['priority'];
    estimateMinutes: number;
    splittable: boolean;
    minChunkMinutes: number;
    deadlineKind: Task['deadlineKind'];
    dueAt?: string | null;
    dueLocalDate?: string | null;
    scheduleNow: boolean;
    dateKey?: string;
    scheduledDateKey?: string;
    preferredStartTime?: string;
    alertEnabled?: boolean;
    repeatDays?: number[];
    subtasks?: string[];
  }
) {
  try {
    const projectId = input.projectId || (await getInboxProjectId(uid));
    const [projCheck] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.ownerUid, uid)));
    if (!projCheck) {
      return { error: 'Project not found', status: 404 as const };
    }

    const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
    const user = mapUserRow(userRow);

    const created = await db.transaction(async (tx) => {
      const [task] = await tx
        .insert(tasks)
        .values({
          ownerUid: uid,
          projectId,
          title: input.title,
          notes: input.notes,
          status: input.scheduleNow ? 'SCHEDULED' : projCheck.isInbox ? 'INBOX' : 'READY',
          priority: input.priority,
          estimateMinutes: input.estimateMinutes,
          remainingMinutes: input.estimateMinutes,
          splittable: input.splittable,
          minChunkMinutes: input.minChunkMinutes,
          deadlineKind: input.deadlineKind,
          dueAt: input.dueAt ? new Date(input.dueAt) : null,
          dueLocalDate: input.dueLocalDate ?? null,
        })
        .returning();

      if (input.subtasks && input.subtasks.length > 0) {
        for (let i = 0; i < input.subtasks.length; i++) {
          await tx.insert(subtasks).values({
            ownerUid: uid,
            taskId: task.id,
            title: input.subtasks[i],
            isCompleted: false,
            sortOrder: i,
          });
        }
      }

      let placed = false;
      let scheduledStartLabel: string | null = null;
      let conflictNote: string | null = null;

      if (input.scheduleNow) {
        const nowMs = Date.now();
        const userTz = user.ianaTimezone || 'UTC';
        const dateKey =
          input.scheduledDateKey || input.dateKey || formatDateKeyInTimezone(nowMs, userTz);
        const [evRows, blkRows, routineRows] = await Promise.all([
          tx.select().from(events).where(eq(events.ownerUid, uid)),
          tx.select().from(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid)),
          tx.select().from(routineTemplates).where(eq(routineTemplates.ownerUid, uid)),
        ]);

        const mappedEvents: FixedEvent[] = evRows.map((e) => ({
          id: e.id,
          title: e.title,
          category: e.category as FixedEvent['category'],
          startAt: e.startAt.toISOString(),
          endAt: e.endAt.toISOString(),
          originIanaTz: e.originIanaTz,
          localWallStart: e.localWallStart,
          isLocked: e.isLocked,
        }));
        const mappedRoutines: RoutineSlot[] = routineRows.map(mapRoutineRow);
        const protectedEvents = buildProtectedBusyEventsForDate(
          mappedEvents,
          mappedRoutines,
          dateKey,
          userTz,
          true
        );
        const activeBlocks = blkRows.filter(
          (b) => b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS'
        );

        // 1. Honor explicit preferredStartTime (HH:MM) in the user's real IANA timezone
        if (input.preferredStartTime && /^\d{2}:\d{2}$/.test(input.preferredStartTime)) {
          const dayStartMs = zonedDateKeyToDayStartMs(dateKey, userTz);
          const startMins = parseHHMMToMinutes(input.preferredStartTime);
          const startMs = dayStartMs + startMins * 60_000;
          const endMs = startMs + input.estimateMinutes * 60_000;

          const routineConflict = findConflictingRoutineOrEvent(
            startMs,
            endMs,
            mappedEvents,
            mappedRoutines,
            dateKey,
            userTz,
            true
          );
          const blockConflict = activeBlocks.find((b) =>
            hasTimeOverlap(startMs, endMs, b.startAt.getTime(), b.endAt.getTime())
          );

          if (!routineConflict && !blockConflict) {
            const [blk] = await tx
              .insert(scheduleBlocks)
              .values({
                ownerUid: uid,
                taskId: task.id,
                startAt: new Date(startMs),
                endAt: new Date(endMs),
                originIanaTz: userTz,
                localWallStart: formatTimeShortInTimezone(startMs, userTz),
                status: 'SCHEDULED',
                isLocked: false,
                scheduleVersion: user.scheduleVersion,
              })
              .returning();
            await tx.insert(timeAllocations).values({
              ownerUid: uid,
              startAt: new Date(startMs),
              endAt: new Date(endMs),
              kind: 'TASK_BLOCK',
              scheduleBlockId: blk.id,
              isActive: true,
            });
            placed = true;
            scheduledStartLabel = formatTimeShortInTimezone(startMs, userTz);
          } else if (routineConflict) {
            conflictNote = `Avoided conflict with "${routineConflict.title}"`;
          }
        }

        // 2. Auto-place into the nearest open conflict-free slot respecting daily essentials & routines
        if (!placed) {
          const dayStartMs = zonedDateKeyToDayStartMs(dateKey, userTz);
          const todayDateKey = formatDateKeyInTimezone(nowMs, userTz);
          const anchorNowMs =
            dateKey === todayDateKey
              ? nowMs
              : dayStartMs + user.workStartMinutes * 60_000;

          // Allow evening & post-midnight scheduling up to sleepMinutes when booking after standard workEndMinutes
          const rawWake = user.wakeMinutes ?? 420;
          const rawSleep = user.sleepMinutes ?? 1380;
          const sleepCutoff =
            rawSleep <= rawWake ? Math.min(1800, rawSleep + 1440) : rawSleep;
          const effectiveEndMinutes = Math.max(user.workEndMinutes, sleepCutoff);

          const edf = scheduleTasksEDF({
            dateKey,
            nowMs: anchorNowMs,
            settings: {
              ...user,
              workEndMinutes: effectiveEndMinutes,
            },
            events: protectedEvents,
            lockedBlocks: activeBlocks.map((b) => ({
              id: b.id,
              taskId: b.taskId,
              startAt: b.startAt.toISOString(),
              endAt: b.endAt.toISOString(),
              originIanaTz: b.originIanaTz,
              localWallStart: b.localWallStart,
              status: b.status as ScheduleBlock['status'],
              isLocked: true,
              scheduleVersion: b.scheduleVersion,
            })),
            tasksToSchedule: [
              {
                id: task.id,
                projectId: task.projectId,
                title: task.title,
                notes: task.notes,
                status: 'READY',
                priority: task.priority as Task['priority'],
                estimateMinutes: task.estimateMinutes,
                remainingMinutes: task.remainingMinutes,
                splittable: task.splittable,
                minChunkMinutes: task.minChunkMinutes,
                deadlineKind: task.deadlineKind as Task['deadlineKind'],
                dueAt: task.dueAt ? task.dueAt.toISOString() : null,
                dueLocalDate: task.dueLocalDate ?? null,
                version: task.version,
                subtasks: [],
              },
            ],
            timezone: userTz,
          });

          for (const b of edf.placedBlocks) {
            const [blk] = await tx
              .insert(scheduleBlocks)
              .values({
                ownerUid: uid,
                taskId: task.id,
                startAt: new Date(b.startAt),
                endAt: new Date(b.endAt),
                originIanaTz: userTz,
                localWallStart: formatTimeShortInTimezone(b.startAt, userTz),
                status: 'SCHEDULED',
                isLocked: false,
                scheduleVersion: user.scheduleVersion,
              })
              .returning();
            await tx.insert(timeAllocations).values({
              ownerUid: uid,
              startAt: new Date(b.startAt),
              endAt: new Date(b.endAt),
              kind: 'TASK_BLOCK',
              scheduleBlockId: blk.id,
              isActive: true,
            });
            placed = true;
            if (!scheduledStartLabel) {
              scheduledStartLabel = formatTimeShortInTimezone(b.startAt, userTz);
            }
          }
        }

        if (!placed) {
          await tx
            .update(tasks)
            .set({ status: 'READY' })
            .where(and(eq(tasks.id, task.id), eq(tasks.ownerUid, uid)));
        }
      }

      return { task, placed, scheduledStartLabel, conflictNote };
    });

    return { data: created, status: 201 as const };
  } catch (error) {
    wrapDbError('createTaskInDb', error);
  }
}

export async function createEventInDb(
  uid: string,
  input: {
    title: string;
    category: FixedEvent['category'];
    startAt: string;
    endAt: string;
    originIanaTz: string;
    localWallStart: string;
  }
) {
  try {
    const startMs = new Date(input.startAt).getTime();
    const endMs = new Date(input.endAt).getTime();
    if (endMs <= startMs) {
      return { error: 'End time must be after start time', status: 400 as const };
    }

    const result = await db.transaction(async (tx) => {
      const existingEvents = await tx
        .select()
        .from(events)
        .where(eq(events.ownerUid, uid));

      const fixedConflict = existingEvents.find((e) =>
        hasTimeOverlap(startMs, endMs, e.startAt.getTime(), e.endAt.getTime())
      );
      if (fixedConflict) {
        return {
          error: `Conflicts with locked fixed event "${fixedConflict.title}"`,
          conflictingEventId: fixedConflict.id,
          status: 409 as const,
        };
      }

      const [newEvent] = await tx
        .insert(events)
        .values({
          ownerUid: uid,
          title: input.title,
          category: input.category,
          startAt: new Date(startMs),
          endAt: new Date(endMs),
          originIanaTz: input.originIanaTz,
          localWallStart: input.localWallStart || formatTimeShort(startMs),
          isLocked: true,
        })
        .returning();

      await tx.insert(timeAllocations).values({
        ownerUid: uid,
        startAt: new Date(startMs),
        endAt: new Date(endMs),
        kind: 'FIXED_EVENT',
        eventId: newEvent.id,
        isActive: true,
      });

      const existingBlocks = await tx
        .select()
        .from(scheduleBlocks)
        .where(eq(scheduleBlocks.ownerUid, uid));
      const conflictingBlockIds = existingBlocks
        .filter(
          (b) =>
            (b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS') &&
            hasTimeOverlap(startMs, endMs, b.startAt.getTime(), b.endAt.getTime())
        )
        .map((b) => b.id);

      return {
        data: { event: newEvent, conflictingBlockIds },
        status: 201 as const,
      };
    });

    return result;
  } catch (error) {
    wrapDbError('createEventInDb', error);
  }
}

export async function updateEventInDb(
  uid: string,
  eventId: string,
  input: {
    title?: string;
    category?: FixedEvent['category'];
    startAt?: string;
    endAt?: string;
    originIanaTz?: string;
    localWallStart?: string;
  }
) {
  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(events)
        .where(and(eq(events.id, eventId), eq(events.ownerUid, uid)));

      if (!existing) {
        return { error: 'Event not found', status: 404 as const };
      }

      const startMs = input.startAt
        ? new Date(input.startAt).getTime()
        : existing.startAt.getTime();
      const endMs = input.endAt
        ? new Date(input.endAt).getTime()
        : existing.endAt.getTime();

      if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
        return { error: 'End time must be after start time', status: 400 as const };
      }

      const otherEvents = await tx
        .select()
        .from(events)
        .where(eq(events.ownerUid, uid));

      const fixedConflict = otherEvents.find(
        (e) =>
          e.id !== eventId &&
          hasTimeOverlap(startMs, endMs, e.startAt.getTime(), e.endAt.getTime())
      );
      if (fixedConflict) {
        return {
          error: `Conflicts with locked fixed event "${fixedConflict.title}"`,
          conflictingEventId: fixedConflict.id,
          status: 409 as const,
        };
      }

      const [updated] = await tx
        .update(events)
        .set({
          title: input.title ?? existing.title,
          category: input.category ?? existing.category,
          startAt: new Date(startMs),
          endAt: new Date(endMs),
          originIanaTz: input.originIanaTz ?? existing.originIanaTz,
          localWallStart: input.localWallStart ?? formatTimeShort(startMs),
        })
        .where(and(eq(events.id, eventId), eq(events.ownerUid, uid)))
        .returning();

      await tx
        .update(timeAllocations)
        .set({
          startAt: new Date(startMs),
          endAt: new Date(endMs),
        })
        .where(and(eq(timeAllocations.eventId, eventId), eq(timeAllocations.ownerUid, uid)));

      return { data: { event: updated }, status: 200 as const };
    });

    return result;
  } catch (error) {
    wrapDbError('updateEventInDb', error);
  }
}

export async function applyRecoveryPlanInDb(
  uid: string,
  payload: {
    scheduleVersion: number;
    triggerType: string;
    chosenStrategy: string;
    protectedEventIds: string[];
    reasonCodes: string[];
    disruptionVector: DisruptionVector;
    explanationSnapshot: DecisionExplanation;
    proposedBlocks: Array<{
      taskId: string;
      startAt: string;
      endAt: string;
      originIanaTz: string;
      localWallStart: string;
      status: string;
      isLocked: boolean;
    }>;
    updatedTaskRemaining?: { taskId: string; remainingMinutes: number };
  }
) {
  try {
    return await db.transaction(async (tx) => {
      const [userRow] = await tx.select().from(users).where(eq(users.uid, uid));
      if (!userRow) return { error: 'User not found', status: 404 as const };

      if (userRow.scheduleVersion !== payload.scheduleVersion) {
        return {
          error: 'Schedule was updated elsewhere. Refreshing latest plan.',
          code: 'STALE_SCHEDULE_VERSION',
          status: 409 as const,
        };
      }

      // Verify ownership of all referenced taskIds
      const userTasks = await tx.select().from(tasks).where(eq(tasks.ownerUid, uid));
      const validTaskIds = new Set(userTasks.map((t) => t.id));
      for (const pb of payload.proposedBlocks) {
        if (!validTaskIds.has(pb.taskId)) {
          return { error: 'Referenced task not found', status: 404 as const };
        }
      }

      // Verify zero overlap with fixed events and among proposed blocks
      const userEvents = await tx.select().from(events).where(eq(events.ownerUid, uid));
      for (const pb of payload.proposedBlocks) {
        if (pb.status === 'CANCELLED' || pb.status === 'MISSED') continue;
        const pStart = new Date(pb.startAt).getTime();
        const pEnd = new Date(pb.endAt).getTime();
        for (const ev of userEvents) {
          if (hasTimeOverlap(pStart, pEnd, ev.startAt.getTime(), ev.endAt.getTime())) {
            return {
              error: `Proposed block overlaps locked event "${ev.title}"`,
              code: 'OVERLAP_23P01',
              status: 409 as const,
            };
          }
        }
      }

      // Snapshot previous blocks for single-step Undo
      const prevBlocks = await tx
        .select()
        .from(scheduleBlocks)
        .where(eq(scheduleBlocks.ownerUid, uid));
      const previousSnapshot = {
        blocks: prevBlocks.map((b) => ({
          id: b.id,
          taskId: b.taskId,
          startAt: b.startAt.toISOString(),
          endAt: b.endAt.toISOString(),
          originIanaTz: b.originIanaTz,
          localWallStart: b.localWallStart,
          status: b.status,
          isLocked: b.isLocked,
          scheduleVersion: b.scheduleVersion,
        })),
      };

      const nextVersion = userRow.scheduleVersion + 1;

      if (payload.updatedTaskRemaining && validTaskIds.has(payload.updatedTaskRemaining.taskId)) {
        await tx
          .update(tasks)
          .set({
            remainingMinutes: payload.updatedTaskRemaining.remainingMinutes,
            updatedAt: new Date(),
          })
          .where(
            and(eq(tasks.id, payload.updatedTaskRemaining.taskId), eq(tasks.ownerUid, uid))
          );
      }

      // Replace task blocks & their time allocations atomically
      await tx
        .delete(timeAllocations)
        .where(and(eq(timeAllocations.ownerUid, uid), eq(timeAllocations.kind, 'TASK_BLOCK')));
      await tx.delete(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));

      const insertedIds: string[] = [];
      for (const pb of payload.proposedBlocks) {
        const [blk] = await tx
          .insert(scheduleBlocks)
          .values({
            ownerUid: uid,
            taskId: pb.taskId,
            startAt: new Date(pb.startAt),
            endAt: new Date(pb.endAt),
            originIanaTz: pb.originIanaTz || userRow.ianaTimezone,
            localWallStart: pb.localWallStart || formatTimeShort(pb.startAt),
            status: pb.status,
            isLocked: pb.isLocked,
            scheduleVersion: nextVersion,
          })
          .returning();
        insertedIds.push(blk.id);

        if (pb.status === 'SCHEDULED' || pb.status === 'IN_PROGRESS') {
          await tx.insert(timeAllocations).values({
            ownerUid: uid,
            startAt: new Date(pb.startAt),
            endAt: new Date(pb.endAt),
            kind: 'TASK_BLOCK',
            scheduleBlockId: blk.id,
            isActive: true,
          });
          await tx
            .update(tasks)
            .set({ status: 'SCHEDULED', updatedAt: new Date() })
            .where(and(eq(tasks.id, pb.taskId), eq(tasks.ownerUid, uid)));
        }
      }

      await tx
        .update(users)
        .set({ scheduleVersion: nextVersion, updatedAt: new Date() })
        .where(eq(users.uid, uid));

      const [dec] = await tx
        .insert(decisionRecords)
        .values({
          ownerUid: uid,
          triggerType: payload.triggerType,
          affectedBlockIds: insertedIds,
          protectedEventIds: payload.protectedEventIds,
          chosenStrategy: payload.chosenStrategy,
          disruptionVector: payload.disruptionVector,
          reasonCodes: payload.reasonCodes,
          explanationSnapshot: payload.explanationSnapshot,
          previousSnapshot,
        })
        .returning();

      return { data: { decisionId: dec.id, scheduleVersion: nextVersion }, status: 200 as const };
    });
  } catch (error) {
    wrapDbError('applyRecoveryPlanInDb', error);
  }
}

export async function undoDecisionInDb(uid: string, decisionId: string) {
  try {
    return await db.transaction(async (tx) => {
      const [dec] = await tx
        .select()
        .from(decisionRecords)
        .where(and(eq(decisionRecords.id, decisionId), eq(decisionRecords.ownerUid, uid)));

      if (!dec) return { error: 'Decision record not found', status: 404 as const };
      if (dec.undoneAt) return { error: 'Decision already undone', status: 409 as const };

      const prev = dec.previousSnapshot as { blocks?: ScheduleBlock[] } | null;
      if (!prev || !Array.isArray(prev.blocks)) {
        return { error: 'No rollback snapshot available for this entry', status: 400 as const };
      }

      const [userRow] = await tx.select().from(users).where(eq(users.uid, uid));
      const nextVersion = (userRow?.scheduleVersion ?? 1) + 1;

      await tx
        .delete(timeAllocations)
        .where(and(eq(timeAllocations.ownerUid, uid), eq(timeAllocations.kind, 'TASK_BLOCK')));
      await tx.delete(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));

      for (const b of prev.blocks) {
        const [restored] = await tx
          .insert(scheduleBlocks)
          .values({
            ownerUid: uid,
            taskId: b.taskId,
            startAt: new Date(b.startAt),
            endAt: new Date(b.endAt),
            originIanaTz: b.originIanaTz,
            localWallStart: b.localWallStart,
            status: b.status,
            isLocked: b.isLocked,
            scheduleVersion: nextVersion,
          })
          .returning();

        if (b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS') {
          await tx.insert(timeAllocations).values({
            ownerUid: uid,
            startAt: new Date(b.startAt),
            endAt: new Date(b.endAt),
            kind: 'TASK_BLOCK',
            scheduleBlockId: restored.id,
            isActive: true,
          });
        }
      }

      await tx
        .update(decisionRecords)
        .set({ undoneAt: new Date() })
        .where(and(eq(decisionRecords.id, decisionId), eq(decisionRecords.ownerUid, uid)));

      await tx
        .update(users)
        .set({ scheduleVersion: nextVersion, updatedAt: new Date() })
        .where(eq(users.uid, uid));

      return { data: { undone: true, scheduleVersion: nextVersion }, status: 200 as const };
    });
  } catch (error) {
    wrapDbError('undoDecisionInDb', error);
  }
}

export async function exportUserAccountData(uid: string, email: string) {
  try {
    const state = await getWorkspaceState(uid, email);
    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'prioritize-2.0-v1.0',
      ...state,
    };
  } catch (error) {
    wrapDbError('exportUserAccountData', error);
  }
}

export async function deleteUserAccountData(uid: string) {
  try {
    await db.delete(users).where(eq(users.uid, uid));
  } catch (error) {
    wrapDbError('deleteUserAccountData', error);
  }
}

export async function savePushSubscription(
  uid: string,
  endpoint: string,
  p256dh: string,
  auth: string,
  userAgent: string
) {
  try {
    const existing = await db
      .select()
      .from(pushSubscriptions)
      .where(and(eq(pushSubscriptions.ownerUid, uid), eq(pushSubscriptions.endpoint, endpoint)));

    if (existing.length > 0) {
      return existing[0];
    }

    const [created] = await db
      .insert(pushSubscriptions)
      .values({
        ownerUid: uid,
        endpoint,
        p256dh,
        auth,
        userAgent,
      })
      .returning();
    return created;
  } catch (error) {
    wrapDbError('savePushSubscription', error);
  }
}

export async function getUserPushSubscriptions(uid: string) {
  try {
    return await db
      .select()
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.ownerUid, uid));
  } catch (error) {
    wrapDbError('getUserPushSubscriptions', error);
  }
}

export async function deletePushSubscriptionById(subscriptionId: string): Promise<void> {
  try {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, subscriptionId));
  } catch (error) {
    wrapDbError('deletePushSubscriptionById', error);
  }
}

export async function listRoutinesInDb(uid: string): Promise<RoutineSlot[]> {
  try {
    const rows = await db
      .select()
      .from(routineTemplates)
      .where(eq(routineTemplates.ownerUid, uid))
      .orderBy(asc(routineTemplates.startMinutes), asc(routineTemplates.sortOrder));
    return rows.map(mapRoutineRow);
  } catch (error) {
    wrapDbError('listRoutinesInDb', error);
  }
}

export async function createRoutineInDb(
  uid: string,
  payload: Omit<RoutineSlot, 'id'>
): Promise<RoutineSlot> {
  try {
    const [created] = await db
      .insert(routineTemplates)
      .values({
        ownerUid: uid,
        title: payload.title,
        kind: payload.kind,
        category: payload.category,
        startMinutes: payload.startMinutes,
        durationMinutes: payload.durationMinutes,
        daysOfWeek: payload.daysOfWeek,
        alarmEnabled: payload.alarmEnabled,
        warnBeforeMinutes: payload.warnBeforeMinutes,
        isActive: payload.isActive,
        sortOrder: payload.sortOrder,
      })
      .returning();
    return mapRoutineRow(created);
  } catch (error) {
    wrapDbError('createRoutineInDb', error);
  }
}

export async function updateRoutineInDb(
  uid: string,
  routineId: string,
  updates: Partial<Omit<RoutineSlot, 'id'>>
): Promise<RoutineSlot | null> {
  try {
    const { createdAt: _ignoredCreatedAt, ...safeUpdates } = updates;
    const [updated] = await db
      .update(routineTemplates)
      .set({
        ...safeUpdates,
        updatedAt: new Date(),
      })
      .where(and(eq(routineTemplates.id, routineId), eq(routineTemplates.ownerUid, uid)))
      .returning();
    return updated ? mapRoutineRow(updated) : null;
  } catch (error) {
    wrapDbError('updateRoutineInDb', error);
  }
}

export async function deleteRoutineInDb(uid: string, routineId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(routineTemplates)
      .where(and(eq(routineTemplates.id, routineId), eq(routineTemplates.ownerUid, uid)))
      .returning({ id: routineTemplates.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteRoutineInDb', error);
  }
}

export async function replaceRoutinesInDb(
  uid: string,
  items: Array<Omit<RoutineSlot, 'id'>>
): Promise<RoutineSlot[]> {
  try {
    return await db.transaction(async (tx) => {
      await tx.delete(routineTemplates).where(eq(routineTemplates.ownerUid, uid));
      const inserted: RoutineSlot[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const [row] = await tx
          .insert(routineTemplates)
          .values({
            ownerUid: uid,
            title: item.title,
            kind: item.kind,
            category: item.category,
            startMinutes: item.startMinutes,
            durationMinutes: item.durationMinutes,
            daysOfWeek: item.daysOfWeek,
            alarmEnabled: item.alarmEnabled,
            warnBeforeMinutes: item.warnBeforeMinutes,
            isActive: item.isActive,
            sortOrder: item.sortOrder ?? i,
          })
          .returning();
        inserted.push(mapRoutineRow(row));
      }
      return inserted;
    });
  } catch (error) {
    wrapDbError('replaceRoutinesInDb', error);
  }
}

export async function getAllAutopilotPushTargets() {
  try {
    const subs = await db.select().from(pushSubscriptions);
    if (subs.length === 0) return [];
    const uids = Array.from(new Set(subs.map((s) => s.ownerUid)));
    const activeUsers = await db
      .select()
      .from(users)
      .where(and(inArray(users.uid, uids), eq(users.autopilotEnabled, true)));
    if (activeUsers.length === 0) return [];

    const activeUids = activeUsers.map((u) => u.uid);
    const activeRoutines = await db
      .select()
      .from(routineTemplates)
      .where(
        and(
          inArray(routineTemplates.ownerUid, activeUids),
          eq(routineTemplates.isActive, true),
          eq(routineTemplates.alarmEnabled, true)
        )
      );

    const subsByUid = new Map<string, typeof subs>();
    for (const s of subs) {
      const list = subsByUid.get(s.ownerUid) ?? [];
      list.push(s);
      subsByUid.set(s.ownerUid, list);
    }

    const routinesByUid = new Map<string, RoutineSlot[]>();
    for (const r of activeRoutines) {
      const list = routinesByUid.get(r.ownerUid) ?? [];
      list.push(mapRoutineRow(r));
      routinesByUid.set(r.ownerUid, list);
    }

    return activeUsers.map((u) => ({
      user: mapUserRow(u),
      subscriptions: subsByUid.get(u.uid) ?? [],
      routines: routinesByUid.get(u.uid) ?? [],
    }));
  } catch (error) {
    logStructured('ERROR', 'autopilot_push_targets_query_failed', {
      code: (error as { code?: string })?.code ?? 'unknown',
    });
    return [];
  }
}

export async function claimPushDispatchSlot(
  ownerUid: string,
  slotKey: string,
  localDate: string
): Promise<boolean> {
  try {
    const inserted = await db
      .insert(pushDispatchLogs)
      .values({ ownerUid, slotKey, localDate })
      .onConflictDoNothing()
      .returning({ slotKey: pushDispatchLogs.slotKey });
    return inserted.length > 0;
  } catch {
    return false;
  }
}

export async function createHabitInDb(
  uid: string,
  payload: Omit<Habit, 'id'>
): Promise<Habit> {
  try {
    const [row] = await db
      .insert(habits)
      .values({
        ownerUid: uid,
        title: payload.title,
        category: payload.category,
        icon: payload.icon,
        targetPerDay: payload.targetPerDay,
        daysOfWeek: payload.daysOfWeek,
        reminderMinutes: payload.reminderMinutes ?? null,
        isActive: payload.isActive,
        sortOrder: payload.sortOrder,
      })
      .returning();
    return {
      id: row.id,
      title: row.title,
      category: (row.category as HabitCategory) || 'HEALTH',
      icon: row.icon,
      targetPerDay: row.targetPerDay,
      daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: row.reminderMinutes ?? null,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    };
  } catch (error) {
    wrapDbError('createHabitInDb', error);
  }
}

export async function updateHabitInDb(
  uid: string,
  habitId: string,
  updates: Partial<Omit<Habit, 'id'>>
): Promise<Habit | null> {
  try {
    const [row] = await db
      .update(habits)
      .set({ ...updates, updatedAt: new Date() })
      .where(and(eq(habits.id, habitId), eq(habits.ownerUid, uid)))
      .returning();
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      category: (row.category as HabitCategory) || 'HEALTH',
      icon: row.icon,
      targetPerDay: row.targetPerDay,
      daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: row.reminderMinutes ?? null,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    };
  } catch (error) {
    wrapDbError('updateHabitInDb', error);
  }
}

export async function deleteHabitInDb(uid: string, habitId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(habits)
      .where(and(eq(habits.id, habitId), eq(habits.ownerUid, uid)))
      .returning({ id: habits.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteHabitInDb', error);
  }
}

export async function toggleHabitLogInDb(
  uid: string,
  payload: { habitId?: string; routineId?: string; localDate: string; completed: boolean }
): Promise<HabitLog | null> {
  try {
    const targetCondition = payload.habitId
      ? and(
          eq(habitLogs.ownerUid, uid),
          eq(habitLogs.habitId, payload.habitId),
          eq(habitLogs.localDate, payload.localDate)
        )
      : and(
          eq(habitLogs.ownerUid, uid),
          eq(habitLogs.routineId, payload.routineId!),
          eq(habitLogs.localDate, payload.localDate)
        );

    if (!payload.completed) {
      await db.delete(habitLogs).where(targetCondition);
      return null;
    }

    const existing = await db.select().from(habitLogs).where(targetCondition);
    if (existing.length > 0) {
      const row = existing[0];
      return {
        id: row.id,
        habitId: row.habitId ?? null,
        routineId: row.routineId ?? null,
        localDate: row.localDate,
        completedCount: row.completedCount,
        completedAt: row.completedAt.toISOString(),
      };
    }

    const [created] = await db
      .insert(habitLogs)
      .values({
        ownerUid: uid,
        habitId: payload.habitId ?? null,
        routineId: payload.routineId ?? null,
        localDate: payload.localDate,
        completedCount: 1,
      })
      .returning();
    return {
      id: created.id,
      habitId: created.habitId ?? null,
      routineId: created.routineId ?? null,
      localDate: created.localDate,
      completedCount: created.completedCount,
      completedAt: created.completedAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('toggleHabitLogInDb', error);
  }
}

export async function recordFocusSessionInDb(
  uid: string,
  payload: Omit<FocusSessionRecord, 'id' | 'completedAt'>
): Promise<FocusSessionRecord> {
  try {
    const [row] = await db
      .insert(focusSessions)
      .values({
        ownerUid: uid,
        taskId: payload.taskId ?? null,
        routineId: payload.routineId ?? null,
        title: payload.title,
        projectName: payload.projectName,
        localDate: payload.localDate,
        plannedMinutes: payload.plannedMinutes,
        actualMinutes: payload.actualMinutes,
        addedExtraMinutes: payload.addedExtraMinutes,
        outcome: payload.outcome,
        energyAfter: payload.energyAfter,
        reflectionNote: payload.reflectionNote,
      })
      .returning();
    return {
      id: row.id,
      taskId: row.taskId ?? null,
      routineId: row.routineId ?? null,
      title: row.title,
      projectName: row.projectName,
      localDate: row.localDate,
      plannedMinutes: row.plannedMinutes,
      actualMinutes: row.actualMinutes,
      addedExtraMinutes: row.addedExtraMinutes,
      outcome: (row.outcome as FocusSessionRecord['outcome']) || 'COMPLETED',
      energyAfter: (row.energyAfter as FocusSessionRecord['energyAfter']) || 'STEADY',
      reflectionNote: row.reflectionNote,
      completedAt: row.completedAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('recordFocusSessionInDb', error);
  }
}

export async function createMemoryFactInDb(
  uid: string,
  category: SyncedMemoryFact['category'],
  text: string
): Promise<SyncedMemoryFact> {
  try {
    const [row] = await db
      .insert(memoryFacts)
      .values({ ownerUid: uid, category, text })
      .returning();
    return {
      id: row.id,
      category: (row.category as SyncedMemoryFact['category']) || 'FOCUS',
      text: row.text,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('createMemoryFactInDb', error);
  }
}

export async function deleteMemoryFactInDb(uid: string, factId: string): Promise<boolean> {
  try {
    const deleted = await db
      .delete(memoryFacts)
      .where(and(eq(memoryFacts.id, factId), eq(memoryFacts.ownerUid, uid)))
      .returning({ id: memoryFacts.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteMemoryFactInDb', error);
  }
}

export interface UserBillingRecord {
  uid: string;
  planTier: PlanTier;
  subscriptionStatus: SubscriptionStatus;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: string | null;
}

export async function getUserBillingRecord(uid: string): Promise<UserBillingRecord | null> {
  try {
    const [row] = await db
      .select({
        uid: users.uid,
        planTier: users.planTier,
        subscriptionStatus: users.subscriptionStatus,
        stripeCustomerId: users.stripeCustomerId,
        stripeSubscriptionId: users.stripeSubscriptionId,
        currentPeriodEnd: users.currentPeriodEnd,
      })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (!row) return null;
    return {
      uid: row.uid,
      planTier: (row.planTier as PlanTier) || 'FREE',
      subscriptionStatus: (row.subscriptionStatus as SubscriptionStatus) || 'inactive',
      stripeCustomerId: row.stripeCustomerId ?? null,
      stripeSubscriptionId: row.stripeSubscriptionId ?? null,
      currentPeriodEnd: row.currentPeriodEnd ? row.currentPeriodEnd.toISOString() : null,
    };
  } catch (error) {
    wrapDbError('getUserBillingRecord', error);
  }
}

export async function updateUserBillingInDb(
  uid: string,
  updates: {
    planTier?: PlanTier;
    subscriptionStatus?: SubscriptionStatus;
    stripeCustomerId?: string;
    stripeSubscriptionId?: string;
    currentPeriodEnd?: Date | null;
  }
): Promise<void> {
  try {
    const patch: Record<string, unknown> = { updatedAt: new Date() };
    if (updates.planTier !== undefined) patch.planTier = updates.planTier;
    if (updates.subscriptionStatus !== undefined) patch.subscriptionStatus = updates.subscriptionStatus;
    if (updates.stripeCustomerId !== undefined) patch.stripeCustomerId = updates.stripeCustomerId;
    if (updates.stripeSubscriptionId !== undefined)
      patch.stripeSubscriptionId = updates.stripeSubscriptionId;
    if (updates.currentPeriodEnd !== undefined) patch.currentPeriodEnd = updates.currentPeriodEnd;

    await db.update(users).set(patch).where(eq(users.uid, uid));
  } catch (error) {
    wrapDbError('updateUserBillingInDb', error);
  }
}

export async function updateUserBillingByStripeCustomerId(
  stripeCustomerId: string,
  updates: {
    planTier: PlanTier;
    subscriptionStatus: SubscriptionStatus;
    stripeSubscriptionId?: string;
    currentPeriodEnd?: Date | null;
  }
): Promise<void> {
  try {
    const patch: Record<string, unknown> = {
      planTier: updates.planTier,
      subscriptionStatus: updates.subscriptionStatus,
      updatedAt: new Date(),
    };
    if (updates.stripeSubscriptionId !== undefined) {
      patch.stripeSubscriptionId = updates.stripeSubscriptionId;
    }
    if (updates.currentPeriodEnd !== undefined) {
      patch.currentPeriodEnd = updates.currentPeriodEnd;
    }
    await db.update(users).set(patch).where(eq(users.stripeCustomerId, stripeCustomerId));
  } catch (error) {
    wrapDbError('updateUserBillingByStripeCustomerId', error);
  }
}

export async function createFeedbackReportInDb(
  uid: string,
  category: 'BUG' | 'IDEA' | 'BILLING' | 'OTHER',
  message: string,
  screen: string
): Promise<{ id: string }> {
  try {
    const [row] = await db
      .insert(feedbackReports)
      .values({ ownerUid: uid, category, message, screen })
      .returning({ id: feedbackReports.id });
    return { id: row.id };
  } catch (error) {
    wrapDbError('createFeedbackReportInDb', error);
  }
}

export async function createPublicEarlyAccessSignupInDb(
  email: string,
  platform: 'android' | 'ios' | 'web'
): Promise<{ id: string }> {
  try {
    const [row] = await db
      .insert(feedbackReports)
      .values({
        ownerUid: null,
        category: 'WAITLIST',
        message: `${email.trim().toLowerCase()} [${platform}]`,
        screen: 'website',
      })
      .returning({ id: feedbackReports.id });
    return { id: row.id };
  } catch (error) {
    wrapDbError('createPublicEarlyAccessSignupInDb', error);
  }
}

export async function deleteProjectInDb(uid: string, projectId: string): Promise<boolean> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId)) {
    return false;
  }
  try {
    const [target] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, projectId), eq(projects.ownerUid, uid)))
      .limit(1);
    if (!target || target.isInbox) return false;

    const [inbox] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.ownerUid, uid), eq(projects.isInbox, true)))
      .limit(1);

    if (inbox) {
      await db
        .update(tasks)
        .set({ projectId: inbox.id, updatedAt: new Date() })
        .where(and(eq(tasks.ownerUid, uid), eq(tasks.projectId, projectId)));
    }

    const deleted = await db
      .delete(projects)
      .where(and(eq(projects.id, projectId), eq(projects.ownerUid, uid)))
      .returning({ id: projects.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError('deleteProjectInDb', error);
  }
}

export async function createExecutionFeedbackInDb(
  uid: string,
  input: {
    taskTitle: string;
    plannedMinutes: number;
    actualMinutes: number;
    completedFully: boolean;
    startedOnTime: 'ON_TIME' | 'EARLY' | 'SLIGHTLY_LATE' | 'LATE';
    difficulty: string;
    note: string;
  }
): Promise<ExecutionFeedbackRecord> {
  try {
    const [row] = await db
      .insert(executionFeedback)
      .values({
        ownerUid: uid,
        taskTitle: input.taskTitle,
        plannedMinutes: input.plannedMinutes,
        actualMinutes: input.actualMinutes,
        completedFully: input.completedFully,
        startedOnTime: input.startedOnTime,
        difficulty: input.difficulty,
        note: input.note,
      })
      .returning();

    return {
      id: row.id,
      taskTitle: row.taskTitle,
      plannedMinutes: row.plannedMinutes,
      actualMinutes: row.actualMinutes,
      completedFully: row.completedFully,
      startedOnTime: (row.startedOnTime as ExecutionFeedbackRecord['startedOnTime']) || 'ON_TIME',
      difficulty: row.difficulty,
      note: row.note,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    wrapDbError('createExecutionFeedbackInDb', error);
  }
}



