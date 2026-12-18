import type express from 'express';
import {
  requireAuth,
  sendSafeServerError,
  type AuthRequest,
  type RateLimitFn,
} from '../middleware/auth.ts';
import {
  createHabitInDb,
  createMemoryFactInDb,
  createRoutineInDb,
  deleteHabitInDb,
  deleteMemoryFactInDb,
  deleteRoutineInDb,
  listRoutinesInDb,
  recordFocusSessionInDb,
  replaceRoutinesInDb,
  toggleHabitLogInDb,
  updateHabitInDb,
  updateRoutineInDb,
} from '../../src/db/repository.ts';
import {
  CreateHabitSchema,
  CreateMemoryFactSchema,
  CreateRoutineSchema,
  RecordFocusSessionSchema,
  ReplaceRoutinesSchema,
  ToggleHabitLogSchema,
  UpdateHabitSchema,
  UpdateRoutineSchema,
} from '../../src/shared/schemas.ts';
import { isUuidString } from '../../src/domain/aiHelpers.ts';

/**
 * Registers user-scoped Routine, Habit, Focus Session, and Charlie Memory Fact endpoints.
 */
export function registerRoutineAndHabitRoutes(app: express.Express, rateLimit: RateLimitFn) {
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
