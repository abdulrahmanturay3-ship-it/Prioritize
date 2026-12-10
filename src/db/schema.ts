import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    uid: text('uid').primaryKey(),
    email: text('email').notNull(),
    displayName: text('display_name').notNull().default('Friend'),
    bio: text('bio').notNull().default(''),
    avatarUrl: text('avatar_url').notNull().default(''),
    careerTitle: text('career_title').notNull().default(''),
    hobbies: jsonb('hobbies').$type<string[]>().notNull().default([]),
    likes: jsonb('likes').$type<string[]>().notNull().default([]),
    motto: text('motto').notNull().default(''),
    usageStyle: text('usage_style').notNull().default('TIMELINE'),
    ianaTimezone: text('iana_timezone').notNull().default('UTC'),
    bufferMinutes: integer('buffer_minutes').notNull().default(10),
    workStartMinutes: integer('work_start_minutes').notNull().default(540), // 09:00
    workEndMinutes: integer('work_end_minutes').notNull().default(1020), // 17:00
    workDays: jsonb('work_days').$type<number[]>().notNull().default([1, 2, 3, 4, 5]),
    persona: text('persona').notNull().default('WORKER'),
    primaryGoal: text('primary_goal').notNull().default('CALM_CONTROL'),
    stressLevel: text('stress_level').notNull().default('BUSY'),
    wakeMinutes: integer('wake_minutes').notNull().default(450), // 07:30
    sleepMinutes: integer('sleep_minutes').notNull().default(1350), // 22:30
    peakFocus: text('peak_focus').notNull().default('MORNING'),
    morningRituals: jsonb('morning_rituals').$type<string[]>().notNull().default(['water', 'coffee']),
    autopilotEnabled: boolean('autopilot_enabled').notNull().default(true),
    alarmSound: text('alarm_sound').notNull().default('BELL'),
    alarmVibrate: boolean('alarm_vibrate').notNull().default(true),
    warnBeforeMinutes: integer('warn_before_minutes').notNull().default(5),
    hasCompletedOnboarding: boolean('has_completed_onboarding').notNull().default(false),
    scheduleVersion: integer('schedule_version').notNull().default(1),
    planTier: text('plan_tier').notNull().default('FREE'), // FREE | PRO
    stripeCustomerId: text('stripe_customer_id'),
    stripeSubscriptionId: text('stripe_subscription_id'),
    subscriptionStatus: text('subscription_status').notNull().default('inactive'), // inactive | trialing | active | past_due | canceled
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('users_stripe_customer_id_idx').on(table.stripeCustomerId),
    index('users_autopilot_enabled_idx').on(table.autopilotEnabled),
  ]
);

export const routineTemplates = pgTable(
  'routine_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    kind: text('kind').notNull().default('TASK'), // TASK | EVENT
    category: text('category').notNull().default('DEEP_WORK'), // WORKOUT | DEEP_WORK | BUSINESS | CREATIVE | MEAL | WIND_DOWN | MEETING | OTHER
    startMinutes: integer('start_minutes').notNull().default(480), // 08:00
    durationMinutes: integer('duration_minutes').notNull().default(60),
    daysOfWeek: jsonb('days_of_week').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    alarmEnabled: boolean('alarm_enabled').notNull().default(true),
    warnBeforeMinutes: integer('warn_before_minutes').notNull().default(5),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('routine_templates_owner_active_idx').on(table.ownerUid, table.isActive)]
);

export const projects = pgTable(
  'projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    colorToken: text('color_token').notNull().default('white'),
    isInbox: boolean('is_inbox').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('projects_owner_uid_idx').on(table.ownerUid)]
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    notes: text('notes').notNull().default(''),
    status: text('status').notNull().default('INBOX'), // INBOX | READY | SCHEDULED | IN_PROGRESS | COMPLETED | MISSED | ARCHIVED
    priority: text('priority').notNull().default('MEDIUM'), // LOW | MEDIUM | HIGH
    estimateMinutes: integer('estimate_minutes').notNull().default(30),
    remainingMinutes: integer('remaining_minutes').notNull().default(30),
    splittable: boolean('splittable').notNull().default(false),
    minChunkMinutes: integer('min_chunk_minutes').notNull().default(30),
    deadlineKind: text('deadline_kind').notNull().default('NONE'), // NONE | HARD_INSTANT | LOCAL_DATE_EOD
    dueAt: timestamp('due_at', { withTimezone: true }),
    dueLocalDate: text('due_local_date'),
    version: integer('version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('tasks_owner_status_idx').on(table.ownerUid, table.status),
    index('tasks_owner_created_idx').on(table.ownerUid, table.createdAt),
    index('tasks_project_id_idx').on(table.projectId),
  ]
);

export const subtasks = pgTable(
  'subtasks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    isCompleted: boolean('is_completed').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('subtasks_owner_task_idx').on(table.ownerUid, table.taskId)]
);

export const events = pgTable(
  'events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('MEETING'), // MEETING | CLASS_WORK | LUNCH | BREAK | OTHER
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    originIanaTz: text('origin_iana_tz').notNull().default('UTC'),
    localWallStart: text('local_wall_start').notNull().default(''),
    isLocked: boolean('is_locked').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('events_owner_start_idx').on(table.ownerUid, table.startAt)]
);

export const scheduleBlocks = pgTable(
  'schedule_blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    taskId: uuid('task_id')
      .notNull()
      .references(() => tasks.id, { onDelete: 'cascade' }),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    originIanaTz: text('origin_iana_tz').notNull().default('UTC'),
    localWallStart: text('local_wall_start').notNull().default(''),
    status: text('status').notNull().default('SCHEDULED'), // SCHEDULED | IN_PROGRESS | COMPLETED | MISSED | CANCELLED
    isLocked: boolean('is_locked').notNull().default(false),
    scheduleVersion: integer('schedule_version').notNull().default(1),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('schedule_blocks_owner_start_idx').on(table.ownerUid, table.startAt),
    index('schedule_blocks_task_id_idx').on(table.taskId),
  ]
);

export const timeAllocations = pgTable(
  'time_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    startAt: timestamp('start_at', { withTimezone: true }).notNull(),
    endAt: timestamp('end_at', { withTimezone: true }).notNull(),
    kind: text('kind').notNull(), // FIXED_EVENT | TASK_BLOCK | UNAVAILABLE
    eventId: uuid('event_id').references(() => events.id, { onDelete: 'cascade' }),
    scheduleBlockId: uuid('schedule_block_id').references(() => scheduleBlocks.id, {
      onDelete: 'cascade',
    }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('time_allocations_owner_active_idx').on(table.ownerUid, table.isActive)]
);

export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    idempotencyKey: text('idempotency_key').notNull(),
    responseStatus: integer('response_status').notNull(),
    responseBody: jsonb('response_body').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerUid, table.idempotencyKey] }),
    index('idempotency_keys_created_at_idx').on(table.createdAt),
  ]
);

export const decisionRecords = pgTable(
  'decision_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    triggerType: text('trigger_type').notNull(),
    affectedBlockIds: jsonb('affected_block_ids').$type<string[]>().notNull().default([]),
    protectedEventIds: jsonb('protected_event_ids').$type<string[]>().notNull().default([]),
    chosenStrategy: text('chosen_strategy').notNull(),
    disruptionVector: jsonb('disruption_vector').notNull(),
    reasonCodes: jsonb('reason_codes').$type<string[]>().notNull().default([]),
    explanationSnapshot: jsonb('explanation_snapshot').notNull(),
    previousSnapshot: jsonb('previous_snapshot'),
    undoneAt: timestamp('undone_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('decision_records_owner_created_idx').on(table.ownerUid, table.createdAt)]
);

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('push_subscriptions_owner_uid_idx').on(table.ownerUid)]
);

export const habits = pgTable(
  'habits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    category: text('category').notNull().default('HEALTH'), // HEALTH | FOCUS | CREATIVE | MINDFUL | FITNESS | OTHER
    icon: text('icon').notNull().default('flame'),
    targetPerDay: integer('target_per_day').notNull().default(1),
    daysOfWeek: jsonb('days_of_week').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    reminderMinutes: integer('reminder_minutes'),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('habits_owner_uid_idx').on(table.ownerUid)]
);

export const habitLogs = pgTable(
  'habit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    habitId: uuid('habit_id').references(() => habits.id, { onDelete: 'cascade' }),
    routineId: uuid('routine_id').references(() => routineTemplates.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(), // YYYY-MM-DD
    completedCount: integer('completed_count').notNull().default(1),
    completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('habit_logs_owner_date_idx').on(table.ownerUid, table.localDate)]
);

export const focusSessions = pgTable(
  'focus_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    taskId: text('task_id'),
    routineId: text('routine_id'),
    title: text('title').notNull(),
    projectName: text('project_name').notNull().default('General'),
    localDate: text('local_date').notNull(), // YYYY-MM-DD
    plannedMinutes: integer('planned_minutes').notNull().default(30),
    actualMinutes: integer('actual_minutes').notNull().default(30),
    addedExtraMinutes: integer('added_extra_minutes').notNull().default(0),
    outcome: text('outcome').notNull().default('COMPLETED'), // COMPLETED | PARTIAL | DEFERRED
    energyAfter: text('energy_after').notNull().default('STEADY'), // ENERGIZED | STEADY | DRAINED
    reflectionNote: text('reflection_note').notNull().default(''),
    completedAt: timestamp('completed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('focus_sessions_owner_date_idx').on(table.ownerUid, table.localDate)]
);

export const memoryFacts = pgTable(
  'memory_facts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    category: text('category').notNull().default('FOCUS'), // RHYTHM | BOUNDARY | FOCUS | GOAL
    text: text('text').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('memory_facts_owner_uid_idx').on(table.ownerUid)]
);

export const pushDispatchLogs = pgTable(
  'push_dispatch_logs',
  {
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    slotKey: text('slot_key').notNull(),
    localDate: text('local_date').notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [primaryKey({ columns: [table.ownerUid, table.slotKey, table.localDate] })]
);

export const feedbackReports = pgTable('feedback_reports', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerUid: text('owner_uid').references(() => users.uid, { onDelete: 'set null' }),
  category: text('category').notNull().default('BUG'), // BUG | IDEA | BILLING | OTHER
  message: text('message').notNull(),
  screen: text('screen').notNull().default('general'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const executionFeedback = pgTable(
  'execution_feedback',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    taskTitle: text('task_title').notNull(),
    plannedMinutes: integer('planned_minutes').notNull().default(30),
    actualMinutes: integer('actual_minutes').notNull().default(30),
    completedFully: boolean('completed_fully').notNull().default(true),
    startedOnTime: text('started_on_time').notNull().default('ON_TIME'), // ON_TIME | SLIGHTLY_LATE | LATE
    difficulty: text('difficulty').notNull().default('NONE'),
    note: text('note').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('execution_feedback_owner_created_idx').on(table.ownerUid, table.createdAt)]
);

export const aiUsageDaily = pgTable(
  'ai_usage_daily',
  {
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    usageDate: text('usage_date').notNull(), // YYYY-MM-DD (UTC)
    feature: text('feature').notNull(), // jarvis | search | live
    requestCount: integer('request_count').notNull().default(0),
    tokenCount: integer('token_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerUid, table.usageDate, table.feature] }),
    index('ai_usage_daily_usage_date_idx').on(table.usageDate),
    check('ai_usage_daily_request_count_nonneg', sql`${table.requestCount} >= 0`),
    check('ai_usage_daily_token_count_nonneg', sql`${table.tokenCount} >= 0`),
  ]
);

export const aiLiveSessions = pgTable(
  'ai_live_sessions',
  {
    sessionId: text('session_id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('ai_live_sessions_owner_expires_idx').on(table.ownerUid, table.expiresAt),
    index('ai_live_sessions_expires_at_idx').on(table.expiresAt),
  ]
);

export const aiTokenReservations = pgTable(
  'ai_token_reservations',
  {
    reservationId: text('reservation_id').primaryKey(),
    ownerUid: text('owner_uid')
      .notNull()
      .references(() => users.uid, { onDelete: 'cascade' }),
    usageDate: text('usage_date').notNull(), // YYYY-MM-DD (UTC)
    feature: text('feature').notNull(), // jarvis | search | live
    reservedTokens: integer('reserved_tokens').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('ai_token_reservations_owner_date_expires_idx').on(
      table.ownerUid,
      table.usageDate,
      table.expiresAt
    ),
    index('ai_token_reservations_expires_at_idx').on(table.expiresAt),
    check('ai_token_reservations_reserved_tokens_nonneg', sql`${table.reservedTokens} >= 0`),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  projects: many(projects),
  tasks: many(tasks),
  events: many(events),
  scheduleBlocks: many(scheduleBlocks),
  decisionRecords: many(decisionRecords),
  pushSubscriptions: many(pushSubscriptions),
  routineTemplates: many(routineTemplates),
  habits: many(habits),
  habitLogs: many(habitLogs),
  focusSessions: many(focusSessions),
  memoryFacts: many(memoryFacts),
  executionFeedback: many(executionFeedback),
  aiUsageDaily: many(aiUsageDaily),
  aiLiveSessions: many(aiLiveSessions),
  aiTokenReservations: many(aiTokenReservations),
}));

export const habitsRelations = relations(habits, ({ one, many }) => ({
  owner: one(users, { fields: [habits.ownerUid], references: [users.uid] }),
  logs: many(habitLogs),
}));

export const habitLogsRelations = relations(habitLogs, ({ one }) => ({
  owner: one(users, { fields: [habitLogs.ownerUid], references: [users.uid] }),
  habit: one(habits, { fields: [habitLogs.habitId], references: [habits.id] }),
  routine: one(routineTemplates, { fields: [habitLogs.routineId], references: [routineTemplates.id] }),
}));

export const focusSessionsRelations = relations(focusSessions, ({ one }) => ({
  owner: one(users, { fields: [focusSessions.ownerUid], references: [users.uid] }),
}));

export const memoryFactsRelations = relations(memoryFacts, ({ one }) => ({
  owner: one(users, { fields: [memoryFacts.ownerUid], references: [users.uid] }),
}));

export const routineTemplatesRelations = relations(routineTemplates, ({ one }) => ({
  owner: one(users, { fields: [routineTemplates.ownerUid], references: [users.uid] }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  owner: one(users, { fields: [projects.ownerUid], references: [users.uid] }),
  tasks: many(tasks),
}));

export const tasksRelations = relations(tasks, ({ one, many }) => ({
  owner: one(users, { fields: [tasks.ownerUid], references: [users.uid] }),
  project: one(projects, { fields: [tasks.projectId], references: [projects.id] }),
  subtasks: many(subtasks),
  scheduleBlocks: many(scheduleBlocks),
}));

export const subtasksRelations = relations(subtasks, ({ one }) => ({
  task: one(tasks, { fields: [subtasks.taskId], references: [tasks.id] }),
}));

export const scheduleBlocksRelations = relations(scheduleBlocks, ({ one }) => ({
  task: one(tasks, { fields: [scheduleBlocks.taskId], references: [tasks.id] }),
}));
