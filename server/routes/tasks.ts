import type express from 'express';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  requireAuth,
  sendSafeServerError,
  type AuthRequest,
  type RateLimitFn,
} from '../middleware/auth.ts';
import { db } from '../../src/db/index.ts';
import {
  events,
  projects,
  routineTemplates,
  scheduleBlocks,
  subtasks,
  tasks,
  timeAllocations,
  users,
} from '../../src/db/schema.ts';
import {
  applyRecoveryPlanInDb,
  createEventInDb,
  createHabitInDb,
  createMemoryFactInDb,
  createProjectInDb,
  createRoutineInDb,
  createTaskInDb,
  deleteHabitInDb,
  deleteMemoryFactInDb,
  deleteProjectInDb,
  deleteRoutineInDb,
  getWorkspaceState,
  listRoutinesInDb,
  lookupIdempotency,
  recordFocusSessionInDb,
  replaceRoutinesInDb,
  saveIdempotency,
  seedSampleWorkdayInDb,
  toggleHabitLogInDb,
  undoDecisionInDb,
  updateEventInDb,
  updateHabitInDb,
  updateRoutineInDb,
} from '../../src/db/repository.ts';
import {
  ApplyRecoverySchema,
  CheckInActionSchema,
  CreateEventSchema,
  CreateHabitSchema,
  CreateMemoryFactSchema,
  CreateProjectSchema,
  CreateRoutineSchema,
  CreateSubtaskSchema,
  CreateTaskSchema,
  RecordFocusSessionSchema,
  ReplaceRoutinesSchema,
  ScheduleTaskNowSchema,
  ToggleHabitLogSchema,
  ToggleSubtaskSchema,
  UpdateEventSchema,
  UpdateHabitSchema,
  UpdateRoutineSchema,
  UpdateTaskSchema,
} from '../../src/shared/schemas.ts';
import { formatTimeShort, scheduleTasksEDF } from '../../src/domain/scheduler.ts';
import {
  buildProtectedBusyEventsForDate,
  findConflictingRoutineOrEvent,
} from '../../src/domain/routineEngine.ts';
import { isUuidString } from '../../src/domain/aiHelpers.ts';
import type { FixedEvent, RoutineCategory, RoutineSlot, ScheduleBlock } from '../../src/domain/types.ts';

const RestoreSnapshotSchema = z.object({
  upsertTasks: z
    .array(
      z.object({
        id: z.string().uuid(),
        projectId: z.string().uuid(),
        title: z.string().min(1).max(200),
        notes: z.string().max(4000).default(''),
        status: z.enum([
          'INBOX',
          'READY',
          'SCHEDULED',
          'IN_PROGRESS',
          'COMPLETED',
          'MISSED',
          'ARCHIVED',
        ]),
        priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
        estimateMinutes: z.number().int().min(5).max(480),
        remainingMinutes: z.number().int().min(0).max(480),
        splittable: z.boolean().default(false),
        minChunkMinutes: z.number().int().min(5).max(240).default(30),
        deadlineKind: z.enum(['NONE', 'HARD_INSTANT', 'LOCAL_DATE_EOD']).default('NONE'),
        dueAt: z.string().datetime().nullable().optional(),
        dueLocalDate: z.string().max(16).nullable().optional(),
      })
    )
    .max(40)
    .default([]),
  deleteTaskIds: z.array(z.string().uuid()).max(40).default([]),
  upsertBlocks: z
    .array(
      z.object({
        id: z.string().uuid(),
        taskId: z.string().uuid(),
        startAt: z.string().datetime(),
        endAt: z.string().datetime(),
        originIanaTz: z.string().max(64).default('UTC'),
        localWallStart: z.string().max(40).default(''),
        status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'CANCELLED']),
        isLocked: z.boolean().default(false),
      })
    )
    .max(60)
    .default([]),
  deleteBlockIds: z.array(z.string().uuid()).max(60).default([]),
  upsertEvents: z
    .array(
      z.object({
        id: z.string().uuid(),
        title: z.string().min(1).max(160),
        category: z.enum(['MEETING', 'CLASS_WORK', 'LUNCH', 'BREAK', 'OTHER']).default('OTHER'),
        startAt: z.string().datetime(),
        endAt: z.string().datetime(),
        originIanaTz: z.string().max(64).default('UTC'),
        localWallStart: z.string().max(40).default(''),
        isLocked: z.boolean().default(true),
      })
    )
    .max(40)
    .default([]),
  deleteEventIds: z.array(z.string().uuid()).max(40).default([]),
});

export function registerTaskAndWorkspaceRoutes(
  app: express.Express,
  rateLimit: RateLimitFn
): void {
  app.get('/api/workspace', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@prioritize.day`;
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const tz = typeof req.query.tz === 'string' ? req.query.tz.slice(0, 100) : 'UTC';
      const workspace = await getWorkspaceState(uid, email, name, tz);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, 'workspace.get', error, 'Failed to load workspace');
    }
  });

  app.post('/api/workspace/seed-sample', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@prioritize.day`;
      const name = typeof req.user!.name === 'string' ? req.user!.name : 'Friend';
      const tz = typeof req.body?.ianaTimezone === 'string' ? req.body.ianaTimezone.slice(0, 100) : 'UTC';
      await seedSampleWorkdayInDb(uid, email, name, tz);
      const workspace = await getWorkspaceState(uid, email, name, tz);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, 'workspace.seed', error, 'Failed to load sample workday');
    }
  });

  app.post(
    '/api/workspace/restore-snapshot',
    requireAuth,
    rateLimit(60, 60_000),
    async (req: AuthRequest, res) => {
      const parsed = RestoreSnapshotSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Invalid undo snapshot payload' });
      }
      try {
        const uid = req.user!.uid;
        const {
          upsertTasks,
          deleteTaskIds,
          upsertBlocks,
          deleteBlockIds,
          upsertEvents,
          deleteEventIds,
        } = parsed.data;

        await db.transaction(async (tx) => {
          const ownedProjects = await tx
            .select({ id: projects.id })
            .from(projects)
            .where(eq(projects.ownerUid, uid));
          const ownedProjectIds = new Set(ownedProjects.map((p) => p.id));
          const fallbackProjectId = ownedProjects[0]?.id;

          for (const t of upsertTasks) {
            const safeProjectId = ownedProjectIds.has(t.projectId) ? t.projectId : fallbackProjectId;
            if (!safeProjectId) continue;
            await tx
              .insert(tasks)
              .values({
                id: t.id,
                ownerUid: uid,
                projectId: safeProjectId,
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
                dueLocalDate: t.dueLocalDate ?? null,
              })
              .onConflictDoUpdate({
                target: tasks.id,
                set: {
                  title: t.title,
                  notes: t.notes,
                  status: t.status,
                  priority: t.priority,
                  estimateMinutes: t.estimateMinutes,
                  remainingMinutes: t.remainingMinutes,
                  dueAt: t.dueAt ? new Date(t.dueAt) : null,
                  dueLocalDate: t.dueLocalDate ?? null,
                  updatedAt: new Date(),
                },
                where: eq(tasks.ownerUid, uid),
              });
          }

          for (const b of upsertBlocks) {
            await tx
              .insert(scheduleBlocks)
              .values({
                id: b.id,
                ownerUid: uid,
                taskId: b.taskId,
                startAt: new Date(b.startAt),
                endAt: new Date(b.endAt),
                originIanaTz: b.originIanaTz,
                localWallStart: b.localWallStart,
                status: b.status,
                isLocked: b.isLocked,
              })
              .onConflictDoUpdate({
                target: scheduleBlocks.id,
                set: {
                  startAt: new Date(b.startAt),
                  endAt: new Date(b.endAt),
                  localWallStart: b.localWallStart,
                  status: b.status,
                  isLocked: b.isLocked,
                },
                where: eq(scheduleBlocks.ownerUid, uid),
              });
          }

          for (const ev of upsertEvents) {
            await tx
              .insert(events)
              .values({
                id: ev.id,
                ownerUid: uid,
                title: ev.title,
                category: ev.category,
                startAt: new Date(ev.startAt),
                endAt: new Date(ev.endAt),
                originIanaTz: ev.originIanaTz,
                localWallStart: ev.localWallStart,
                isLocked: ev.isLocked,
              })
              .onConflictDoUpdate({
                target: events.id,
                set: {
                  title: ev.title,
                  category: ev.category,
                  startAt: new Date(ev.startAt),
                  endAt: new Date(ev.endAt),
                  localWallStart: ev.localWallStart,
                  isLocked: ev.isLocked,
                },
                where: eq(events.ownerUid, uid),
              });
          }

          for (const blockId of deleteBlockIds) {
            await tx
              .delete(scheduleBlocks)
              .where(and(eq(scheduleBlocks.id, blockId), eq(scheduleBlocks.ownerUid, uid)));
          }
          for (const taskId of deleteTaskIds) {
            await tx
              .delete(tasks)
              .where(and(eq(tasks.id, taskId), eq(tasks.ownerUid, uid)));
          }
          for (const eventId of deleteEventIds) {
            await tx
              .delete(events)
              .where(and(eq(events.id, eventId), eq(events.ownerUid, uid)));
          }
        });

        res.json({ ok: true });
      } catch (error) {
        return sendSafeServerError(
          res,
          'workspace.restore_snapshot',
          error,
          'Failed to sync undo state'
        );
      }
    }
  );

  app.post('/api/projects', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid project data', issues: parsed.error.issues });
    }
    try {
      const project = await createProjectInDb(req.user!.uid, parsed.data.name, parsed.data.colorToken);
      res.status(201).json(project);
    } catch (error) {
      return sendSafeServerError(res, 'projects.create', error, 'Failed to create project');
    }
  });

  app.delete('/api/projects/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const deleted = await deleteProjectInDb(req.user!.uid, String(req.params.id));
      if (!deleted) {
        return res.status(404).json({ error: 'Folder not found or cannot be deleted.' });
      }
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'projects.delete', error, 'Failed to delete folder');
    }
  });

  app.post('/api/tasks', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid task data', issues: parsed.error.issues });
    }
    try {
      const uid = req.user!.uid;
      const idempKey = req.header('Idempotency-Key')?.trim();
      if (idempKey) {
        const cached = await lookupIdempotency(uid, idempKey);
        if (cached) {
          return res.status(cached.responseStatus).json(cached.responseBody);
        }
      }
      const result = await createTaskInDb(uid, parsed.data);
      if ('error' in result) {
        return res.status(result.status).json({ error: result.error });
      }
      if (idempKey) {
        await saveIdempotency(uid, idempKey, result.status, result.data);
      }
      res.status(result.status).json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'tasks.create', error, 'Failed to create task');
    }
  });

  app.patch('/api/tasks/:id', requireAuth, rateLimit(90, 60_000), async (req: AuthRequest, res) => {
    const parsed = UpdateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid task update', issues: parsed.error.issues });
    }
    try {
      const uid = req.user!.uid;
      const taskId = req.params.id;
      if (!isUuidString(taskId)) {
        return res.status(404).json({ error: 'Task not found' });
      }
      const updates: Record<string, unknown> = { updatedAt: new Date() };
      const d = parsed.data;
      if (d.title !== undefined) updates.title = d.title;
      if (d.notes !== undefined) updates.notes = d.notes;
      if (d.projectId !== undefined) {
        const [ownedProject] = await db
          .select({ id: projects.id })
          .from(projects)
          .where(and(eq(projects.id, d.projectId), eq(projects.ownerUid, uid)));
        if (!ownedProject) {
          return res.status(404).json({ error: 'Project not found' });
        }
        updates.projectId = d.projectId;
      }
      if (d.status !== undefined) updates.status = d.status;
      if (d.priority !== undefined) updates.priority = d.priority;
      if (d.estimateMinutes !== undefined) updates.estimateMinutes = d.estimateMinutes;
      if (d.remainingMinutes !== undefined) updates.remainingMinutes = d.remainingMinutes;
      if (d.splittable !== undefined) updates.splittable = d.splittable;
      if (d.minChunkMinutes !== undefined) updates.minChunkMinutes = d.minChunkMinutes;
      if (d.deadlineKind !== undefined) updates.deadlineKind = d.deadlineKind;
      if (d.dueAt !== undefined) updates.dueAt = d.dueAt ? new Date(d.dueAt) : null;
      if (d.dueLocalDate !== undefined) updates.dueLocalDate = d.dueLocalDate;

      const [updated] = await db
        .update(tasks)
        .set(updates)
        .where(and(eq(tasks.id, taskId), eq(tasks.ownerUid, uid)))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Task not found' });
      }
      if (d.status === 'COMPLETED') {
        await db
          .update(scheduleBlocks)
          .set({ status: 'COMPLETED' })
          .where(and(eq(scheduleBlocks.taskId, taskId), eq(scheduleBlocks.ownerUid, uid)));
      }
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'tasks.update', error, 'Failed to update task');
    }
  });

  app.delete('/api/tasks/:id', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Task not found' });
      }
      const [deleted] = await db
        .delete(tasks)
        .where(and(eq(tasks.id, req.params.id), eq(tasks.ownerUid, uid)))
        .returning();
      if (!deleted) return res.status(404).json({ error: 'Task not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'tasks.delete', error, 'Failed to delete task');
    }
  });

  app.patch('/api/blocks/:id', requireAuth, rateLimit(90, 60_000), async (req: AuthRequest, res) => {
    const schema = z.object({
      startAt: z.string().datetime().optional(),
      endAt: z.string().datetime().optional(),
      localWallStart: z.string().max(40).optional(),
      status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'CANCELLED']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid block update' });
    }
    try {
      const uid = req.user!.uid;
      const blockId = req.params.id;
      if (!isUuidString(blockId)) {
        return res.status(404).json({ error: 'Schedule block not found' });
      }
      const updates: Record<string, unknown> = {};
      if (parsed.data.startAt !== undefined) updates.startAt = new Date(parsed.data.startAt);
      if (parsed.data.endAt !== undefined) updates.endAt = new Date(parsed.data.endAt);
      if (parsed.data.localWallStart !== undefined) updates.localWallStart = parsed.data.localWallStart;
      if (parsed.data.status !== undefined) updates.status = parsed.data.status;

      const [updated] = await db
        .update(scheduleBlocks)
        .set(updates)
        .where(and(eq(scheduleBlocks.id, blockId), eq(scheduleBlocks.ownerUid, uid)))
        .returning();

      if (!updated) {
        return res.status(404).json({ error: 'Schedule block not found' });
      }
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'blocks.update', error, 'Failed to update schedule block');
    }
  });

  app.post('/api/blocks', requireAuth, rateLimit(90, 60_000), async (req: AuthRequest, res) => {
    const schema = z.object({
      taskId: z.string().uuid(),
      startAt: z.string().datetime(),
      endAt: z.string().datetime(),
      localWallStart: z.string().max(40),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid schedule block payload' });
    }
    try {
      const uid = req.user!.uid;
      const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
      const [taskRow] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.ownerUid, uid)));

      if (!taskRow || !userRow) {
        return res.status(404).json({ error: 'Task not found' });
      }

      const [created] = await db
        .insert(scheduleBlocks)
        .values({
          ownerUid: uid,
          taskId: taskRow.id,
          startAt: new Date(parsed.data.startAt),
          endAt: new Date(parsed.data.endAt),
          originIanaTz: userRow.ianaTimezone,
          localWallStart: parsed.data.localWallStart,
          status: 'SCHEDULED',
          isLocked: false,
          scheduleVersion: userRow.scheduleVersion,
        })
        .returning();

      if (taskRow.status !== 'COMPLETED') {
        await db
          .update(tasks)
          .set({ status: 'SCHEDULED', updatedAt: new Date() })
          .where(and(eq(tasks.id, taskRow.id), eq(tasks.ownerUid, uid)));
      }

      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'blocks.create', error, 'Failed to create schedule block');
    }
  });

  app.post('/api/tasks/:id/subtasks', requireAuth, rateLimit(80, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateSubtaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid subtask title' });
    }
    try {
      const uid = req.user!.uid;
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Task not found' });
      }
      const [task] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, req.params.id), eq(tasks.ownerUid, uid)));
      if (!task) return res.status(404).json({ error: 'Task not found' });

      const existing = await db
        .select()
        .from(subtasks)
        .where(and(eq(subtasks.taskId, task.id), eq(subtasks.ownerUid, uid)));

      const [sub] = await db
        .insert(subtasks)
        .values({
          ownerUid: uid,
          taskId: task.id,
          title: parsed.data.title,
          isCompleted: false,
          sortOrder: existing.length,
        })
        .returning();

      res.status(201).json(sub);
    } catch (error) {
      return sendSafeServerError(res, 'subtasks.create', error, 'Failed to create subtask');
    }
  });

  app.patch('/api/subtasks/:id', requireAuth, rateLimit(120, 60_000), async (req: AuthRequest, res) => {
    const parsed = ToggleSubtaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid subtask update' });
    }
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Subtask not found' });
      }
      const [updated] = await db
        .update(subtasks)
        .set({ isCompleted: parsed.data.isCompleted })
        .where(and(eq(subtasks.id, req.params.id), eq(subtasks.ownerUid, req.user!.uid)))
        .returning();
      if (!updated) return res.status(404).json({ error: 'Subtask not found' });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'subtasks.toggle', error, 'Failed to update subtask');
    }
  });

  app.post('/api/events', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid event data', issues: parsed.error.issues });
    }
    try {
      const uid = req.user!.uid;
      const idempKey = req.header('Idempotency-Key')?.trim();
      if (idempKey) {
        const cached = await lookupIdempotency(uid, idempKey);
        if (cached) return res.status(cached.responseStatus).json(cached.responseBody);
      }
      const result = await createEventInDb(uid, parsed.data);
      if ('error' in result) {
        return res.status(result.status).json(result);
      }
      if (idempKey) {
        await saveIdempotency(uid, idempKey, result.status, result.data);
      }
      res.status(result.status).json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'events.create', error, 'Failed to create event');
    }
  });

  app.patch('/api/events/:id', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    if (!isUuidString(req.params.id)) {
      return res.status(404).json({ error: 'Event not found' });
    }
    const parsed = UpdateEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid event update', issues: parsed.error.issues });
    }
    try {
      const result = await updateEventInDb(req.user!.uid, req.params.id, parsed.data);
      if ('error' in result) {
        return res.status(result.status).json(result);
      }
      res.status(result.status).json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'events.update', error, 'Failed to update event');
    }
  });

  app.delete('/api/events/:id', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Event not found' });
      }
      const [deleted] = await db
        .delete(events)
        .where(and(eq(events.id, req.params.id), eq(events.ownerUid, req.user!.uid)))
        .returning();
      if (!deleted) return res.status(404).json({ error: 'Event not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'events.delete', error, 'Failed to delete event');
    }
  });

  app.post('/api/blocks/schedule', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = ScheduleTaskNowSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid schedule request' });
    }
    try {
      const uid = req.user!.uid;
      const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
      const [taskRow] = await db
        .select()
        .from(tasks)
        .where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.ownerUid, uid)));

      if (!taskRow || !userRow) {
        return res.status(404).json({ error: 'Task not found' });
      }

      const [evRows, blkRows, routineRows] = await Promise.all([
        db.select().from(events).where(eq(events.ownerUid, uid)),
        db.select().from(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid)),
        db.select().from(routineTemplates).where(eq(routineTemplates.ownerUid, uid)),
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
      const mappedRoutines: RoutineSlot[] = routineRows.map((r) => ({
        id: r.id,
        title: r.title,
        kind: r.kind as RoutineSlot['kind'],
        category: r.category as RoutineCategory,
        startMinutes: r.startMinutes,
        durationMinutes: r.durationMinutes,
        daysOfWeek: Array.isArray(r.daysOfWeek) ? r.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
        alarmEnabled: r.alarmEnabled,
        warnBeforeMinutes: r.warnBeforeMinutes,
        isActive: r.isActive,
        sortOrder: r.sortOrder,
      }));
      const protectedBusyEvents = buildProtectedBusyEventsForDate(
        mappedEvents,
        mappedRoutines,
        parsed.data.dateKey,
        userRow.ianaTimezone
      );

      let startMs: number;
      let endMs: number;

      if (parsed.data.startAt && parsed.data.endAt) {
        startMs = new Date(parsed.data.startAt).getTime();
        endMs = new Date(parsed.data.endAt).getTime();
        const conflict = findConflictingRoutineOrEvent(
          startMs,
          endMs,
          mappedEvents,
          mappedRoutines,
          parsed.data.dateKey
        );
        if (conflict) {
          return res.status(409).json({
            error: `Overlaps protected daily routine or event "${conflict.title}"`,
          });
        }
      } else {
        const edf = scheduleTasksEDF({
          dateKey: parsed.data.dateKey,
          nowMs: parsed.data.nowMs ?? Date.now(),
          settings: {
            uid: userRow.uid,
            email: userRow.email,
            displayName: userRow.displayName,
            ianaTimezone: userRow.ianaTimezone,
            bufferMinutes: userRow.bufferMinutes,
            workStartMinutes: userRow.workStartMinutes,
            workEndMinutes: Math.max(
              userRow.workEndMinutes,
              (userRow.sleepMinutes ?? 1380) <= (userRow.wakeMinutes ?? 420)
                ? 1410
                : (userRow.sleepMinutes ?? 1380)
            ),
            workDays: Array.isArray(userRow.workDays) ? userRow.workDays : [1, 2, 3, 4, 5],
            hasCompletedOnboarding: userRow.hasCompletedOnboarding,
            scheduleVersion: userRow.scheduleVersion,
          },
          events: protectedBusyEvents,
          lockedBlocks: blkRows
            .filter((b) => b.status === 'SCHEDULED' || b.status === 'IN_PROGRESS')
            .map((b) => ({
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
              id: taskRow.id,
              projectId: taskRow.projectId,
              title: taskRow.title,
              notes: taskRow.notes,
              status: 'READY',
              priority: taskRow.priority as 'LOW' | 'MEDIUM' | 'HIGH',
              estimateMinutes: taskRow.estimateMinutes,
              remainingMinutes: taskRow.remainingMinutes,
              splittable: taskRow.splittable,
              minChunkMinutes: taskRow.minChunkMinutes,
              deadlineKind: taskRow.deadlineKind as 'NONE' | 'HARD_INSTANT' | 'LOCAL_DATE_EOD',
              dueAt: taskRow.dueAt ? taskRow.dueAt.toISOString() : null,
              dueLocalDate: taskRow.dueLocalDate ?? null,
              version: taskRow.version,
              subtasks: [],
            },
          ],
        });

        if (!edf.placedBlocks[0]) {
          return res.status(409).json({
            error: 'Not enough open capacity today to fit this task without conflict.',
            infeasibilityKind: edf.infeasibilityKind,
          });
        }
        startMs = new Date(edf.placedBlocks[0].startAt).getTime();
        endMs = new Date(edf.placedBlocks[0].endAt).getTime();
      }

      const [block] = await db.transaction(async (tx) => {
        const [blk] = await tx
          .insert(scheduleBlocks)
          .values({
            ownerUid: uid,
            taskId: taskRow.id,
            startAt: new Date(startMs),
            endAt: new Date(endMs),
            originIanaTz: userRow.ianaTimezone,
            localWallStart: formatTimeShort(startMs),
            status: 'SCHEDULED',
            isLocked: parsed.data.isLocked,
            scheduleVersion: userRow.scheduleVersion,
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

        await tx
          .update(tasks)
          .set({ status: 'SCHEDULED', updatedAt: new Date() })
          .where(and(eq(tasks.id, taskRow.id), eq(tasks.ownerUid, uid)));

        return [blk];
      });

      res.status(201).json(block);
    } catch (error) {
      return sendSafeServerError(res, 'blocks.schedule', error, 'Failed to schedule task');
    }
  });

  app.post('/api/checkin', requireAuth, rateLimit(80, 60_000), async (req: AuthRequest, res) => {
    const parsed = CheckInActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid check-in action' });
    }
    try {
      const uid = req.user!.uid;
      const [blk] = await db
        .select()
        .from(scheduleBlocks)
        .where(and(eq(scheduleBlocks.id, parsed.data.blockId), eq(scheduleBlocks.ownerUid, uid)));

      if (!blk) {
        if (parsed.data.taskId) {
          const [fallbackTask] = await db
            .select()
            .from(tasks)
            .where(and(eq(tasks.id, parsed.data.taskId), eq(tasks.ownerUid, uid)));
          if (fallbackTask) {
            if (parsed.data.action === 'COMPLETED') {
              await db.transaction(async (tx) => {
                await tx
                  .update(scheduleBlocks)
                  .set({ status: 'COMPLETED' })
                  .where(and(eq(scheduleBlocks.taskId, fallbackTask.id), eq(scheduleBlocks.ownerUid, uid)));
                await tx
                  .update(tasks)
                  .set({ status: 'COMPLETED', remainingMinutes: 0, updatedAt: new Date() })
                  .where(and(eq(tasks.id, fallbackTask.id), eq(tasks.ownerUid, uid)));
              });
            } else if (parsed.data.action === 'PARTWAY') {
              const rem = parsed.data.remainingMinutes ?? 30;
              await db
                .update(tasks)
                .set({ remainingMinutes: rem, updatedAt: new Date() })
                .where(and(eq(tasks.id, fallbackTask.id), eq(tasks.ownerUid, uid)));
            } else {
              await db
                .update(scheduleBlocks)
                .set({ status: 'MISSED' })
                .where(and(eq(scheduleBlocks.taskId, fallbackTask.id), eq(scheduleBlocks.ownerUid, uid)));
            }
            return res.json({ ok: true, reconciledByTask: true });
          }
        }
        return res.status(404).json({ error: 'Block not found' });
      }

      if (parsed.data.action === 'COMPLETED') {
        await db.transaction(async (tx) => {
          await tx
            .update(scheduleBlocks)
            .set({ status: 'COMPLETED' })
            .where(and(eq(scheduleBlocks.id, blk.id), eq(scheduleBlocks.ownerUid, uid)));
          await tx
            .update(tasks)
            .set({ status: 'COMPLETED', remainingMinutes: 0, updatedAt: new Date() })
            .where(and(eq(tasks.id, blk.taskId), eq(tasks.ownerUid, uid)));
        });
      } else if (parsed.data.action === 'PARTWAY') {
        const rem = parsed.data.remainingMinutes ?? 30;
        await db
          .update(tasks)
          .set({ remainingMinutes: rem, updatedAt: new Date() })
          .where(and(eq(tasks.id, blk.taskId), eq(tasks.ownerUid, uid)));
      } else {
        await db
          .update(scheduleBlocks)
          .set({ status: 'MISSED' })
          .where(and(eq(scheduleBlocks.id, blk.id), eq(scheduleBlocks.ownerUid, uid)));
      }

      res.json({ ok: true });
    } catch (error) {
      return sendSafeServerError(res, 'checkin.process', error, 'Failed to process check-in');
    }
  });

  app.post('/api/recovery/apply', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    const parsed = ApplyRecoverySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid recovery plan', issues: parsed.error.issues });
    }
    try {
      const result = await applyRecoveryPlanInDb(req.user!.uid, parsed.data);
      if ('error' in result) {
        return res.status(result.status).json(result);
      }
      res.json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'recovery.apply', error, 'Failed to apply recovery plan');
    }
  });

  app.post('/api/decisions/:id/undo', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Decision record not found' });
      }
      const result = await undoDecisionInDb(req.user!.uid, req.params.id);
      if ('error' in result) {
        return res.status(result.status).json(result);
      }
      res.json(result.data);
    } catch (error) {
      return sendSafeServerError(res, 'decisions.undo', error, 'Failed to undo decision');
    }
  });

  app.get('/api/routines', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listRoutinesInDb(req.user!.uid);
      res.json({ routines: items });
    } catch (error) {
      return sendSafeServerError(res, 'routines.list', error, 'Failed to load routines');
    }
  });

  app.post('/api/routines', requireAuth, rateLimit(40, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine slot', issues: parsed.error.issues });
    }
    try {
      const created = await createRoutineInDb(req.user!.uid, {
        ...parsed.data,
        sortOrder: parsed.data.sortOrder ?? 0,
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'routines.create', error, 'Failed to save routine');
    }
  });

  app.put('/api/routines', requireAuth, rateLimit(20, 60_000), async (req: AuthRequest, res) => {
    const parsed = ReplaceRoutinesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine preset', issues: parsed.error.issues });
    }
    try {
      const replaced = await replaceRoutinesInDb(
        req.user!.uid,
        parsed.data.routines.map((r, idx) => ({ ...r, sortOrder: r.sortOrder ?? idx }))
      );
      res.json({ routines: replaced });
    } catch (error) {
      return sendSafeServerError(res, 'routines.replace', error, 'Failed to save routine preset');
    }
  });

  app.patch('/api/routines/:id', requireAuth, async (req: AuthRequest, res) => {
    const parsed = UpdateRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid routine update', issues: parsed.error.issues });
    }
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Routine slot not found' });
      }
      const updated = await updateRoutineInDb(req.user!.uid, req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Routine slot not found' });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'routines.update', error, 'Failed to update routine');
    }
  });

  app.delete('/api/routines/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Routine slot not found' });
      }
      const removed = await deleteRoutineInDb(req.user!.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: 'Routine slot not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'routines.delete', error, 'Failed to delete routine');
    }
  });

  app.post('/api/habits', requireAuth, rateLimit(40, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateHabitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid habit data', issues: parsed.error.issues });
    }
    try {
      const created = await createHabitInDb(req.user!.uid, {
        ...parsed.data,
        reminderMinutes: parsed.data.reminderMinutes ?? null,
        sortOrder: parsed.data.sortOrder ?? 0,
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'habits.create', error, 'Failed to create habit');
    }
  });

  app.patch('/api/habits/:id', requireAuth, async (req: AuthRequest, res) => {
    const parsed = UpdateHabitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid habit update', issues: parsed.error.issues });
    }
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Habit not found' });
      }
      const updated = await updateHabitInDb(req.user!.uid, req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: 'Habit not found' });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, 'habits.update', error, 'Failed to update habit');
    }
  });

  app.delete('/api/habits/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Habit not found' });
      }
      const removed = await deleteHabitInDb(req.user!.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: 'Habit not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'habits.delete', error, 'Failed to delete habit');
    }
  });

  app.post('/api/habits/log', requireAuth, rateLimit(120, 60_000), async (req: AuthRequest, res) => {
    const parsed = ToggleHabitLogSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid habit log request', issues: parsed.error.issues });
    }
    try {
      const result = await toggleHabitLogInDb(req.user!.uid, parsed.data);
      res.json(result);
    } catch (error) {
      return sendSafeServerError(res, 'habits.log', error, 'Failed to update habit log');
    }
  });

  app.post('/api/focus-sessions', requireAuth, rateLimit(60, 60_000), async (req: AuthRequest, res) => {
    const parsed = RecordFocusSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid focus session data', issues: parsed.error.issues });
    }
    try {
      const created = await recordFocusSessionInDb(req.user!.uid, {
        ...parsed.data,
        taskId: parsed.data.taskId ?? null,
        routineId: parsed.data.routineId ?? null,
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'focus_sessions.create', error, 'Failed to save focus session');
    }
  });

  app.post('/api/memory-facts', requireAuth, rateLimit(40, 60_000), async (req: AuthRequest, res) => {
    const parsed = CreateMemoryFactSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid rule text', issues: parsed.error.issues });
    }
    try {
      const created = await createMemoryFactInDb(
        req.user!.uid,
        parsed.data.category,
        parsed.data.text
      );
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, 'memory_facts.create', error, 'Failed to save rule');
    }
  });

  app.delete('/api/memory-facts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: 'Rule not found' });
      }
      const removed = await deleteMemoryFactInDb(req.user!.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: 'Rule not found' });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, 'memory_facts.delete', error, 'Failed to delete rule');
    }
  });
}
