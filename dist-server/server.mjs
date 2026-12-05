var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server.ts
import "dotenv/config";
import crypto5 from "crypto";
import fs from "fs";
import http from "http";
import os from "os";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import * as webpushModule from "web-push";
import { GoogleGenAI as GoogleGenAI2, Type as Type2 } from "@google/genai";
import { and as and3, eq as eq3 } from "drizzle-orm";

// src/lib/firebase-admin.ts
import { initializeApp, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "lively-decker-3nj8s",
  appId: "1:743131495588:web:97891853ddf6ca89083a31",
  apiKey: "AIzaSyCVgzdSPsLldN3dDAYFgNZ7U3G1Ycnb0gA",
  authDomain: "lively-decker-3nj8s.firebaseapp.com",
  storageBucket: "lively-decker-3nj8s.firebasestorage.app",
  messagingSenderId: "743131495588",
  measurementId: "",
  oAuthClientId: "743131495588-plg1e4i35k51qsu2nkoc3qpjlbc2ki1o.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/lib/firebase-admin.ts
if (!getApps().length) {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || firebase_applet_config_default.projectId;
  initializeApp({
    projectId
  });
}
var adminAuth = getAuth();

// src/middleware/auth.ts
var requireAuth = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Unauthorized: Missing token" });
  }
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) {
    return res.status(401).json({ error: "Unauthorized: Empty token" });
  }
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.user = decodedToken;
    next();
  } catch (error) {
    console.error("Auth verification failed:", {
      code: error?.code ?? "unknown"
    });
    return res.status(401).json({ error: "Unauthorized: Invalid token" });
  }
};

// src/db/repository.ts
import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";

// src/db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// src/db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  aiLiveSessions: () => aiLiveSessions,
  aiTokenReservations: () => aiTokenReservations,
  aiUsageDaily: () => aiUsageDaily,
  decisionRecords: () => decisionRecords,
  events: () => events,
  executionFeedback: () => executionFeedback,
  feedbackReports: () => feedbackReports,
  focusSessions: () => focusSessions,
  focusSessionsRelations: () => focusSessionsRelations,
  habitLogs: () => habitLogs,
  habitLogsRelations: () => habitLogsRelations,
  habits: () => habits,
  habitsRelations: () => habitsRelations,
  idempotencyKeys: () => idempotencyKeys,
  memoryFacts: () => memoryFacts,
  memoryFactsRelations: () => memoryFactsRelations,
  projects: () => projects,
  projectsRelations: () => projectsRelations,
  pushDispatchLogs: () => pushDispatchLogs,
  pushSubscriptions: () => pushSubscriptions,
  routineTemplates: () => routineTemplates,
  routineTemplatesRelations: () => routineTemplatesRelations,
  scheduleBlocks: () => scheduleBlocks,
  scheduleBlocksRelations: () => scheduleBlocksRelations,
  subtasks: () => subtasks,
  subtasksRelations: () => subtasksRelations,
  tasks: () => tasks,
  tasksRelations: () => tasksRelations,
  timeAllocations: () => timeAllocations,
  users: () => users,
  usersRelations: () => usersRelations
});
import { relations, sql } from "drizzle-orm";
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
  uuid
} from "drizzle-orm/pg-core";
var users = pgTable(
  "users",
  {
    uid: text("uid").primaryKey(),
    email: text("email").notNull(),
    displayName: text("display_name").notNull().default("Friend"),
    careerTitle: text("career_title").notNull().default(""),
    hobbies: jsonb("hobbies").$type().notNull().default([]),
    likes: jsonb("likes").$type().notNull().default([]),
    motto: text("motto").notNull().default(""),
    usageStyle: text("usage_style").notNull().default("TIMELINE"),
    ianaTimezone: text("iana_timezone").notNull().default("UTC"),
    bufferMinutes: integer("buffer_minutes").notNull().default(10),
    workStartMinutes: integer("work_start_minutes").notNull().default(540),
    // 09:00
    workEndMinutes: integer("work_end_minutes").notNull().default(1020),
    // 17:00
    workDays: jsonb("work_days").$type().notNull().default([1, 2, 3, 4, 5]),
    persona: text("persona").notNull().default("WORKER"),
    primaryGoal: text("primary_goal").notNull().default("CALM_CONTROL"),
    stressLevel: text("stress_level").notNull().default("BUSY"),
    wakeMinutes: integer("wake_minutes").notNull().default(450),
    // 07:30
    sleepMinutes: integer("sleep_minutes").notNull().default(1350),
    // 22:30
    peakFocus: text("peak_focus").notNull().default("MORNING"),
    morningRituals: jsonb("morning_rituals").$type().notNull().default(["water", "coffee"]),
    autopilotEnabled: boolean("autopilot_enabled").notNull().default(true),
    alarmSound: text("alarm_sound").notNull().default("BELL"),
    alarmVibrate: boolean("alarm_vibrate").notNull().default(true),
    warnBeforeMinutes: integer("warn_before_minutes").notNull().default(5),
    hasCompletedOnboarding: boolean("has_completed_onboarding").notNull().default(false),
    scheduleVersion: integer("schedule_version").notNull().default(1),
    planTier: text("plan_tier").notNull().default("FREE"),
    // FREE | PRO
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    subscriptionStatus: text("subscription_status").notNull().default("inactive"),
    // inactive | trialing | active | past_due | canceled
    currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("users_stripe_customer_id_idx").on(table.stripeCustomerId),
    index("users_autopilot_enabled_idx").on(table.autopilotEnabled)
  ]
);
var routineTemplates = pgTable(
  "routine_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    title: text("title").notNull(),
    kind: text("kind").notNull().default("TASK"),
    // TASK | EVENT
    category: text("category").notNull().default("DEEP_WORK"),
    // WORKOUT | DEEP_WORK | BUSINESS | CREATIVE | MEAL | WIND_DOWN | MEETING | OTHER
    startMinutes: integer("start_minutes").notNull().default(480),
    // 08:00
    durationMinutes: integer("duration_minutes").notNull().default(60),
    daysOfWeek: jsonb("days_of_week").$type().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    alarmEnabled: boolean("alarm_enabled").notNull().default(true),
    warnBeforeMinutes: integer("warn_before_minutes").notNull().default(5),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("routine_templates_owner_active_idx").on(table.ownerUid, table.isActive)]
);
var projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    name: text("name").notNull(),
    colorToken: text("color_token").notNull().default("white"),
    isInbox: boolean("is_inbox").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("projects_owner_uid_idx").on(table.ownerUid)]
);
var tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    projectId: uuid("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    status: text("status").notNull().default("INBOX"),
    // INBOX | READY | SCHEDULED | IN_PROGRESS | COMPLETED | MISSED | ARCHIVED
    priority: text("priority").notNull().default("MEDIUM"),
    // LOW | MEDIUM | HIGH
    estimateMinutes: integer("estimate_minutes").notNull().default(30),
    remainingMinutes: integer("remaining_minutes").notNull().default(30),
    splittable: boolean("splittable").notNull().default(false),
    minChunkMinutes: integer("min_chunk_minutes").notNull().default(30),
    deadlineKind: text("deadline_kind").notNull().default("NONE"),
    // NONE | HARD_INSTANT | LOCAL_DATE_EOD
    dueAt: timestamp("due_at", { withTimezone: true }),
    dueLocalDate: text("due_local_date"),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("tasks_owner_status_idx").on(table.ownerUid, table.status),
    index("tasks_owner_created_idx").on(table.ownerUid, table.createdAt),
    index("tasks_project_id_idx").on(table.projectId)
  ]
);
var subtasks = pgTable(
  "subtasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    isCompleted: boolean("is_completed").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("subtasks_owner_task_idx").on(table.ownerUid, table.taskId)]
);
var events = pgTable(
  "events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    title: text("title").notNull(),
    category: text("category").notNull().default("MEETING"),
    // MEETING | CLASS_WORK | LUNCH | BREAK | OTHER
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    originIanaTz: text("origin_iana_tz").notNull().default("UTC"),
    localWallStart: text("local_wall_start").notNull().default(""),
    isLocked: boolean("is_locked").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("events_owner_start_idx").on(table.ownerUid, table.startAt)]
);
var scheduleBlocks = pgTable(
  "schedule_blocks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    taskId: uuid("task_id").notNull().references(() => tasks.id, { onDelete: "cascade" }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    originIanaTz: text("origin_iana_tz").notNull().default("UTC"),
    localWallStart: text("local_wall_start").notNull().default(""),
    status: text("status").notNull().default("SCHEDULED"),
    // SCHEDULED | IN_PROGRESS | COMPLETED | MISSED | CANCELLED
    isLocked: boolean("is_locked").notNull().default(false),
    scheduleVersion: integer("schedule_version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    index("schedule_blocks_owner_start_idx").on(table.ownerUid, table.startAt),
    index("schedule_blocks_task_id_idx").on(table.taskId)
  ]
);
var timeAllocations = pgTable(
  "time_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    kind: text("kind").notNull(),
    // FIXED_EVENT | TASK_BLOCK | UNAVAILABLE
    eventId: uuid("event_id").references(() => events.id, { onDelete: "cascade" }),
    scheduleBlockId: uuid("schedule_block_id").references(() => scheduleBlocks.id, {
      onDelete: "cascade"
    }),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("time_allocations_owner_active_idx").on(table.ownerUid, table.isActive)]
);
var idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    idempotencyKey: text("idempotency_key").notNull(),
    responseStatus: integer("response_status").notNull(),
    responseBody: jsonb("response_body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.ownerUid, table.idempotencyKey] }),
    index("idempotency_keys_created_at_idx").on(table.createdAt)
  ]
);
var decisionRecords = pgTable(
  "decision_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    triggerType: text("trigger_type").notNull(),
    affectedBlockIds: jsonb("affected_block_ids").$type().notNull().default([]),
    protectedEventIds: jsonb("protected_event_ids").$type().notNull().default([]),
    chosenStrategy: text("chosen_strategy").notNull(),
    disruptionVector: jsonb("disruption_vector").notNull(),
    reasonCodes: jsonb("reason_codes").$type().notNull().default([]),
    explanationSnapshot: jsonb("explanation_snapshot").notNull(),
    previousSnapshot: jsonb("previous_snapshot"),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("decision_records_owner_created_idx").on(table.ownerUid, table.createdAt)]
);
var pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("push_subscriptions_owner_uid_idx").on(table.ownerUid)]
);
var habits = pgTable(
  "habits",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    title: text("title").notNull(),
    category: text("category").notNull().default("HEALTH"),
    // HEALTH | FOCUS | CREATIVE | MINDFUL | FITNESS | OTHER
    icon: text("icon").notNull().default("flame"),
    targetPerDay: integer("target_per_day").notNull().default(1),
    daysOfWeek: jsonb("days_of_week").$type().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    reminderMinutes: integer("reminder_minutes"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("habits_owner_uid_idx").on(table.ownerUid)]
);
var habitLogs = pgTable(
  "habit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    habitId: uuid("habit_id").references(() => habits.id, { onDelete: "cascade" }),
    routineId: uuid("routine_id").references(() => routineTemplates.id, { onDelete: "cascade" }),
    localDate: text("local_date").notNull(),
    // YYYY-MM-DD
    completedCount: integer("completed_count").notNull().default(1),
    completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("habit_logs_owner_date_idx").on(table.ownerUid, table.localDate)]
);
var focusSessions = pgTable(
  "focus_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    taskId: text("task_id"),
    routineId: text("routine_id"),
    title: text("title").notNull(),
    projectName: text("project_name").notNull().default("General"),
    localDate: text("local_date").notNull(),
    // YYYY-MM-DD
    plannedMinutes: integer("planned_minutes").notNull().default(30),
    actualMinutes: integer("actual_minutes").notNull().default(30),
    addedExtraMinutes: integer("added_extra_minutes").notNull().default(0),
    outcome: text("outcome").notNull().default("COMPLETED"),
    // COMPLETED | PARTIAL | DEFERRED
    energyAfter: text("energy_after").notNull().default("STEADY"),
    // ENERGIZED | STEADY | DRAINED
    reflectionNote: text("reflection_note").notNull().default(""),
    completedAt: timestamp("completed_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("focus_sessions_owner_date_idx").on(table.ownerUid, table.localDate)]
);
var memoryFacts = pgTable(
  "memory_facts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    category: text("category").notNull().default("FOCUS"),
    // RHYTHM | BOUNDARY | FOCUS | GOAL
    text: text("text").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("memory_facts_owner_uid_idx").on(table.ownerUid)]
);
var pushDispatchLogs = pgTable(
  "push_dispatch_logs",
  {
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    slotKey: text("slot_key").notNull(),
    localDate: text("local_date").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [primaryKey({ columns: [table.ownerUid, table.slotKey, table.localDate] })]
);
var feedbackReports = pgTable("feedback_reports", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerUid: text("owner_uid").references(() => users.uid, { onDelete: "set null" }),
  category: text("category").notNull().default("BUG"),
  // BUG | IDEA | BILLING | OTHER
  message: text("message").notNull(),
  screen: text("screen").notNull().default("general"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
});
var executionFeedback = pgTable(
  "execution_feedback",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    taskTitle: text("task_title").notNull(),
    plannedMinutes: integer("planned_minutes").notNull().default(30),
    actualMinutes: integer("actual_minutes").notNull().default(30),
    completedFully: boolean("completed_fully").notNull().default(true),
    startedOnTime: text("started_on_time").notNull().default("ON_TIME"),
    // ON_TIME | SLIGHTLY_LATE | LATE
    difficulty: text("difficulty").notNull().default("NONE"),
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [index("execution_feedback_owner_created_idx").on(table.ownerUid, table.createdAt)]
);
var aiUsageDaily = pgTable(
  "ai_usage_daily",
  {
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    usageDate: text("usage_date").notNull(),
    // YYYY-MM-DD (UTC)
    feature: text("feature").notNull(),
    // jarvis | search | live
    requestCount: integer("request_count").notNull().default(0),
    tokenCount: integer("token_count").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull()
  },
  (table) => [
    primaryKey({ columns: [table.ownerUid, table.usageDate, table.feature] }),
    index("ai_usage_daily_usage_date_idx").on(table.usageDate),
    check("ai_usage_daily_request_count_nonneg", sql`${table.requestCount} >= 0`),
    check("ai_usage_daily_token_count_nonneg", sql`${table.tokenCount} >= 0`)
  ]
);
var aiLiveSessions = pgTable(
  "ai_live_sessions",
  {
    sessionId: text("session_id").primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull()
  },
  (table) => [
    index("ai_live_sessions_owner_expires_idx").on(table.ownerUid, table.expiresAt),
    index("ai_live_sessions_expires_at_idx").on(table.expiresAt)
  ]
);
var aiTokenReservations = pgTable(
  "ai_token_reservations",
  {
    reservationId: text("reservation_id").primaryKey(),
    ownerUid: text("owner_uid").notNull().references(() => users.uid, { onDelete: "cascade" }),
    usageDate: text("usage_date").notNull(),
    // YYYY-MM-DD (UTC)
    feature: text("feature").notNull(),
    // jarvis | search | live
    reservedTokens: integer("reserved_tokens").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull()
  },
  (table) => [
    index("ai_token_reservations_owner_date_expires_idx").on(
      table.ownerUid,
      table.usageDate,
      table.expiresAt
    ),
    index("ai_token_reservations_expires_at_idx").on(table.expiresAt),
    check("ai_token_reservations_reserved_tokens_nonneg", sql`${table.reservedTokens} >= 0`)
  ]
);
var usersRelations = relations(users, ({ many }) => ({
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
  aiTokenReservations: many(aiTokenReservations)
}));
var habitsRelations = relations(habits, ({ one, many }) => ({
  owner: one(users, { fields: [habits.ownerUid], references: [users.uid] }),
  logs: many(habitLogs)
}));
var habitLogsRelations = relations(habitLogs, ({ one }) => ({
  owner: one(users, { fields: [habitLogs.ownerUid], references: [users.uid] }),
  habit: one(habits, { fields: [habitLogs.habitId], references: [habits.id] }),
  routine: one(routineTemplates, { fields: [habitLogs.routineId], references: [routineTemplates.id] })
}));
var focusSessionsRelations = relations(focusSessions, ({ one }) => ({
  owner: one(users, { fields: [focusSessions.ownerUid], references: [users.uid] })
}));
var memoryFactsRelations = relations(memoryFacts, ({ one }) => ({
  owner: one(users, { fields: [memoryFacts.ownerUid], references: [users.uid] })
}));
var routineTemplatesRelations = relations(routineTemplates, ({ one }) => ({
  owner: one(users, { fields: [routineTemplates.ownerUid], references: [users.uid] })
}));
var projectsRelations = relations(projects, ({ one, many }) => ({
  owner: one(users, { fields: [projects.ownerUid], references: [users.uid] }),
  tasks: many(tasks)
}));
var tasksRelations = relations(tasks, ({ one, many }) => ({
  owner: one(users, { fields: [tasks.ownerUid], references: [users.uid] }),
  project: one(projects, { fields: [tasks.projectId], references: [projects.id] }),
  subtasks: many(subtasks),
  scheduleBlocks: many(scheduleBlocks)
}));
var subtasksRelations = relations(subtasks, ({ one }) => ({
  task: one(tasks, { fields: [subtasks.taskId], references: [tasks.id] })
}));
var scheduleBlocksRelations = relations(scheduleBlocks, ({ one }) => ({
  task: one(tasks, { fields: [scheduleBlocks.taskId], references: [tasks.id] })
}));

// src/db/index.ts
function parseOptionalPositiveInt(raw, fallback, min = 1, max = 1e5) {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return fallback;
  }
  return parsed;
}
function isLocalHostname(host) {
  const lower = host.trim().toLowerCase();
  return lower === "localhost" || lower === "127.0.0.1" || lower === "::1";
}
function resolveDatabaseConnectionConfig(env = process.env, options) {
  const role = options?.role ?? "runtime";
  const host = env.SQL_HOST?.trim() || "";
  const database = env.SQL_DB_NAME?.trim() || "";
  const user = role === "migration" ? env.SQL_ADMIN_USER?.trim() || "" : env.SQL_USER?.trim() || "";
  const password = role === "migration" ? env.SQL_ADMIN_PASSWORD ?? "" : env.SQL_PASSWORD ?? "";
  if (!host) {
    throw new Error("SQL_HOST must be set in environment variables.");
  }
  if (!database) {
    throw new Error("SQL_DB_NAME must be set in environment variables.");
  }
  if (!user) {
    throw new Error(
      role === "migration" ? "SQL_ADMIN_USER must be set for database migrations." : "SQL_USER must be set for runtime database connectivity."
    );
  }
  if (!password) {
    throw new Error(
      role === "migration" ? "SQL_ADMIN_PASSWORD must be set for database migrations." : "SQL_PASSWORD must be set for runtime database connectivity."
    );
  }
  const isUnixSocket = host.startsWith("/");
  const isLocalhost = !isUnixSocket && isLocalHostname(host);
  const rawPort = env.SQL_PORT?.trim();
  const port = !isUnixSocket && rawPort ? parseOptionalPositiveInt(rawPort, 5432, 1, 65535) : void 0;
  const sslMode = (env.SQL_SSL_MODE || "").trim().toLowerCase();
  const rejectUnauthorized = env.SQL_SSL_REJECT_UNAUTHORIZED !== "false";
  const isProduction = env.NODE_ENV === "production";
  let ssl;
  if (isUnixSocket) {
    ssl = void 0;
  } else if (sslMode === "disable") {
    if (isProduction && !isLocalhost) {
      throw new Error(
        "SQL_SSL_MODE=disable is not permitted for remote TCP PostgreSQL connections in production."
      );
    }
    ssl = false;
  } else if (sslMode === "require" || sslMode === "verify-full" || sslMode === "verify-ca") {
    ssl = { rejectUnauthorized };
  } else if (isLocalhost && !isProduction) {
    ssl = false;
  } else {
    ssl = { rejectUnauthorized };
  }
  const defaultMax = isProduction ? 5 : 10;
  const max = parseOptionalPositiveInt(env.SQL_POOL_MAX, defaultMax, 1, 50);
  const idleTimeoutMillis = parseOptionalPositiveInt(env.SQL_POOL_IDLE_TIMEOUT_MS, 3e4, 1e3, 3e5);
  const connectionTimeoutMillis = parseOptionalPositiveInt(
    env.SQL_CONNECT_TIMEOUT_MS,
    1e4,
    1e3,
    6e4
  );
  return {
    host,
    port,
    user,
    password,
    database,
    isUnixSocket,
    isLocalhost,
    ssl,
    max,
    idleTimeoutMillis,
    connectionTimeoutMillis
  };
}
function createPoolFromEnv(env = process.env, role = "runtime") {
  const cfg = resolveDatabaseConnectionConfig(env, { role });
  const pgPool = new Pool({
    host: cfg.host,
    port: cfg.port,
    user: cfg.user,
    password: cfg.password,
    database: cfg.database,
    ssl: cfg.ssl,
    max: cfg.max,
    idleTimeoutMillis: cfg.idleTimeoutMillis,
    connectionTimeoutMillis: cfg.connectionTimeoutMillis
  });
  pgPool.on("error", (err) => {
    console.error(
      JSON.stringify({
        level: "error",
        event: "db_pool_idle_client_error",
        code: err?.code ?? "unknown",
        message: err.message
      })
    );
  });
  return pgPool;
}
var createPool = () => {
  if (!global._postgresPool) {
    if (process.env.SQL_HOST && process.env.SQL_USER && process.env.SQL_DB_NAME) {
      global._postgresPool = createPoolFromEnv(process.env, "runtime");
    } else {
      global._postgresPool = new Pool({
        host: process.env.SQL_HOST,
        user: process.env.SQL_USER,
        password: process.env.SQL_PASSWORD,
        database: process.env.SQL_DB_NAME,
        max: 5,
        idleTimeoutMillis: 3e4,
        connectionTimeoutMillis: 1e4
      });
      global._postgresPool.on("error", (err) => {
        console.error(
          JSON.stringify({
            level: "error",
            event: "db_pool_idle_client_error",
            code: err?.code ?? "unknown"
          })
        );
      });
    }
  }
  return global._postgresPool;
};
async function closeDatabasePool() {
  if (global._postgresPool) {
    const active = global._postgresPool;
    global._postgresPool = void 0;
    await active.end();
  }
}
async function checkDatabaseReadiness(targetPool = pool, timeoutMs = 2500) {
  let timer;
  try {
    const queryPromise = targetPool.query("SELECT 1");
    const timeoutPromise = new Promise((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error("DB readiness probe timed out")), timeoutMs);
      if (typeof timer.unref === "function") timer.unref();
    });
    await Promise.race([queryPromise, timeoutPromise]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
var pool = createPool();
var db = drizzle(pool, { schema: schema_exports });

// src/server/lifecycle.ts
function logStructured(severity, event, fields = {}) {
  const payload = JSON.stringify({
    severity,
    event,
    timestamp: (/* @__PURE__ */ new Date()).toISOString(),
    ...fields
  });
  if (severity === "ERROR") {
    console.error(payload);
  } else if (severity === "WARNING") {
    console.warn(payload);
  } else {
    console.log(payload);
  }
}
function createHealthHandlers(deps) {
  const startedAtMs = deps.startedAtMs ?? Date.now();
  const healthz = (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (deps.isShuttingDown()) {
      return res.status(503).json({ status: "shutting_down", service: "prioritize-2.0" });
    }
    return res.status(200).json({
      status: "ok",
      service: "prioritize-2.0",
      uptimeSeconds: Math.max(0, Math.floor((Date.now() - startedAtMs) / 1e3))
    });
  };
  const readyz = async (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    if (deps.isShuttingDown()) {
      return res.status(503).json({
        status: "not_ready",
        reason: "shutting_down",
        checks: { database: "draining" }
      });
    }
    const dbReady = await deps.checkDatabase().catch(() => false);
    if (!dbReady) {
      return res.status(503).json({
        status: "not_ready",
        checks: { database: "unavailable" }
      });
    }
    return res.status(200).json({
      status: "ready",
      checks: { database: "ok" }
    });
  };
  return { healthz, readyz };
}
function isStaticAssetRequestPath(urlPath) {
  const cleanPath = urlPath.split("?")[0] || "";
  if (cleanPath.startsWith("/assets/")) return true;
  const lastSegment = cleanPath.split("/").pop() || "";
  return /\.[a-zA-Z0-9]{1,10}$/.test(lastSegment);
}
function createGracefulShutdownController(deps) {
  let shuttingDown = false;
  let shutdownPromise = null;
  const timeoutMs = deps.timeoutMs ?? 8e3;
  const shutdown = (signal) => {
    if (shutdownPromise) return shutdownPromise;
    shuttingDown = true;
    logStructured("INFO", "server_shutdown_started", { signal, timeoutMs });
    shutdownPromise = (async () => {
      let exitCode = 0;
      const forceTimer = setTimeout(() => {
        logStructured("ERROR", "server_shutdown_timeout", { signal, timeoutMs });
        if (deps.onExit) {
          deps.onExit(1);
        } else {
          process.exit(1);
        }
      }, timeoutMs);
      if (typeof forceTimer.unref === "function") {
        forceTimer.unref();
      }
      try {
        if (deps.stopTimers) {
          try {
            deps.stopTimers();
          } catch {
          }
        }
        if (deps.wss) {
          for (const client of deps.wss.clients) {
            try {
              client.close(1001, "Server shutting down");
            } catch {
            }
          }
          await new Promise((resolve) => {
            deps.wss.close(() => resolve());
          });
        }
        await new Promise((resolve, reject) => {
          deps.httpServer.close((err) => {
            if (err && err.code !== "ERR_SERVER_NOT_RUNNING") {
              reject(err);
              return;
            }
            resolve();
          });
        });
        await deps.closeDatabase();
        logStructured("INFO", "server_shutdown_complete", { signal });
      } catch (err) {
        exitCode = 1;
        logStructured("ERROR", "server_shutdown_error", {
          signal,
          message: err instanceof Error ? err.message : "Unknown error"
        });
      } finally {
        clearTimeout(forceTimer);
        if (deps.onExit) {
          deps.onExit(exitCode);
        } else {
          process.exit(exitCode);
        }
      }
    })();
    return shutdownPromise;
  };
  const registerSignalHandlers = () => {
    const onSigTerm = () => {
      void shutdown("SIGTERM");
    };
    const onSigInt = () => {
      void shutdown("SIGINT");
    };
    process.on("SIGTERM", onSigTerm);
    process.on("SIGINT", onSigInt);
    return () => {
      process.off("SIGTERM", onSigTerm);
      process.off("SIGINT", onSigInt);
    };
  };
  return {
    isShuttingDown: () => shuttingDown,
    shutdown,
    registerSignalHandlers
  };
}

// src/domain/scheduler.ts
var MS_PER_MIN = 6e4;
function priorityWeight(priority) {
  switch (priority) {
    case "HIGH":
      return 4;
    case "MEDIUM":
      return 2;
    case "LOW":
      return 1;
  }
}
function formatLocalDateKey(ms) {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function dateKeyToDayStartMs(dateKey) {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}
function formatTimeShort(isoOrMs) {
  const d = new Date(isoOrMs);
  const h24 = d.getHours();
  const m = d.getMinutes();
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}
function formatDurationHuman(minutes) {
  const rounded = Math.max(0, Math.round(minutes));
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}
function roundUpTo5Min(ms) {
  const step = 5 * MS_PER_MIN;
  return Math.ceil(ms / step) * step;
}
function hasTimeOverlap(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}
function resolveWorkingWindow(dateKey, settings, extendEndMinutes = 0) {
  const dayStart = dateKeyToDayStartMs(dateKey);
  const startMs = dayStart + settings.workStartMinutes * MS_PER_MIN;
  const endMs = dayStart + (settings.workEndMinutes + extendEndMinutes) * MS_PER_MIN;
  return { startMs, endMs: Math.max(startMs, endMs) };
}
function subtractWindows(baseWindows, occupied, bufferMinutes) {
  const padMs = Math.max(0, bufferMinutes) * MS_PER_MIN;
  const expanded = occupied.map((o) => ({
    startMs: o.padBuffer ? o.startMs - padMs : o.startMs,
    endMs: o.padBuffer ? o.endMs + padMs : o.endMs
  })).filter((o) => o.endMs > o.startMs).sort((a, b) => a.startMs - b.startMs);
  const merged = [];
  for (const span of expanded) {
    const prev = merged[merged.length - 1];
    if (prev && span.startMs <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, span.endMs);
    } else {
      merged.push({ ...span });
    }
  }
  const open = [];
  for (const win of baseWindows) {
    if (win.endMs <= win.startMs) continue;
    let cursor = win.startMs;
    for (const occ of merged) {
      if (occ.endMs <= cursor) continue;
      if (occ.startMs >= win.endMs) break;
      if (occ.startMs > cursor) {
        open.push({ startMs: cursor, endMs: Math.min(occ.startMs, win.endMs) });
      }
      cursor = Math.max(cursor, occ.endMs);
      if (cursor >= win.endMs) break;
    }
    if (cursor < win.endMs) {
      open.push({ startMs: cursor, endMs: win.endMs });
    }
  }
  return open.filter((w) => w.endMs - w.startMs >= 5 * MS_PER_MIN);
}
function computeDayCapacity(dateKey, settings, events2, blocks, unscheduledTodayTasks = []) {
  const win = resolveWorkingWindow(dateKey, settings);
  const workWindowMinutes = Math.round((win.endMs - win.startMs) / MS_PER_MIN);
  const dayEvents = events2.filter((e) => {
    const s = new Date(e.startAt).getTime();
    const end = new Date(e.endAt).getTime();
    return hasTimeOverlap(s, end, win.startMs, win.endMs);
  });
  const fixedEventMinutes = dayEvents.reduce((acc, e) => {
    const s = Math.max(win.startMs, new Date(e.startAt).getTime());
    const end = Math.min(win.endMs, new Date(e.endAt).getTime());
    return acc + Math.max(0, Math.round((end - s) / MS_PER_MIN));
  }, 0);
  const openAfterFixed = subtractWindows(
    [win],
    dayEvents.map((e) => ({
      startMs: new Date(e.startAt).getTime(),
      endMs: new Date(e.endAt).getTime(),
      padBuffer: true
    })),
    settings.bufferMinutes
  );
  const openTaskCapacityMinutes = openAfterFixed.reduce(
    (acc, w) => acc + Math.round((w.endMs - w.startMs) / MS_PER_MIN),
    0
  );
  const bufferMinutesReserved = Math.max(
    0,
    workWindowMinutes - fixedEventMinutes - openTaskCapacityMinutes
  );
  const dayBlocks = blocks.filter((b) => {
    if (b.status === "CANCELLED" || b.status === "MISSED") return false;
    return formatLocalDateKey(new Date(b.startAt).getTime()) === dateKey;
  });
  const plannedBlockMinutes = dayBlocks.reduce((acc, b) => {
    const dur = Math.round(
      (new Date(b.endAt).getTime() - new Date(b.startAt).getTime()) / MS_PER_MIN
    );
    return acc + Math.max(0, dur);
  }, 0);
  const extraDemand = unscheduledTodayTasks.reduce((acc, t) => acc + t.remainingMinutes, 0);
  const plannedTaskMinutes = plannedBlockMinutes + extraDemand;
  const overflowMinutes = Math.max(0, plannedTaskMinutes - openTaskCapacityMinutes);
  const remainingFreeMinutes = Math.max(0, openTaskCapacityMinutes - plannedTaskMinutes);
  return {
    dateKey,
    workWindowMinutes,
    fixedEventMinutes,
    bufferMinutesReserved,
    openTaskCapacityMinutes,
    plannedTaskMinutes,
    remainingFreeMinutes,
    overflowMinutes,
    isOverloaded: overflowMinutes > 0
  };
}
function getDeadlineMs(task, dateKey, settings) {
  if (task.deadlineKind === "HARD_INSTANT" && task.dueAt) {
    return new Date(task.dueAt).getTime();
  }
  if (task.deadlineKind === "LOCAL_DATE_EOD" && task.dueLocalDate) {
    return resolveWorkingWindow(task.dueLocalDate, settings).endMs;
  }
  if (task.dueAt) {
    return new Date(task.dueAt).getTime();
  }
  if (task.dueLocalDate === dateKey) {
    return resolveWorkingWindow(dateKey, settings).endMs;
  }
  return null;
}
function scheduleTasksEDF(input) {
  const {
    dateKey,
    nowMs,
    settings,
    events: events2,
    lockedBlocks,
    tasksToSchedule,
    allowSplitOverride = false,
    extendEndMinutes = 0,
    waiveBuffer = false
  } = input;
  const win = resolveWorkingWindow(dateKey, settings, extendEndMinutes);
  const effectiveStart = formatLocalDateKey(nowMs) === dateKey ? Math.max(win.startMs, roundUpTo5Min(nowMs)) : win.startMs;
  const baseWindows = effectiveStart < win.endMs ? [{ startMs: effectiveStart, endMs: win.endMs }] : [];
  const buffer = waiveBuffer ? 0 : settings.bufferMinutes;
  const occupied = [
    ...events2.map((e) => ({
      startMs: new Date(e.startAt).getTime(),
      endMs: new Date(e.endAt).getTime(),
      padBuffer: true
    })),
    ...lockedBlocks.filter((b) => b.status !== "CANCELLED" && b.status !== "MISSED").map((b) => ({
      startMs: new Date(b.startAt).getTime(),
      endMs: new Date(b.endAt).getTime(),
      padBuffer: true
    }))
  ];
  const initialOpen = subtractWindows(baseWindows, occupied, buffer);
  const openSlots = initialOpen.map((w) => ({ ...w }));
  const deadlineTasks = [];
  const flexibleTasks = [];
  for (const task of tasksToSchedule) {
    if (task.remainingMinutes <= 0 || task.status === "COMPLETED" || task.status === "ARCHIVED") {
      continue;
    }
    const dl = getDeadlineMs(task, dateKey, settings);
    if (dl !== null) {
      deadlineTasks.push({ task, deadlineMs: dl });
    } else {
      flexibleTasks.push(task);
    }
  }
  deadlineTasks.sort((a, b) => {
    if (a.deadlineMs !== b.deadlineMs) return a.deadlineMs - b.deadlineMs;
    const pDiff = priorityWeight(b.task.priority) - priorityWeight(a.task.priority);
    if (pDiff !== 0) return pDiff;
    return b.task.remainingMinutes - a.task.remainingMinutes;
  });
  flexibleTasks.sort((a, b) => {
    const pDiff = priorityWeight(b.priority) - priorityWeight(a.priority);
    if (pDiff !== 0) return pDiff;
    return a.remainingMinutes - b.remainingMinutes;
  });
  const ordered = [
    ...deadlineTasks,
    ...flexibleTasks.map((task) => ({ task, deadlineMs: null }))
  ];
  const placed = [];
  const unplaced = [];
  const bufferMs = buffer * MS_PER_MIN;
  const tryPlaceContiguous = (durationMin, deadlineMs, slots) => {
    const durMs = durationMin * MS_PER_MIN;
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const maxEnd = deadlineMs !== null ? Math.min(slot.endMs, deadlineMs) : slot.endMs;
      if (maxEnd - slot.startMs >= durMs) {
        return { slotIdx: i, startMs: slot.startMs, endMs: slot.startMs + durMs };
      }
    }
    return null;
  };
  const consumeFromSlots = (slots, startMs, endMs) => {
    const updated = subtractWindows(
      slots,
      [{ startMs, endMs: endMs + bufferMs, padBuffer: false }],
      0
    );
    slots.length = 0;
    slots.push(...updated);
  };
  for (const item of ordered) {
    const { task, deadlineMs } = item;
    const canSplit = task.splittable || allowSplitOverride;
    const minChunk = Math.max(15, Math.min(task.minChunkMinutes || 30, task.remainingMinutes));
    const fit = tryPlaceContiguous(task.remainingMinutes, deadlineMs, openSlots);
    if (fit) {
      placed.push({
        task,
        deadlineMs,
        startMs: fit.startMs,
        endMs: fit.endMs,
        chunkIdx: 0
      });
      consumeFromSlots(openSlots, fit.startMs, fit.endMs);
      continue;
    }
    let swapped = false;
    for (let pIdx = placed.length - 1; pIdx >= 0; pIdx--) {
      const existing = placed[pIdx];
      const existingLessUrgent = deadlineMs !== null && (existing.deadlineMs === null || existing.deadlineMs > deadlineMs) || priorityWeight(task.priority) > priorityWeight(existing.task.priority);
      if (!existingLessUrgent) continue;
      const otherOccupied = [
        ...occupied,
        ...placed.filter((_, idx) => idx !== pIdx).map((p) => ({ startMs: p.startMs, endMs: p.endMs, padBuffer: false }))
      ];
      const testSlots = subtractWindows(baseWindows, otherOccupied, 0);
      const cleanSlots = subtractWindows(
        initialOpen,
        placed.filter((_, idx) => idx !== pIdx).map((p) => ({ startMs: p.startMs, endMs: p.endMs + bufferMs, padBuffer: false })),
        0
      );
      void testSlots;
      const newFit = tryPlaceContiguous(task.remainingMinutes, deadlineMs, cleanSlots);
      if (!newFit) continue;
      const slotsAfterNew = subtractWindows(
        cleanSlots,
        [{ startMs: newFit.startMs, endMs: newFit.endMs + bufferMs, padBuffer: false }],
        0
      );
      const existingDurMin = Math.round((existing.endMs - existing.startMs) / MS_PER_MIN);
      const relocatedFit = tryPlaceContiguous(
        existingDurMin,
        existing.deadlineMs,
        slotsAfterNew
      );
      if (relocatedFit) {
        placed[pIdx] = {
          ...existing,
          startMs: relocatedFit.startMs,
          endMs: relocatedFit.endMs
        };
        placed.push({
          task,
          deadlineMs,
          startMs: newFit.startMs,
          endMs: newFit.endMs,
          chunkIdx: 0
        });
        const finalSlots = subtractWindows(
          slotsAfterNew,
          [{ startMs: relocatedFit.startMs, endMs: relocatedFit.endMs + bufferMs, padBuffer: false }],
          0
        );
        openSlots.length = 0;
        openSlots.push(...finalSlots);
        swapped = true;
        break;
      }
    }
    if (swapped) continue;
    if (canSplit) {
      let remMin = task.remainingMinutes;
      const chunks = [];
      const tempSlots = openSlots.map((s) => ({ ...s }));
      for (const slot of tempSlots) {
        if (remMin <= 0) break;
        const maxEnd = deadlineMs !== null ? Math.min(slot.endMs, deadlineMs) : slot.endMs;
        const availMin = Math.floor((maxEnd - slot.startMs) / MS_PER_MIN);
        if (availMin < minChunk && availMin < remMin) continue;
        let takeMin = Math.min(remMin, availMin);
        if (remMin - takeMin > 0 && remMin - takeMin < minChunk) {
          const reduced = remMin - minChunk;
          if (reduced >= minChunk) {
            takeMin = reduced;
          } else {
            continue;
          }
        }
        if (takeMin >= minChunk || takeMin === remMin) {
          chunks.push({
            startMs: slot.startMs,
            endMs: slot.startMs + takeMin * MS_PER_MIN
          });
          remMin -= takeMin;
        }
      }
      if (remMin === 0 && chunks.length > 0) {
        chunks.forEach((ch, idx) => {
          placed.push({
            task,
            deadlineMs,
            startMs: ch.startMs,
            endMs: ch.endMs,
            chunkIdx: idx
          });
          consumeFromSlots(openSlots, ch.startMs, ch.endMs);
        });
        continue;
      }
    }
    unplaced.push(task);
  }
  let infeasibilityKind = "NONE";
  if (unplaced.length > 0) {
    const totalRawOpenMin = initialOpen.reduce(
      (acc, w) => acc + Math.floor((w.endMs - w.startMs) / MS_PER_MIN),
      0
    );
    const totalDemandMin = ordered.reduce((acc, o) => acc + o.task.remainingMinutes, 0);
    infeasibilityKind = totalDemandMin > totalRawOpenMin ? "PROVEN_CAPACITY_INFEASIBLE" : "HEURISTIC_UNSOLVED";
  }
  const placedBlocks = placed.sort((a, b) => a.startMs - b.startMs).map((p) => ({
    id: `blk-${p.task.id}-${p.chunkIdx}-${p.startMs}`,
    taskId: p.task.id,
    startAt: new Date(p.startMs).toISOString(),
    endAt: new Date(p.endMs).toISOString(),
    originIanaTz: settings.ianaTimezone,
    localWallStart: formatTimeShort(p.startMs),
    status: "SCHEDULED",
    isLocked: false,
    scheduleVersion: settings.scheduleVersion
  }));
  return {
    placedBlocks,
    unplacedTasks: unplaced,
    infeasibilityKind,
    openWindowsBefore: initialOpen
  };
}

// src/domain/sampleData.ts
var MS_PER_MIN2 = 6e4;
function atLocalMin(dayStartMs, minutesFromMidnight) {
  return new Date(dayStartMs + minutesFromMidnight * MS_PER_MIN2).toISOString();
}
function createSampleWorkspaceState(nowMs, ianaTimezone = "UTC", userOverrides) {
  const todayKey = formatLocalDateKey(nowMs);
  const dayStart = dateKeyToDayStartMs(todayKey);
  const inboxId = "proj-inbox";
  const workId = "proj-work";
  const draftId = "task-draft-proposal";
  const budgetId = "task-q4-budget";
  const receiptsId = "task-send-receipts";
  const notesId = "task-review-notes";
  const groceriesId = "task-buy-groceries";
  return {
    user: {
      uid: userOverrides?.uid ?? "preview-user",
      email: userOverrides?.email ?? "alex@prioritize.day",
      displayName: userOverrides?.displayName ?? "Alex",
      careerTitle: "",
      ianaTimezone,
      bufferMinutes: 10,
      workStartMinutes: 480,
      // 8:00 AM
      workEndMinutes: 1260,
      // 9:00 PM
      workDays: [0, 1, 2, 3, 4, 5, 6],
      persona: "WORKER",
      wakeMinutes: 450,
      sleepMinutes: 1380,
      peakFocus: "MORNING",
      morningRituals: [],
      autopilotEnabled: true,
      alarmSound: "BELL",
      alarmVibrate: true,
      warnBeforeMinutes: 5,
      hasCompletedOnboarding: true,
      scheduleVersion: 1
    },
    projects: [
      { id: inboxId, name: "Inbox", colorToken: "periwinkle", isInbox: true, sortOrder: 0 },
      { id: workId, name: "Work", colorToken: "white", isInbox: false, sortOrder: 1 }
    ],
    tasks: [
      {
        id: draftId,
        projectId: workId,
        title: "Finish client proposal",
        notes: "Complete final slides and review the timeline.",
        status: "SCHEDULED",
        priority: "HIGH",
        estimateMinutes: 60,
        remainingMinutes: 60,
        splittable: false,
        minChunkMinutes: 30,
        deadlineKind: "LOCAL_DATE_EOD",
        dueAt: atLocalMin(dayStart, 1020),
        dueLocalDate: todayKey,
        version: 1,
        subtasks: [
          {
            id: "sub-1",
            taskId: draftId,
            title: "Outline key sections",
            isCompleted: true,
            sortOrder: 0
          },
          {
            id: "sub-2",
            taskId: draftId,
            title: "Double check pricing numbers",
            isCompleted: false,
            sortOrder: 1
          },
          {
            id: "sub-3",
            taskId: draftId,
            title: "Send PDF link",
            isCompleted: false,
            sortOrder: 2
          }
        ]
      },
      {
        id: budgetId,
        projectId: workId,
        title: "Review monthly budget",
        notes: "Check recurring subscriptions and update totals.",
        status: "SCHEDULED",
        priority: "MEDIUM",
        estimateMinutes: 45,
        remainingMinutes: 45,
        splittable: false,
        minChunkMinutes: 30,
        deadlineKind: "NONE",
        dueAt: null,
        dueLocalDate: todayKey,
        version: 1,
        subtasks: []
      },
      {
        id: receiptsId,
        projectId: inboxId,
        title: "Email signed receipts before 4 PM",
        notes: "Attach PDF and reply to finance.",
        status: "SCHEDULED",
        priority: "MEDIUM",
        estimateMinutes: 30,
        remainingMinutes: 30,
        splittable: false,
        minChunkMinutes: 15,
        deadlineKind: "HARD_INSTANT",
        dueAt: atLocalMin(dayStart, 960),
        dueLocalDate: todayKey,
        version: 1,
        subtasks: []
      },
      {
        id: notesId,
        projectId: inboxId,
        title: "Reply to team messages",
        notes: "",
        status: "INBOX",
        priority: "LOW",
        estimateMinutes: 20,
        remainingMinutes: 20,
        splittable: false,
        minChunkMinutes: 15,
        deadlineKind: "NONE",
        dueAt: null,
        dueLocalDate: null,
        version: 1,
        subtasks: []
      },
      {
        id: groceriesId,
        projectId: inboxId,
        title: "Pick up groceries",
        notes: "Milk, fruit, coffee beans.",
        status: "INBOX",
        priority: "LOW",
        estimateMinutes: 30,
        remainingMinutes: 30,
        splittable: false,
        minChunkMinutes: 15,
        deadlineKind: "NONE",
        dueAt: null,
        dueLocalDate: null,
        version: 1,
        subtasks: []
      }
    ],
    events: [],
    blocks: [
      {
        id: "blk-draft-proposal",
        taskId: draftId,
        startAt: atLocalMin(dayStart, 585),
        // 9:45 AM
        endAt: atLocalMin(dayStart, 645),
        // 10:45 AM
        originIanaTz: ianaTimezone,
        localWallStart: "09:45",
        status: "SCHEDULED",
        isLocked: false,
        scheduleVersion: 1
      },
      {
        id: "blk-q4-budget",
        taskId: budgetId,
        startAt: atLocalMin(dayStart, 730),
        // 12:10 PM
        endAt: atLocalMin(dayStart, 775),
        // 12:55 PM
        originIanaTz: ianaTimezone,
        localWallStart: "12:10",
        status: "SCHEDULED",
        isLocked: false,
        scheduleVersion: 1
      },
      {
        id: "blk-send-receipts",
        taskId: receiptsId,
        startAt: atLocalMin(dayStart, 880),
        // 2:40 PM
        endAt: atLocalMin(dayStart, 910),
        // 3:10 PM
        originIanaTz: ianaTimezone,
        localWallStart: "14:40",
        status: "SCHEDULED",
        isLocked: false,
        scheduleVersion: 1
      }
    ],
    routines: [],
    habits: [],
    habitLogs: [],
    focusSessions: [],
    memoryFacts: [],
    decisionRecords: []
  };
}

// src/domain/blueprint.ts
var MS_PER_MIN3 = 6e4;
var PERSONA_PRESETS = {
  WORKER: {
    id: "WORKER",
    label: "9 to 5 Work",
    tagline: "Get your main work done around meetings and finish on time.",
    defaultWakeMinutes: 420,
    // 07:00
    defaultSleepMinutes: 1350,
    // 22:30
    defaultWorkStart: 540,
    // 09:00
    defaultWorkEnd: 1020,
    // 17:00
    defaultPeak: "MORNING",
    defaultFocusHours: 6,
    starterAnchors: [
      { title: "Morning meeting", category: "MEETING", startTime: "10:30", endTime: "11:00" },
      { title: "Lunch break", category: "LUNCH", startTime: "12:30", endTime: "13:15" }
    ],
    starterTaskIdeas: [
      { title: "Finish my main task today", estimateMinutes: 60, priority: "HIGH" },
      { title: "Reply to messages and emails", estimateMinutes: 30, priority: "MEDIUM" },
      { title: "Write down my plan for tomorrow", estimateMinutes: 30, priority: "MEDIUM" }
    ]
  },
  FREELANCER: {
    id: "FREELANCER",
    label: "Self-Employed",
    tagline: "Keep client work, bills, and free time neatly balanced.",
    defaultWakeMinutes: 465,
    // 07:45
    defaultSleepMinutes: 1380,
    // 23:00
    defaultWorkStart: 570,
    // 09:30
    defaultWorkEnd: 1050,
    // 17:30
    defaultPeak: "MORNING",
    defaultFocusHours: 6,
    starterAnchors: [
      { title: "Client call", category: "MEETING", startTime: "11:00", endTime: "11:45" },
      { title: "Lunch break", category: "LUNCH", startTime: "13:00", endTime: "13:45" }
    ],
    starterTaskIdeas: [
      { title: "Work on my main client project", estimateMinutes: 60, priority: "HIGH" },
      { title: "Send a quote or update to a client", estimateMinutes: 45, priority: "HIGH" },
      { title: "Send bills and follow up", estimateMinutes: 30, priority: "MEDIUM" }
    ]
  },
  ARTIST: {
    id: "ARTIST",
    label: "Artist / Creative",
    tagline: "Make space to create without forgetting everyday life.",
    defaultWakeMinutes: 510,
    // 08:30
    defaultSleepMinutes: 1410,
    // 23:30
    defaultWorkStart: 600,
    // 10:00
    defaultWorkEnd: 1110,
    // 18:30
    defaultPeak: "MIDDAY",
    defaultFocusHours: 6,
    starterAnchors: [
      { title: "Lunch break", category: "LUNCH", startTime: "13:30", endTime: "14:15" },
      { title: "Evening walk or rest", category: "BREAK", startTime: "17:30", endTime: "18:00" }
    ],
    starterTaskIdeas: [
      { title: "Make something new", estimateMinutes: 60, priority: "HIGH" },
      { title: "Keep working on a project I started", estimateMinutes: 45, priority: "MEDIUM" },
      { title: "Reply to messages and bookings", estimateMinutes: 30, priority: "MEDIUM" }
    ]
  },
  STUDENT: {
    id: "STUDENT",
    label: "Student",
    tagline: "Fit study time around your classes, meals, and rest.",
    defaultWakeMinutes: 480,
    // 08:00
    defaultSleepMinutes: 1380,
    // 23:00
    defaultWorkStart: 540,
    // 09:00
    defaultWorkEnd: 1080,
    // 18:00
    defaultPeak: "MIDDAY",
    defaultFocusHours: 5,
    starterAnchors: [
      { title: "Main class", category: "CLASS_WORK", startTime: "10:00", endTime: "11:30" },
      { title: "Lunch break", category: "LUNCH", startTime: "12:30", endTime: "13:15" }
    ],
    starterTaskIdeas: [
      { title: "Work on my main homework", estimateMinutes: 60, priority: "HIGH" },
      { title: "Read over my class notes", estimateMinutes: 45, priority: "MEDIUM" },
      { title: "Practice test questions", estimateMinutes: 45, priority: "MEDIUM" }
    ]
  },
  FOUNDER: {
    id: "FOUNDER",
    label: "Building a Business",
    tagline: "Focus on what moves your business forward each day.",
    defaultWakeMinutes: 420,
    // 07:00
    defaultSleepMinutes: 1380,
    // 23:00
    defaultWorkStart: 510,
    // 08:30
    defaultWorkEnd: 1080,
    // 18:00
    defaultPeak: "MORNING",
    defaultFocusHours: 8,
    starterAnchors: [
      { title: "Team or customer call", category: "MEETING", startTime: "11:00", endTime: "12:00" },
      { title: "Lunch break", category: "LUNCH", startTime: "13:00", endTime: "13:40" }
    ],
    starterTaskIdeas: [
      { title: "Finish my top product goal", estimateMinutes: 90, priority: "HIGH" },
      { title: "Message 3 customers or users", estimateMinutes: 30, priority: "HIGH" },
      { title: "Check my weekly numbers", estimateMinutes: 45, priority: "MEDIUM" }
    ]
  },
  CUSTOM: {
    id: "CUSTOM",
    label: "My Own Mix",
    tagline: "Set up your own simple day plan at your own pace.",
    defaultWakeMinutes: 450,
    // 07:30
    defaultSleepMinutes: 1350,
    // 22:30
    defaultWorkStart: 540,
    // 09:00
    defaultWorkEnd: 1020,
    // 17:00
    defaultPeak: "MORNING",
    defaultFocusHours: 6,
    starterAnchors: [
      { title: "Lunch break", category: "LUNCH", startTime: "12:30", endTime: "13:15" }
    ],
    starterTaskIdeas: [
      { title: "Finish my #1 thing today", estimateMinutes: 60, priority: "HIGH" },
      { title: "Clear quick errands and messages", estimateMinutes: 30, priority: "MEDIUM" }
    ]
  }
};
function formatMinutesToHHMM(totalMinutes) {
  const norm = (totalMinutes % 1440 + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
function formatMinutesTo12h(totalMinutes) {
  const norm = (totalMinutes % 1440 + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const suffix = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}
function parseHHMMToMinutes(hhmm) {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 540;
  return Math.max(0, Math.min(1435, h * 60 + m));
}
function buildDayBlueprintFromOnboarding(draft, nowMs, userOverrides) {
  const todayKey = formatLocalDateKey(nowMs);
  const dayStart = dateKeyToDayStartMs(todayKey);
  const preset = PERSONA_PRESETS[draft.persona] ?? PERSONA_PRESETS.WORKER;
  const safeWorkStart = Math.max(300, Math.min(1260, draft.workStartMinutes));
  const safeWorkEnd = Math.max(safeWorkStart + 180, Math.min(1410, draft.workEndMinutes));
  const displayName = draft.displayName.trim() || "Friend";
  const user = {
    uid: userOverrides?.uid ?? "local-onboarding-user",
    email: userOverrides?.email ?? "local@prioritize.day",
    displayName,
    ianaTimezone: draft.ianaTimezone || "UTC",
    bufferMinutes: Math.max(0, Math.min(30, draft.bufferMinutes)),
    workStartMinutes: safeWorkStart,
    workEndMinutes: safeWorkEnd,
    workDays: [1, 2, 3, 4, 5],
    persona: draft.persona,
    careerTitle: draft.careerTitle?.trim() || void 0,
    primaryGoal: draft.primaryGoal ?? "CALM_CONTROL",
    usageStyle: draft.usageStyle ?? "TIMELINE",
    stressLevel: draft.stressLevel ?? "BUSY",
    wakeMinutes: draft.wakeMinutes,
    sleepMinutes: draft.sleepMinutes,
    peakFocus: draft.peakFocus,
    morningRituals: draft.morningRituals.length > 0 ? draft.morningRituals : ["water"],
    autopilotEnabled: true,
    alarmSound: "BELL",
    alarmVibrate: true,
    warnBeforeMinutes: 5,
    hasCompletedOnboarding: true,
    scheduleVersion: 1
  };
  const inboxId = "proj-inbox";
  const starterProjects = [
    { id: inboxId, name: "Inbox", colorToken: "periwinkle", isInbox: true, sortOrder: 0 }
  ];
  const primaryProjectId = inboxId;
  const fixedEvents = [];
  for (const anchor of draft.anchors.filter((a) => a.enabled && a.title.trim().length > 0)) {
    const startMin = parseHHMMToMinutes(anchor.startTime);
    const endMin = parseHHMMToMinutes(anchor.endTime);
    if (endMin <= startMin + 10) continue;
    const startMs = dayStart + startMin * MS_PER_MIN3;
    const endMs = dayStart + endMin * MS_PER_MIN3;
    const collides = fixedEvents.some(
      (ev) => hasTimeOverlap(startMs, endMs, new Date(ev.startAt).getTime(), new Date(ev.endAt).getTime())
    );
    if (collides) continue;
    fixedEvents.push({
      id: `evt-${anchor.id}`,
      title: anchor.title.trim(),
      category: anchor.category,
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      originIanaTz: user.ianaTimezone,
      localWallStart: anchor.startTime,
      isLocked: true
    });
  }
  fixedEvents.sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  const validDraftTasks = draft.tasks.filter(
    (t) => t.title.trim().length > 0
  );
  const builtTasks = validDraftTasks.map((t, idx) => {
    const targetDate = t.scheduledDateKey || todayKey;
    const targetDayStart = dateKeyToDayStartMs(targetDate);
    return {
      id: `task-${t.id || idx + 1}`,
      projectId: primaryProjectId,
      title: t.title.trim(),
      notes: "",
      status: "READY",
      priority: t.priority,
      estimateMinutes: Math.max(15, Math.min(240, t.estimateMinutes)),
      remainingMinutes: Math.max(15, Math.min(240, t.estimateMinutes)),
      splittable: !t.preferredStartTime && t.estimateMinutes >= 60,
      minChunkMinutes: 30,
      deadlineKind: idx === 0 || Boolean(t.scheduledDateKey) ? "LOCAL_DATE_EOD" : "NONE",
      dueAt: idx === 0 || Boolean(t.scheduledDateKey) ? new Date(targetDayStart + safeWorkEnd * MS_PER_MIN3).toISOString() : null,
      dueLocalDate: idx === 0 || Boolean(t.scheduledDateKey) ? targetDate : null,
      version: 1,
      subtasks: []
    };
  });
  const pinnedBlocks = [];
  const flexibleTasks = [];
  builtTasks.forEach((task, idx) => {
    const source = validDraftTasks[idx];
    const targetDate = source?.scheduledDateKey || todayKey;
    if (source?.preferredStartTime) {
      const targetDayStart = dateKeyToDayStartMs(targetDate);
      const startMin = parseHHMMToMinutes(source.preferredStartTime);
      const startMs = targetDayStart + startMin * MS_PER_MIN3;
      const endMs = startMs + task.estimateMinutes * MS_PER_MIN3;
      pinnedBlocks.push({
        id: `blk-pinned-${task.id}`,
        taskId: task.id,
        startAt: new Date(startMs).toISOString(),
        endAt: new Date(endMs).toISOString(),
        originIanaTz: user.ianaTimezone,
        localWallStart: source.preferredStartTime,
        status: "SCHEDULED",
        isLocked: true,
        scheduleVersion: 1
      });
    } else if (targetDate !== todayKey) {
      const targetDayStart = dateKeyToDayStartMs(targetDate);
      const startMs = targetDayStart + safeWorkStart * MS_PER_MIN3;
      const endMs = startMs + task.estimateMinutes * MS_PER_MIN3;
      pinnedBlocks.push({
        id: `blk-future-${task.id}`,
        taskId: task.id,
        startAt: new Date(startMs).toISOString(),
        endAt: new Date(endMs).toISOString(),
        originIanaTz: user.ianaTimezone,
        localWallStart: formatMinutesToHHMM(safeWorkStart),
        status: "SCHEDULED",
        isLocked: false,
        scheduleVersion: 1
      });
    } else {
      flexibleTasks.push(task);
    }
  });
  const planningCursorMs = dayStart + safeWorkStart * MS_PER_MIN3;
  const todayPinnedBlocks = pinnedBlocks.filter(
    (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === todayKey
  );
  const edf = scheduleTasksEDF({
    dateKey: todayKey,
    nowMs: planningCursorMs,
    settings: user,
    events: fixedEvents,
    lockedBlocks: todayPinnedBlocks,
    tasksToSchedule: flexibleTasks
  });
  const allPlacedBlocks = [
    ...pinnedBlocks,
    ...edf.placedBlocks.filter((b) => !pinnedBlocks.some((p) => p.id === b.id))
  ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  const placedTaskIds = new Set(allPlacedBlocks.map((b) => b.taskId));
  const finalTasks = builtTasks.map((t) => ({
    ...t,
    status: placedTaskIds.has(t.id) ? "SCHEDULED" : "INBOX"
  }));
  const protectedSummary = fixedEvents.length > 0 ? fixedEvents.map((e) => `${e.title} (${e.localWallStart})`).join(", ") : "No locked events";
  const unscheduledTasks = finalTasks.filter((t) => t.status !== "SCHEDULED");
  const todayBlocksForCapacity = allPlacedBlocks.filter(
    (b) => formatLocalDateKey(new Date(b.startAt).getTime()) === todayKey
  );
  const capacity = computeDayCapacity(
    todayKey,
    user,
    fixedEvents,
    todayBlocksForCapacity,
    unscheduledTasks
  );
  const unplacedTaskIds = edf.unplacedTasks.map((t) => t.id);
  const workspace = {
    user,
    projects: starterProjects,
    tasks: finalTasks,
    events: fixedEvents,
    blocks: allPlacedBlocks,
    routines: [],
    habits: [],
    habitLogs: [],
    memoryFacts: [],
    decisionRecords: [
      {
        id: "dec-blueprint-created",
        triggerType: "MANUAL_REPLAN",
        affectedBlockIds: edf.placedBlocks.map((b) => b.id),
        protectedEventIds: fixedEvents.map((e) => e.id),
        chosenStrategy: "MANUAL_SCHEDULE",
        disruptionVector: {
          sameDayBlocksMoved: 0,
          sameDayMinutesShifted: 0,
          cascadeDepth: 0,
          tasksDeferredToNextDay: unplacedTaskIds.length,
          deferredPriorityImpact: 0
        },
        reasonCodes: ["PERSONAL_BLUEPRINT_CREATED"],
        explanationSnapshot: {
          whatChanged: `Scheduled ${edf.placedBlocks.length} task${edf.placedBlocks.length === 1 ? "" : "s"} for ${displayName}.`,
          why: `Placed inside your ${formatMinutesTo12h(safeWorkStart)} to ${formatMinutesTo12h(safeWorkEnd)} day window.`,
          whatWasProtected: protectedSummary,
          whatCanIDo: "Start any task timer or tap + to add more tasks."
        },
        previousSnapshot: null,
        undoneAt: null,
        createdAt: new Date(nowMs).toISOString()
      }
    ]
  };
  return {
    workspace,
    capacity,
    unplacedTaskIds,
    protectedAnchorCount: fixedEvents.length
  };
}

// src/domain/routineEngine.ts
var MS_PER_MIN4 = 6e4;
function getActiveRoutinesForDate(routines, dateKey) {
  const dayStart = dateKeyToDayStartMs(dateKey);
  const dow = new Date(dayStart).getDay();
  return routines.filter((r) => r.isActive && r.daysOfWeek.includes(dow)).sort((a, b) => a.startMinutes - b.startMinutes || a.sortOrder - b.sortOrder);
}
function buildProtectedBusyEventsForDate(events2, routines, dateKey, ianaTimezone = "UTC") {
  const activeRoutines = getActiveRoutinesForDate(routines ?? [], dateKey);
  if (activeRoutines.length === 0) return events2;
  const dayStartMs = dateKeyToDayStartMs(dateKey);
  const existingTitlesOnDate = /* @__PURE__ */ new Set();
  for (const ev of events2) {
    if (ev.startAt.slice(0, 10) === dateKey || Math.abs(new Date(ev.startAt).getTime() - dayStartMs) < 24 * 60 * MS_PER_MIN4) {
      existingTitlesOnDate.add(ev.title.trim().toLowerCase());
    }
  }
  const protectedRoutineEvents = [];
  for (const slot of activeRoutines) {
    if (existingTitlesOnDate.has(slot.title.trim().toLowerCase())) continue;
    const startMs = dayStartMs + slot.startMinutes * MS_PER_MIN4;
    const endMs = startMs + slot.durationMinutes * MS_PER_MIN4;
    const hh = String(Math.floor(slot.startMinutes / 60)).padStart(2, "0");
    const mm = String(slot.startMinutes % 60).padStart(2, "0");
    protectedRoutineEvents.push({
      id: `routine-busy:${slot.id}:${dateKey}`,
      title: slot.title,
      category: slot.category === "MEAL" ? "LUNCH" : slot.category === "MEETING" ? "MEETING" : slot.category === "WIND_DOWN" ? "BREAK" : "OTHER",
      startAt: new Date(startMs).toISOString(),
      endAt: new Date(endMs).toISOString(),
      originIanaTz: ianaTimezone,
      localWallStart: `${hh}:${mm}`,
      isLocked: true
    });
  }
  return [...events2, ...protectedRoutineEvents];
}
function findConflictingRoutineOrEvent(startMs, endMs, events2, routines, dateKey) {
  const protectedEvents = buildProtectedBusyEventsForDate(events2, routines, dateKey);
  for (const ev of protectedEvents) {
    const evStart = new Date(ev.startAt).getTime();
    const evEnd = new Date(ev.endAt).getTime();
    if (startMs < evEnd && endMs > evStart) {
      return { title: ev.title, startMs: evStart, endMs: evEnd };
    }
  }
  return null;
}

// src/db/repository.ts
function wrapDbError(context, error) {
  console.error(`DB error [${context}]:`, error);
  throw new Error("Unable to complete database operation. Please try again.", { cause: error });
}
async function getOrBootstrapUser(uid, email, displayName, ianaTimezone = "UTC") {
  try {
    const safeName = displayName?.trim() || email.split("@")[0] || "Friend";
    const [row] = await db.insert(users).values({
      uid,
      email,
      displayName: safeName,
      ianaTimezone
    }).onConflictDoUpdate({
      target: users.uid,
      set: { email, updatedAt: /* @__PURE__ */ new Date() }
    }).returning();
    const existingProjects = await db.select().from(projects).where(and(eq(projects.ownerUid, uid), eq(projects.isInbox, true)));
    if (existingProjects.length === 0) {
      await db.insert(projects).values({
        ownerUid: uid,
        name: "Inbox",
        colorToken: "periwinkle",
        isInbox: true,
        sortOrder: 0
      });
    }
    return mapUserRow(row);
  } catch (error) {
    wrapDbError("getOrBootstrapUser", error);
  }
}
function mapUserRow(row) {
  return {
    uid: row.uid,
    email: row.email,
    displayName: row.displayName,
    careerTitle: row.careerTitle || void 0,
    hobbies: Array.isArray(row.hobbies) ? row.hobbies : [],
    likes: Array.isArray(row.likes) ? row.likes : [],
    motto: row.motto || "",
    usageStyle: row.usageStyle || "TIMELINE",
    ianaTimezone: row.ianaTimezone,
    bufferMinutes: row.bufferMinutes,
    workStartMinutes: row.workStartMinutes,
    workEndMinutes: row.workEndMinutes,
    workDays: Array.isArray(row.workDays) ? row.workDays : [1, 2, 3, 4, 5],
    persona: row.persona ?? "WORKER",
    primaryGoal: row.primaryGoal ?? "CALM_CONTROL",
    stressLevel: row.stressLevel ?? "BUSY",
    wakeMinutes: row.wakeMinutes ?? 450,
    sleepMinutes: row.sleepMinutes ?? 1350,
    peakFocus: row.peakFocus ?? "MORNING",
    morningRituals: Array.isArray(row.morningRituals) ? row.morningRituals : ["water", "coffee"],
    autopilotEnabled: row.autopilotEnabled ?? true,
    alarmSound: row.alarmSound ?? "BELL",
    alarmVibrate: row.alarmVibrate ?? true,
    warnBeforeMinutes: row.warnBeforeMinutes ?? 5,
    hasCompletedOnboarding: row.hasCompletedOnboarding,
    scheduleVersion: row.scheduleVersion,
    planTier: row.planTier || "FREE",
    subscriptionStatus: row.subscriptionStatus || "inactive",
    currentPeriodEnd: row.currentPeriodEnd ? row.currentPeriodEnd.toISOString() : null
  };
}
function mapRoutineRow(row) {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind === "EVENT" ? "EVENT" : "TASK",
    category: row.category || "DEEP_WORK",
    startMinutes: row.startMinutes,
    durationMinutes: row.durationMinutes,
    daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
    alarmEnabled: row.alarmEnabled,
    warnBeforeMinutes: row.warnBeforeMinutes,
    isActive: row.isActive,
    sortOrder: row.sortOrder
  };
}
async function getWorkspaceState(uid, email, displayName, ianaTimezone) {
  try {
    const user = await getOrBootstrapUser(uid, email, displayName, ianaTimezone || "UTC");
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
      execFeedbackRows
    ] = await Promise.all([
      db.select().from(projects).where(eq(projects.ownerUid, uid)).orderBy(asc(projects.sortOrder), asc(projects.createdAt)),
      db.select().from(tasks).where(eq(tasks.ownerUid, uid)).orderBy(desc(tasks.createdAt)).limit(500),
      db.select().from(subtasks).where(eq(subtasks.ownerUid, uid)).orderBy(asc(subtasks.sortOrder), asc(subtasks.createdAt)).limit(1500),
      db.select().from(events).where(eq(events.ownerUid, uid)).orderBy(desc(events.startAt)).limit(400),
      db.select().from(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid)).orderBy(desc(scheduleBlocks.startAt)).limit(500),
      db.select().from(decisionRecords).where(eq(decisionRecords.ownerUid, uid)).orderBy(desc(decisionRecords.createdAt)).limit(40),
      db.select().from(routineTemplates).where(eq(routineTemplates.ownerUid, uid)).orderBy(asc(routineTemplates.startMinutes), asc(routineTemplates.sortOrder)),
      db.select().from(habits).where(eq(habits.ownerUid, uid)).orderBy(asc(habits.sortOrder), asc(habits.createdAt)),
      db.select().from(habitLogs).where(eq(habitLogs.ownerUid, uid)).orderBy(desc(habitLogs.completedAt)).limit(400),
      db.select().from(focusSessions).where(eq(focusSessions.ownerUid, uid)).orderBy(desc(focusSessions.completedAt)).limit(150),
      db.select().from(memoryFacts).where(eq(memoryFacts.ownerUid, uid)).orderBy(desc(memoryFacts.createdAt)).limit(100),
      db.select().from(executionFeedback).where(eq(executionFeedback.ownerUid, uid)).orderBy(desc(executionFeedback.createdAt)).limit(80)
    ]);
    const subByTask = /* @__PURE__ */ new Map();
    for (const s of subRows) {
      const list = subByTask.get(s.taskId) ?? [];
      list.push({
        id: s.id,
        taskId: s.taskId,
        title: s.title,
        isCompleted: s.isCompleted,
        sortOrder: s.sortOrder
      });
      subByTask.set(s.taskId, list);
    }
    const mappedProjects = projRows.filter((p) => !p.archivedAt).map((p) => ({
      id: p.id,
      name: p.name,
      colorToken: p.colorToken || "white",
      isInbox: p.isInbox,
      sortOrder: p.sortOrder
    }));
    const mappedTasks = taskRows.map((t) => ({
      id: t.id,
      projectId: t.projectId,
      title: t.title,
      notes: t.notes,
      status: t.status,
      priority: t.priority,
      estimateMinutes: t.estimateMinutes,
      remainingMinutes: t.remainingMinutes,
      splittable: t.splittable,
      minChunkMinutes: t.minChunkMinutes,
      deadlineKind: t.deadlineKind,
      dueAt: t.dueAt ? t.dueAt.toISOString() : null,
      dueLocalDate: t.dueLocalDate ?? null,
      version: t.version,
      subtasks: subByTask.get(t.id) ?? []
    }));
    const mappedEvents = eventRows.map((e) => ({
      id: e.id,
      title: e.title,
      category: e.category,
      startAt: e.startAt.toISOString(),
      endAt: e.endAt.toISOString(),
      originIanaTz: e.originIanaTz,
      localWallStart: e.localWallStart,
      isLocked: e.isLocked
    }));
    const mappedBlocks = blockRows.map((b) => ({
      id: b.id,
      taskId: b.taskId,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt.toISOString(),
      originIanaTz: b.originIanaTz,
      localWallStart: b.localWallStart,
      status: b.status,
      isLocked: b.isLocked,
      scheduleVersion: b.scheduleVersion
    }));
    const mappedDecisions = decRows.map((d) => ({
      id: d.id,
      triggerType: d.triggerType,
      affectedBlockIds: Array.isArray(d.affectedBlockIds) ? d.affectedBlockIds : [],
      protectedEventIds: Array.isArray(d.protectedEventIds) ? d.protectedEventIds : [],
      chosenStrategy: d.chosenStrategy,
      disruptionVector: d.disruptionVector,
      reasonCodes: Array.isArray(d.reasonCodes) ? d.reasonCodes : [],
      explanationSnapshot: d.explanationSnapshot,
      previousSnapshot: d.previousSnapshot ?? null,
      undoneAt: d.undoneAt ? d.undoneAt.toISOString() : null,
      createdAt: d.createdAt.toISOString()
    }));
    const mappedRoutines = routineRows.map(mapRoutineRow);
    const mappedHabits = habitRows.map((h) => ({
      id: h.id,
      title: h.title,
      category: h.category || "HEALTH",
      icon: h.icon || "flame",
      targetPerDay: h.targetPerDay,
      daysOfWeek: Array.isArray(h.daysOfWeek) ? h.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: h.reminderMinutes ?? null,
      isActive: h.isActive,
      sortOrder: h.sortOrder
    }));
    const mappedHabitLogs = habitLogRows.map((l) => ({
      id: l.id,
      habitId: l.habitId ?? null,
      routineId: l.routineId ?? null,
      localDate: l.localDate,
      completedCount: l.completedCount,
      completedAt: l.completedAt.toISOString()
    }));
    const mappedFocusSessions = sessionRows.map((s) => ({
      id: s.id,
      taskId: s.taskId ?? null,
      routineId: s.routineId ?? null,
      title: s.title,
      projectName: s.projectName,
      localDate: s.localDate,
      plannedMinutes: s.plannedMinutes,
      actualMinutes: s.actualMinutes,
      addedExtraMinutes: s.addedExtraMinutes,
      outcome: s.outcome || "COMPLETED",
      energyAfter: s.energyAfter || "STEADY",
      reflectionNote: s.reflectionNote,
      completedAt: s.completedAt.toISOString()
    }));
    const mappedMemoryFacts = factRows.map((f) => ({
      id: f.id,
      category: f.category || "FOCUS",
      text: f.text,
      createdAt: f.createdAt.toISOString()
    }));
    const mappedExecutionFeedback = execFeedbackRows.map((ef) => ({
      id: ef.id,
      taskTitle: ef.taskTitle,
      plannedMinutes: ef.plannedMinutes,
      actualMinutes: ef.actualMinutes,
      completedFully: ef.completedFully,
      startedOnTime: ef.startedOnTime || "ON_TIME",
      difficulty: ef.difficulty,
      note: ef.note,
      createdAt: ef.createdAt.toISOString()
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
      decisionRecords: mappedDecisions
    };
  } catch (error) {
    wrapDbError("getWorkspaceState", error);
  }
}
async function lookupIdempotency(uid, key) {
  try {
    const [row] = await db.select().from(idempotencyKeys).where(and(eq(idempotencyKeys.ownerUid, uid), eq(idempotencyKeys.idempotencyKey, key)));
    return row ?? null;
  } catch (error) {
    wrapDbError("lookupIdempotency", error);
  }
}
async function saveIdempotency(uid, key, status, body) {
  try {
    await db.insert(idempotencyKeys).values({
      ownerUid: uid,
      idempotencyKey: key,
      responseStatus: status,
      responseBody: body
    }).onConflictDoNothing();
    const cutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1e3);
    await db.delete(idempotencyKeys).where(and(eq(idempotencyKeys.ownerUid, uid), lt(idempotencyKeys.createdAt, cutoff))).catch(() => {
    });
  } catch (error) {
    wrapDbError("saveIdempotency", error);
  }
}
async function getInboxProjectId(uid) {
  const [inbox] = await db.select().from(projects).where(and(eq(projects.ownerUid, uid), eq(projects.isInbox, true)));
  if (inbox) return inbox.id;
  const [created] = await db.insert(projects).values({
    ownerUid: uid,
    name: "Inbox",
    colorToken: "periwinkle",
    isInbox: true,
    sortOrder: 0
  }).returning();
  return created.id;
}
async function saveOnboardingBlueprintInDb(uid, email, payload) {
  try {
    await getOrBootstrapUser(uid, email, payload.displayName, payload.ianaTimezone);
    const dayStartMs = dateKeyToDayStartMs(payload.dateKey);
    const { workspace } = buildDayBlueprintFromOnboarding(
      {
        displayName: payload.displayName,
        careerTitle: payload.careerTitle,
        usageStyle: payload.usageStyle,
        ianaTimezone: payload.ianaTimezone,
        locationLabel: payload.ianaTimezone,
        persona: payload.persona,
        primaryGoal: payload.primaryGoal ?? "CALM_CONTROL",
        stressLevel: payload.stressLevel ?? "BUSY",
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
          enabled: true
        })),
        tasks: payload.tasks.map((t, idx) => ({
          id: `t-${idx + 1}`,
          ...t
        }))
      },
      dayStartMs + payload.workStartMinutes * 6e4,
      { uid, email }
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
      await tx.update(users).set({
        displayName: workspace.user.displayName,
        careerTitle: payload.careerTitle?.trim() || "",
        ...payload.hobbies ? { hobbies: payload.hobbies } : {},
        ...payload.likes ? { likes: payload.likes } : {},
        ...payload.motto !== void 0 ? { motto: payload.motto.trim() } : {},
        usageStyle: payload.usageStyle ?? "TIMELINE",
        ianaTimezone: workspace.user.ianaTimezone,
        bufferMinutes: workspace.user.bufferMinutes,
        workStartMinutes: workspace.user.workStartMinutes,
        workEndMinutes: workspace.user.workEndMinutes,
        persona: payload.persona,
        primaryGoal: payload.primaryGoal ?? "CALM_CONTROL",
        stressLevel: payload.stressLevel ?? "BUSY",
        wakeMinutes: payload.wakeMinutes,
        sleepMinutes: payload.sleepMinutes,
        peakFocus: payload.peakFocus,
        morningRituals: payload.morningRituals,
        autopilotEnabled: true,
        alarmSound: "BELL",
        alarmVibrate: true,
        warnBeforeMinutes: 5,
        hasCompletedOnboarding: true,
        scheduleVersion: 1,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(users.uid, uid));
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
          sortOrder: r.sortOrder
        });
      }
      const projectIdMap = /* @__PURE__ */ new Map();
      for (const p of workspace.projects) {
        const [inserted] = await tx.insert(projects).values({
          ownerUid: uid,
          name: p.name,
          colorToken: p.colorToken,
          isInbox: p.isInbox,
          sortOrder: p.sortOrder
        }).returning();
        projectIdMap.set(p.id, inserted.id);
      }
      const taskIdMap = /* @__PURE__ */ new Map();
      for (const t of workspace.tasks) {
        const [inserted] = await tx.insert(tasks).values({
          ownerUid: uid,
          projectId: projectIdMap.get(t.projectId),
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
          version: 1
        }).returning();
        taskIdMap.set(t.id, inserted.id);
      }
      const eventIdMap = /* @__PURE__ */ new Map();
      for (const e of workspace.events) {
        const [inserted] = await tx.insert(events).values({
          ownerUid: uid,
          title: e.title,
          category: e.category,
          startAt: new Date(e.startAt),
          endAt: new Date(e.endAt),
          originIanaTz: e.originIanaTz,
          localWallStart: e.localWallStart,
          isLocked: true
        }).returning();
        eventIdMap.set(e.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(e.startAt),
          endAt: new Date(e.endAt),
          kind: "FIXED_EVENT",
          eventId: inserted.id,
          isActive: true
        });
      }
      const blockIdMap = /* @__PURE__ */ new Map();
      for (const b of workspace.blocks) {
        const [inserted] = await tx.insert(scheduleBlocks).values({
          ownerUid: uid,
          taskId: taskIdMap.get(b.taskId),
          startAt: new Date(b.startAt),
          endAt: new Date(b.endAt),
          originIanaTz: b.originIanaTz,
          localWallStart: b.localWallStart,
          status: b.status,
          isLocked: b.isLocked,
          scheduleVersion: 1
        }).returning();
        blockIdMap.set(b.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(b.startAt),
          endAt: new Date(b.endAt),
          kind: "TASK_BLOCK",
          scheduleBlockId: inserted.id,
          isActive: true
        });
      }
      for (const dec of workspace.decisionRecords) {
        await tx.insert(decisionRecords).values({
          ownerUid: uid,
          triggerType: dec.triggerType,
          affectedBlockIds: dec.affectedBlockIds.map((oldId) => blockIdMap.get(oldId)).filter((x) => Boolean(x)),
          protectedEventIds: dec.protectedEventIds.map((oldId) => eventIdMap.get(oldId)).filter((x) => Boolean(x)),
          chosenStrategy: dec.chosenStrategy,
          disruptionVector: dec.disruptionVector,
          reasonCodes: dec.reasonCodes,
          explanationSnapshot: dec.explanationSnapshot,
          previousSnapshot: null
        });
      }
    });
  } catch (error) {
    wrapDbError("saveOnboardingBlueprintInDb", error);
  }
}
async function seedSampleWorkdayInDb(uid, email, displayName, ianaTimezone) {
  try {
    const sample = createSampleWorkspaceState(Date.now(), ianaTimezone, {
      uid,
      email,
      displayName
    });
    await db.transaction(async (tx) => {
      await tx.delete(timeAllocations).where(eq(timeAllocations.ownerUid, uid));
      await tx.delete(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));
      await tx.delete(events).where(eq(events.ownerUid, uid));
      await tx.delete(subtasks).where(eq(subtasks.ownerUid, uid));
      await tx.delete(tasks).where(eq(tasks.ownerUid, uid));
      await tx.delete(projects).where(eq(projects.ownerUid, uid));
      await tx.delete(decisionRecords).where(eq(decisionRecords.ownerUid, uid));
      await tx.update(users).set({
        ianaTimezone,
        hasCompletedOnboarding: true,
        bufferMinutes: 10,
        workStartMinutes: 540,
        workEndMinutes: 1020,
        scheduleVersion: 1,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(users.uid, uid));
      const projectIdMap = /* @__PURE__ */ new Map();
      for (const p of sample.projects) {
        const [inserted] = await tx.insert(projects).values({
          ownerUid: uid,
          name: p.name,
          colorToken: p.colorToken,
          isInbox: p.isInbox,
          sortOrder: p.sortOrder
        }).returning();
        projectIdMap.set(p.id, inserted.id);
      }
      const taskIdMap = /* @__PURE__ */ new Map();
      for (const t of sample.tasks) {
        const [inserted] = await tx.insert(tasks).values({
          ownerUid: uid,
          projectId: projectIdMap.get(t.projectId),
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
          version: 1
        }).returning();
        taskIdMap.set(t.id, inserted.id);
        for (const sub of t.subtasks) {
          await tx.insert(subtasks).values({
            ownerUid: uid,
            taskId: inserted.id,
            title: sub.title,
            isCompleted: sub.isCompleted,
            sortOrder: sub.sortOrder
          });
        }
      }
      const eventIdMap = /* @__PURE__ */ new Map();
      for (const e of sample.events) {
        const [inserted] = await tx.insert(events).values({
          ownerUid: uid,
          title: e.title,
          category: e.category,
          startAt: new Date(e.startAt),
          endAt: new Date(e.endAt),
          originIanaTz: e.originIanaTz,
          localWallStart: e.localWallStart,
          isLocked: true
        }).returning();
        eventIdMap.set(e.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(e.startAt),
          endAt: new Date(e.endAt),
          kind: "FIXED_EVENT",
          eventId: inserted.id,
          isActive: true
        });
      }
      const blockIdMap = /* @__PURE__ */ new Map();
      for (const b of sample.blocks) {
        const [inserted] = await tx.insert(scheduleBlocks).values({
          ownerUid: uid,
          taskId: taskIdMap.get(b.taskId),
          startAt: new Date(b.startAt),
          endAt: new Date(b.endAt),
          originIanaTz: b.originIanaTz,
          localWallStart: b.localWallStart,
          status: b.status,
          isLocked: b.isLocked,
          scheduleVersion: 1
        }).returning();
        blockIdMap.set(b.id, inserted.id);
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(b.startAt),
          endAt: new Date(b.endAt),
          kind: "TASK_BLOCK",
          scheduleBlockId: inserted.id,
          isActive: true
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
          explanationSnapshot: d.explanationSnapshot
        });
      }
    });
  } catch (error) {
    wrapDbError("seedSampleWorkdayInDb", error);
  }
}
async function completeOnboardingInDb(uid, payload) {
  try {
    const inboxId = await getInboxProjectId(uid);
    const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
    const user = mapUserRow(userRow);
    const tz = payload.ianaTimezone || user.ianaTimezone || "UTC";
    const nowMs = Date.now();
    const todayKey = formatLocalDateKey(nowMs);
    await db.transaction(async (tx) => {
      await tx.update(users).set({
        hasCompletedOnboarding: true,
        ianaTimezone: tz,
        updatedAt: /* @__PURE__ */ new Date()
      }).where(eq(users.uid, uid));
      const [newTask] = await tx.insert(tasks).values({
        ownerUid: uid,
        projectId: inboxId,
        title: payload.title,
        notes: "",
        status: "SCHEDULED",
        priority: "HIGH",
        estimateMinutes: payload.estimateMinutes,
        remainingMinutes: payload.estimateMinutes,
        splittable: false,
        minChunkMinutes: 30,
        deadlineKind: "NONE"
      }).returning();
      let startAt;
      let endAt;
      if (payload.isFixedTime && payload.fixedStartAt && payload.fixedEndAt) {
        startAt = new Date(payload.fixedStartAt);
        endAt = new Date(payload.fixedEndAt);
      } else {
        const existingEvents = await tx.select().from(events).where(eq(events.ownerUid, uid));
        const edf = scheduleTasksEDF({
          dateKey: todayKey,
          nowMs,
          settings: { ...user, ianaTimezone: tz },
          events: existingEvents.map((e) => ({
            id: e.id,
            title: e.title,
            category: e.category,
            startAt: e.startAt.toISOString(),
            endAt: e.endAt.toISOString(),
            originIanaTz: e.originIanaTz,
            localWallStart: e.localWallStart,
            isLocked: e.isLocked
          })),
          lockedBlocks: [],
          tasksToSchedule: [
            {
              id: newTask.id,
              projectId: inboxId,
              title: newTask.title,
              notes: "",
              status: "READY",
              priority: "HIGH",
              estimateMinutes: payload.estimateMinutes,
              remainingMinutes: payload.estimateMinutes,
              splittable: false,
              minChunkMinutes: 30,
              deadlineKind: "NONE",
              dueAt: null,
              dueLocalDate: null,
              version: 1,
              subtasks: []
            }
          ]
        });
        if (edf.placedBlocks[0]) {
          startAt = new Date(edf.placedBlocks[0].startAt);
          endAt = new Date(edf.placedBlocks[0].endAt);
        } else {
          const rounded = Math.ceil(nowMs / (5 * 6e4)) * 5 * 6e4;
          startAt = new Date(rounded);
          endAt = new Date(rounded + payload.estimateMinutes * 6e4);
        }
      }
      const [block] = await tx.insert(scheduleBlocks).values({
        ownerUid: uid,
        taskId: newTask.id,
        startAt,
        endAt,
        originIanaTz: tz,
        localWallStart: formatTimeShort(startAt.getTime()),
        status: "SCHEDULED",
        isLocked: payload.isFixedTime,
        scheduleVersion: user.scheduleVersion
      }).returning();
      await tx.insert(timeAllocations).values({
        ownerUid: uid,
        startAt,
        endAt,
        kind: "TASK_BLOCK",
        scheduleBlockId: block.id,
        isActive: true
      });
    });
  } catch (error) {
    wrapDbError("completeOnboardingInDb", error);
  }
}
async function createProjectInDb(uid, name, colorToken) {
  try {
    const existing = await db.select().from(projects).where(eq(projects.ownerUid, uid));
    const [created] = await db.insert(projects).values({
      ownerUid: uid,
      name,
      colorToken,
      isInbox: false,
      sortOrder: existing.length
    }).returning();
    return created;
  } catch (error) {
    wrapDbError("createProjectInDb", error);
  }
}
async function createTaskInDb(uid, input) {
  try {
    const projectId = input.projectId || await getInboxProjectId(uid);
    const [projCheck] = await db.select().from(projects).where(and(eq(projects.id, projectId), eq(projects.ownerUid, uid)));
    if (!projCheck) {
      return { error: "Project not found", status: 404 };
    }
    const [userRow] = await db.select().from(users).where(eq(users.uid, uid));
    const user = mapUserRow(userRow);
    const created = await db.transaction(async (tx) => {
      const [task] = await tx.insert(tasks).values({
        ownerUid: uid,
        projectId,
        title: input.title,
        notes: input.notes,
        status: input.scheduleNow ? "SCHEDULED" : projCheck.isInbox ? "INBOX" : "READY",
        priority: input.priority,
        estimateMinutes: input.estimateMinutes,
        remainingMinutes: input.estimateMinutes,
        splittable: input.splittable,
        minChunkMinutes: input.minChunkMinutes,
        deadlineKind: input.deadlineKind,
        dueAt: input.dueAt ? new Date(input.dueAt) : null,
        dueLocalDate: input.dueLocalDate ?? null
      }).returning();
      if (input.subtasks && input.subtasks.length > 0) {
        for (let i = 0; i < input.subtasks.length; i++) {
          await tx.insert(subtasks).values({
            ownerUid: uid,
            taskId: task.id,
            title: input.subtasks[i],
            isCompleted: false,
            sortOrder: i
          });
        }
      }
      let placed = false;
      let scheduledStartLabel = null;
      let conflictNote = null;
      if (input.scheduleNow) {
        const nowMs = Date.now();
        const dateKey = input.scheduledDateKey || input.dateKey || formatLocalDateKey(nowMs);
        const [evRows, blkRows, routineRows] = await Promise.all([
          tx.select().from(events).where(eq(events.ownerUid, uid)),
          tx.select().from(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid)),
          tx.select().from(routineTemplates).where(eq(routineTemplates.ownerUid, uid))
        ]);
        const mappedEvents = evRows.map((e) => ({
          id: e.id,
          title: e.title,
          category: e.category,
          startAt: e.startAt.toISOString(),
          endAt: e.endAt.toISOString(),
          originIanaTz: e.originIanaTz,
          localWallStart: e.localWallStart,
          isLocked: e.isLocked
        }));
        const mappedRoutines = routineRows.map(mapRoutineRow);
        const protectedEvents = buildProtectedBusyEventsForDate(
          mappedEvents,
          mappedRoutines,
          dateKey,
          user.ianaTimezone
        );
        const activeBlocks = blkRows.filter(
          (b) => b.status === "SCHEDULED" || b.status === "IN_PROGRESS"
        );
        if (input.preferredStartTime && /^\d{2}:\d{2}$/.test(input.preferredStartTime)) {
          const dayStartMs = dateKeyToDayStartMs(dateKey);
          const startMins = parseHHMMToMinutes(input.preferredStartTime);
          const startMs = dayStartMs + startMins * 6e4;
          const endMs = startMs + input.estimateMinutes * 6e4;
          const routineConflict = findConflictingRoutineOrEvent(
            startMs,
            endMs,
            mappedEvents,
            mappedRoutines,
            dateKey
          );
          const blockConflict = activeBlocks.find(
            (b) => hasTimeOverlap(startMs, endMs, b.startAt.getTime(), b.endAt.getTime())
          );
          if (!routineConflict && !blockConflict) {
            const [blk] = await tx.insert(scheduleBlocks).values({
              ownerUid: uid,
              taskId: task.id,
              startAt: new Date(startMs),
              endAt: new Date(endMs),
              originIanaTz: user.ianaTimezone,
              localWallStart: formatTimeShort(startMs),
              status: "SCHEDULED",
              isLocked: false,
              scheduleVersion: user.scheduleVersion
            }).returning();
            await tx.insert(timeAllocations).values({
              ownerUid: uid,
              startAt: new Date(startMs),
              endAt: new Date(endMs),
              kind: "TASK_BLOCK",
              scheduleBlockId: blk.id,
              isActive: true
            });
            placed = true;
            scheduledStartLabel = formatTimeShort(startMs);
          } else if (routineConflict) {
            conflictNote = `Avoided conflict with "${routineConflict.title}"`;
          }
        }
        if (!placed) {
          const dayStartMs = dateKeyToDayStartMs(dateKey);
          const todayDateKey = formatLocalDateKey(nowMs);
          const anchorNowMs = dateKey === todayDateKey ? nowMs : dayStartMs + user.workStartMinutes * 6e4;
          const effectiveEndMinutes = Math.max(
            user.workEndMinutes,
            user.sleepMinutes && user.sleepMinutes > user.workStartMinutes ? user.sleepMinutes : 1380
          );
          const edf = scheduleTasksEDF({
            dateKey,
            nowMs: anchorNowMs,
            settings: {
              ...user,
              workEndMinutes: effectiveEndMinutes
            },
            events: protectedEvents,
            lockedBlocks: activeBlocks.map((b) => ({
              id: b.id,
              taskId: b.taskId,
              startAt: b.startAt.toISOString(),
              endAt: b.endAt.toISOString(),
              originIanaTz: b.originIanaTz,
              localWallStart: b.localWallStart,
              status: b.status,
              isLocked: true,
              scheduleVersion: b.scheduleVersion
            })),
            tasksToSchedule: [
              {
                id: task.id,
                projectId: task.projectId,
                title: task.title,
                notes: task.notes,
                status: "READY",
                priority: task.priority,
                estimateMinutes: task.estimateMinutes,
                remainingMinutes: task.remainingMinutes,
                splittable: task.splittable,
                minChunkMinutes: task.minChunkMinutes,
                deadlineKind: task.deadlineKind,
                dueAt: task.dueAt ? task.dueAt.toISOString() : null,
                dueLocalDate: task.dueLocalDate ?? null,
                version: task.version,
                subtasks: []
              }
            ]
          });
          for (const b of edf.placedBlocks) {
            const [blk] = await tx.insert(scheduleBlocks).values({
              ownerUid: uid,
              taskId: task.id,
              startAt: new Date(b.startAt),
              endAt: new Date(b.endAt),
              originIanaTz: user.ianaTimezone,
              localWallStart: formatTimeShort(b.startAt),
              status: "SCHEDULED",
              isLocked: false,
              scheduleVersion: user.scheduleVersion
            }).returning();
            await tx.insert(timeAllocations).values({
              ownerUid: uid,
              startAt: new Date(b.startAt),
              endAt: new Date(b.endAt),
              kind: "TASK_BLOCK",
              scheduleBlockId: blk.id,
              isActive: true
            });
            placed = true;
            if (!scheduledStartLabel) {
              scheduledStartLabel = formatTimeShort(b.startAt);
            }
          }
        }
        if (!placed) {
          await tx.update(tasks).set({ status: "READY" }).where(and(eq(tasks.id, task.id), eq(tasks.ownerUid, uid)));
        }
      }
      return { task, placed, scheduledStartLabel, conflictNote };
    });
    return { data: created, status: 201 };
  } catch (error) {
    wrapDbError("createTaskInDb", error);
  }
}
async function createEventInDb(uid, input) {
  try {
    const startMs = new Date(input.startAt).getTime();
    const endMs = new Date(input.endAt).getTime();
    if (endMs <= startMs) {
      return { error: "End time must be after start time", status: 400 };
    }
    const result = await db.transaction(async (tx) => {
      const existingEvents = await tx.select().from(events).where(eq(events.ownerUid, uid));
      const fixedConflict = existingEvents.find(
        (e) => hasTimeOverlap(startMs, endMs, e.startAt.getTime(), e.endAt.getTime())
      );
      if (fixedConflict) {
        return {
          error: `Conflicts with locked fixed event "${fixedConflict.title}"`,
          conflictingEventId: fixedConflict.id,
          status: 409
        };
      }
      const [newEvent] = await tx.insert(events).values({
        ownerUid: uid,
        title: input.title,
        category: input.category,
        startAt: new Date(startMs),
        endAt: new Date(endMs),
        originIanaTz: input.originIanaTz,
        localWallStart: input.localWallStart || formatTimeShort(startMs),
        isLocked: true
      }).returning();
      await tx.insert(timeAllocations).values({
        ownerUid: uid,
        startAt: new Date(startMs),
        endAt: new Date(endMs),
        kind: "FIXED_EVENT",
        eventId: newEvent.id,
        isActive: true
      });
      const existingBlocks = await tx.select().from(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));
      const conflictingBlockIds = existingBlocks.filter(
        (b) => (b.status === "SCHEDULED" || b.status === "IN_PROGRESS") && hasTimeOverlap(startMs, endMs, b.startAt.getTime(), b.endAt.getTime())
      ).map((b) => b.id);
      return {
        data: { event: newEvent, conflictingBlockIds },
        status: 201
      };
    });
    return result;
  } catch (error) {
    wrapDbError("createEventInDb", error);
  }
}
async function applyRecoveryPlanInDb(uid, payload) {
  try {
    return await db.transaction(async (tx) => {
      const [userRow] = await tx.select().from(users).where(eq(users.uid, uid));
      if (!userRow) return { error: "User not found", status: 404 };
      if (userRow.scheduleVersion !== payload.scheduleVersion) {
        return {
          error: "Schedule was updated elsewhere. Refreshing latest plan.",
          code: "STALE_SCHEDULE_VERSION",
          status: 409
        };
      }
      const userTasks = await tx.select().from(tasks).where(eq(tasks.ownerUid, uid));
      const validTaskIds = new Set(userTasks.map((t) => t.id));
      for (const pb of payload.proposedBlocks) {
        if (!validTaskIds.has(pb.taskId)) {
          return { error: "Referenced task not found", status: 404 };
        }
      }
      const userEvents = await tx.select().from(events).where(eq(events.ownerUid, uid));
      for (const pb of payload.proposedBlocks) {
        if (pb.status === "CANCELLED" || pb.status === "MISSED") continue;
        const pStart = new Date(pb.startAt).getTime();
        const pEnd = new Date(pb.endAt).getTime();
        for (const ev of userEvents) {
          if (hasTimeOverlap(pStart, pEnd, ev.startAt.getTime(), ev.endAt.getTime())) {
            return {
              error: `Proposed block overlaps locked event "${ev.title}"`,
              code: "OVERLAP_23P01",
              status: 409
            };
          }
        }
      }
      const prevBlocks = await tx.select().from(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));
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
          scheduleVersion: b.scheduleVersion
        }))
      };
      const nextVersion = userRow.scheduleVersion + 1;
      if (payload.updatedTaskRemaining && validTaskIds.has(payload.updatedTaskRemaining.taskId)) {
        await tx.update(tasks).set({
          remainingMinutes: payload.updatedTaskRemaining.remainingMinutes,
          updatedAt: /* @__PURE__ */ new Date()
        }).where(
          and(eq(tasks.id, payload.updatedTaskRemaining.taskId), eq(tasks.ownerUid, uid))
        );
      }
      await tx.delete(timeAllocations).where(and(eq(timeAllocations.ownerUid, uid), eq(timeAllocations.kind, "TASK_BLOCK")));
      await tx.delete(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));
      const insertedIds = [];
      for (const pb of payload.proposedBlocks) {
        const [blk] = await tx.insert(scheduleBlocks).values({
          ownerUid: uid,
          taskId: pb.taskId,
          startAt: new Date(pb.startAt),
          endAt: new Date(pb.endAt),
          originIanaTz: pb.originIanaTz || userRow.ianaTimezone,
          localWallStart: pb.localWallStart || formatTimeShort(pb.startAt),
          status: pb.status,
          isLocked: pb.isLocked,
          scheduleVersion: nextVersion
        }).returning();
        insertedIds.push(blk.id);
        if (pb.status === "SCHEDULED" || pb.status === "IN_PROGRESS") {
          await tx.insert(timeAllocations).values({
            ownerUid: uid,
            startAt: new Date(pb.startAt),
            endAt: new Date(pb.endAt),
            kind: "TASK_BLOCK",
            scheduleBlockId: blk.id,
            isActive: true
          });
          await tx.update(tasks).set({ status: "SCHEDULED", updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(tasks.id, pb.taskId), eq(tasks.ownerUid, uid)));
        }
      }
      await tx.update(users).set({ scheduleVersion: nextVersion, updatedAt: /* @__PURE__ */ new Date() }).where(eq(users.uid, uid));
      const [dec] = await tx.insert(decisionRecords).values({
        ownerUid: uid,
        triggerType: payload.triggerType,
        affectedBlockIds: insertedIds,
        protectedEventIds: payload.protectedEventIds,
        chosenStrategy: payload.chosenStrategy,
        disruptionVector: payload.disruptionVector,
        reasonCodes: payload.reasonCodes,
        explanationSnapshot: payload.explanationSnapshot,
        previousSnapshot
      }).returning();
      return { data: { decisionId: dec.id, scheduleVersion: nextVersion }, status: 200 };
    });
  } catch (error) {
    wrapDbError("applyRecoveryPlanInDb", error);
  }
}
async function undoDecisionInDb(uid, decisionId) {
  try {
    return await db.transaction(async (tx) => {
      const [dec] = await tx.select().from(decisionRecords).where(and(eq(decisionRecords.id, decisionId), eq(decisionRecords.ownerUid, uid)));
      if (!dec) return { error: "Decision record not found", status: 404 };
      if (dec.undoneAt) return { error: "Decision already undone", status: 409 };
      const prev = dec.previousSnapshot;
      if (!prev || !Array.isArray(prev.blocks)) {
        return { error: "No rollback snapshot available for this entry", status: 400 };
      }
      const [userRow] = await tx.select().from(users).where(eq(users.uid, uid));
      const nextVersion = (userRow?.scheduleVersion ?? 1) + 1;
      await tx.delete(timeAllocations).where(and(eq(timeAllocations.ownerUid, uid), eq(timeAllocations.kind, "TASK_BLOCK")));
      await tx.delete(scheduleBlocks).where(eq(scheduleBlocks.ownerUid, uid));
      for (const b of prev.blocks) {
        const [restored] = await tx.insert(scheduleBlocks).values({
          ownerUid: uid,
          taskId: b.taskId,
          startAt: new Date(b.startAt),
          endAt: new Date(b.endAt),
          originIanaTz: b.originIanaTz,
          localWallStart: b.localWallStart,
          status: b.status,
          isLocked: b.isLocked,
          scheduleVersion: nextVersion
        }).returning();
        if (b.status === "SCHEDULED" || b.status === "IN_PROGRESS") {
          await tx.insert(timeAllocations).values({
            ownerUid: uid,
            startAt: new Date(b.startAt),
            endAt: new Date(b.endAt),
            kind: "TASK_BLOCK",
            scheduleBlockId: restored.id,
            isActive: true
          });
        }
      }
      await tx.update(decisionRecords).set({ undoneAt: /* @__PURE__ */ new Date() }).where(and(eq(decisionRecords.id, decisionId), eq(decisionRecords.ownerUid, uid)));
      await tx.update(users).set({ scheduleVersion: nextVersion, updatedAt: /* @__PURE__ */ new Date() }).where(eq(users.uid, uid));
      return { data: { undone: true, scheduleVersion: nextVersion }, status: 200 };
    });
  } catch (error) {
    wrapDbError("undoDecisionInDb", error);
  }
}
async function exportUserAccountData(uid, email) {
  try {
    const state = await getWorkspaceState(uid, email);
    return {
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      schemaVersion: "prioritize-2.0-v1.0",
      ...state
    };
  } catch (error) {
    wrapDbError("exportUserAccountData", error);
  }
}
async function deleteUserAccountData(uid) {
  try {
    await db.delete(users).where(eq(users.uid, uid));
  } catch (error) {
    wrapDbError("deleteUserAccountData", error);
  }
}
async function savePushSubscription(uid, endpoint, p256dh, auth, userAgent) {
  try {
    const existing = await db.select().from(pushSubscriptions).where(and(eq(pushSubscriptions.ownerUid, uid), eq(pushSubscriptions.endpoint, endpoint)));
    if (existing.length > 0) {
      return existing[0];
    }
    const [created] = await db.insert(pushSubscriptions).values({
      ownerUid: uid,
      endpoint,
      p256dh,
      auth,
      userAgent
    }).returning();
    return created;
  } catch (error) {
    wrapDbError("savePushSubscription", error);
  }
}
async function getUserPushSubscriptions(uid) {
  try {
    return await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.ownerUid, uid));
  } catch (error) {
    wrapDbError("getUserPushSubscriptions", error);
  }
}
async function deletePushSubscriptionById(subscriptionId) {
  try {
    await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, subscriptionId));
  } catch (error) {
    wrapDbError("deletePushSubscriptionById", error);
  }
}
async function listRoutinesInDb(uid) {
  try {
    const rows = await db.select().from(routineTemplates).where(eq(routineTemplates.ownerUid, uid)).orderBy(asc(routineTemplates.startMinutes), asc(routineTemplates.sortOrder));
    return rows.map(mapRoutineRow);
  } catch (error) {
    wrapDbError("listRoutinesInDb", error);
  }
}
async function createRoutineInDb(uid, payload) {
  try {
    const [created] = await db.insert(routineTemplates).values({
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
      sortOrder: payload.sortOrder
    }).returning();
    return mapRoutineRow(created);
  } catch (error) {
    wrapDbError("createRoutineInDb", error);
  }
}
async function updateRoutineInDb(uid, routineId, updates) {
  try {
    const [updated] = await db.update(routineTemplates).set({
      ...updates,
      updatedAt: /* @__PURE__ */ new Date()
    }).where(and(eq(routineTemplates.id, routineId), eq(routineTemplates.ownerUid, uid))).returning();
    return updated ? mapRoutineRow(updated) : null;
  } catch (error) {
    wrapDbError("updateRoutineInDb", error);
  }
}
async function deleteRoutineInDb(uid, routineId) {
  try {
    const deleted = await db.delete(routineTemplates).where(and(eq(routineTemplates.id, routineId), eq(routineTemplates.ownerUid, uid))).returning({ id: routineTemplates.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError("deleteRoutineInDb", error);
  }
}
async function replaceRoutinesInDb(uid, items) {
  try {
    return await db.transaction(async (tx) => {
      await tx.delete(routineTemplates).where(eq(routineTemplates.ownerUid, uid));
      const inserted = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        const [row] = await tx.insert(routineTemplates).values({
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
          sortOrder: item.sortOrder ?? i
        }).returning();
        inserted.push(mapRoutineRow(row));
      }
      return inserted;
    });
  } catch (error) {
    wrapDbError("replaceRoutinesInDb", error);
  }
}
async function getAllAutopilotPushTargets() {
  try {
    const subs = await db.select().from(pushSubscriptions);
    if (subs.length === 0) return [];
    const uids = Array.from(new Set(subs.map((s) => s.ownerUid)));
    const activeUsers = await db.select().from(users).where(and(inArray(users.uid, uids), eq(users.autopilotEnabled, true)));
    if (activeUsers.length === 0) return [];
    const activeUids = activeUsers.map((u) => u.uid);
    const activeRoutines = await db.select().from(routineTemplates).where(
      and(
        inArray(routineTemplates.ownerUid, activeUids),
        eq(routineTemplates.isActive, true),
        eq(routineTemplates.alarmEnabled, true)
      )
    );
    const subsByUid = /* @__PURE__ */ new Map();
    for (const s of subs) {
      const list = subsByUid.get(s.ownerUid) ?? [];
      list.push(s);
      subsByUid.set(s.ownerUid, list);
    }
    const routinesByUid = /* @__PURE__ */ new Map();
    for (const r of activeRoutines) {
      const list = routinesByUid.get(r.ownerUid) ?? [];
      list.push(mapRoutineRow(r));
      routinesByUid.set(r.ownerUid, list);
    }
    return activeUsers.map((u) => ({
      user: mapUserRow(u),
      subscriptions: subsByUid.get(u.uid) ?? [],
      routines: routinesByUid.get(u.uid) ?? []
    }));
  } catch (error) {
    logStructured("ERROR", "autopilot_push_targets_query_failed", {
      code: error?.code ?? "unknown"
    });
    return [];
  }
}
async function claimPushDispatchSlot(ownerUid, slotKey, localDate) {
  try {
    const inserted = await db.insert(pushDispatchLogs).values({ ownerUid, slotKey, localDate }).onConflictDoNothing().returning({ slotKey: pushDispatchLogs.slotKey });
    return inserted.length > 0;
  } catch {
    return false;
  }
}
async function createHabitInDb(uid, payload) {
  try {
    const [row] = await db.insert(habits).values({
      ownerUid: uid,
      title: payload.title,
      category: payload.category,
      icon: payload.icon,
      targetPerDay: payload.targetPerDay,
      daysOfWeek: payload.daysOfWeek,
      reminderMinutes: payload.reminderMinutes ?? null,
      isActive: payload.isActive,
      sortOrder: payload.sortOrder
    }).returning();
    return {
      id: row.id,
      title: row.title,
      category: row.category || "HEALTH",
      icon: row.icon,
      targetPerDay: row.targetPerDay,
      daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: row.reminderMinutes ?? null,
      isActive: row.isActive,
      sortOrder: row.sortOrder
    };
  } catch (error) {
    wrapDbError("createHabitInDb", error);
  }
}
async function updateHabitInDb(uid, habitId, updates) {
  try {
    const [row] = await db.update(habits).set({ ...updates, updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(habits.id, habitId), eq(habits.ownerUid, uid))).returning();
    if (!row) return null;
    return {
      id: row.id,
      title: row.title,
      category: row.category || "HEALTH",
      icon: row.icon,
      targetPerDay: row.targetPerDay,
      daysOfWeek: Array.isArray(row.daysOfWeek) ? row.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
      reminderMinutes: row.reminderMinutes ?? null,
      isActive: row.isActive,
      sortOrder: row.sortOrder
    };
  } catch (error) {
    wrapDbError("updateHabitInDb", error);
  }
}
async function deleteHabitInDb(uid, habitId) {
  try {
    const deleted = await db.delete(habits).where(and(eq(habits.id, habitId), eq(habits.ownerUid, uid))).returning({ id: habits.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError("deleteHabitInDb", error);
  }
}
async function toggleHabitLogInDb(uid, payload) {
  try {
    const targetCondition = payload.habitId ? and(
      eq(habitLogs.ownerUid, uid),
      eq(habitLogs.habitId, payload.habitId),
      eq(habitLogs.localDate, payload.localDate)
    ) : and(
      eq(habitLogs.ownerUid, uid),
      eq(habitLogs.routineId, payload.routineId),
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
        completedAt: row.completedAt.toISOString()
      };
    }
    const [created] = await db.insert(habitLogs).values({
      ownerUid: uid,
      habitId: payload.habitId ?? null,
      routineId: payload.routineId ?? null,
      localDate: payload.localDate,
      completedCount: 1
    }).returning();
    return {
      id: created.id,
      habitId: created.habitId ?? null,
      routineId: created.routineId ?? null,
      localDate: created.localDate,
      completedCount: created.completedCount,
      completedAt: created.completedAt.toISOString()
    };
  } catch (error) {
    wrapDbError("toggleHabitLogInDb", error);
  }
}
async function recordFocusSessionInDb(uid, payload) {
  try {
    const [row] = await db.insert(focusSessions).values({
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
      reflectionNote: payload.reflectionNote
    }).returning();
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
      outcome: row.outcome || "COMPLETED",
      energyAfter: row.energyAfter || "STEADY",
      reflectionNote: row.reflectionNote,
      completedAt: row.completedAt.toISOString()
    };
  } catch (error) {
    wrapDbError("recordFocusSessionInDb", error);
  }
}
async function createMemoryFactInDb(uid, category, text2) {
  try {
    const [row] = await db.insert(memoryFacts).values({ ownerUid: uid, category, text: text2 }).returning();
    return {
      id: row.id,
      category: row.category || "FOCUS",
      text: row.text,
      createdAt: row.createdAt.toISOString()
    };
  } catch (error) {
    wrapDbError("createMemoryFactInDb", error);
  }
}
async function deleteMemoryFactInDb(uid, factId) {
  try {
    const deleted = await db.delete(memoryFacts).where(and(eq(memoryFacts.id, factId), eq(memoryFacts.ownerUid, uid))).returning({ id: memoryFacts.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError("deleteMemoryFactInDb", error);
  }
}
async function getUserBillingRecord(uid) {
  try {
    const [row] = await db.select({
      uid: users.uid,
      planTier: users.planTier,
      subscriptionStatus: users.subscriptionStatus,
      stripeCustomerId: users.stripeCustomerId,
      stripeSubscriptionId: users.stripeSubscriptionId,
      currentPeriodEnd: users.currentPeriodEnd
    }).from(users).where(eq(users.uid, uid)).limit(1);
    if (!row) return null;
    return {
      uid: row.uid,
      planTier: row.planTier || "FREE",
      subscriptionStatus: row.subscriptionStatus || "inactive",
      stripeCustomerId: row.stripeCustomerId ?? null,
      stripeSubscriptionId: row.stripeSubscriptionId ?? null,
      currentPeriodEnd: row.currentPeriodEnd ? row.currentPeriodEnd.toISOString() : null
    };
  } catch (error) {
    wrapDbError("getUserBillingRecord", error);
  }
}
async function updateUserBillingInDb(uid, updates) {
  try {
    const patch = { updatedAt: /* @__PURE__ */ new Date() };
    if (updates.planTier !== void 0) patch.planTier = updates.planTier;
    if (updates.subscriptionStatus !== void 0) patch.subscriptionStatus = updates.subscriptionStatus;
    if (updates.stripeCustomerId !== void 0) patch.stripeCustomerId = updates.stripeCustomerId;
    if (updates.stripeSubscriptionId !== void 0)
      patch.stripeSubscriptionId = updates.stripeSubscriptionId;
    if (updates.currentPeriodEnd !== void 0) patch.currentPeriodEnd = updates.currentPeriodEnd;
    await db.update(users).set(patch).where(eq(users.uid, uid));
  } catch (error) {
    wrapDbError("updateUserBillingInDb", error);
  }
}
async function updateUserBillingByStripeCustomerId(stripeCustomerId, updates) {
  try {
    const patch = {
      planTier: updates.planTier,
      subscriptionStatus: updates.subscriptionStatus,
      updatedAt: /* @__PURE__ */ new Date()
    };
    if (updates.stripeSubscriptionId !== void 0) {
      patch.stripeSubscriptionId = updates.stripeSubscriptionId;
    }
    if (updates.currentPeriodEnd !== void 0) {
      patch.currentPeriodEnd = updates.currentPeriodEnd;
    }
    await db.update(users).set(patch).where(eq(users.stripeCustomerId, stripeCustomerId));
  } catch (error) {
    wrapDbError("updateUserBillingByStripeCustomerId", error);
  }
}
async function createFeedbackReportInDb(uid, category, message, screen) {
  try {
    const [row] = await db.insert(feedbackReports).values({ ownerUid: uid, category, message, screen }).returning({ id: feedbackReports.id });
    return { id: row.id };
  } catch (error) {
    wrapDbError("createFeedbackReportInDb", error);
  }
}
async function deleteProjectInDb(uid, projectId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId)) {
    return false;
  }
  try {
    const [target] = await db.select().from(projects).where(and(eq(projects.id, projectId), eq(projects.ownerUid, uid))).limit(1);
    if (!target || target.isInbox) return false;
    const [inbox] = await db.select().from(projects).where(and(eq(projects.ownerUid, uid), eq(projects.isInbox, true))).limit(1);
    if (inbox) {
      await db.update(tasks).set({ projectId: inbox.id, updatedAt: /* @__PURE__ */ new Date() }).where(and(eq(tasks.ownerUid, uid), eq(tasks.projectId, projectId)));
    }
    const deleted = await db.delete(projects).where(and(eq(projects.id, projectId), eq(projects.ownerUid, uid))).returning({ id: projects.id });
    return deleted.length > 0;
  } catch (error) {
    wrapDbError("deleteProjectInDb", error);
  }
}
async function createExecutionFeedbackInDb(uid, input) {
  try {
    const [row] = await db.insert(executionFeedback).values({
      ownerUid: uid,
      taskTitle: input.taskTitle,
      plannedMinutes: input.plannedMinutes,
      actualMinutes: input.actualMinutes,
      completedFully: input.completedFully,
      startedOnTime: input.startedOnTime,
      difficulty: input.difficulty,
      note: input.note
    }).returning();
    return {
      id: row.id,
      taskTitle: row.taskTitle,
      plannedMinutes: row.plannedMinutes,
      actualMinutes: row.actualMinutes,
      completedFully: row.completedFully,
      startedOnTime: row.startedOnTime || "ON_TIME",
      difficulty: row.difficulty,
      note: row.note,
      createdAt: row.createdAt.toISOString()
    };
  } catch (error) {
    wrapDbError("createExecutionFeedbackInDb", error);
  }
}

// src/domain/subscription.ts
var FREE_LIMITS = {
  maxHabits: 3,
  maxRoutines: 5,
  maxMemoryRules: 3,
  dailyJarvisLimit: 5,
  analyticsDays: 7
};
function isSubscriptionActive(planTier, status) {
  if (planTier === "PRO") {
    if (!status) return true;
    return status === "active" || status === "trialing";
  }
  return status === "active" || status === "trialing";
}
function getPlanEntitlements(user) {
  const isPro = isSubscriptionActive(user?.planTier, user?.subscriptionStatus);
  if (isPro) {
    return {
      tier: "PRO",
      isPro: true,
      maxHabits: 50,
      maxRoutines: 30,
      maxMemoryRules: 50,
      dailyJarvisLimit: 500,
      analyticsDays: 30,
      cloudSync: true,
      customAlarmSounds: true
    };
  }
  return {
    tier: "FREE",
    isPro: false,
    maxHabits: FREE_LIMITS.maxHabits,
    maxRoutines: FREE_LIMITS.maxRoutines,
    maxMemoryRules: FREE_LIMITS.maxMemoryRules,
    dailyJarvisLimit: FREE_LIMITS.dailyJarvisLimit,
    analyticsDays: FREE_LIMITS.analyticsDays,
    cloudSync: true,
    customAlarmSounds: false
  };
}
function mapStripeStatusToPlan(stripeStatus) {
  const normalized = stripeStatus.toLowerCase();
  if (normalized === "active" || normalized === "trialing") {
    return {
      planTier: "PRO",
      subscriptionStatus: normalized
    };
  }
  if (normalized === "past_due") {
    return { planTier: "FREE", subscriptionStatus: "past_due" };
  }
  if (normalized === "canceled" || normalized === "unpaid" || normalized === "incomplete_expired") {
    return { planTier: "FREE", subscriptionStatus: "canceled" };
  }
  return { planTier: "FREE", subscriptionStatus: "inactive" };
}

// src/middleware/proAuth.ts
function evaluateProEntitlement(record, nowMs = Date.now()) {
  const planTier = record?.planTier === "PRO" ? "PRO" : "FREE";
  const subscriptionStatus = record?.subscriptionStatus ?? "inactive";
  const entitlements = getPlanEntitlements({ planTier, subscriptionStatus });
  if (!record || planTier !== "PRO" || !entitlements.isPro) {
    return {
      allowed: false,
      planTier: "FREE",
      subscriptionStatus,
      entitlements: getPlanEntitlements({ planTier: "FREE", subscriptionStatus: "inactive" }),
      reason: "PRO_SUBSCRIPTION_REQUIRED"
    };
  }
  if (subscriptionStatus !== "active" && subscriptionStatus !== "trialing") {
    return {
      allowed: false,
      planTier: "FREE",
      subscriptionStatus,
      entitlements: getPlanEntitlements({ planTier: "FREE", subscriptionStatus }),
      reason: "SUBSCRIPTION_NOT_ACTIVE"
    };
  }
  if (record.currentPeriodEnd) {
    const periodEndMs = Date.parse(record.currentPeriodEnd);
    const graceWindowMs = 24 * 60 * 60 * 1e3;
    if (Number.isFinite(periodEndMs) && periodEndMs + graceWindowMs < nowMs) {
      return {
        allowed: false,
        planTier: "FREE",
        subscriptionStatus: "canceled",
        entitlements: getPlanEntitlements({ planTier: "FREE", subscriptionStatus: "canceled" }),
        reason: "SUBSCRIPTION_PERIOD_EXPIRED"
      };
    }
  }
  return {
    allowed: true,
    planTier: "PRO",
    subscriptionStatus,
    entitlements
  };
}
async function verifyProEntitlementForUid(uid, lookupBillingRecord = getUserBillingRecord, nowMs = Date.now()) {
  if (!uid || !uid.trim()) {
    return evaluateProEntitlement(null, nowMs);
  }
  const record = await lookupBillingRecord(uid);
  return evaluateProEntitlement(record, nowMs);
}
function createRequireProMiddleware(lookupBillingRecord = getUserBillingRecord) {
  return async (req, res, next) => {
    const uid = req.user?.uid;
    if (!uid) {
      return res.status(401).json({ error: "Unauthorized: Sign in required." });
    }
    try {
      const result = await verifyProEntitlementForUid(uid, lookupBillingRecord);
      if (!result.allowed) {
        return res.status(403).json({
          error: "Prioritize Pro subscription is required to use this feature.",
          code: "PRO_REQUIRED",
          planTier: result.planTier,
          subscriptionStatus: result.subscriptionStatus
        });
      }
      req.entitlements = result.entitlements;
      return next();
    } catch (error) {
      console.error("Pro entitlement verification error:", {
        code: error?.code ?? "unknown"
      });
      return res.status(503).json({
        error: "Unable to verify subscription status right now. Please try again shortly."
      });
    }
  };
}
var requirePro = createRequireProMiddleware();

// firebase-applet-config.json with { type: 'json' }
var firebase_applet_config_default2 = {
  projectId: "lively-decker-3nj8s",
  appId: "1:743131495588:web:97891853ddf6ca89083a31",
  apiKey: "AIzaSyCVgzdSPsLldN3dDAYFgNZ7U3G1Ycnb0gA",
  authDomain: "lively-decker-3nj8s.firebaseapp.com",
  storageBucket: "lively-decker-3nj8s.firebasestorage.app",
  messagingSenderId: "743131495588",
  measurementId: "",
  oAuthClientId: "743131495588-plg1e4i35k51qsu2nkoc3qpjlbc2ki1o.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/shared/schemas.ts
import { z } from "zod";
var PrioritySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
var TaskStatusSchema = z.enum([
  "INBOX",
  "READY",
  "SCHEDULED",
  "IN_PROGRESS",
  "COMPLETED",
  "MISSED",
  "ARCHIVED"
]);
var DeadlineKindSchema = z.enum(["NONE", "HARD_INSTANT", "LOCAL_DATE_EOD"]);
var EventCategorySchema = z.enum(["MEETING", "CLASS_WORK", "LUNCH", "BREAK", "OTHER"]);
var ProjectColorSchema = z.enum(["white", "cream", "lavender", "periwinkle"]);
var UserPersonaSchema = z.enum([
  "WORKER",
  "FREELANCER",
  "ARTIST",
  "STUDENT",
  "FOUNDER",
  "CUSTOM"
]);
var PeakFocusSchema = z.enum(["MORNING", "MIDDAY", "EVENING"]);
var MorningRitualSchema = z.enum(["water", "stretch", "coffee", "walk", "review"]);
var PrimaryGoalSchema = z.enum(["CALM_CONTROL", "DEEP_FOCUS", "WORK_LIFE", "BUILD_ROUTINE"]);
var StressLevelSchema = z.enum(["CALM", "BUSY", "OVERWHELMED"]);
var OnboardingBlueprintSchema = z.object({
  displayName: z.string().trim().min(1).max(80),
  careerTitle: z.string().trim().max(80).optional(),
  hobbies: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  likes: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  motto: z.string().trim().max(180).optional(),
  usageStyle: z.enum(["TIMELINE", "TIMERS", "RECOVERY"]).optional(),
  ianaTimezone: z.string().trim().min(1).max(100),
  persona: UserPersonaSchema,
  primaryGoal: PrimaryGoalSchema.default("CALM_CONTROL"),
  stressLevel: StressLevelSchema.default("BUSY"),
  wakeMinutes: z.number().int().min(0).max(1435),
  sleepMinutes: z.number().int().min(0).max(1435),
  morningRituals: z.array(MorningRitualSchema).max(5).default(["water"]),
  peakFocus: PeakFocusSchema,
  bufferMinutes: z.number().int().min(0).max(45),
  workStartMinutes: z.number().int().min(0).max(1380),
  workEndMinutes: z.number().int().min(60).max(1440),
  anchors: z.array(
    z.object({
      title: z.string().trim().min(1).max(140),
      category: EventCategorySchema,
      startTime: z.string().regex(/^\d{2}:\d{2}$/),
      endTime: z.string().regex(/^\d{2}:\d{2}$/)
    })
  ).max(10).default([]),
  tasks: z.array(
    z.object({
      title: z.string().trim().min(1).max(180),
      estimateMinutes: z.number().int().min(10).max(480),
      priority: PrioritySchema.default("MEDIUM"),
      scheduledDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      preferredStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional()
    })
  ).max(8).default([]),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
}).strict();
var OnboardingCompleteSchema = z.object({
  title: z.string().trim().min(1, "Task title is required").max(180),
  estimateMinutes: z.number().int().min(10).max(480),
  isFixedTime: z.boolean().default(false),
  fixedStartAt: z.string().datetime().optional(),
  fixedEndAt: z.string().datetime().optional(),
  ianaTimezone: z.string().min(1).max(100).optional()
}).strict();
var CreateProjectSchema = z.object({
  name: z.string().trim().min(1, "Project name is required").max(80),
  colorToken: ProjectColorSchema.default("lavender")
}).strict();
var CreateTaskSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(180),
  notes: z.string().max(1e3).default(""),
  projectId: z.string().uuid().optional(),
  priority: PrioritySchema.default("MEDIUM"),
  estimateMinutes: z.number().int().min(10).max(480).default(30),
  splittable: z.boolean().default(false),
  minChunkMinutes: z.number().int().min(15).max(180).default(30),
  deadlineKind: DeadlineKindSchema.default("NONE"),
  dueAt: z.string().datetime().nullable().optional(),
  dueLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  scheduleNow: z.boolean().default(false),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  scheduledDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  preferredStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  alertEnabled: z.boolean().optional(),
  repeatDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  subtasks: z.array(z.string().trim().min(1).max(140)).max(20).optional()
}).strict();
var UpdateTaskSchema = z.object({
  title: z.string().trim().min(1).max(180).optional(),
  notes: z.string().max(1e3).optional(),
  projectId: z.string().uuid().optional(),
  status: TaskStatusSchema.optional(),
  priority: PrioritySchema.optional(),
  estimateMinutes: z.number().int().min(10).max(480).optional(),
  remainingMinutes: z.number().int().min(0).max(480).optional(),
  splittable: z.boolean().optional(),
  minChunkMinutes: z.number().int().min(15).max(180).optional(),
  deadlineKind: DeadlineKindSchema.optional(),
  dueAt: z.string().datetime().nullable().optional(),
  dueLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional()
}).strict();
var CreateSubtaskSchema = z.object({
  title: z.string().trim().min(1).max(140)
}).strict();
var ToggleSubtaskSchema = z.object({
  isCompleted: z.boolean()
}).strict();
var CreateEventSchema = z.object({
  title: z.string().trim().min(1, "Event title is required").max(140),
  category: EventCategorySchema.default("MEETING"),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  originIanaTz: z.string().min(1).max(100).default("UTC"),
  localWallStart: z.string().max(20).default("")
}).strict();
var ScheduleTaskNowSchema = z.object({
  taskId: z.string().uuid(),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  nowMs: z.number().int().optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  isLocked: z.boolean().default(false)
}).strict();
var CheckInActionSchema = z.object({
  blockId: z.string().uuid(),
  taskId: z.string().uuid().optional(),
  action: z.enum(["COMPLETED", "PARTWAY", "DIDNT_HAPPEN"]),
  remainingMinutes: z.number().int().min(5).max(480).optional()
}).strict();
var ApplyRecoverySchema = z.object({
  scheduleVersion: z.number().int().min(1),
  triggerType: z.enum([
    "OVERRUN",
    "MISSED_CHECKIN",
    "CONFLICT_WITH_NEW_EVENT",
    "OVERLOAD_REPAIR",
    "MANUAL_REPLAN"
  ]),
  chosenStrategy: z.enum([
    "LOCAL_RIGHT_SHIFT",
    "SPLIT_AND_PACK",
    "PROTECT_DEADLINES_DEFER",
    "BOUNDARY_TRADEOFF"
  ]),
  protectedEventIds: z.array(z.string()).default([]),
  reasonCodes: z.array(z.string()).default([]),
  disruptionVector: z.object({
    sameDayBlocksMoved: z.number().int().min(0),
    sameDayMinutesShifted: z.number().int().min(0),
    cascadeDepth: z.number().int().min(0),
    tasksDeferredToNextDay: z.number().int().min(0),
    deferredPriorityImpact: z.number().int().min(0)
  }),
  explanationSnapshot: z.object({
    whatChanged: z.string().min(1),
    why: z.string().min(1),
    whatWasProtected: z.string().min(1),
    whatCanIDo: z.string().min(1)
  }),
  proposedBlocks: z.array(
    z.object({
      taskId: z.string().uuid(),
      startAt: z.string().datetime(),
      endAt: z.string().datetime(),
      originIanaTz: z.string().default("UTC"),
      localWallStart: z.string().default(""),
      status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "MISSED", "CANCELLED"]),
      isLocked: z.boolean().default(false)
    })
  ),
  updatedTaskRemaining: z.object({
    taskId: z.string().uuid(),
    remainingMinutes: z.number().int().min(5).max(480)
  }).optional()
}).strict();
var AlarmSoundSchema = z.enum([
  "SIREN",
  "RADAR",
  "KLING",
  "BUZZER",
  "HORN",
  "BUGLE",
  "BELL",
  "CHIME",
  "PULSE"
]);
var RoutineCategorySchema = z.enum([
  "WORKOUT",
  "DEEP_WORK",
  "BUSINESS",
  "CREATIVE",
  "MEAL",
  "WIND_DOWN",
  "MEETING",
  "OTHER"
]);
var CreateRoutineSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(140),
  kind: z.enum(["TASK", "EVENT"]).default("TASK"),
  category: RoutineCategorySchema.default("DEEP_WORK"),
  startMinutes: z.number().int().min(0).max(1435),
  durationMinutes: z.number().int().min(10).max(480),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
  alarmEnabled: z.boolean().default(true),
  warnBeforeMinutes: z.number().int().min(0).max(30).default(5),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(200).optional()
}).strict();
var UpdateRoutineSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  kind: z.enum(["TASK", "EVENT"]).optional(),
  category: RoutineCategorySchema.optional(),
  startMinutes: z.number().int().min(0).max(1435).optional(),
  durationMinutes: z.number().int().min(10).max(480).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  alarmEnabled: z.boolean().optional(),
  warnBeforeMinutes: z.number().int().min(0).max(30).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(200).optional()
}).strict();
var ReplaceRoutinesSchema = z.object({
  routines: z.array(CreateRoutineSchema).max(24)
}).strict();
var UpdateSettingsSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  careerTitle: z.string().trim().max(80).optional(),
  hobbies: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  likes: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
  motto: z.string().trim().max(180).optional(),
  usageStyle: z.enum(["TIMELINE", "TIMERS", "RECOVERY"]).optional(),
  ianaTimezone: z.string().trim().min(1).max(100).optional(),
  bufferMinutes: z.number().int().min(0).max(45).optional(),
  workStartMinutes: z.number().int().min(0).max(1380).optional(),
  workEndMinutes: z.number().int().min(60).max(1440).optional(),
  workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  persona: UserPersonaSchema.optional(),
  primaryGoal: PrimaryGoalSchema.optional(),
  stressLevel: StressLevelSchema.optional(),
  wakeMinutes: z.number().int().min(0).max(1435).optional(),
  sleepMinutes: z.number().int().min(0).max(1435).optional(),
  peakFocus: PeakFocusSchema.optional(),
  morningRituals: z.array(MorningRitualSchema).max(5).optional(),
  autopilotEnabled: z.boolean().optional(),
  alarmSound: AlarmSoundSchema.optional(),
  alarmVibrate: z.boolean().optional(),
  warnBeforeMinutes: z.number().int().min(0).max(30).optional()
}).strict();
var PushSubscribeSchema = z.object({
  endpoint: z.string().url().max(2e3).refine((u) => u.startsWith("https://"), "Push endpoint must use HTTPS"),
  keys: z.object({
    p256dh: z.string().min(1).max(500),
    auth: z.string().min(1).max(500)
  })
}).strict();
var HabitCategorySchema = z.enum([
  "HEALTH",
  "FOCUS",
  "CREATIVE",
  "MINDFUL",
  "FITNESS",
  "OTHER"
]);
var CreateHabitSchema = z.object({
  title: z.string().trim().min(1, "Habit name is required").max(120),
  category: HabitCategorySchema.default("HEALTH"),
  icon: z.string().trim().min(1).max(32).default("flame"),
  targetPerDay: z.number().int().min(1).max(20).default(1),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
  reminderMinutes: z.number().int().min(0).max(1435).nullable().optional(),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(200).optional()
}).strict();
var UpdateHabitSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  category: HabitCategorySchema.optional(),
  icon: z.string().trim().min(1).max(32).optional(),
  targetPerDay: z.number().int().min(1).max(20).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
  reminderMinutes: z.number().int().min(0).max(1435).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(200).optional()
}).strict();
var ToggleHabitLogSchema = z.object({
  habitId: z.string().uuid().optional(),
  routineId: z.string().uuid().optional(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  completed: z.boolean()
}).strict().refine((d) => Boolean(d.habitId || d.routineId), "Either habitId or routineId is required");
var RecordFocusSessionSchema = z.object({
  taskId: z.string().max(80).nullable().optional(),
  routineId: z.string().max(80).nullable().optional(),
  title: z.string().trim().min(1).max(180),
  projectName: z.string().trim().max(80).default("General"),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  plannedMinutes: z.number().int().min(1).max(720),
  actualMinutes: z.number().int().min(1).max(720),
  addedExtraMinutes: z.number().int().min(0).max(360).default(0),
  outcome: z.enum(["COMPLETED", "PARTIAL", "DEFERRED"]).default("COMPLETED"),
  energyAfter: z.enum(["ENERGIZED", "STEADY", "DRAINED"]).default("STEADY"),
  reflectionNote: z.string().max(500).default("")
}).strict();
var CreateMemoryFactSchema = z.object({
  category: z.enum(["RHYTHM", "BOUNDARY", "FOCUS", "GOAL"]).default("FOCUS"),
  text: z.string().trim().min(1, "Rule text is required").max(240)
}).strict();
var JarvisCommandSchema = z.object({
  message: z.string().trim().min(1).max(600),
  todayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  history: z.array(
    z.object({
      role: z.enum(["user", "assistant"]),
      text: z.string().max(1200)
    })
  ).max(10).optional()
}).strict();
var CreateCheckoutSchema = z.object({
  plan: z.enum(["monthly", "annual"])
}).strict();
var CreateFeedbackSchema = z.object({
  category: z.enum(["BUG", "IDEA", "BILLING", "OTHER"]).default("BUG"),
  message: z.string().trim().min(5, "Please share a few details so we can help.").max(1200),
  screen: z.string().trim().max(60).default("general")
}).strict();
var CreateExecutionFeedbackSchema = z.object({
  taskTitle: z.string().trim().min(1).max(180),
  plannedMinutes: z.number().int().min(1).max(720),
  actualMinutes: z.number().int().min(1).max(720),
  completedFully: z.boolean().default(true),
  startedOnTime: z.enum(["ON_TIME", "EARLY", "LATE", "SLIGHTLY_LATE"]).default("ON_TIME"),
  difficulty: z.string().trim().min(1).max(60).default("SMOOTH"),
  note: z.string().trim().max(500).default("")
}).strict();
var AiSearchSchema = z.object({
  query: z.string().trim().min(2, "Enter a topic or question to research.").max(500),
  todayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
}).strict();

// src/server/billingRoutes.ts
import Stripe from "stripe";
import { z as z2 } from "zod";

// src/server/security.ts
import cors from "cors";
import helmet from "helmet";
function normalizeOrigin(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "capacitor:") {
      return parsed.origin;
    }
    return null;
  } catch {
    return null;
  }
}
function buildAllowedOrigins(env = process.env) {
  const allowed = /* @__PURE__ */ new Set();
  const appUrl = env.APP_URL ? normalizeOrigin(env.APP_URL) : null;
  if (appUrl) {
    allowed.add(appUrl);
  }
  if (env.CORS_ALLOWED_ORIGINS) {
    for (const part of env.CORS_ALLOWED_ORIGINS.split(",")) {
      const normalized = normalizeOrigin(part);
      if (normalized) {
        allowed.add(normalized);
      }
    }
  }
  if (env.NODE_ENV !== "production") {
    const port = Number(env.PORT) || 3e3;
    allowed.add(`http://localhost:${port}`);
    allowed.add(`http://127.0.0.1:${port}`);
    allowed.add("http://localhost:3000");
    allowed.add("http://127.0.0.1:3000");
  }
  return allowed;
}
function isSameHostOrigin(origin, hostHeader) {
  if (!hostHeader || Array.isArray(hostHeader)) return false;
  const trimmedHost = hostHeader.split(",")[0]?.trim().toLowerCase();
  if (!trimmedHost) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host.toLowerCase() === trimmedHost;
  } catch {
    return false;
  }
}
function isOriginAllowed(origin, allowedOrigins, hostHeader) {
  if (!origin) return true;
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  if (allowedOrigins.has(normalized)) return true;
  return isSameHostOrigin(normalized, hostHeader);
}
function isAllowedWebSocketOrigin(req, allowedOrigins) {
  const origin = typeof req.headers.origin === "string" ? req.headers.origin : void 0;
  const hostHeader = (typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"] : void 0) || req.headers.host;
  if (!origin) {
    return process.env.NODE_ENV !== "production";
  }
  return isOriginAllowed(origin, allowedOrigins, hostHeader);
}
function createCorsMiddleware(allowedOrigins) {
  return (req, res, next) => {
    const origin = req.header("origin");
    const hostHeader = req.header("x-forwarded-host") || req.header("host");
    const permitted = isOriginAllowed(origin, allowedOrigins, hostHeader);
    if (origin && !permitted) {
      if (req.method === "OPTIONS") {
        return res.status(403).json({ error: "Origin not allowed." });
      }
      return res.status(403).json({ error: "Origin not allowed." });
    }
    return cors({
      origin: origin && permitted ? origin : false,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Authorization", "Content-Type", "Idempotency-Key", "X-Cron-Secret"],
      exposedHeaders: ["X-Correlation-Id", "Retry-After", "RateLimit-Limit", "RateLimit-Remaining"],
      maxAge: 600
    })(req, res, next);
  };
}
function createHelmetMiddleware(isProduction) {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "'unsafe-inline'",
          // Required for Vite/PWA registerSW and Google auth helper scripts
          "https://apis.google.com",
          "https://js.stripe.com",
          "https://www.gstatic.com"
        ],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:", "https://*.googleusercontent.com"],
        connectSrc: [
          "'self'",
          "wss:",
          ...isProduction ? [] : ["ws:"],
          "https://identitytoolkit.googleapis.com",
          "https://securetoken.googleapis.com",
          "https://*.googleapis.com",
          "https://*.firebaseio.com",
          "https://api.stripe.com",
          "https://fonts.googleapis.com",
          "https://fonts.gstatic.com"
        ],
        frameSrc: [
          "'self'",
          "https://*.firebaseapp.com",
          "https://accounts.google.com",
          "https://checkout.stripe.com",
          "https://billing.stripe.com"
        ],
        workerSrc: ["'self'", "blob:"],
        manifestSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: isProduction ? ["'none'"] : ["'self'", "https://aistudio.google.com"],
        upgradeInsecureRequests: isProduction ? [] : null
      }
    },
    strictTransportSecurity: isProduction ? {
      maxAge: 31536e3,
      includeSubDomains: true,
      preload: false
    } : false,
    // Keep same-origin-allow-popups so Firebase Google Sign-In popup continues to work
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    xFrameOptions: isProduction ? { action: "deny" } : false
  });
}
function createPermissionsPolicyMiddleware() {
  return (_req, res, next) => {
    res.setHeader(
      "Permissions-Policy",
      "camera=(), geolocation=(), payment=(), usb=(), interest-cohort=(), microphone=(self)"
    );
    next();
  };
}
function resolveClientIp(req) {
  if (req.ip && req.ip.trim()) {
    return req.ip.trim();
  }
  const forwarded = req.header("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || "unknown";
}
function createRateLimiter(options = {}) {
  const cleanupIntervalMs = options.cleanupIntervalMs ?? 6e4;
  const maxBuckets = options.maxBuckets ?? 25e3;
  const buckets = /* @__PURE__ */ new Map();
  const pruneExpired = (nowMs = Date.now()) => {
    let removed = 0;
    for (const [key, entry] of buckets.entries()) {
      const fresh = entry.hits.filter((ts) => nowMs - ts < entry.windowMs);
      if (fresh.length === 0) {
        buckets.delete(key);
        removed += 1;
      } else {
        entry.hits = fresh;
      }
    }
    return removed;
  };
  const timer = setInterval(() => {
    pruneExpired();
  }, cleanupIntervalMs);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
  const limit = (maxRequests, windowMs, scope) => {
    return (req, res, next) => {
      const now = Date.now();
      const identity = req.user?.uid ? `uid:${req.user.uid}` : `ip:${resolveClientIp(req)}`;
      const bucketKey = `${identity}:${scope ?? req.path}`;
      const existing = buckets.get(bucketKey);
      const freshHits = (existing?.hits ?? []).filter((ts) => now - ts < windowMs);
      if (freshHits.length >= maxRequests) {
        const oldestHit = freshHits[0] ?? now;
        const retryAfterSeconds = Math.max(1, Math.ceil((oldestHit + windowMs - now) / 1e3));
        res.setHeader("Retry-After", String(retryAfterSeconds));
        res.setHeader("RateLimit-Limit", String(maxRequests));
        res.setHeader("RateLimit-Remaining", "0");
        return res.status(429).json({
          error: "Too many requests. Please pause briefly and try again.",
          code: "RATE_LIMITED",
          retryAfterSeconds
        });
      }
      if (!existing && buckets.size >= maxBuckets) {
        pruneExpired(now);
        if (buckets.size >= maxBuckets) {
          const oldestKey = buckets.keys().next().value;
          if (oldestKey) buckets.delete(oldestKey);
        }
      }
      freshHits.push(now);
      buckets.set(bucketKey, { hits: freshHits, windowMs, lastSeen: now });
      res.setHeader("RateLimit-Limit", String(maxRequests));
      res.setHeader("RateLimit-Remaining", String(Math.max(0, maxRequests - freshHits.length)));
      return next();
    };
  };
  return {
    limit,
    pruneExpired,
    size: () => buckets.size,
    stop: () => clearInterval(timer)
  };
}
function sendSafeServerError(res, context, error, fallbackMessage) {
  const correlationId = String(res.getHeader("X-Correlation-Id") || "");
  console.error(
    JSON.stringify({
      level: "error",
      context,
      cid: correlationId || void 0,
      message: error instanceof Error ? error.message : "Unknown error",
      code: error?.code
    })
  );
  return res.status(500).json({
    error: fallbackMessage,
    ...correlationId ? { correlationId } : {}
  });
}

// src/server/billingRoutes.ts
function isDevProPreviewAllowed(env = process.env, stripeConfigured = Boolean(env.STRIPE_SECRET_KEY?.trim())) {
  if (env.NODE_ENV === "production") {
    return false;
  }
  if (env.ALLOW_DEV_PRO_PREVIEW === "false") {
    return false;
  }
  return !stripeConfigured && env.ALLOW_DEV_PRO_PREVIEW === "true";
}
var VerifySessionSchema = z2.object({
  sessionId: z2.string().trim().min(6).max(200)
});
function getStripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) return null;
  return new Stripe(secretKey);
}
function getPriceIdForPlan(plan) {
  const raw = plan === "annual" ? process.env.STRIPE_PRO_ANNUAL_PRICE_ID?.trim() : process.env.STRIPE_PRO_MONTHLY_PRICE_ID?.trim();
  return raw || null;
}
function buildLineItemForPlan(plan) {
  const configuredPriceId = getPriceIdForPlan(plan);
  if (configuredPriceId) {
    return { price: configuredPriceId, quantity: 1 };
  }
  if (plan === "annual") {
    return {
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: 4999,
        recurring: { interval: "year" },
        product_data: {
          name: "Prioritize Pro (Annual)",
          description: "Unlock Jarvis AI Planner, Daily Habits & Streaks, Repeating Routines, and 30-Day Insights."
        }
      }
    };
  }
  return {
    quantity: 1,
    price_data: {
      currency: "usd",
      unit_amount: 699,
      recurring: { interval: "month" },
      product_data: {
        name: "Prioritize Pro (Monthly)",
        description: "Unlock Jarvis AI Planner, Daily Habits & Streaks, Repeating Routines, and 30-Day Insights."
      }
    }
  };
}
function resolveSafeAppOrigin(req) {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
    }
  }
  const protoHeader = (req.header("x-forwarded-proto") || req.protocol || "http").split(",")[0].trim();
  const safeProto = protoHeader === "https" ? "https" : "http";
  const host = (req.header("x-forwarded-host") || req.header("host") || "localhost:3000").split(",")[0].trim();
  const cleanHost = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/.test(host) ? host : "localhost:3000";
  return `${safeProto}://${cleanHost}`;
}
function createStripeWebhookHandler(deps = {}) {
  const resolveStripe = deps.getStripe ?? getStripeClient;
  const resolveWebhookSecret = deps.getWebhookSecret ?? (() => process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const updateBillingByUid = deps.updateUserBilling ?? updateUserBillingInDb;
  const updateBillingByCustomer = deps.updateUserBillingByCustomer ?? updateUserBillingByStripeCustomerId;
  return async (req, res) => {
    const stripe = resolveStripe();
    const webhookSecret = resolveWebhookSecret();
    if (!stripe || !webhookSecret) {
      return res.status(503).json({ error: "Stripe webhooks are not configured." });
    }
    const sig = req.header("stripe-signature");
    if (!sig) {
      return res.status(400).json({ error: "Missing Stripe signature header." });
    }
    if (!Buffer.isBuffer(req.body) && typeof req.body !== "string") {
      return res.status(400).json({ error: "Webhook requires raw request body." });
    }
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
      console.warn("Stripe webhook signature verification failed:", err.message);
      return res.status(400).json({ error: "Invalid webhook signature." });
    }
    try {
      if (event.type === "checkout.session.completed") {
        const session = event.data.object;
        const uid = session.metadata?.uid || session.client_reference_id || null;
        const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id ?? null;
        const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null;
        if (uid) {
          let periodEnd = null;
          let mapped = mapStripeStatusToPlan("active");
          if (subscriptionId) {
            try {
              const sub = await stripe.subscriptions.retrieve(subscriptionId);
              mapped = mapStripeStatusToPlan(sub.status);
              const itemEnd = sub.items?.data?.[0]?.current_period_end;
              if (typeof itemEnd === "number") {
                periodEnd = new Date(itemEnd * 1e3);
              }
            } catch {
            }
          }
          await updateBillingByUid(uid, {
            planTier: mapped.planTier,
            subscriptionStatus: mapped.subscriptionStatus,
            stripeCustomerId: customerId ?? void 0,
            stripeSubscriptionId: subscriptionId ?? void 0,
            currentPeriodEnd: periodEnd
          });
        }
      } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
        const sub = event.data.object;
        const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
        const mapped = mapStripeStatusToPlan(sub.status);
        const itemEnd = sub.items?.data?.[0]?.current_period_end;
        const periodEnd = typeof itemEnd === "number" ? new Date(itemEnd * 1e3) : null;
        await updateBillingByCustomer(customerId, {
          planTier: mapped.planTier,
          subscriptionStatus: mapped.subscriptionStatus,
          stripeSubscriptionId: sub.id,
          currentPeriodEnd: periodEnd
        });
      }
      return res.json({ received: true });
    } catch (err) {
      return sendSafeServerError(res, "billing.webhook", err, "Webhook handler failed.");
    }
  };
}
function registerBillingAndFeedbackRoutes(app, rateLimit2) {
  app.get("/api/billing/status", requireAuth, async (req, res) => {
    try {
      const record = await getUserBillingRecord(req.user.uid);
      const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
      const entitlements = getPlanEntitlements(record);
      res.json({
        stripeConfigured,
        allowProPreview: isDevProPreviewAllowed(process.env, stripeConfigured),
        planTier: record?.planTier ?? "FREE",
        subscriptionStatus: record?.subscriptionStatus ?? "inactive",
        currentPeriodEnd: record?.currentPeriodEnd ?? null,
        hasBillingPortal: Boolean(record?.stripeCustomerId && stripeConfigured),
        entitlements
      });
    } catch (error) {
      return sendSafeServerError(res, "billing.status", error, "Failed to load billing status");
    }
  });
  app.post(
    "/api/billing/checkout",
    requireAuth,
    rateLimit2(10, 6e4),
    async (req, res) => {
      const parsed = CreateCheckoutSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid subscription plan selected." });
      }
      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(503).json({
          code: "STRIPE_NOT_CONFIGURED",
          error: "Add STRIPE_SECRET_KEY in your server environment settings to enable live Stripe checkout."
        });
      }
      try {
        const uid = req.user.uid;
        const email = req.user.email || `${uid}@prioritize.day`;
        const billing = await getUserBillingRecord(uid);
        let customerId = billing?.stripeCustomerId ?? null;
        if (!customerId) {
          const customer = await stripe.customers.create({
            email,
            metadata: { uid }
          });
          customerId = customer.id;
          await updateUserBillingInDb(uid, { stripeCustomerId: customerId });
        }
        const origin = resolveSafeAppOrigin(req);
        const lineItem = buildLineItemForPlan(parsed.data.plan);
        const session = await stripe.checkout.sessions.create({
          mode: "subscription",
          customer: customerId,
          client_reference_id: uid,
          metadata: { uid, plan: parsed.data.plan },
          line_items: [lineItem],
          allow_promotion_codes: true,
          subscription_data: parsed.data.plan === "annual" ? { trial_period_days: 7, metadata: { uid, plan: parsed.data.plan } } : { metadata: { uid, plan: parsed.data.plan } },
          success_url: `${origin}/?tab=dashboard&billing=success&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${origin}/?tab=dashboard&billing=cancelled`
        });
        res.json({ url: session.url, sessionId: session.id });
      } catch (error) {
        return sendSafeServerError(
          res,
          "billing.checkout",
          error,
          "Unable to start checkout right now. Please try again."
        );
      }
    }
  );
  app.post(
    "/api/billing/verify-session",
    requireAuth,
    rateLimit2(15, 6e4),
    async (req, res) => {
      const parsed = VerifySessionSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Missing or invalid checkout session ID." });
      }
      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(503).json({ error: "Stripe is not configured on this server." });
      }
      try {
        const uid = req.user.uid;
        const session = await stripe.checkout.sessions.retrieve(parsed.data.sessionId, {
          expand: ["subscription"]
        });
        const ownerUid = session.metadata?.uid || session.client_reference_id || null;
        if (!ownerUid || ownerUid !== uid) {
          return res.status(403).json({ error: "Checkout session does not belong to this account." });
        }
        const subObj = session.subscription && typeof session.subscription !== "string" ? session.subscription : null;
        const subscriptionId = typeof session.subscription === "string" ? session.subscription : subObj?.id ?? null;
        const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id ?? null;
        const isPaidOrTrial = session.payment_status === "paid" || session.payment_status === "no_payment_required" || subObj?.status === "active" || subObj?.status === "trialing";
        if (!isPaidOrTrial) {
          return res.status(409).json({
            error: "Checkout has not been completed yet.",
            paymentStatus: session.payment_status
          });
        }
        const mapped = mapStripeStatusToPlan(subObj?.status ?? "active");
        const itemEnd = subObj?.items?.data?.[0]?.current_period_end;
        const periodEnd = typeof itemEnd === "number" ? new Date(itemEnd * 1e3) : null;
        await updateUserBillingInDb(uid, {
          planTier: mapped.planTier,
          subscriptionStatus: mapped.subscriptionStatus,
          stripeCustomerId: customerId ?? void 0,
          stripeSubscriptionId: subscriptionId ?? void 0,
          currentPeriodEnd: periodEnd
        });
        res.json({
          verified: true,
          activated: mapped.planTier === "PRO",
          planTier: mapped.planTier,
          subscriptionStatus: mapped.subscriptionStatus,
          currentPeriodEnd: periodEnd ? periodEnd.toISOString() : null
        });
      } catch (error) {
        return sendSafeServerError(
          res,
          "billing.verify_session",
          error,
          "Unable to verify checkout session right now."
        );
      }
    }
  );
  app.post(
    "/api/billing/portal",
    requireAuth,
    rateLimit2(10, 6e4),
    async (req, res) => {
      const stripe = getStripeClient();
      if (!stripe) {
        return res.status(503).json({ error: "Stripe billing portal is not configured yet." });
      }
      try {
        const billing = await getUserBillingRecord(req.user.uid);
        if (!billing?.stripeCustomerId) {
          return res.status(404).json({ error: "No active billing profile found for your account." });
        }
        const origin = resolveSafeAppOrigin(req);
        const portal = await stripe.billingPortal.sessions.create({
          customer: billing.stripeCustomerId,
          return_url: `${origin}/?tab=dashboard`
        });
        res.json({ url: portal.url });
      } catch (error) {
        return sendSafeServerError(
          res,
          "billing.portal",
          error,
          "Unable to open billing portal right now."
        );
      }
    }
  );
  app.post(
    "/api/feedback",
    requireAuth,
    rateLimit2(8, 3e5),
    async (req, res) => {
      const parsed = CreateFeedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          error: parsed.error.issues[0]?.message || "Please enter a short message."
        });
      }
      try {
        const report = await createFeedbackReportInDb(
          req.user.uid,
          parsed.data.category,
          parsed.data.message,
          parsed.data.screen
        );
        res.status(201).json({ id: report.id, submitted: true });
      } catch (error) {
        return sendSafeServerError(res, "feedback.create", error, "Unable to save feedback");
      }
    }
  );
}

// src/server/webStandards.ts
var SAFE_HOST_PATTERN = /^[a-z0-9.-]+(?::\d{1,5})?$/i;
var REDIRECT_BYPASS_PREFIXES = [
  "/healthz",
  "/readyz",
  "/api/billing/webhook",
  "/api/internal/dispatch-alarms"
];
function isLoopbackHost(host) {
  const bare = host.split(":")[0]?.toLowerCase() ?? "";
  return bare === "localhost" || bare === "127.0.0.1" || bare === "::1" || bare === "[::1]";
}
function extractValidatedHost(req) {
  const raw = (req.header("x-forwarded-host") || req.header("host") || "").split(",")[0]?.trim();
  if (!raw || !SAFE_HOST_PATTERN.test(raw)) {
    return null;
  }
  return raw.toLowerCase();
}
function resolveCanonicalOrigin(appUrl, req) {
  if (appUrl) {
    try {
      const parsed = new URL(appUrl);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
    }
  }
  if (req) {
    const host = extractValidatedHost(req);
    if (host) {
      const rawProto = (req.header("x-forwarded-proto") || req.protocol || "https").split(",")[0]?.trim().toLowerCase();
      const proto = rawProto === "http" && isLoopbackHost(host) ? "http" : "https";
      return `${proto}://${host}`;
    }
  }
  return "https://prioritize.day";
}
function sanitizeRedirectPath(originalUrl) {
  if (!originalUrl) return "/";
  const clean = originalUrl.replace(/[\r\n\t\0]/g, "");
  const normalized = "/" + clean.replace(/^[/\\]+/, "");
  return normalized || "/";
}
function createHttpsAndCanonicalRedirectMiddleware(options) {
  let canonicalUrl = null;
  if (options.appUrl) {
    try {
      canonicalUrl = new URL(options.appUrl);
    } catch {
      canonicalUrl = null;
    }
  }
  return (req, res, next) => {
    if (!options.isProduction) {
      return next();
    }
    if (req.method !== "GET" && req.method !== "HEAD") {
      return next();
    }
    if (REDIRECT_BYPASS_PREFIXES.some((prefix) => req.path === prefix || req.path.startsWith(`${prefix}/`))) {
      return next();
    }
    const requestHost = extractValidatedHost(req);
    if (!requestHost || isLoopbackHost(requestHost)) {
      return next();
    }
    const forwardedProto = (req.header("x-forwarded-proto") || "").split(",")[0]?.trim().toLowerCase();
    const needsHttpsUpgrade = options.enforceHttps && forwardedProto === "http";
    const needsCanonicalHost = options.canonicalHostRedirect && canonicalUrl !== null && requestHost !== canonicalUrl.host.toLowerCase();
    if (!needsHttpsUpgrade && !needsCanonicalHost) {
      return next();
    }
    const safePath = sanitizeRedirectPath(req.originalUrl);
    const targetOrigin = canonicalUrl ? canonicalUrl.origin : `https://${requestHost}`;
    res.setHeader("Cache-Control", "no-store");
    return res.redirect(301, `${targetOrigin}${safePath}`);
  };
}
function escapeXml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function escapeHtmlAttr(value) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function renderRobotsTxt(origin) {
  return [
    "User-agent: *",
    "Allow: /",
    "Allow: /privacy",
    "Allow: /terms",
    "Allow: /delete-account",
    "Disallow: /api/",
    "Disallow: /healthz",
    "Disallow: /readyz",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    ""
  ].join("\n");
}
function renderSitemapXml(origin) {
  const routes = [
    { path: "/", changefreq: "weekly", priority: "1.0" },
    { path: "/privacy", changefreq: "monthly", priority: "0.4" },
    { path: "/terms", changefreq: "monthly", priority: "0.4" },
    { path: "/delete-account", changefreq: "monthly", priority: "0.3" }
  ];
  const urls = routes.map(
    (route) => `  <url>
    <loc>${escapeXml(`${origin}${route.path}`)}</loc>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`
  ).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}
function renderSecurityTxt(origin, contactUri) {
  const normalizedContact = contactUri.startsWith("mailto:") || contactUri.startsWith("https://") ? contactUri : `mailto:${contactUri}`;
  const expires = new Date(Date.now() + 180 * 24 * 60 * 60 * 1e3).toISOString();
  return [
    `Contact: ${normalizedContact}`,
    `Canonical: ${origin}/.well-known/security.txt`,
    `Policy: ${origin}/privacy`,
    "Preferred-Languages: en",
    `Expires: ${expires}`,
    ""
  ].join("\n");
}
function injectCanonicalHtmlMetadata(html, origin, pathname = "/") {
  const cleanPath = sanitizeRedirectPath(pathname).split("?")[0] || "/";
  const canonicalHref = escapeHtmlAttr(`${origin}${cleanPath}`);
  const socialImageHref = escapeHtmlAttr(`${origin}/pwa-512x512.png`);
  const tags = [
    `    <link rel="canonical" href="${canonicalHref}" />`,
    `    <meta property="og:url" content="${canonicalHref}" />`,
    `    <meta property="og:image" content="${socialImageHref}" />`,
    `    <meta name="twitter:image" content="${socialImageHref}" />`
  ].join("\n");
  const stripped = html.replace(/\s*<link\s+rel="canonical"[^>]*\/?>/gi, "").replace(/\s*<meta\s+property="og:url"[^>]*\/?>/gi, "").replace(/\s*<meta\s+property="og:image"[^>]*\/?>/gi, "").replace(/\s*<meta\s+name="twitter:image"[^>]*\/?>/gi, "");
  if (stripped.includes("</head>")) {
    return stripped.replace("</head>", `${tags}
  </head>`);
  }
  return stripped;
}
function registerWebStandardRoutes(app, options) {
  const contact = options.securityContact?.trim() || process.env.SECURITY_CONTACT_EMAIL?.trim() || process.env.VAPID_SUBJECT?.trim() || "mailto:security@prioritize.day";
  app.get("/robots.txt", (req, res) => {
    const origin = resolveCanonicalOrigin(options.appUrl, req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(renderRobotsTxt(origin));
  });
  app.get("/sitemap.xml", (req, res) => {
    const origin = resolveCanonicalOrigin(options.appUrl, req);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(renderSitemapXml(origin));
  });
  app.get("/.well-known/security.txt", (req, res) => {
    const origin = resolveCanonicalOrigin(options.appUrl, req);
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(renderSecurityTxt(origin, contact));
  });
}

// src/server/storeLegalPages.ts
function renderDocument(title, heading, subtitle, bodyHtml, canonicalUrl) {
  const canonicalTag = canonicalUrl ? `
    <link rel="canonical" href="${canonicalUrl.replace(/"/g, "&quot;")}" />` : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title} | Prioritize</title>${canonicalTag}
    <style>
      :root { color-scheme: light; }
      body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        background: #f7f6ff;
        color: #1a1b2e;
        line-height: 1.65;
      }
      .wrap {
        max-width: 720px;
        margin: 0 auto;
        padding: 36px 20px 64px;
      }
      .card {
        background: #ffffff;
        border: 1px solid #e8e6f5;
        border-radius: 24px;
        padding: 28px 24px;
        box-shadow: 0 8px 24px -16px rgba(67, 50, 200, 0.25);
      }
      .brand {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        text-decoration: none;
        color: #4332c8;
        font-weight: 800;
        font-size: 16px;
        margin-bottom: 18px;
      }
      .badge {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 30px;
        height: 30px;
        border-radius: 10px;
        background: #5b4be7;
        color: #ffffff;
        font-weight: 800;
      }
      h1 {
        margin: 0 0 6px;
        font-size: 28px;
        line-height: 1.2;
        letter-spacing: -0.02em;
      }
      .subtitle {
        margin: 0 0 24px;
        color: #52546e;
        font-size: 14px;
      }
      h2 {
        margin: 24px 0 8px;
        font-size: 16px;
        color: #1a1b2e;
      }
      p, li {
        font-size: 14px;
        color: #3f425a;
      }
      ul {
        padding-left: 20px;
      }
      .nav {
        margin-top: 28px;
        padding-top: 18px;
        border-top: 1px solid #efedf9;
        display: flex;
        flex-wrap: wrap;
        gap: 16px;
        font-size: 13px;
        font-weight: 700;
      }
      .nav a {
        color: #5b4be7;
        text-decoration: none;
      }
      .nav a:hover {
        text-decoration: underline;
      }
    </style>
  </head>
  <body>
    <main class="wrap">
      <a class="brand" href="/">
        <span class="badge">P</span>
        <span>Back to Prioritize</span>
      </a>
      <article class="card">
        <h1>${heading}</h1>
        <p class="subtitle">${subtitle}</p>
        ${bodyHtml}
        <nav class="nav" aria-label="Legal navigation">
          <a href="/">Open App</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/delete-account">Account Deletion</a>
        </nav>
      </article>
    </main>
  </body>
</html>`;
}
function registerStoreLegalPages(app, options) {
  const appUrl = options?.appUrl ?? null;
  app.get("/privacy", (req, res) => {
    const origin = resolveCanonicalOrigin(appUrl, req);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      renderDocument(
        "Privacy Policy",
        "Privacy Policy",
        "Plain-English privacy details for Prioritize on Android, iOS, and Web.",
        `
        <h2>1. Data We Collect</h2>
        <p>When you create an account or use Prioritize, we store only the information you choose to save:</p>
        <ul>
          <li>Account identity: your display name and email address from Google Sign-In (Firebase Authentication).</li>
          <li>Workspace records: tasks, goal folders, repeating daily routines, habits, focus check-ins, and personal Jarvis rules.</li>
          <li>Optional notification tokens: browser or device push subscription details if you explicitly turn on reminders.</li>
        </ul>

        <h2>2. How We Use Your Data</h2>
        <p>Your information is used strictly to build your daily schedule, run your timers and reminders, sync across your devices, and personalize Jarvis suggestions. We never sell your personal data or serve third-party advertising.</p>

        <h2>3. Payments and Billing</h2>
        <p>Optional Prioritize Pro subscriptions are processed securely by Stripe. Prioritize never sees, handles, or stores your payment card number.</p>

        <h2>4. Data Export and Account Deletion</h2>
        <p>You can export a full JSON copy of your workspace or permanently delete your account and all cloud records anytime inside the app under the <strong>Dashboard</strong> tab, or follow the steps on our <a href="/delete-account">Account Deletion page</a>.</p>
        `,
        `${origin}/privacy`
      )
    );
  });
  app.get("/terms", (req, res) => {
    const origin = resolveCanonicalOrigin(appUrl, req);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      renderDocument(
        "Terms of Service",
        "Terms of Service",
        "Simple terms governing your use of Prioritize and optional Pro memberships.",
        `
        <h2>1. Using Prioritize</h2>
        <p>Prioritize is a personal task manager and daily execution planner. You keep full ownership of every task, list, routine, habit, and note you enter into your workspace.</p>

        <h2>2. Free and Pro Subscriptions</h2>
        <p>Core daily task planning, calendar scheduling, and focus timers are free to use. Optional Prioritize Pro subscriptions unlock Jarvis AI planning, daily habits, repeating routines, and 30-day insights. Subscriptions renew automatically at the end of each billing cycle unless canceled beforehand through your Stripe Billing Portal in the <strong>Dashboard</strong> tab.</p>

        <h2>3. Notifications and Reliability</h2>
        <p>Alarm pings and reminders rely on your device sound, battery, and browser notification permissions. Prioritize is designed for everyday productivity and must not be used as the sole alert system for medical, safety, or emergency obligations.</p>

        <h2>4. Account Closure</h2>
        <p>You may stop using Prioritize and permanently delete your account at any time from the <strong>Dashboard</strong> tab inside the app.</p>
        `,
        `${origin}/terms`
      )
    );
  });
  app.get("/delete-account", (req, res) => {
    const origin = resolveCanonicalOrigin(appUrl, req);
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.send(
      renderDocument(
        "Account Deletion",
        "Delete Your Account & Data",
        "How to permanently delete your Prioritize account and every associated cloud record.",
        `
        <h2>Instant In-App Account Deletion</h2>
        <p>You can delete your Prioritize account and all synced cloud data immediately with zero wait time:</p>
        <ol>
          <li>Open <a href="/">Prioritize</a> and sign in to your account.</li>
          <li>Tap the <strong>Dashboard</strong> tab in the navigation bar.</li>
          <li>Scroll to <strong>Account &amp; Support</strong> and tap <strong>Delete Account &amp; Data</strong>.</li>
          <li>Confirm deletion to permanently erase your user profile, tasks, lists, routines, habits, focus logs, push tokens, and personal rules from our PostgreSQL database.</li>
        </ol>

        <h2>Active Pro Subscriptions</h2>
        <p>If you have an active Stripe Pro subscription, please tap <strong>Manage Subscription</strong> inside the Upgrade sheet first to cancel recurring billing before deleting your account.</p>
        `,
        `${origin}/delete-account`
      )
    );
  });
}

// src/server/aiRoutes.ts
import crypto2 from "crypto";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  Modality,
  Type
} from "@google/genai";

// src/domain/aiHelpers.ts
function extractSafeGroundingSources(chunks, maxItems = 6) {
  if (!Array.isArray(chunks)) return [];
  const seen = /* @__PURE__ */ new Set();
  const sources = [];
  for (const chunk of chunks) {
    const rawUri = chunk?.web?.uri?.trim();
    if (!rawUri) continue;
    let safeUri;
    try {
      const parsed = new URL(rawUri);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      safeUri = parsed.toString();
    } catch {
      continue;
    }
    if (seen.has(safeUri)) continue;
    seen.add(safeUri);
    const rawTitle = chunk?.web?.title?.trim();
    let fallbackHost = safeUri;
    try {
      fallbackHost = new URL(safeUri).hostname.replace(/^www\./, "");
    } catch {
    }
    sources.push({
      title: (rawTitle || fallbackHost).slice(0, 120),
      uri: safeUri
    });
    if (sources.length >= maxItems) break;
  }
  return sources;
}
function extractSuggestedStepsFromText(text2, maxSteps = 4) {
  if (!text2) return [];
  const lines = text2.split(/\r?\n/);
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const rawLine of lines) {
    const bulletMatch = rawLine.trim().match(/^(?:[-*]|\d+[.)])\s+(.+)$/);
    if (!bulletMatch) continue;
    const rawBody = bulletMatch[1].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
    const boldLead = rawBody.match(/^\*\*([^*:]{6,90})\*\*/);
    const candidate = boldLead ? boldLead[1] : rawBody.replace(/\*\*/g, "").split(":")[0] ?? rawBody;
    const cleaned = candidate.replace(/[\s.:-]+$/, "").trim();
    if (cleaned.length < 6 || cleaned.length > 90) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= maxSteps) break;
  }
  return out;
}
function isUuidString(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

// src/server/aiQuota.ts
import crypto from "crypto";
import { and as and2, eq as eq2, gt, lte, sql as sql2 } from "drizzle-orm";
function parsePositiveInt(raw, fallback) {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
function loadAiQuotaConfig(env = process.env) {
  return {
    dailyRequestLimits: {
      jarvis: parsePositiveInt(env.AI_DAILY_REQUEST_LIMIT_JARVIS, 30),
      search: parsePositiveInt(env.AI_DAILY_REQUEST_LIMIT_SEARCH, 25),
      live: parsePositiveInt(env.AI_DAILY_REQUEST_LIMIT_LIVE, 6)
    },
    dailyTokenLimit: parsePositiveInt(env.AI_DAILY_TOKEN_LIMIT, 6e4),
    maxConcurrentLiveSessions: parsePositiveInt(env.AI_MAX_CONCURRENT_LIVE_SESSIONS, 1),
    liveSessionTtlMs: parsePositiveInt(env.AI_LIVE_SESSION_TTL_MS, 5 * 60 * 1e3),
    liveMaxSessionDurationMs: parsePositiveInt(
      env.AI_LIVE_MAX_SESSION_DURATION_MS,
      8 * 60 * 1e3
    ),
    reservationTtlMs: parsePositiveInt(env.AI_TOKEN_RESERVATION_TTL_MS, 5 * 60 * 1e3),
    maxOutputTokens: {
      jarvis: parsePositiveInt(env.AI_MAX_OUTPUT_TOKENS_JARVIS, 1024),
      search: parsePositiveInt(env.AI_MAX_OUTPUT_TOKENS_SEARCH, 1536)
    },
    liveInitialTokenReservation: parsePositiveInt(env.AI_LIVE_INITIAL_TOKEN_RESERVATION, 2e3)
  };
}
function getUtcDateKey(nowMs = Date.now()) {
  return new Date(nowMs).toISOString().slice(0, 10);
}
function secondsUntilNextUtcDay(nowMs = Date.now()) {
  const now = new Date(nowMs);
  const nextMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0
  );
  return Math.max(60, Math.ceil((nextMidnight - nowMs) / 1e3));
}
function hashUidForTelemetry(uid) {
  return crypto.createHash("sha256").update(uid).digest("hex").slice(0, 12);
}
function deriveAdvisoryLockKeys(domain) {
  const digest = crypto.createHash("sha256").update(domain).digest();
  return [digest.readInt32BE(0), digest.readInt32BE(4)];
}
function estimateAiRequestTokens(params) {
  const config = params.config ?? loadAiQuotaConfig();
  if (params.feature === "live") {
    return Math.max(1, config.liveInitialTokenReservation);
  }
  const promptChars = Math.max(0, params.promptChars ?? 0);
  const inputEstimate = Math.ceil(promptChars / 3.5);
  const overhead = params.feature === "jarvis" ? 500 : 350;
  const outputCap = params.maxOutputTokens ?? (params.feature === "jarvis" ? config.maxOutputTokens.jarvis : config.maxOutputTokens.search);
  return Math.max(1, inputEstimate + overhead + Math.max(64, outputCap));
}
function logAiUsageEvent(params) {
  console.log(
    JSON.stringify({
      event: "ai_usage",
      uidHash: hashUidForTelemetry(params.uid),
      feature: params.feature,
      outcome: params.outcome,
      tokens: params.tokens ?? 0,
      reservedTokens: params.reservedTokens,
      usedRequests: params.usedRequests,
      limitRequests: params.limitRequests
    })
  );
}
function createPostgresAiQuotaStore(targetDb = db) {
  return {
    async consumeAndReserveDailyRequest({
      uid,
      usageDate,
      feature,
      estimatedTokens,
      reservationId,
      reservationTtlMs,
      nowMs,
      config
    }) {
      const limitRequests = config.dailyRequestLimits[feature];
      const limitTokens = config.dailyTokenLimit;
      const safeReserve = Math.max(0, Math.round(estimatedTokens));
      const now = new Date(nowMs);
      const expiresAt = new Date(nowMs + reservationTtlMs);
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_quota:${uid}:${usageDate}`);
      return targetDb.transaction(async (tx) => {
        await tx.execute(sql2`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);
        await tx.delete(aiTokenReservations).where(
          and2(
            eq2(aiTokenReservations.ownerUid, uid),
            eq2(aiTokenReservations.usageDate, usageDate),
            lte(aiTokenReservations.expiresAt, now)
          )
        );
        const dailyRows = await tx.select({
          feature: aiUsageDaily.feature,
          requestCount: aiUsageDaily.requestCount,
          tokenCount: aiUsageDaily.tokenCount
        }).from(aiUsageDaily).where(and2(eq2(aiUsageDaily.ownerUid, uid), eq2(aiUsageDaily.usageDate, usageDate)));
        const activeReservations = await tx.select({
          reservedTokens: aiTokenReservations.reservedTokens
        }).from(aiTokenReservations).where(
          and2(
            eq2(aiTokenReservations.ownerUid, uid),
            eq2(aiTokenReservations.usageDate, usageDate),
            gt(aiTokenReservations.expiresAt, now)
          )
        );
        const featureRow = dailyRows.find((r) => r.feature === feature);
        const currentFeatureRequests = featureRow?.requestCount ?? 0;
        const committedTokens = dailyRows.reduce((sum, r) => sum + (r.tokenCount ?? 0), 0);
        const activeReservedTokens = activeReservations.reduce(
          (sum, r) => sum + (r.reservedTokens ?? 0),
          0
        );
        const effectiveUsedTokens = committedTokens + activeReservedTokens;
        if (currentFeatureRequests >= limitRequests) {
          return {
            allowed: false,
            reason: "DAILY_REQUEST_LIMIT",
            feature,
            usageDate,
            usedRequests: currentFeatureRequests,
            limitRequests,
            usedTokens: effectiveUsedTokens,
            reservedTokens: 0,
            limitTokens
          };
        }
        if (effectiveUsedTokens >= limitTokens || effectiveUsedTokens + safeReserve > limitTokens) {
          return {
            allowed: false,
            reason: "DAILY_TOKEN_LIMIT",
            feature,
            usageDate,
            usedRequests: currentFeatureRequests,
            limitRequests,
            usedTokens: effectiveUsedTokens,
            reservedTokens: 0,
            limitTokens
          };
        }
        await tx.insert(aiUsageDaily).values({
          ownerUid: uid,
          usageDate,
          feature,
          requestCount: 1,
          tokenCount: 0,
          updatedAt: now
        }).onConflictDoUpdate({
          target: [aiUsageDaily.ownerUid, aiUsageDaily.usageDate, aiUsageDaily.feature],
          set: {
            requestCount: sql2`${aiUsageDaily.requestCount} + 1`,
            updatedAt: now
          }
        });
        if (safeReserve > 0) {
          await tx.insert(aiTokenReservations).values({
            reservationId,
            ownerUid: uid,
            usageDate,
            feature,
            reservedTokens: safeReserve,
            createdAt: now,
            expiresAt
          });
        }
        return {
          allowed: true,
          feature,
          usageDate,
          usedRequests: currentFeatureRequests + 1,
          limitRequests,
          usedTokens: effectiveUsedTokens + safeReserve,
          reservedTokens: safeReserve,
          limitTokens,
          reservationId: safeReserve > 0 ? reservationId : void 0
        };
      });
    },
    async reconcileTokenReservation({
      uid,
      usageDate,
      feature,
      reservationId,
      status,
      actualTokens,
      conservativeFallbackTokens
    }) {
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_quota:${uid}:${usageDate}`);
      return targetDb.transaction(async (tx) => {
        await tx.execute(sql2`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);
        const deleted = await tx.delete(aiTokenReservations).where(
          and2(
            eq2(aiTokenReservations.reservationId, reservationId),
            eq2(aiTokenReservations.ownerUid, uid)
          )
        ).returning({
          reservedTokens: aiTokenReservations.reservedTokens,
          usageDate: aiTokenReservations.usageDate,
          feature: aiTokenReservations.feature
        });
        if (deleted.length === 0) {
          return { reconciled: false, chargedTokens: 0, releasedTokens: 0 };
        }
        const reserved = Math.max(0, deleted[0].reservedTokens);
        const targetDate = deleted[0].usageDate || usageDate;
        const targetFeature = deleted[0].feature || feature;
        const hasValidActual = typeof actualTokens === "number" && Number.isFinite(actualTokens) && actualTokens > 0;
        let chargedTokens;
        if (status === "failed") {
          chargedTokens = hasValidActual ? Math.round(actualTokens) : 0;
        } else if (hasValidActual) {
          chargedTokens = Math.round(actualTokens);
        } else {
          const fallback = typeof conservativeFallbackTokens === "number" && Number.isFinite(conservativeFallbackTokens) && conservativeFallbackTokens > 0 ? Math.round(conservativeFallbackTokens) : reserved;
          chargedTokens = Math.max(0, fallback);
        }
        if (chargedTokens > 0) {
          await tx.insert(aiUsageDaily).values({
            ownerUid: uid,
            usageDate: targetDate,
            feature: targetFeature,
            requestCount: 0,
            tokenCount: chargedTokens,
            updatedAt: /* @__PURE__ */ new Date()
          }).onConflictDoUpdate({
            target: [aiUsageDaily.ownerUid, aiUsageDaily.usageDate, aiUsageDaily.feature],
            set: {
              tokenCount: sql2`${aiUsageDaily.tokenCount} + ${chargedTokens}`,
              updatedAt: /* @__PURE__ */ new Date()
            }
          });
        }
        const releasedTokens = Math.max(0, reserved - chargedTokens);
        return { reconciled: true, chargedTokens, releasedTokens };
      });
    },
    async addTokenUsage(uid, usageDate, feature, tokens) {
      const safeTokens = Math.max(0, Math.round(tokens));
      if (safeTokens <= 0) return;
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_quota:${uid}:${usageDate}`);
      await targetDb.transaction(async (tx) => {
        await tx.execute(sql2`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);
        await tx.insert(aiUsageDaily).values({
          ownerUid: uid,
          usageDate,
          feature,
          requestCount: 0,
          tokenCount: safeTokens,
          updatedAt: /* @__PURE__ */ new Date()
        }).onConflictDoUpdate({
          target: [aiUsageDaily.ownerUid, aiUsageDaily.usageDate, aiUsageDaily.feature],
          set: {
            tokenCount: sql2`${aiUsageDaily.tokenCount} + ${safeTokens}`,
            updatedAt: /* @__PURE__ */ new Date()
          }
        });
      });
    },
    async acquireLiveSession(uid, sessionId, maxConcurrent, ttlMs, nowMs) {
      const now = new Date(nowMs);
      const expiresAt = new Date(nowMs + ttlMs);
      const [lockK1, lockK2] = deriveAdvisoryLockKeys(`ai_live_session:${uid}`);
      return targetDb.transaction(async (tx) => {
        await tx.execute(sql2`SELECT pg_advisory_xact_lock(${lockK1}, ${lockK2})`);
        await tx.delete(aiLiveSessions).where(and2(eq2(aiLiveSessions.ownerUid, uid), lte(aiLiveSessions.expiresAt, now)));
        const active = await tx.select({ sessionId: aiLiveSessions.sessionId }).from(aiLiveSessions).where(and2(eq2(aiLiveSessions.ownerUid, uid), gt(aiLiveSessions.expiresAt, now)));
        if (active.length >= maxConcurrent) {
          return {
            allowed: false,
            activeCount: active.length,
            maxConcurrent
          };
        }
        await tx.insert(aiLiveSessions).values({
          sessionId,
          ownerUid: uid,
          startedAt: now,
          expiresAt
        });
        return {
          allowed: true,
          activeCount: active.length + 1,
          maxConcurrent
        };
      });
    },
    async refreshLiveSession(sessionId, ttlMs, nowMs) {
      const expiresAt = new Date(nowMs + ttlMs);
      await targetDb.update(aiLiveSessions).set({ expiresAt }).where(eq2(aiLiveSessions.sessionId, sessionId));
    },
    async releaseLiveSession(sessionId) {
      await targetDb.delete(aiLiveSessions).where(eq2(aiLiveSessions.sessionId, sessionId));
    }
  };
}
var postgresAiQuotaStore = createPostgresAiQuotaStore(db);
async function consumeAndReserveAiQuota(uid, feature, options) {
  const nowMs = options?.nowMs ?? Date.now();
  const config = options?.config ?? loadAiQuotaConfig();
  const store = options?.store ?? postgresAiQuotaStore;
  const usageDate = getUtcDateKey(nowMs);
  const retryAfterSeconds = secondsUntilNextUtcDay(nowMs);
  const estimatedTokens = options?.estimatedTokens !== void 0 ? Math.max(0, Math.round(options.estimatedTokens)) : estimateAiRequestTokens({
    feature,
    promptChars: options?.promptChars,
    maxOutputTokens: options?.maxOutputTokens,
    config
  });
  const reservationId = crypto.randomUUID();
  const reservationTtlMs = options?.reservationTtlMs ?? (feature === "live" ? Math.max(config.liveSessionTtlMs, config.reservationTtlMs) : config.reservationTtlMs);
  const result = await store.consumeAndReserveDailyRequest({
    uid,
    usageDate,
    feature,
    estimatedTokens,
    reservationId,
    reservationTtlMs,
    nowMs,
    config
  });
  logAiUsageEvent({
    uid,
    feature,
    outcome: result.allowed ? "allowed" : result.reason === "DAILY_TOKEN_LIMIT" ? "denied_token_limit" : "denied_request_limit",
    usedRequests: result.usedRequests,
    limitRequests: result.limitRequests,
    tokens: result.usedTokens,
    reservedTokens: result.reservedTokens
  });
  return {
    ...result,
    retryAfterSeconds
  };
}
async function reconcileAiTokenReservation(uid, feature, reservationId, options) {
  if (!reservationId) {
    return { reconciled: false, chargedTokens: 0, releasedTokens: 0 };
  }
  const store = options.store ?? postgresAiQuotaStore;
  const result = await store.reconcileTokenReservation({
    uid,
    usageDate: options.usageDate,
    feature,
    reservationId,
    status: options.status,
    actualTokens: options.actualTokens,
    conservativeFallbackTokens: options.conservativeFallbackTokens
  });
  if (result.reconciled) {
    logAiUsageEvent({
      uid,
      feature,
      outcome: options.status === "failed" ? "released_on_error" : "reconciled",
      tokens: result.chargedTokens
    });
  }
  return result;
}
async function acquireLiveSessionSlot(uid, sessionId, options) {
  const nowMs = options?.nowMs ?? Date.now();
  const config = options?.config ?? loadAiQuotaConfig();
  const store = options?.store ?? postgresAiQuotaStore;
  const result = await store.acquireLiveSession(
    uid,
    sessionId,
    config.maxConcurrentLiveSessions,
    config.liveSessionTtlMs,
    nowMs
  );
  if (!result.allowed) {
    logAiUsageEvent({
      uid,
      feature: "live",
      outcome: "denied_concurrency"
    });
  }
  return result;
}
async function refreshLiveSessionSlot(sessionId, options) {
  const nowMs = options?.nowMs ?? Date.now();
  const config = options?.config ?? loadAiQuotaConfig();
  const store = options?.store ?? postgresAiQuotaStore;
  await store.refreshLiveSession(sessionId, config.liveSessionTtlMs, nowMs);
}
async function releaseLiveSessionSlot(sessionId, options) {
  const store = options?.store ?? postgresAiQuotaStore;
  await store.releaseLiveSession(sessionId);
}

// src/server/aiRoutes.ts
function hashUidForLog(uid) {
  return uid ? crypto2.createHash("sha256").update(uid).digest("hex").slice(0, 12) : "anonymous";
}
function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" }
    }
  });
}
function registerAiRoutes(app, rateLimit2) {
  app.get("/api/auth/me", requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      const email = req.user.email || `${uid}@prioritize.day`;
      const name = typeof req.user.name === "string" ? req.user.name : void 0;
      const workspace = await getWorkspaceState(uid, email, name);
      res.json({
        uid: workspace.user.uid,
        email: workspace.user.email,
        displayName: workspace.user.displayName,
        hasCompletedOnboarding: workspace.user.hasCompletedOnboarding,
        planTier: workspace.user.planTier ?? "FREE"
      });
    } catch (error) {
      return sendSafeServerError(res, "auth.me", error, "Failed to verify account");
    }
  });
  app.post(
    "/api/execution-feedback",
    requireAuth,
    rateLimit2(60, 6e4, "execution-feedback"),
    async (req, res) => {
      const parsed = CreateExecutionFeedbackSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid execution feedback payload", issues: parsed.error.issues });
      }
      try {
        const record = await createExecutionFeedbackInDb(req.user.uid, parsed.data);
        res.status(201).json(record);
      } catch (error) {
        return sendSafeServerError(res, "execution_feedback.create", error, "Failed to save feedback");
      }
    }
  );
  app.post(
    "/api/ai/search",
    requireAuth,
    requirePro,
    rateLimit2(10, 6e4, "ai-search-burst"),
    async (req, res) => {
      const parsed = AiSearchSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Please enter a topic or question to research." });
      }
      const ai = createGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: "Google Search planning is unavailable right now because GEMINI_API_KEY is not configured."
        });
      }
      const uid = req.user.uid;
      const quotaConfig = loadAiQuotaConfig();
      const { query, todayKey } = parsed.data;
      let reservationId;
      let usageDate = "";
      let reservedTokens = 0;
      try {
        const email = req.user.email || `${uid}@prioritize.day`;
        const name = typeof req.user.name === "string" ? req.user.name : void 0;
        const workspace = await getWorkspaceState(uid, email, name);
        const userContext = [
          `Today: ${todayKey}`,
          `User: ${workspace.user.displayName}${workspace.user.careerTitle ? ` (${workspace.user.careerTitle})` : ""}`,
          workspace.user.hobbies?.length ? `Hobbies: ${workspace.user.hobbies.join(", ")}` : ""
        ].filter(Boolean).join("\n");
        const promptText = `${userContext}

Research and create a practical action plan for:
${query}`;
        let quota;
        try {
          quota = await consumeAndReserveAiQuota(uid, "search", {
            promptChars: promptText.length,
            maxOutputTokens: quotaConfig.maxOutputTokens.search,
            config: quotaConfig
          });
        } catch (quotaErr) {
          console.error("AI quota check failed (fail-closed):", {
            code: quotaErr?.code ?? "unknown"
          });
          return res.status(503).json({
            error: "AI usage verification is temporarily unavailable. Please try again shortly.",
            code: "AI_QUOTA_UNAVAILABLE"
          });
        }
        if (!quota.allowed) {
          res.setHeader("Retry-After", String(quota.retryAfterSeconds));
          return res.status(429).json({
            error: quota.reason === "DAILY_TOKEN_LIMIT" ? "Daily AI usage allowance reached. Your allowance resets at 00:00 UTC." : "Daily AI research limit reached. Your allowance resets at 00:00 UTC.",
            code: "AI_QUOTA_EXCEEDED",
            reason: quota.reason,
            retryAfterSeconds: quota.retryAfterSeconds
          });
        }
        reservationId = quota.reservationId;
        usageDate = quota.usageDate;
        reservedTokens = quota.reservedTokens;
        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: promptText,
          config: {
            maxOutputTokens: quotaConfig.maxOutputTokens.search,
            systemInstruction: "You are a concise, up-to-date research and task planning assistant inside Prioritize. Use Google Search to gather current, accurate facts, deadlines, or steps. Reply in plain everyday English with a short summary paragraph followed by 3 to 5 numbered actionable steps the user can turn directly into tasks (include realistic durations like 30m or 45m). Never use em-dashes.",
            tools: [{ googleSearch: {} }]
          }
        });
        const totalTokens = response.usageMetadata?.totalTokenCount;
        await reconcileAiTokenReservation(uid, "search", reservationId, {
          usageDate,
          status: "completed",
          actualTokens: typeof totalTokens === "number" && totalTokens > 0 ? totalTokens : null,
          conservativeFallbackTokens: reservedTokens
        }).catch(() => {
        });
        reservationId = void 0;
        const reply = (response.text ?? "").trim() || "I could not find enough up-to-date details for that query. Try phrasing it slightly differently.";
        const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const sources = extractSafeGroundingSources(groundingChunks);
        const suggestedSteps = extractSuggestedStepsFromText(reply);
        res.json({
          reply,
          sources,
          suggestedSteps
        });
      } catch (error) {
        if (reservationId && usageDate) {
          await reconcileAiTokenReservation(uid, "search", reservationId, {
            usageDate,
            status: "failed",
            actualTokens: 0
          }).catch(() => {
          });
        }
        console.error("AI grounded search error:", error.message);
        res.status(502).json({
          error: "Could not complete live web research right now. Please try again shortly."
        });
      }
    }
  );
}
var liveVoiceTools = [
  {
    name: "add_task",
    description: "Create and book a task onto the user timeline in the database. Always call this immediately when the user asks to add, book, or schedule any task or appointment.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Clear concise task title." },
        estimateMinutes: {
          type: Type.INTEGER,
          description: "Estimated duration in minutes (15 to 240). Defaults to 30."
        },
        priority: {
          type: Type.STRING,
          description: "One of LOW, MEDIUM, HIGH."
        },
        startTime: {
          type: Type.STRING,
          description: 'Optional requested start time in 24-hour HH:MM format (e.g. "15:00" for 3:00 PM or "09:30" for 9:30 AM). Omit to auto-place in the next open non-conflicting slot.'
        },
        dateKey: {
          type: Type.STRING,
          description: "Optional target date in YYYY-MM-DD format. Defaults to today."
        },
        scheduleNow: {
          type: Type.BOOLEAN,
          description: "True to book onto the timeline immediately. Defaults to true."
        }
      },
      required: ["title"]
    }
  },
  {
    name: "add_routine",
    description: "Add a repeating daily essential or routine (such as wake up, workout, breakfast, lunch, dinner, or study block) that repeats automatically without being overridden by other tasks.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: "Routine name, e.g. Breakfast or Workout." },
        startTime: {
          type: Type.STRING,
          description: 'Start time in 24-hour HH:MM format (e.g. "10:30" or "15:00").'
        },
        durationMinutes: {
          type: Type.INTEGER,
          description: "Duration in minutes (15 to 240). Defaults to 30."
        },
        category: {
          type: Type.STRING,
          description: "One of WORKOUT, DEEP_WORK, BUSINESS, CREATIVE, MEAL, WIND_DOWN, MEETING, OTHER."
        },
        daysOfWeek: {
          type: Type.ARRAY,
          items: { type: Type.INTEGER },
          description: "Array of weekdays 0 (Sun) through 6 (Sat). Defaults to every day [0,1,2,3,4,5,6]."
        }
      },
      required: ["title", "startTime"]
    }
  },
  {
    name: "list_today_tasks",
    description: "Read the user current open tasks and daily essentials so you can give an accurate spoken update and avoid conflicts.",
    parameters: {
      type: Type.OBJECT,
      properties: {}
    }
  }
];
function attachLiveVoiceServer(httpServer, deps = {}) {
  const allowedOrigins = deps.allowedOrigins ?? buildAllowedOrigins();
  const verifyToken = deps.verifyIdToken ?? ((token) => adminAuth.verifyIdToken(token));
  const lookupBilling = deps.lookupBillingRecord ?? getUserBillingRecord;
  const geminiFactory = deps.createGemini ?? createGeminiClient;
  const wss = new WebSocketServer({
    server: httpServer,
    path: "/api/live",
    maxPayload: 2 * 1024 * 1024,
    verifyClient: (info, done) => {
      if (!isAllowedWebSocketOrigin(info.req, allowedOrigins)) {
        done(false, 403, "Origin not allowed");
        return;
      }
      done(true);
    }
  });
  wss.on("connection", (clientWs) => {
    let isAuthenticated = false;
    let closed = false;
    let liveSession = null;
    let authedUid = "";
    let authedEmail = "";
    let authedName;
    let activeTodayKey = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
    const sessionId = crypto2.randomUUID();
    let sessionSlotAcquired = false;
    let sessionHeartbeat = null;
    let sessionDurationTimeout = null;
    let liveReservationId;
    let liveUsageDate = "";
    let liveReservedTokens = 0;
    let liveSessionConnected = false;
    let liveReportedTokens = 0;
    const safeSend = (payload) => {
      if (closed || clientWs.readyState !== WebSocket.OPEN) return;
      try {
        clientWs.send(JSON.stringify(payload));
      } catch {
      }
    };
    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (sessionHeartbeat) {
        clearInterval(sessionHeartbeat);
        sessionHeartbeat = null;
      }
      if (sessionDurationTimeout) {
        clearTimeout(sessionDurationTimeout);
        sessionDurationTimeout = null;
      }
      if (liveReservationId && authedUid && liveUsageDate) {
        const resId = liveReservationId;
        liveReservationId = void 0;
        void reconcileAiTokenReservation(authedUid, "live", resId, {
          usageDate: liveUsageDate,
          status: liveSessionConnected ? "completed" : "failed",
          actualTokens: liveReportedTokens > 0 ? liveReportedTokens : null,
          conservativeFallbackTokens: liveSessionConnected ? liveReservedTokens : 0,
          store: deps.quotaStore
        }).catch(() => {
        });
      }
      if (sessionSlotAcquired) {
        sessionSlotAcquired = false;
        void releaseLiveSessionSlot(sessionId, { store: deps.quotaStore }).catch(() => {
        });
      }
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
        }
        liveSession = null;
      }
    };
    const authTimeout = setTimeout(() => {
      if (!isAuthenticated && !closed) {
        safeSend({ type: "error", code: "AUTH_TIMEOUT", message: "Authentication timed out." });
        clientWs.close(4001, "Auth timeout");
        cleanup();
      }
    }, 1e4);
    clientWs.on("close", (code) => {
      clearTimeout(authTimeout);
      if (isAuthenticated) {
        logStructured("INFO", "live_voice_disconnected", {
          sessionId,
          uidHash: hashUidForLog(authedUid),
          closeCode: code,
          connectedToGemini: liveSessionConnected
        });
      }
      cleanup();
    });
    clientWs.on("error", (err) => {
      clearTimeout(authTimeout);
      logStructured("WARNING", "live_voice_socket_error", {
        sessionId,
        uidHash: hashUidForLog(authedUid),
        code: err?.code ?? "ws_error"
      });
      cleanup();
    });
    clientWs.on("message", async (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        safeSend({ type: "error", message: "Invalid message format." });
        return;
      }
      if (!isAuthenticated) {
        if (msg.type !== "auth" || typeof msg.token !== "string" || !msg.token.trim()) {
          safeSend({
            type: "error",
            code: "UNAUTHORIZED",
            message: "Sign in with Google to start a live voice session."
          });
          clientWs.close(4001, "Unauthorized");
          cleanup();
          return;
        }
        try {
          const decoded = await verifyToken(msg.token.trim());
          authedUid = decoded.uid;
          authedEmail = decoded.email || `${decoded.uid}@prioritize.day`;
          authedName = typeof decoded.name === "string" ? decoded.name : void 0;
          if (typeof msg.todayKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(msg.todayKey)) {
            activeTodayKey = msg.todayKey;
          }
          clearTimeout(authTimeout);
          const entitlement = await verifyProEntitlementForUid(authedUid, lookupBilling);
          if (!entitlement.allowed) {
            safeSend({
              type: "error",
              code: "PRO_REQUIRED",
              message: "Prioritize Pro subscription is required for Live Voice."
            });
            clientWs.close(4403, "Pro subscription required");
            cleanup();
            return;
          }
          const quotaConfig = deps.quotaConfig ?? loadAiQuotaConfig();
          const slot = await acquireLiveSessionSlot(authedUid, sessionId, {
            config: quotaConfig,
            store: deps.quotaStore
          });
          if (!slot.allowed) {
            safeSend({
              type: "error",
              code: "CONCURRENT_SESSION_LIMIT",
              message: "You already have an active Live Voice session open. Close it before starting another."
            });
            clientWs.close(4429, "Concurrent live session limit reached");
            cleanup();
            return;
          }
          sessionSlotAcquired = true;
          const quota = await consumeAndReserveAiQuota(authedUid, "live", {
            config: quotaConfig,
            store: deps.quotaStore
          });
          if (!quota.allowed) {
            safeSend({
              type: "error",
              code: "AI_QUOTA_EXCEEDED",
              message: "Daily Live Voice allowance reached. Your allowance resets at 00:00 UTC."
            });
            clientWs.close(4429, "Daily live voice limit reached");
            cleanup();
            return;
          }
          liveReservationId = quota.reservationId;
          liveUsageDate = quota.usageDate;
          liveReservedTokens = quota.reservedTokens;
          const ai = geminiFactory();
          if (!ai) {
            safeSend({
              type: "error",
              code: "GEMINI_UNAVAILABLE",
              message: "Live voice is unavailable right now because GEMINI_API_KEY is not configured."
            });
            clientWs.close(1011, "Gemini unavailable");
            cleanup();
            return;
          }
          isAuthenticated = true;
          const refreshMs = Math.max(3e4, Math.floor(quotaConfig.liveSessionTtlMs / 3));
          sessionHeartbeat = setInterval(() => {
            if (closed || !sessionSlotAcquired) return;
            void refreshLiveSessionSlot(sessionId, {
              config: quotaConfig,
              store: deps.quotaStore
            }).catch(() => {
            });
          }, refreshMs);
          if (typeof sessionHeartbeat.unref === "function") {
            sessionHeartbeat.unref();
          }
          sessionDurationTimeout = setTimeout(() => {
            if (closed) return;
            logStructured("INFO", "live_voice_max_duration_reached", {
              sessionId,
              uidHash: hashUidForLog(authedUid),
              maxDurationMs: quotaConfig.liveMaxSessionDurationMs
            });
            safeSend({
              type: "error",
              code: "SESSION_DURATION_LIMIT",
              message: "Live voice session reached its maximum length to protect your allowance. Tap to start a fresh session anytime."
            });
            clientWs.close(4408, "Max live session duration reached");
            cleanup();
          }, quotaConfig.liveMaxSessionDurationMs);
          if (typeof sessionDurationTimeout.unref === "function") {
            sessionDurationTimeout.unref();
          }
          const workspace = await getWorkspaceState(authedUid, authedEmail, authedName);
          const openTasks = workspace.tasks.filter((t) => t.status !== "COMPLETED" && t.status !== "ARCHIVED").slice(0, 10).map((t) => `${t.title} (${t.remainingMinutes}m, ${t.priority})`);
          const activeRoutineSummary = (workspace.routines ?? []).filter((r) => r.isActive).slice(0, 10).map((r) => `${r.title} at ${formatMinutesTo12h(r.startMinutes)} (${r.durationMinutes}m)`);
          const systemInstruction = [
            `You are Prioritize Live, a calm, proactive real-time voice planning partner for ${workspace.user.displayName}.`,
            `Today is ${activeTodayKey}. Active hours: ${formatMinutesTo12h(workspace.user.workStartMinutes)} to ${formatMinutesTo12h(workspace.user.workEndMinutes)}.`,
            workspace.user.careerTitle ? `Role: ${workspace.user.careerTitle}.` : "",
            activeRoutineSummary.length ? `Protected daily essentials & routines (never double-book over these unless asked): ${activeRoutineSummary.join("; ")}.` : "",
            openTasks.length ? `Current open tasks: ${openTasks.join("; ")}.` : "Current open tasks: none yet.",
            "Keep spoken answers concise, warm, and natural (1 to 3 sentences).",
            "When the user asks to add, book, or schedule a task, IMMEDIATELY call add_task (pass startTime in 24h HH:MM if they gave a time) and speak back the exact confirmed time from the tool result.",
            "When the user tells you their recurring daily rhythm (e.g. breakfast at 10:30 AM, workout at 8 AM, lunch at 3 PM), IMMEDIATELY call add_routine so it repeats automatically."
          ].filter(Boolean).join(" ");
          liveSession = await ai.live.connect({
            model: "gemini-3.8-live",
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: "Zephyr" }
                }
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              systemInstruction,
              tools: [{ functionDeclarations: liveVoiceTools }]
            },
            callbacks: {
              onopen: () => {
                liveSessionConnected = true;
                logStructured("INFO", "live_voice_connected", {
                  sessionId,
                  uidHash: hashUidForLog(authedUid)
                });
                safeSend({ type: "ready", displayName: workspace.user.displayName });
              },
              onmessage: async (serverMsg) => {
                if (closed) return;
                const usageTokens = serverMsg.usageMetadata?.totalTokenCount;
                if (typeof usageTokens === "number" && usageTokens > 0) {
                  liveReportedTokens = Math.max(liveReportedTokens, Math.round(usageTokens));
                  const remainingBudgetForCall = Math.max(
                    quotaConfig.liveInitialTokenReservation,
                    quotaConfig.dailyTokenLimit - quota.usedTokens
                  );
                  if (liveReportedTokens > remainingBudgetForCall) {
                    logStructured("WARNING", "live_voice_mid_session_token_cap", {
                      sessionId,
                      uidHash: hashUidForLog(authedUid),
                      liveReportedTokens,
                      remainingBudgetForCall
                    });
                    safeSend({
                      type: "error",
                      code: "AI_QUOTA_EXCEEDED",
                      message: "Daily AI usage allowance reached during this voice session. Your allowance resets at 00:00 UTC."
                    });
                    clientWs.close(4429, "Daily AI token limit reached");
                    cleanup();
                    return;
                  }
                }
                if (serverMsg.serverContent?.interrupted) {
                  safeSend({ type: "interrupted" });
                }
                const inputText = serverMsg.serverContent?.inputTranscription?.text;
                if (inputText) {
                  safeSend({ type: "inputTranscript", text: inputText });
                }
                const outputText = serverMsg.serverContent?.outputTranscription?.text;
                if (outputText) {
                  safeSend({ type: "outputTranscript", text: outputText });
                }
                const parts = serverMsg.serverContent?.modelTurn?.parts ?? [];
                for (const part of parts) {
                  if (part.inlineData?.data) {
                    safeSend({
                      type: "audio",
                      data: part.inlineData.data,
                      mimeType: part.inlineData.mimeType || "audio/pcm;rate=24000"
                    });
                  }
                }
                if (serverMsg.serverContent?.turnComplete) {
                  safeSend({ type: "turnComplete" });
                }
                if (serverMsg.toolCall?.functionCalls?.length && liveSession) {
                  const responses = [];
                  for (const fc of serverMsg.toolCall.functionCalls) {
                    const args = fc.args ?? {};
                    if (fc.name === "add_task") {
                      const title = typeof args.title === "string" && args.title.trim() ? args.title.trim().slice(0, 140) : "New Voice Task";
                      const estimateMinutes = Math.min(
                        240,
                        Math.max(15, Math.round(Number(args.estimateMinutes) || 30))
                      );
                      const validPriorities = /* @__PURE__ */ new Set(["LOW", "MEDIUM", "HIGH"]);
                      const priority = validPriorities.has(args.priority) ? args.priority : "MEDIUM";
                      const scheduleNow = args.scheduleNow !== false;
                      const rawDate = typeof args.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.dateKey.trim()) ? args.dateKey.trim() : activeTodayKey;
                      const rawStartTime = typeof args.startTime === "string" && /^\d{1,2}:\d{2}$/.test(args.startTime.trim()) ? args.startTime.trim().split(":").map((p) => p.padStart(2, "0")).join(":") : void 0;
                      try {
                        const created = await createTaskInDb(authedUid, {
                          title,
                          notes: "Booked via Prioritize Live Voice",
                          priority,
                          estimateMinutes,
                          splittable: false,
                          minChunkMinutes: 30,
                          deadlineKind: "LOCAL_DATE_EOD",
                          dueLocalDate: rawDate,
                          scheduleNow,
                          dateKey: rawDate,
                          scheduledDateKey: rawDate,
                          preferredStartTime: rawStartTime
                        });
                        if ("error" in created) {
                          responses.push({
                            id: fc.id,
                            name: fc.name,
                            response: { ok: false, error: created.error }
                          });
                        } else {
                          const timeNote = created.data.scheduledStartLabel ? ` at ${created.data.scheduledStartLabel}` : "";
                          safeSend({
                            type: "workspace_updated",
                            summary: `Booked "${title}" (${estimateMinutes}m)${timeNote}`
                          });
                          responses.push({
                            id: fc.id,
                            name: fc.name,
                            response: {
                              ok: true,
                              title,
                              estimateMinutes,
                              placedOnTimeline: created.data.placed,
                              scheduledStart: created.data.scheduledStartLabel,
                              conflictNote: created.data.conflictNote
                            }
                          });
                        }
                      } catch {
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: {
                            ok: false,
                            error: "Could not save task right now"
                          }
                        });
                      }
                    } else if (fc.name === "add_routine") {
                      const title = typeof args.title === "string" && args.title.trim() ? args.title.trim().slice(0, 120) : "Daily Routine";
                      const rawStart = typeof args.startTime === "string" && /^\d{1,2}:\d{2}$/.test(args.startTime.trim()) ? args.startTime.trim().split(":").map((p) => p.padStart(2, "0")).join(":") : "09:00";
                      const startMinutes = parseHHMMToMinutes(rawStart);
                      const durationMinutes = Math.min(
                        240,
                        Math.max(15, Math.round(Number(args.durationMinutes) || 30))
                      );
                      const validCats = /* @__PURE__ */ new Set([
                        "WORKOUT",
                        "DEEP_WORK",
                        "BUSINESS",
                        "CREATIVE",
                        "MEAL",
                        "WIND_DOWN",
                        "MEETING",
                        "OTHER"
                      ]);
                      const category = validCats.has(args.category) ? args.category : "OTHER";
                      const rawDays = Array.isArray(args.daysOfWeek) ? args.daysOfWeek.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6];
                      const daysOfWeek = rawDays.length > 0 ? rawDays : [0, 1, 2, 3, 4, 5, 6];
                      try {
                        const created = await createRoutineInDb(authedUid, {
                          title,
                          kind: category === "MEAL" || category === "WORKOUT" || category === "WIND_DOWN" ? "EVENT" : "TASK",
                          category,
                          startMinutes,
                          durationMinutes,
                          daysOfWeek,
                          alarmEnabled: true,
                          warnBeforeMinutes: 5,
                          isActive: true,
                          sortOrder: 0
                        });
                        const label = formatMinutesTo12h(created.startMinutes);
                        safeSend({
                          type: "workspace_updated",
                          summary: `Saved daily routine "${created.title}" at ${label}`
                        });
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: {
                            ok: true,
                            title: created.title,
                            startTime: label,
                            durationMinutes: created.durationMinutes
                          }
                        });
                      } catch {
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: {
                            ok: false,
                            error: "Could not save routine right now"
                          }
                        });
                      }
                    } else if (fc.name === "list_today_tasks") {
                      try {
                        const fresh = await getWorkspaceState(authedUid, authedEmail, authedName);
                        const active = fresh.tasks.filter((t) => t.status !== "COMPLETED" && t.status !== "ARCHIVED").slice(0, 12).map((t) => ({
                          title: t.title,
                          status: t.status,
                          remainingMinutes: t.remainingMinutes,
                          priority: t.priority
                        }));
                        const routines = (fresh.routines ?? []).filter((r) => r.isActive).slice(0, 10).map((r) => ({
                          title: r.title,
                          startTime: formatMinutesTo12h(r.startMinutes),
                          durationMinutes: r.durationMinutes
                        }));
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: { tasks: active, routines, count: active.length }
                        });
                      } catch {
                        responses.push({
                          id: fc.id,
                          name: fc.name,
                          response: { tasks: [], routines: [], count: 0 }
                        });
                      }
                    }
                  }
                  if (responses.length > 0) {
                    try {
                      liveSession.sendToolResponse({ functionResponses: responses });
                    } catch {
                    }
                  }
                }
              },
              onerror: (err) => {
                const errMsg = err && typeof err === "object" && "message" in err ? String(err.message) : "Live voice connection error.";
                logStructured("ERROR", "live_voice_upstream_error", {
                  sessionId,
                  uidHash: hashUidForLog(authedUid)
                });
                safeSend({ type: "error", message: errMsg });
              },
              onclose: () => {
                if (!closed) {
                  safeSend({ type: "closed" });
                  clientWs.close();
                  cleanup();
                }
              }
            }
          });
        } catch (err) {
          clearTimeout(authTimeout);
          logStructured("WARNING", "live_voice_auth_failed", {
            sessionId,
            uidHash: hashUidForLog(authedUid),
            code: err?.code ?? "auth_or_connect_error"
          });
          safeSend({
            type: "error",
            code: "AUTH_FAILED",
            message: "Could not start live voice session. Please verify you are signed in and try again."
          });
          clientWs.close(4001, "Auth or connect failed");
          cleanup();
        }
        return;
      }
      if (!liveSession) return;
      if (msg.type === "audio" && typeof msg.data === "string" && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: "audio/pcm;rate=16000"
            }
          });
        } catch {
        }
      } else if (msg.type === "text" && typeof msg.text === "string" && msg.text.trim()) {
        try {
          liveSession.sendRealtimeInput({
            text: msg.text.trim().slice(0, 800)
          });
        } catch {
        }
      }
    });
  });
  return wss;
}

// src/server/accountDeletion.ts
import crypto3 from "crypto";
import Stripe2 from "stripe";
function hashUid(uid) {
  return crypto3.createHash("sha256").update(uid).digest("hex").slice(0, 12);
}
function logDeletionEvent(uid, outcome, code) {
  console.log(
    JSON.stringify({
      event: "account_deletion",
      uidHash: hashUid(uid),
      outcome,
      ...code ? { code } : {}
    })
  );
}
function getMaxAuthAgeSeconds(env = process.env) {
  const raw = env.ACCOUNT_DELETE_MAX_AUTH_AGE_SECONDS?.trim();
  if (!raw) return 300;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 30 ? parsed : 300;
}
function isAuthRecent(authTimeSeconds, maxAgeSeconds, nowMs = Date.now()) {
  if (typeof authTimeSeconds !== "number" || !Number.isFinite(authTimeSeconds)) {
    return false;
  }
  const nowSeconds = Math.floor(nowMs / 1e3);
  const ageSeconds = nowSeconds - authTimeSeconds;
  return ageSeconds >= -60 && ageSeconds <= maxAgeSeconds;
}
function isIgnorableStripeCancelError(err) {
  const code = err?.code;
  const statusCode = err?.statusCode;
  const message = (err instanceof Error ? err.message : "").toLowerCase();
  return code === "resource_missing" || statusCode === 404 || message.includes("already canceled") || message.includes("no such subscription");
}
function isFirebaseUserNotFound(err) {
  const code = err?.code;
  return code === "auth/user-not-found";
}
function createDefaultAccountDeletionDeps() {
  return {
    getBillingRecord: getUserBillingRecord,
    isStripeConfigured: () => Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    cancelStripeSubscription: async (subscriptionId) => {
      const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (!secretKey) return;
      const stripe = new Stripe2(secretKey);
      const sub = await stripe.subscriptions.retrieve(subscriptionId);
      if (sub.status === "canceled") return;
      await stripe.subscriptions.cancel(subscriptionId);
    },
    revokeRefreshTokens: (uid) => adminAuth.revokeRefreshTokens(uid),
    deleteDatabaseData: (uid) => deleteUserAccountData(uid),
    deleteFirebaseUser: (uid) => adminAuth.deleteUser(uid)
  };
}
async function executeAccountDeletion(params, deps = createDefaultAccountDeletionDeps()) {
  const maxAge = params.maxAuthAgeSeconds ?? getMaxAuthAgeSeconds();
  if (!isAuthRecent(params.authTime, maxAge, params.nowMs)) {
    logDeletionEvent(params.uid, "denied", "RECENT_AUTH_REQUIRED");
    return {
      ok: false,
      status: 403,
      code: "RECENT_AUTH_REQUIRED",
      error: "For your security, please sign in again before permanently deleting your account."
    };
  }
  let billingRecord;
  try {
    billingRecord = await deps.getBillingRecord(params.uid);
  } catch (err) {
    console.error("Account deletion failed while reading billing state:", err.message);
    logDeletionEvent(params.uid, "failed", "BILLING_LOOKUP_FAILED");
    return {
      ok: false,
      status: 500,
      code: "BILLING_LOOKUP_FAILED",
      error: "Unable to verify subscription status before deleting your account. Please try again."
    };
  }
  let stripeCanceled = false;
  const subId = billingRecord?.stripeSubscriptionId?.trim();
  const hasPotentiallyActiveSub = Boolean(subId) && billingRecord?.subscriptionStatus !== "canceled" && billingRecord?.subscriptionStatus !== "inactive";
  if (subId && hasPotentiallyActiveSub) {
    if (!deps.isStripeConfigured()) {
      logDeletionEvent(params.uid, "aborted", "STRIPE_CANCELLATION_UNAVAILABLE");
      return {
        ok: false,
        status: 503,
        code: "STRIPE_CANCELLATION_UNAVAILABLE",
        error: "Active subscription cancellation is temporarily unavailable. Account deletion aborted so you are not billed after deletion."
      };
    }
    try {
      await deps.cancelStripeSubscription(subId);
      stripeCanceled = true;
    } catch (err) {
      if (isIgnorableStripeCancelError(err)) {
        stripeCanceled = true;
      } else {
        console.error("Stripe cancellation failed during account deletion:", err.message);
        logDeletionEvent(params.uid, "aborted", "STRIPE_CANCEL_FAILED");
        return {
          ok: false,
          status: 502,
          code: "STRIPE_CANCEL_FAILED",
          error: "Could not cancel your active subscription right now. Account deletion was aborted to prevent continued billing."
        };
      }
    }
  }
  try {
    await deps.revokeRefreshTokens(params.uid);
  } catch (err) {
    if (!isFirebaseUserNotFound(err)) {
      console.error("Token revocation failed during account deletion:", err.message);
      logDeletionEvent(params.uid, "failed", "AUTH_REVOKE_FAILED");
      return {
        ok: false,
        status: 502,
        code: "AUTH_REVOKE_FAILED",
        error: "Unable to revoke active login sessions right now. Please try again."
      };
    }
  }
  try {
    await deps.deleteDatabaseData(params.uid);
  } catch (err) {
    console.error("Database deletion failed during account deletion:", err.message);
    logDeletionEvent(params.uid, "failed", "DB_DELETE_FAILED");
    return {
      ok: false,
      status: 500,
      code: "DB_DELETE_FAILED",
      error: "Could not remove account data right now. Please try again."
    };
  }
  try {
    await deps.deleteFirebaseUser(params.uid);
  } catch (err) {
    if (!isFirebaseUserNotFound(err)) {
      console.error(
        "CRITICAL: PostgreSQL data deleted but Firebase Auth deleteUser failed:",
        err.message
      );
      logDeletionEvent(params.uid, "partial_failure", "PARTIAL_DELETION_AUTH_CLEANUP_FAILED");
      return {
        ok: false,
        status: 500,
        code: "PARTIAL_DELETION_AUTH_CLEANUP_FAILED",
        error: "Your workspace data was removed, but final login account cleanup encountered an error. Please contact support or retry shortly."
      };
    }
  }
  logDeletionEvent(params.uid, "completed");
  return {
    ok: true,
    status: 200,
    deleted: true,
    stripeCanceled,
    authDeleted: true
  };
}
function createAccountDeletionHandler(deps = createDefaultAccountDeletionDeps()) {
  return async (req, res) => {
    const uid = req.user?.uid;
    if (!uid) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    const result = await executeAccountDeletion(
      {
        uid,
        authTime: req.user?.auth_time
      },
      deps
    );
    if (!result.ok) {
      return res.status(result.status).json({
        error: result.error,
        code: result.code
      });
    }
    return res.status(200).json({
      deleted: true,
      stripeCanceled: result.stripeCanceled ?? false,
      authDeleted: result.authDeleted ?? true
    });
  };
}

// src/server/pushScheduler.ts
import crypto4 from "crypto";
var VapidConfigurationError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "VapidConfigurationError";
  }
};
var SchedulerConfigurationError = class extends Error {
  constructor(message) {
    super(message);
    this.name = "SchedulerConfigurationError";
  }
};
function initializeVapidConfig(env, webpushLib) {
  const isProduction = env.NODE_ENV === "production";
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() || "";
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() || "";
  const subject = env.VAPID_SUBJECT?.trim() || "mailto:reminders@prioritize.day";
  const hasPublic = Boolean(publicKey);
  const hasPrivate = Boolean(privateKey);
  if (isProduction) {
    if (hasPublic !== hasPrivate) {
      throw new VapidConfigurationError(
        "Incomplete Web Push VAPID configuration: both VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must be configured together."
      );
    }
    if (!hasPublic && !hasPrivate) {
      console.warn(
        JSON.stringify({
          severity: "WARNING",
          event: "vapid_disabled_in_production",
          message: "VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not set; Web Push endpoints will return 503 safely until configured."
        })
      );
      return {
        configured: false,
        publicKey: null,
        subject,
        isEphemeralDevKey: false
      };
    }
    try {
      webpushLib.setVapidDetails(subject, publicKey, privateKey);
    } catch {
      throw new VapidConfigurationError(
        "Invalid production Web Push VAPID configuration: verify VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT."
      );
    }
    return {
      configured: true,
      publicKey,
      subject,
      isEphemeralDevKey: false
    };
  }
  if (hasPublic && hasPrivate) {
    try {
      webpushLib.setVapidDetails(subject, publicKey, privateKey);
      return {
        configured: true,
        publicKey,
        subject,
        isEphemeralDevKey: false
      };
    } catch {
    }
  }
  const fallbackSubject = subject.startsWith("mailto:") || subject.startsWith("https://") ? subject : "mailto:reminders@prioritize.day";
  const generated = webpushLib.generateVAPIDKeys();
  webpushLib.setVapidDetails(fallbackSubject, generated.publicKey, generated.privateKey);
  console.warn(
    JSON.stringify({
      level: "warn",
      event: "vapid_ephemeral_dev_keys_generated",
      reason: hasPublic || hasPrivate ? "invalid_or_incomplete_dev_keys" : "missing_dev_keys",
      message: "Using temporary in-memory VAPID keys in development. Set persistent VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY before deploying."
    })
  );
  return {
    configured: true,
    publicKey: generated.publicKey,
    subject: fallbackSubject,
    isEphemeralDevKey: true
  };
}
function shouldRunInProcessScheduler(env = process.env) {
  if (env.NODE_ENV === "production") {
    return false;
  }
  return env.ENABLE_DEV_IN_PROCESS_SCHEDULER?.trim().toLowerCase() === "true";
}
function validateProductionSchedulerConfig(env = process.env) {
  const cronSecret = env.CRON_SECRET?.trim() || "";
  const oidcAudience = env.SCHEDULER_OIDC_AUDIENCE?.trim() || "";
  const oidcEmail = env.SCHEDULER_SERVICE_ACCOUNT_EMAIL?.trim() || "";
  const cronSecretConfigured = cronSecret.length >= 16;
  const oidcConfigured = Boolean(oidcAudience && oidcEmail);
  if (env.NODE_ENV === "production") {
    if (cronSecret && !cronSecretConfigured) {
      throw new SchedulerConfigurationError(
        "Production CRON_SECRET is too short; provide a high-entropy secret of at least 16 characters."
      );
    }
    if (Boolean(oidcAudience) !== Boolean(oidcEmail)) {
      throw new SchedulerConfigurationError(
        "Incomplete production OIDC scheduler configuration: set both SCHEDULER_OIDC_AUDIENCE and SCHEDULER_SERVICE_ACCOUNT_EMAIL."
      );
    }
  }
  return { cronSecretConfigured, oidcConfigured };
}
function readHeaderString(req, name) {
  const raw = req.header(name);
  if (Array.isArray(raw)) return raw[0]?.trim() || "";
  return raw?.trim() || "";
}
var cachedOAuthClient = null;
async function defaultVerifyGoogleOidcToken(token, expectedAudience) {
  if (!cachedOAuthClient) {
    const { OAuth2Client } = await import("google-auth-library");
    cachedOAuthClient = new OAuth2Client();
  }
  const ticket = await cachedOAuthClient.verifyIdToken({
    idToken: token,
    audience: expectedAudience
  });
  const payload = ticket.getPayload();
  return {
    email: payload?.email,
    email_verified: payload?.email_verified
  };
}
async function verifySchedulerRequest(req, env = process.env, deps) {
  const expectedSecret = env.CRON_SECRET?.trim() || "";
  const oidcAudience = env.SCHEDULER_OIDC_AUDIENCE?.trim() || "";
  const oidcEmail = env.SCHEDULER_SERVICE_ACCOUNT_EMAIL?.trim().toLowerCase() || "";
  const hasSecret = expectedSecret.length > 0;
  const hasOidc = Boolean(oidcAudience && oidcEmail);
  if (!hasSecret && !hasOidc) {
    return {
      ok: false,
      status: 503,
      error: "Alarm dispatch authentication is not configured on this server."
    };
  }
  const authHeader = readHeaderString(req, "authorization");
  if (hasOidc && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    const verifier = deps?.verifyOidcToken ?? defaultVerifyGoogleOidcToken;
    if (token) {
      try {
        const claims = await verifier(token, oidcAudience);
        const tokenEmail = claims.email?.trim().toLowerCase();
        if (tokenEmail === oidcEmail && claims.email_verified !== false) {
          return { ok: true, status: 200, method: "oidc" };
        }
      } catch {
      }
    }
    return { ok: false, status: 401, error: "Unauthorized dispatch trigger" };
  }
  if (hasSecret) {
    const provided = readHeaderString(req, "x-cron-secret");
    if (!provided) {
      return { ok: false, status: 401, error: "Unauthorized dispatch trigger" };
    }
    const a = Buffer.from(expectedSecret, "utf8");
    const b = Buffer.from(provided, "utf8");
    if (a.length === b.length && crypto4.timingSafeEqual(a, b)) {
      return { ok: true, status: 200, method: "cron_secret" };
    }
  }
  return { ok: false, status: 401, error: "Unauthorized dispatch trigger" };
}
function getPushHttpStatusCode(err) {
  if (err && typeof err === "object" && "statusCode" in err) {
    const statusCode = err.statusCode;
    if (typeof statusCode === "number") return statusCode;
  }
  return void 0;
}
function createAutopilotDispatcher(deps) {
  return async () => {
    const metrics = {
      evaluatedTargets: 0,
      claimedSlots: 0,
      sentCount: 0,
      failedCount: 0,
      prunedSubscriptions: 0
    };
    try {
      const targets = await deps.getAllTargets();
      metrics.evaluatedTargets = targets.length;
      if (targets.length === 0) return metrics;
      const now = deps.nowProvider ? deps.nowProvider() : /* @__PURE__ */ new Date();
      for (const target of targets) {
        const tz = target.user.ianaTimezone || "UTC";
        let localMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
        let localDow = now.getUTCDay();
        let dateStamp = now.toISOString().slice(0, 10);
        try {
          const parts = new Intl.DateTimeFormat("en-US", {
            timeZone: tz,
            hour12: false,
            weekday: "short",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
          }).formatToParts(now);
          const getPart = (t) => parts.find((p) => p.type === t)?.value ?? "";
          const h = Number(getPart("hour")) % 24;
          const m = Number(getPart("minute"));
          if (Number.isFinite(h) && Number.isFinite(m)) {
            localMinutes = h * 60 + m;
          }
          const wdMap = {
            Sun: 0,
            Mon: 1,
            Tue: 2,
            Wed: 3,
            Thu: 4,
            Fri: 5,
            Sat: 6
          };
          const wd = wdMap[getPart("weekday")];
          if (wd !== void 0) localDow = wd;
          dateStamp = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
        } catch {
        }
        for (const r of target.routines) {
          if (!r.daysOfWeek.includes(localDow)) continue;
          if (r.startMinutes !== localMinutes) continue;
          const claimed = await deps.claimSlot(target.user.uid, `routine:${r.id}`, dateStamp);
          if (!claimed) continue;
          metrics.claimedSlots += 1;
          for (const sub of target.subscriptions) {
            try {
              await deps.sendPush(
                { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
                JSON.stringify({
                  title: `Time to start: ${r.title}`,
                  body: `Your ${r.durationMinutes}m timetable slot is live now. Tap to begin.`
                })
              );
              metrics.sentCount += 1;
            } catch (pushErr) {
              metrics.failedCount += 1;
              const statusCode = getPushHttpStatusCode(pushErr);
              if (statusCode === 404 || statusCode === 410) {
                try {
                  await deps.deleteExpiredSubscription(sub.id);
                  metrics.prunedSubscriptions += 1;
                } catch {
                }
              }
              console.warn(
                JSON.stringify({
                  level: "warn",
                  event: "push_dispatch_delivery_failed",
                  statusCode: statusCode ?? "unknown",
                  pruned: statusCode === 404 || statusCode === 410
                })
              );
            }
          }
        }
      }
    } catch (err) {
      console.error(
        JSON.stringify({
          level: "error",
          event: "push_dispatch_cycle_failed",
          code: err?.code ?? "unknown",
          message: err instanceof Error ? err.message : "Unknown error"
        })
      );
    }
    if (metrics.claimedSlots > 0 || metrics.failedCount > 0) {
      console.log(
        JSON.stringify({
          event: "push_dispatch_summary",
          ...metrics
        })
      );
    }
    return metrics;
  };
}

// src/server/envConfig.ts
var EnvironmentConfigurationError = class extends Error {
  constructor(issues) {
    super(`Invalid runtime environment configuration: ${issues.join(" | ")}`);
    this.name = "EnvironmentConfigurationError";
    this.issues = issues;
  }
};
function validateRuntimeEnvironment(env = process.env, options) {
  const issues = [];
  const warnings = [];
  const nodeEnv = (env.NODE_ENV || "development").trim();
  const isProduction = nodeEnv === "production";
  const rawPort = env.PORT?.trim();
  let parsedPort = 3e3;
  if (rawPort) {
    const parsed = Number.parseInt(rawPort, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      issues.push("PORT must be an integer between 1 and 65535.");
    } else {
      parsedPort = parsed;
    }
  }
  const rawDevPort = env.DEV_PORT?.trim();
  let devPort = 3e3;
  if (!isProduction && rawDevPort) {
    const parsedDev = Number.parseInt(rawDevPort, 10);
    if (!Number.isInteger(parsedDev) || parsedDev < 1 || parsedDev > 65535) {
      issues.push("DEV_PORT must be an integer between 1 and 65535.");
    } else {
      devPort = parsedDev;
    }
  }
  const port = isProduction ? parsedPort : devPort;
  const rawAppUrl = env.APP_URL?.trim() || "";
  let normalizedAppUrl = null;
  if (rawAppUrl) {
    try {
      const parsed = new URL(rawAppUrl);
      if (isProduction && parsed.protocol !== "https:") {
        issues.push("APP_URL must use https:// in production.");
      } else if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        issues.push("APP_URL must use http:// or https://.");
      } else {
        normalizedAppUrl = parsed.origin;
      }
    } catch {
      issues.push("APP_URL must be a valid absolute URL.");
    }
  } else if (isProduction) {
    warnings.push(
      "APP_URL is not set in production; same-host origin matching remains active while cross-origin allowlisting requires APP_URL or CORS_ALLOWED_ORIGINS."
    );
  }
  const rawCors = env.CORS_ALLOWED_ORIGINS?.trim() || "";
  if (rawCors) {
    for (const entry of rawCors.split(",")) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      if (trimmed === "*") {
        issues.push('CORS_ALLOWED_ORIGINS must not contain wildcard "*".');
        continue;
      }
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:" && parsed.protocol !== "capacitor:") {
          issues.push(`Unsupported origin protocol in CORS_ALLOWED_ORIGINS.`);
        }
      } catch {
        issues.push("CORS_ALLOWED_ORIGINS contains an invalid URL entry.");
      }
    }
  }
  let dbConfig = null;
  try {
    dbConfig = resolveDatabaseConnectionConfig(env, { role: "runtime" });
    if (isProduction && env.SQL_ADMIN_USER?.trim() && env.SQL_USER?.trim() && env.SQL_ADMIN_USER.trim() === env.SQL_USER.trim()) {
      warnings.push(
        "SQL_USER matches SQL_ADMIN_USER in production; use a separate least-privilege runtime role."
      );
    }
  } catch (err) {
    const dbMessage = err instanceof Error ? err.message : "Invalid PostgreSQL runtime configuration.";
    if (isProduction) {
      issues.push(dbMessage);
    } else {
      warnings.push(
        `${dbMessage} Database-backed API routes and /readyz will return 503 until SQL_* variables are set.`
      );
    }
  }
  let scheduler = { cronSecretConfigured: false, oidcConfigured: false };
  try {
    scheduler = validateProductionSchedulerConfig(env);
    if (isProduction && !scheduler.cronSecretConfigured && !scheduler.oidcConfigured) {
      warnings.push(
        "CRON_SECRET / Cloud Scheduler OIDC auth is not configured; POST /api/internal/dispatch-alarms will return 503 safely."
      );
    }
  } catch (err) {
    issues.push(err instanceof Error ? err.message : "Invalid scheduler configuration.");
  }
  const geminiConfigured = Boolean(env.GEMINI_API_KEY?.trim());
  const stripeConfigured = Boolean(env.STRIPE_SECRET_KEY?.trim());
  const stripeWebhooksConfigured = Boolean(
    stripeConfigured && env.STRIPE_WEBHOOK_SECRET?.trim()
  );
  if (!geminiConfigured) {
    warnings.push("GEMINI_API_KEY is not set; AI endpoints will return 503 safely.");
  }
  if (stripeConfigured && !stripeWebhooksConfigured) {
    warnings.push(
      "STRIPE_SECRET_KEY is set without STRIPE_WEBHOOK_SECRET; Stripe webhook events will return 503."
    );
  }
  if (!stripeConfigured) {
    warnings.push("STRIPE_SECRET_KEY is not set; paid checkout routes will return 503 safely.");
  }
  const firebaseProjectId = env.FIREBASE_PROJECT_ID?.trim() || options?.fallbackFirebaseProjectId || null;
  if (!firebaseProjectId) {
    issues.push("Firebase project ID is missing (set FIREBASE_PROJECT_ID or firebase-applet-config.json).");
  }
  if (issues.length > 0 || isProduction && !dbConfig) {
    throw new EnvironmentConfigurationError(issues);
  }
  const enforceHttps = isProduction && (env.ENFORCE_HTTPS?.trim().toLowerCase() ?? "true") !== "false";
  const canonicalHostRedirect = isProduction && env.CANONICAL_HOST_REDIRECT?.trim().toLowerCase() === "true";
  if (canonicalHostRedirect && !normalizedAppUrl) {
    warnings.push(
      "CANONICAL_HOST_REDIRECT=true has no effect until APP_URL is configured with your canonical https:// domain."
    );
  }
  const securityContact = env.SECURITY_CONTACT_EMAIL?.trim() || env.VAPID_SUBJECT?.trim() || null;
  const allowedOrigins = buildAllowedOrigins(env);
  const aiQuota = loadAiQuotaConfig(env);
  const summary = {
    nodeEnv,
    isProduction,
    port,
    appUrl: normalizedAppUrl,
    enforceHttps,
    canonicalHostRedirect,
    allowedOriginsCount: allowedOrigins.size,
    database: dbConfig ? {
      database: dbConfig.database,
      hostType: dbConfig.isUnixSocket ? "unix_socket" : "tcp",
      tlsEnabled: Boolean(dbConfig.ssl),
      poolMax: dbConfig.max,
      idleTimeoutMillis: dbConfig.idleTimeoutMillis,
      connectionTimeoutMillis: dbConfig.connectionTimeoutMillis
    } : {
      database: env.SQL_DB_NAME?.trim() || "unconfigured",
      hostType: "tcp",
      tlsEnabled: false,
      poolMax: 5,
      idleTimeoutMillis: 3e4,
      connectionTimeoutMillis: 1e4
    },
    integrations: {
      geminiConfigured,
      stripeConfigured,
      stripeWebhooksConfigured,
      scheduler,
      firebaseProjectId
    },
    aiQuota,
    warnings
  };
  return {
    isProduction,
    port,
    appUrl: normalizedAppUrl,
    enforceHttps,
    canonicalHostRedirect,
    securityContact,
    allowedOrigins,
    dbConfig,
    aiQuota,
    summary
  };
}

// server.ts
var webpush = webpushModule.default ?? webpushModule;
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var rateLimiter = createRateLimiter();
var rateLimit = rateLimiter.limit;
function resolveProductionDistPath() {
  const candidates = [
    path.resolve(__dirname, "../dist"),
    path.resolve(__dirname, "dist"),
    path.resolve(process.cwd(), "dist")
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "index.html"))) {
      return candidate;
    }
  }
  return path.resolve(process.cwd(), "dist");
}
async function startServer() {
  const runtimeConfig = validateRuntimeEnvironment(process.env, {
    fallbackFirebaseProjectId: firebase_applet_config_default2.projectId
  });
  const vapidConfig = initializeVapidConfig(process.env, webpush);
  const isProduction = runtimeConfig.isProduction;
  const PORT = runtimeConfig.port;
  const allowedOrigins = runtimeConfig.allowedOrigins;
  let shuttingDown = false;
  const app = express();
  app.set("trust proxy", 1);
  const { healthz, readyz } = createHealthHandlers({
    checkDatabase: () => checkDatabaseReadiness(),
    isShuttingDown: () => shuttingDown
  });
  app.get("/healthz", healthz);
  app.get("/readyz", readyz);
  app.use(
    createHttpsAndCanonicalRedirectMiddleware({
      isProduction,
      appUrl: runtimeConfig.appUrl,
      enforceHttps: runtimeConfig.enforceHttps,
      canonicalHostRedirect: runtimeConfig.canonicalHostRedirect
    })
  );
  app.use(createHelmetMiddleware(isProduction));
  app.use(createPermissionsPolicyMiddleware());
  app.post(
    "/api/billing/webhook",
    express.raw({ type: "application/json", limit: "256kb" }),
    createStripeWebhookHandler()
  );
  app.use("/api", createCorsMiddleware(allowedOrigins));
  app.use(express.json({ limit: "64kb" }));
  app.use("/api", (req, res, next) => {
    const correlationId = crypto5.randomUUID().slice(0, 8);
    const start = Date.now();
    res.setHeader("X-Correlation-Id", correlationId);
    res.setHeader("Cache-Control", "no-store, private");
    res.setHeader("Pragma", "no-cache");
    res.on("finish", () => {
      const severity = res.statusCode >= 500 ? "ERROR" : res.statusCode >= 400 ? "WARNING" : "INFO";
      logStructured(severity, "http_request", {
        cid: correlationId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        latencyMs: Date.now() - start
      });
    });
    next();
  });
  app.get("/api/health", (_req, res) => {
    res.json({ ok: !shuttingDown, service: "prioritize-2.0" });
  });
  app.get("/api/push/vapid-public-key", (_req, res) => {
    if (!vapidConfig.configured || !vapidConfig.publicKey) {
      return res.status(503).json({
        configured: false,
        publicKey: null,
        error: "Web Push notifications are not configured on this server."
      });
    }
    res.json({ configured: true, publicKey: vapidConfig.publicKey });
  });
  const jarvisTools = [
    {
      name: "create_task",
      description: "Propose scheduling a one-off task on the user timeline.",
      parameters: {
        type: Type2.OBJECT,
        properties: {
          title: { type: Type2.STRING, description: "Clear short task title." },
          estimateMinutes: { type: Type2.INTEGER, description: "Duration in minutes (10 to 480)." },
          priority: { type: Type2.STRING, description: "One of LOW, MEDIUM, HIGH." },
          dateKey: { type: Type2.STRING, description: "Target local date YYYY-MM-DD." },
          preferredStartTime: { type: Type2.STRING, description: "Optional 24h HH:MM start time." },
          scheduleNow: { type: Type2.BOOLEAN, description: "True to place on timeline immediately." }
        },
        required: ["title", "estimateMinutes"]
      }
    },
    {
      name: "add_routine",
      description: "Propose a repeating timetable slot with alarms (workout, deep work, meal, music, wind down).",
      parameters: {
        type: Type2.OBJECT,
        properties: {
          title: { type: Type2.STRING, description: "Routine title." },
          kind: { type: Type2.STRING, description: "TASK or EVENT." },
          category: {
            type: Type2.STRING,
            description: "One of WORKOUT, DEEP_WORK, BUSINESS, CREATIVE, MEAL, WIND_DOWN, MEETING, OTHER."
          },
          startMinutes: { type: Type2.INTEGER, description: "Minutes from midnight (0 to 1435)." },
          durationMinutes: { type: Type2.INTEGER, description: "Duration in minutes (10 to 480)." },
          daysOfWeek: {
            type: Type2.ARRAY,
            items: { type: Type2.INTEGER },
            description: "Days of week 0 (Sun) through 6 (Sat)."
          },
          alarmEnabled: { type: Type2.BOOLEAN, description: "True to ring start alarm." }
        },
        required: ["title", "startMinutes", "durationMinutes"]
      }
    },
    {
      name: "add_habit",
      description: "Propose a lightweight daily habit to track streaks.",
      parameters: {
        type: Type2.OBJECT,
        properties: {
          title: { type: Type2.STRING, description: "Short habit name." },
          category: {
            type: Type2.STRING,
            description: "One of HEALTH, FITNESS, FOCUS, CREATIVE, MINDFUL, OTHER."
          },
          daysOfWeek: {
            type: Type2.ARRAY,
            items: { type: Type2.INTEGER },
            description: "Days of week 0 (Sun) through 6 (Sat)."
          },
          targetPerDay: { type: Type2.INTEGER, description: "Usually 1." }
        },
        required: ["title"]
      }
    },
    {
      name: "save_rule",
      description: "Save a personal scheduling rule or preference so Prioritize remembers it.",
      parameters: {
        type: Type2.OBJECT,
        properties: {
          text: { type: Type2.STRING, description: "Plain-English rule." },
          category: { type: Type2.STRING, description: "One of RHYTHM, BOUNDARY, FOCUS, GOAL." }
        },
        required: ["text"]
      }
    },
    {
      name: "trigger_recovery",
      description: "Propose opening the calm schedule recovery tool when the user is running behind or overloaded.",
      parameters: {
        type: Type2.OBJECT,
        properties: {
          reason: { type: Type2.STRING, description: "Short reason for adjusting today." },
          extraMinutes: { type: Type2.INTEGER, description: "Extra minutes needed (15 to 180)." }
        },
        required: ["reason"]
      }
    }
  ];
  app.post(
    "/api/jarvis/command",
    requireAuth,
    requirePro,
    rateLimit(10, 6e4, "jarvis-burst"),
    async (req, res) => {
      const parsed = JarvisCommandSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Please type a clear command first." });
      }
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: "Jarvis AI is unavailable right now because GEMINI_API_KEY is not configured."
        });
      }
      const uid = req.user.uid;
      const quotaConfig = loadAiQuotaConfig();
      let reservationId;
      let usageDate = "";
      let reservedTokens = 0;
      try {
        const email = req.user.email || `${uid}@prioritize.day`;
        const name = typeof req.user.name === "string" ? req.user.name : void 0;
        const workspace = await getWorkspaceState(uid, email, name);
        const { message, todayKey, history = [] } = parsed.data;
        const openTasks = workspace.tasks.filter((t) => t.status !== "COMPLETED" && t.status !== "ARCHIVED").slice(0, 12).map((t) => `${t.title} (${t.remainingMinutes}m, ${t.priority})`);
        const activeRoutines = (workspace.routines ?? []).filter((r) => r.isActive).slice(0, 12).map((r) => `${r.title} at ${formatMinutesTo12h(r.startMinutes)} (${r.durationMinutes}m)`);
        const activeHabits = (workspace.habits ?? []).filter((h) => h.isActive).slice(0, 10).map((h) => h.title);
        const savedRules = (workspace.memoryFacts ?? []).slice(0, 15).map((f) => f.text);
        const recentSessions = (workspace.focusSessions ?? []).slice(0, 8).map(
          (s) => `${s.title}: planned ${s.plannedMinutes}m, actual ${s.actualMinutes}m (${s.outcome}, ${s.energyAfter})`
        );
        const contextSummary = [
          `Today's local date: ${todayKey}`,
          `User: ${workspace.user.displayName}${workspace.user.careerTitle ? ` (${workspace.user.careerTitle})` : ""}`,
          `Wake/Sleep: ${formatMinutesTo12h(workspace.user.wakeMinutes ?? 450)} to ${formatMinutesTo12h(workspace.user.sleepMinutes ?? 1380)}`,
          `Active hours: ${formatMinutesTo12h(workspace.user.workStartMinutes)} to ${formatMinutesTo12h(workspace.user.workEndMinutes)}`,
          openTasks.length ? `Open tasks:
- ${openTasks.join("\n- ")}` : "Open tasks: none",
          activeRoutines.length ? `Repeating timetable:
- ${activeRoutines.join("\n- ")}` : "",
          activeHabits.length ? `Daily habits: ${activeHabits.join(", ")}` : "",
          savedRules.length ? `Personal rules:
- ${savedRules.join("\n- ")}` : "",
          recentSessions.length ? `Recent focus sessions:
- ${recentSessions.join("\n- ")}` : ""
        ].filter(Boolean).join("\n");
        const historyBlock = history.map((h) => `${h.role === "user" ? "User" : "Jarvis"}: ${h.text}`).join("\n");
        const prompt = [
          `Live Workspace:
${contextSummary}`,
          historyBlock ? `Recent Conversation:
${historyBlock}` : "",
          `User Command: ${message}`
        ].filter(Boolean).join("\n\n");
        let quota;
        try {
          quota = await consumeAndReserveAiQuota(uid, "jarvis", {
            promptChars: prompt.length,
            maxOutputTokens: quotaConfig.maxOutputTokens.jarvis,
            config: quotaConfig
          });
        } catch (quotaErr) {
          console.error("Jarvis AI quota check failed (fail-closed):", {
            code: quotaErr?.code ?? "unknown"
          });
          return res.status(503).json({
            error: "AI usage verification is temporarily unavailable. Please try again shortly.",
            code: "AI_QUOTA_UNAVAILABLE"
          });
        }
        if (!quota.allowed) {
          res.setHeader("Retry-After", String(quota.retryAfterSeconds));
          return res.status(429).json({
            error: quota.reason === "DAILY_TOKEN_LIMIT" ? "Daily AI usage allowance reached. Your allowance resets at 00:00 UTC." : "Daily Jarvis request limit reached. Your allowance resets at 00:00 UTC.",
            code: "AI_QUOTA_EXCEEDED",
            reason: quota.reason,
            retryAfterSeconds: quota.retryAfterSeconds
          });
        }
        reservationId = quota.reservationId;
        usageDate = quota.usageDate;
        reservedTokens = quota.reservedTokens;
        const ai = new GoogleGenAI2({
          apiKey,
          httpOptions: {
            headers: { "User-Agent": "aistudio-build" }
          }
        });
        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            maxOutputTokens: quotaConfig.maxOutputTokens.jarvis,
            systemInstruction: "You are Jarvis inside Prioritize, a warm and direct personal execution assistant. Speak in simple, everyday English (2 to 3 crisp sentences). Never use em-dashes or productivity jargon. Use Google Search when the user asks for current facts, research, or best practices. Whenever the user asks to add a task, routine, habit, personal rule, or adjust a late/overloaded schedule, call the appropriate tool so the user gets a 1-tap Apply card.",
            tools: [{ googleSearch: {} }, { functionDeclarations: jarvisTools }],
            toolConfig: { includeServerSideToolInvocations: true }
          }
        });
        const totalTokens = response.usageMetadata?.totalTokenCount;
        await reconcileAiTokenReservation(uid, "jarvis", reservationId, {
          usageDate,
          status: "completed",
          actualTokens: typeof totalTokens === "number" && totalTokens > 0 ? totalTokens : null,
          conservativeFallbackTokens: reservedTokens
        }).catch(() => {
        });
        reservationId = void 0;
        const actions = [];
        const validPriorities = /* @__PURE__ */ new Set(["LOW", "MEDIUM", "HIGH"]);
        const validRoutineCats = /* @__PURE__ */ new Set([
          "WORKOUT",
          "DEEP_WORK",
          "BUSINESS",
          "CREATIVE",
          "MEAL",
          "WIND_DOWN",
          "MEETING",
          "OTHER"
        ]);
        const validHabitCats = /* @__PURE__ */ new Set([
          "HEALTH",
          "FITNESS",
          "FOCUS",
          "CREATIVE",
          "MINDFUL",
          "OTHER"
        ]);
        for (const fc of response.functionCalls ?? []) {
          const args = fc.args ?? {};
          if (fc.name === "create_task" && typeof args.title === "string" && args.title.trim()) {
            const title = args.title.trim().slice(0, 140);
            const estimateMinutes = Math.min(
              480,
              Math.max(10, Math.round(Number(args.estimateMinutes) || 45))
            );
            const priority = validPriorities.has(args.priority) ? args.priority : "MEDIUM";
            const dateKey = typeof args.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.dateKey) ? args.dateKey : todayKey;
            const preferredStartTime = typeof args.preferredStartTime === "string" && /^\d{2}:\d{2}$/.test(args.preferredStartTime) ? args.preferredStartTime : void 0;
            actions.push({
              type: "CREATE_TASK",
              summary: `Schedule "${title}" (${formatDurationHuman(estimateMinutes)})`,
              payload: {
                title,
                estimateMinutes,
                priority,
                dateKey,
                preferredStartTime,
                scheduleNow: args.scheduleNow !== false
              }
            });
          } else if (fc.name === "add_routine" && typeof args.title === "string" && args.title.trim()) {
            const title = args.title.trim().slice(0, 140);
            const startMinutes = Math.min(
              1435,
              Math.max(0, Math.round(Number(args.startMinutes) || 480))
            );
            const durationMinutes = Math.min(
              480,
              Math.max(10, Math.round(Number(args.durationMinutes) || 45))
            );
            const category = validRoutineCats.has(args.category) ? args.category : "DEEP_WORK";
            const kind = args.kind === "EVENT" ? "EVENT" : "TASK";
            const daysOfWeek = Array.isArray(args.daysOfWeek) && args.daysOfWeek.length > 0 ? args.daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6];
            actions.push({
              type: "ADD_ROUTINE",
              summary: `Add routine: ${title} at ${formatMinutesTo12h(startMinutes)} (${formatDurationHuman(durationMinutes)})`,
              payload: {
                title,
                kind,
                category,
                startMinutes,
                durationMinutes,
                daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
                alarmEnabled: args.alarmEnabled !== false
              }
            });
          } else if (fc.name === "add_habit" && typeof args.title === "string" && args.title.trim()) {
            const title = args.title.trim().slice(0, 120);
            const category = validHabitCats.has(args.category) ? args.category : "HEALTH";
            const daysOfWeek = Array.isArray(args.daysOfWeek) && args.daysOfWeek.length > 0 ? args.daysOfWeek.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6) : [0, 1, 2, 3, 4, 5, 6];
            actions.push({
              type: "ADD_HABIT",
              summary: `Add daily habit: ${title}`,
              payload: {
                title,
                category,
                daysOfWeek: daysOfWeek.length > 0 ? daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
                targetPerDay: Math.min(20, Math.max(1, Math.round(Number(args.targetPerDay) || 1)))
              }
            });
          } else if (fc.name === "save_rule" && typeof args.text === "string" && args.text.trim()) {
            const text2 = args.text.trim().slice(0, 240);
            const cat = ["RHYTHM", "BOUNDARY", "FOCUS", "GOAL"].includes(String(args.category)) ? args.category : "FOCUS";
            actions.push({
              type: "SAVE_RULE",
              summary: `Save personal rule: "${text2}"`,
              payload: { text: text2, category: cat }
            });
          } else if (fc.name === "trigger_recovery") {
            const reason = typeof args.reason === "string" && args.reason.trim() ? args.reason.trim().slice(0, 180) : "Schedule adjustment requested";
            const extraMinutes = Math.min(
              180,
              Math.max(15, Math.round(Number(args.extraMinutes) || 30))
            );
            actions.push({
              type: "TRIGGER_RECOVERY",
              summary: `Adjust today's schedule (+${extraMinutes}m room)`,
              payload: { reason, extraMinutes }
            });
          }
        }
        const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const sources = extractSafeGroundingSources(groundingChunks);
        const replyText = (response.text ?? "").trim() || (actions.length > 0 ? `I prepared ${actions.length === 1 ? "this change" : `${actions.length} updates`} for your day. Tap Apply Now whenever you are ready.` : "Tell me what task, habit, or routine you want to change and I will set it up.");
        res.json({ reply: replyText, actions, sources });
      } catch (error) {
        if (reservationId && usageDate) {
          await reconcileAiTokenReservation(uid, "jarvis", reservationId, {
            usageDate,
            status: "failed",
            actualTokens: 0
          }).catch(() => {
          });
        }
        console.error("Jarvis command error:", error.message);
        res.status(502).json({
          error: "Could not reach Jarvis AI right now. Please try again in a moment."
        });
      }
    }
  );
  app.get("/api/workspace", requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      const email = req.user.email || `${uid}@prioritize.day`;
      const name = typeof req.user.name === "string" ? req.user.name : void 0;
      const tz = typeof req.query.tz === "string" ? req.query.tz.slice(0, 100) : "UTC";
      const workspace = await getWorkspaceState(uid, email, name, tz);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, "workspace.get", error, "Failed to load workspace");
    }
  });
  app.post("/api/onboarding/complete", requireAuth, async (req, res) => {
    const parsed = OnboardingCompleteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid onboarding payload", issues: parsed.error.issues });
    }
    try {
      const uid = req.user.uid;
      const email = req.user.email || `${uid}@prioritize.day`;
      await completeOnboardingInDb(uid, parsed.data);
      const workspace = await getWorkspaceState(uid, email);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, "onboarding.complete", error, "Failed to complete onboarding");
    }
  });
  app.post(
    "/api/onboarding/blueprint",
    requireAuth,
    rateLimit(15, 6e4),
    async (req, res) => {
      const parsed = OnboardingBlueprintSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid onboarding blueprint payload", issues: parsed.error.issues });
      }
      try {
        const uid = req.user.uid;
        const email = req.user.email || `${uid}@prioritize.day`;
        await saveOnboardingBlueprintInDb(uid, email, parsed.data);
        const workspace = await getWorkspaceState(
          uid,
          email,
          parsed.data.displayName,
          parsed.data.ianaTimezone
        );
        res.status(201).json(workspace);
      } catch (error) {
        return sendSafeServerError(res, "onboarding.blueprint", error, "Failed to save Day Blueprint");
      }
    }
  );
  app.post("/api/workspace/seed-sample", requireAuth, async (req, res) => {
    try {
      const uid = req.user.uid;
      const email = req.user.email || `${uid}@prioritize.day`;
      const name = typeof req.user.name === "string" ? req.user.name : "Friend";
      const tz = typeof req.body?.ianaTimezone === "string" ? req.body.ianaTimezone.slice(0, 100) : "UTC";
      await seedSampleWorkdayInDb(uid, email, name, tz);
      const workspace = await getWorkspaceState(uid, email, name, tz);
      res.json(workspace);
    } catch (error) {
      return sendSafeServerError(res, "workspace.seed", error, "Failed to load sample workday");
    }
  });
  app.post("/api/projects", requireAuth, rateLimit(30, 6e4), async (req, res) => {
    const parsed = CreateProjectSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid project data", issues: parsed.error.issues });
    }
    try {
      const project = await createProjectInDb(req.user.uid, parsed.data.name, parsed.data.colorToken);
      res.status(201).json(project);
    } catch (error) {
      return sendSafeServerError(res, "projects.create", error, "Failed to create project");
    }
  });
  app.delete("/api/projects/:id", requireAuth, async (req, res) => {
    try {
      const deleted = await deleteProjectInDb(req.user.uid, String(req.params.id));
      if (!deleted) {
        return res.status(404).json({ error: "Folder not found or cannot be deleted." });
      }
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, "projects.delete", error, "Failed to delete folder");
    }
  });
  app.post("/api/tasks", requireAuth, rateLimit(60, 6e4), async (req, res) => {
    const parsed = CreateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid task data", issues: parsed.error.issues });
    }
    try {
      const uid = req.user.uid;
      const idempKey = req.header("Idempotency-Key")?.trim();
      if (idempKey) {
        const cached = await lookupIdempotency(uid, idempKey);
        if (cached) {
          return res.status(cached.responseStatus).json(cached.responseBody);
        }
      }
      const result = await createTaskInDb(uid, parsed.data);
      if ("error" in result) {
        return res.status(result.status).json({ error: result.error });
      }
      if (idempKey) {
        await saveIdempotency(uid, idempKey, result.status, result.data);
      }
      res.status(result.status).json(result.data);
    } catch (error) {
      return sendSafeServerError(res, "tasks.create", error, "Failed to create task");
    }
  });
  app.patch("/api/tasks/:id", requireAuth, rateLimit(90, 6e4), async (req, res) => {
    const parsed = UpdateTaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid task update", issues: parsed.error.issues });
    }
    try {
      const uid = req.user.uid;
      const taskId = req.params.id;
      if (!isUuidString(taskId)) {
        return res.status(404).json({ error: "Task not found" });
      }
      const updates = { updatedAt: /* @__PURE__ */ new Date() };
      const d = parsed.data;
      if (d.title !== void 0) updates.title = d.title;
      if (d.notes !== void 0) updates.notes = d.notes;
      if (d.projectId !== void 0) {
        const [ownedProject] = await db.select({ id: projects.id }).from(projects).where(and3(eq3(projects.id, d.projectId), eq3(projects.ownerUid, uid)));
        if (!ownedProject) {
          return res.status(404).json({ error: "Project not found" });
        }
        updates.projectId = d.projectId;
      }
      if (d.status !== void 0) updates.status = d.status;
      if (d.priority !== void 0) updates.priority = d.priority;
      if (d.estimateMinutes !== void 0) updates.estimateMinutes = d.estimateMinutes;
      if (d.remainingMinutes !== void 0) updates.remainingMinutes = d.remainingMinutes;
      if (d.splittable !== void 0) updates.splittable = d.splittable;
      if (d.minChunkMinutes !== void 0) updates.minChunkMinutes = d.minChunkMinutes;
      if (d.deadlineKind !== void 0) updates.deadlineKind = d.deadlineKind;
      if (d.dueAt !== void 0) updates.dueAt = d.dueAt ? new Date(d.dueAt) : null;
      if (d.dueLocalDate !== void 0) updates.dueLocalDate = d.dueLocalDate;
      const [updated] = await db.update(tasks).set(updates).where(and3(eq3(tasks.id, taskId), eq3(tasks.ownerUid, uid))).returning();
      if (!updated) {
        return res.status(404).json({ error: "Task not found" });
      }
      if (d.status === "COMPLETED") {
        await db.update(scheduleBlocks).set({ status: "COMPLETED" }).where(and3(eq3(scheduleBlocks.taskId, taskId), eq3(scheduleBlocks.ownerUid, uid)));
      }
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, "tasks.update", error, "Failed to update task");
    }
  });
  app.delete("/api/tasks/:id", requireAuth, rateLimit(60, 6e4), async (req, res) => {
    try {
      const uid = req.user.uid;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(404).json({ error: "Task not found" });
      }
      const [deleted] = await db.delete(tasks).where(and3(eq3(tasks.id, req.params.id), eq3(tasks.ownerUid, uid))).returning();
      if (!deleted) return res.status(404).json({ error: "Task not found" });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, "tasks.delete", error, "Failed to delete task");
    }
  });
  app.post("/api/tasks/:id/subtasks", requireAuth, rateLimit(80, 6e4), async (req, res) => {
    const parsed = CreateSubtaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid subtask title" });
    }
    try {
      const uid = req.user.uid;
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(404).json({ error: "Task not found" });
      }
      const [task] = await db.select().from(tasks).where(and3(eq3(tasks.id, req.params.id), eq3(tasks.ownerUid, uid)));
      if (!task) return res.status(404).json({ error: "Task not found" });
      const existing = await db.select().from(subtasks).where(and3(eq3(subtasks.taskId, task.id), eq3(subtasks.ownerUid, uid)));
      const [sub] = await db.insert(subtasks).values({
        ownerUid: uid,
        taskId: task.id,
        title: parsed.data.title,
        isCompleted: false,
        sortOrder: existing.length
      }).returning();
      res.status(201).json(sub);
    } catch (error) {
      return sendSafeServerError(res, "subtasks.create", error, "Failed to create subtask");
    }
  });
  app.patch("/api/subtasks/:id", requireAuth, rateLimit(120, 6e4), async (req, res) => {
    const parsed = ToggleSubtaskSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid subtask update" });
    }
    try {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(req.params.id)) {
        return res.status(404).json({ error: "Subtask not found" });
      }
      const [updated] = await db.update(subtasks).set({ isCompleted: parsed.data.isCompleted }).where(and3(eq3(subtasks.id, req.params.id), eq3(subtasks.ownerUid, req.user.uid))).returning();
      if (!updated) return res.status(404).json({ error: "Subtask not found" });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, "subtasks.toggle", error, "Failed to update subtask");
    }
  });
  app.post("/api/events", requireAuth, rateLimit(60, 6e4), async (req, res) => {
    const parsed = CreateEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid event data", issues: parsed.error.issues });
    }
    try {
      const uid = req.user.uid;
      const idempKey = req.header("Idempotency-Key")?.trim();
      if (idempKey) {
        const cached = await lookupIdempotency(uid, idempKey);
        if (cached) return res.status(cached.responseStatus).json(cached.responseBody);
      }
      const result = await createEventInDb(uid, parsed.data);
      if ("error" in result) {
        return res.status(result.status).json(result);
      }
      if (idempKey) {
        await saveIdempotency(uid, idempKey, result.status, result.data);
      }
      res.status(result.status).json(result.data);
    } catch (error) {
      return sendSafeServerError(res, "events.create", error, "Failed to create event");
    }
  });
  app.delete("/api/events/:id", requireAuth, rateLimit(60, 6e4), async (req, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: "Event not found" });
      }
      const [deleted] = await db.delete(events).where(and3(eq3(events.id, req.params.id), eq3(events.ownerUid, req.user.uid))).returning();
      if (!deleted) return res.status(404).json({ error: "Event not found" });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, "events.delete", error, "Failed to delete event");
    }
  });
  app.post("/api/blocks/schedule", requireAuth, rateLimit(60, 6e4), async (req, res) => {
    const parsed = ScheduleTaskNowSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid schedule request" });
    }
    try {
      const uid = req.user.uid;
      const [userRow] = await db.select().from(users).where(eq3(users.uid, uid));
      const [taskRow] = await db.select().from(tasks).where(and3(eq3(tasks.id, parsed.data.taskId), eq3(tasks.ownerUid, uid)));
      if (!taskRow || !userRow) {
        return res.status(404).json({ error: "Task not found" });
      }
      const [evRows, blkRows, routineRows] = await Promise.all([
        db.select().from(events).where(eq3(events.ownerUid, uid)),
        db.select().from(scheduleBlocks).where(eq3(scheduleBlocks.ownerUid, uid)),
        db.select().from(routineTemplates).where(eq3(routineTemplates.ownerUid, uid))
      ]);
      const mappedEvents = evRows.map((e) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        startAt: e.startAt.toISOString(),
        endAt: e.endAt.toISOString(),
        originIanaTz: e.originIanaTz,
        localWallStart: e.localWallStart,
        isLocked: e.isLocked
      }));
      const mappedRoutines = routineRows.map((r) => ({
        id: r.id,
        title: r.title,
        kind: r.kind,
        category: r.category,
        startMinutes: r.startMinutes,
        durationMinutes: r.durationMinutes,
        daysOfWeek: Array.isArray(r.daysOfWeek) ? r.daysOfWeek : [0, 1, 2, 3, 4, 5, 6],
        alarmEnabled: r.alarmEnabled,
        warnBeforeMinutes: r.warnBeforeMinutes,
        isActive: r.isActive,
        sortOrder: r.sortOrder
      }));
      const protectedBusyEvents = buildProtectedBusyEventsForDate(
        mappedEvents,
        mappedRoutines,
        parsed.data.dateKey,
        userRow.ianaTimezone
      );
      let startMs;
      let endMs;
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
            error: `Overlaps protected daily routine or event "${conflict.title}"`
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
            workEndMinutes: Math.max(userRow.workEndMinutes, userRow.sleepMinutes ?? 1380),
            workDays: Array.isArray(userRow.workDays) ? userRow.workDays : [1, 2, 3, 4, 5],
            hasCompletedOnboarding: userRow.hasCompletedOnboarding,
            scheduleVersion: userRow.scheduleVersion
          },
          events: protectedBusyEvents,
          lockedBlocks: blkRows.filter((b) => b.status === "SCHEDULED" || b.status === "IN_PROGRESS").map((b) => ({
            id: b.id,
            taskId: b.taskId,
            startAt: b.startAt.toISOString(),
            endAt: b.endAt.toISOString(),
            originIanaTz: b.originIanaTz,
            localWallStart: b.localWallStart,
            status: b.status,
            isLocked: true,
            scheduleVersion: b.scheduleVersion
          })),
          tasksToSchedule: [
            {
              id: taskRow.id,
              projectId: taskRow.projectId,
              title: taskRow.title,
              notes: taskRow.notes,
              status: "READY",
              priority: taskRow.priority,
              estimateMinutes: taskRow.estimateMinutes,
              remainingMinutes: taskRow.remainingMinutes,
              splittable: taskRow.splittable,
              minChunkMinutes: taskRow.minChunkMinutes,
              deadlineKind: taskRow.deadlineKind,
              dueAt: taskRow.dueAt ? taskRow.dueAt.toISOString() : null,
              dueLocalDate: taskRow.dueLocalDate ?? null,
              version: taskRow.version,
              subtasks: []
            }
          ]
        });
        if (!edf.placedBlocks[0]) {
          return res.status(409).json({
            error: "Not enough open capacity today to fit this task without conflict.",
            infeasibilityKind: edf.infeasibilityKind
          });
        }
        startMs = new Date(edf.placedBlocks[0].startAt).getTime();
        endMs = new Date(edf.placedBlocks[0].endAt).getTime();
      }
      const [block] = await db.transaction(async (tx) => {
        const [blk] = await tx.insert(scheduleBlocks).values({
          ownerUid: uid,
          taskId: taskRow.id,
          startAt: new Date(startMs),
          endAt: new Date(endMs),
          originIanaTz: userRow.ianaTimezone,
          localWallStart: formatTimeShort(startMs),
          status: "SCHEDULED",
          isLocked: parsed.data.isLocked,
          scheduleVersion: userRow.scheduleVersion
        }).returning();
        await tx.insert(timeAllocations).values({
          ownerUid: uid,
          startAt: new Date(startMs),
          endAt: new Date(endMs),
          kind: "TASK_BLOCK",
          scheduleBlockId: blk.id,
          isActive: true
        });
        await tx.update(tasks).set({ status: "SCHEDULED", updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq3(tasks.id, taskRow.id), eq3(tasks.ownerUid, uid)));
        return [blk];
      });
      res.status(201).json(block);
    } catch (error) {
      return sendSafeServerError(res, "blocks.schedule", error, "Failed to schedule task");
    }
  });
  app.post("/api/checkin", requireAuth, rateLimit(80, 6e4), async (req, res) => {
    const parsed = CheckInActionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid check-in action" });
    }
    try {
      const uid = req.user.uid;
      const [blk] = await db.select().from(scheduleBlocks).where(and3(eq3(scheduleBlocks.id, parsed.data.blockId), eq3(scheduleBlocks.ownerUid, uid)));
      if (!blk) {
        if (parsed.data.taskId) {
          const [fallbackTask] = await db.select().from(tasks).where(and3(eq3(tasks.id, parsed.data.taskId), eq3(tasks.ownerUid, uid)));
          if (fallbackTask) {
            if (parsed.data.action === "COMPLETED") {
              await db.transaction(async (tx) => {
                await tx.update(scheduleBlocks).set({ status: "COMPLETED" }).where(and3(eq3(scheduleBlocks.taskId, fallbackTask.id), eq3(scheduleBlocks.ownerUid, uid)));
                await tx.update(tasks).set({ status: "COMPLETED", remainingMinutes: 0, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq3(tasks.id, fallbackTask.id), eq3(tasks.ownerUid, uid)));
              });
            } else if (parsed.data.action === "PARTWAY") {
              const rem = parsed.data.remainingMinutes ?? 30;
              await db.update(tasks).set({ remainingMinutes: rem, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq3(tasks.id, fallbackTask.id), eq3(tasks.ownerUid, uid)));
            } else {
              await db.update(scheduleBlocks).set({ status: "MISSED" }).where(and3(eq3(scheduleBlocks.taskId, fallbackTask.id), eq3(scheduleBlocks.ownerUid, uid)));
            }
            return res.json({ ok: true, reconciledByTask: true });
          }
        }
        return res.status(404).json({ error: "Block not found" });
      }
      if (parsed.data.action === "COMPLETED") {
        await db.transaction(async (tx) => {
          await tx.update(scheduleBlocks).set({ status: "COMPLETED" }).where(and3(eq3(scheduleBlocks.id, blk.id), eq3(scheduleBlocks.ownerUid, uid)));
          await tx.update(tasks).set({ status: "COMPLETED", remainingMinutes: 0, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq3(tasks.id, blk.taskId), eq3(tasks.ownerUid, uid)));
        });
      } else if (parsed.data.action === "PARTWAY") {
        const rem = parsed.data.remainingMinutes ?? 30;
        await db.update(tasks).set({ remainingMinutes: rem, updatedAt: /* @__PURE__ */ new Date() }).where(and3(eq3(tasks.id, blk.taskId), eq3(tasks.ownerUid, uid)));
      } else {
        await db.update(scheduleBlocks).set({ status: "MISSED" }).where(and3(eq3(scheduleBlocks.id, blk.id), eq3(scheduleBlocks.ownerUid, uid)));
      }
      res.json({ ok: true });
    } catch (error) {
      return sendSafeServerError(res, "checkin.process", error, "Failed to process check-in");
    }
  });
  app.post("/api/recovery/apply", requireAuth, rateLimit(30, 6e4), async (req, res) => {
    const parsed = ApplyRecoverySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid recovery plan", issues: parsed.error.issues });
    }
    try {
      const result = await applyRecoveryPlanInDb(req.user.uid, parsed.data);
      if ("error" in result) {
        return res.status(result.status).json(result);
      }
      res.json(result.data);
    } catch (error) {
      return sendSafeServerError(res, "recovery.apply", error, "Failed to apply recovery plan");
    }
  });
  app.post("/api/decisions/:id/undo", requireAuth, rateLimit(30, 6e4), async (req, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: "Decision record not found" });
      }
      const result = await undoDecisionInDb(req.user.uid, req.params.id);
      if ("error" in result) {
        return res.status(result.status).json(result);
      }
      res.json(result.data);
    } catch (error) {
      return sendSafeServerError(res, "decisions.undo", error, "Failed to undo decision");
    }
  });
  app.patch("/api/settings", requireAuth, rateLimit(40, 6e4), async (req, res) => {
    const parsed = UpdateSettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid settings update", issues: parsed.error.issues });
    }
    try {
      const d = parsed.data;
      if (d.workStartMinutes !== void 0 && d.workEndMinutes !== void 0 && d.workEndMinutes <= d.workStartMinutes + 60) {
        return res.status(400).json({ error: "Working window must be at least 1 hour." });
      }
      const [updated] = await db.update(users).set({ ...d, updatedAt: /* @__PURE__ */ new Date() }).where(eq3(users.uid, req.user.uid)).returning();
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, "settings.update", error, "Failed to update settings");
    }
  });
  app.get("/api/routines", requireAuth, requirePro, async (req, res) => {
    try {
      const items = await listRoutinesInDb(req.user.uid);
      res.json({ routines: items });
    } catch (error) {
      return sendSafeServerError(res, "routines.list", error, "Failed to load routines");
    }
  });
  app.post("/api/routines", requireAuth, requirePro, rateLimit(40, 6e4), async (req, res) => {
    const parsed = CreateRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid routine slot", issues: parsed.error.issues });
    }
    try {
      const created = await createRoutineInDb(req.user.uid, {
        ...parsed.data,
        sortOrder: parsed.data.sortOrder ?? 0
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, "routines.create", error, "Failed to save routine");
    }
  });
  app.put("/api/routines", requireAuth, requirePro, rateLimit(20, 6e4), async (req, res) => {
    const parsed = ReplaceRoutinesSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid routine preset", issues: parsed.error.issues });
    }
    try {
      const replaced = await replaceRoutinesInDb(
        req.user.uid,
        parsed.data.routines.map((r, idx) => ({ ...r, sortOrder: r.sortOrder ?? idx }))
      );
      res.json({ routines: replaced });
    } catch (error) {
      return sendSafeServerError(res, "routines.replace", error, "Failed to save routine preset");
    }
  });
  app.patch("/api/routines/:id", requireAuth, requirePro, async (req, res) => {
    const parsed = UpdateRoutineSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid routine update", issues: parsed.error.issues });
    }
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: "Routine slot not found" });
      }
      const updated = await updateRoutineInDb(req.user.uid, req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: "Routine slot not found" });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, "routines.update", error, "Failed to update routine");
    }
  });
  app.delete("/api/routines/:id", requireAuth, requirePro, async (req, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: "Routine slot not found" });
      }
      const removed = await deleteRoutineInDb(req.user.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: "Routine slot not found" });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, "routines.delete", error, "Failed to delete routine");
    }
  });
  app.post("/api/habits", requireAuth, requirePro, rateLimit(40, 6e4), async (req, res) => {
    const parsed = CreateHabitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid habit data", issues: parsed.error.issues });
    }
    try {
      const created = await createHabitInDb(req.user.uid, {
        ...parsed.data,
        reminderMinutes: parsed.data.reminderMinutes ?? null,
        sortOrder: parsed.data.sortOrder ?? 0
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, "habits.create", error, "Failed to create habit");
    }
  });
  app.patch("/api/habits/:id", requireAuth, requirePro, async (req, res) => {
    const parsed = UpdateHabitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid habit update", issues: parsed.error.issues });
    }
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: "Habit not found" });
      }
      const updated = await updateHabitInDb(req.user.uid, req.params.id, parsed.data);
      if (!updated) return res.status(404).json({ error: "Habit not found" });
      res.json(updated);
    } catch (error) {
      return sendSafeServerError(res, "habits.update", error, "Failed to update habit");
    }
  });
  app.delete("/api/habits/:id", requireAuth, requirePro, async (req, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: "Habit not found" });
      }
      const removed = await deleteHabitInDb(req.user.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: "Habit not found" });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, "habits.delete", error, "Failed to delete habit");
    }
  });
  app.post("/api/habits/log", requireAuth, requirePro, rateLimit(120, 6e4), async (req, res) => {
    const parsed = ToggleHabitLogSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid habit log request", issues: parsed.error.issues });
    }
    try {
      const result = await toggleHabitLogInDb(req.user.uid, parsed.data);
      res.json(result);
    } catch (error) {
      return sendSafeServerError(res, "habits.log", error, "Failed to update habit log");
    }
  });
  app.post("/api/focus-sessions", requireAuth, rateLimit(60, 6e4), async (req, res) => {
    const parsed = RecordFocusSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid focus session data", issues: parsed.error.issues });
    }
    try {
      const created = await recordFocusSessionInDb(req.user.uid, {
        ...parsed.data,
        taskId: parsed.data.taskId ?? null,
        routineId: parsed.data.routineId ?? null
      });
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, "focus_sessions.create", error, "Failed to save focus session");
    }
  });
  app.post("/api/memory-facts", requireAuth, rateLimit(40, 6e4), async (req, res) => {
    const parsed = CreateMemoryFactSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid rule text", issues: parsed.error.issues });
    }
    try {
      const created = await createMemoryFactInDb(
        req.user.uid,
        parsed.data.category,
        parsed.data.text
      );
      res.status(201).json(created);
    } catch (error) {
      return sendSafeServerError(res, "memory_facts.create", error, "Failed to save rule");
    }
  });
  app.delete("/api/memory-facts/:id", requireAuth, async (req, res) => {
    try {
      if (!isUuidString(req.params.id)) {
        return res.status(404).json({ error: "Rule not found" });
      }
      const removed = await deleteMemoryFactInDb(req.user.uid, req.params.id);
      if (!removed) return res.status(404).json({ error: "Rule not found" });
      res.json({ deleted: true });
    } catch (error) {
      return sendSafeServerError(res, "memory_facts.delete", error, "Failed to delete rule");
    }
  });
  app.post("/api/push/subscribe", requireAuth, async (req, res) => {
    if (!vapidConfig.configured) {
      return res.status(503).json({ error: "Web Push notifications are not configured on this server." });
    }
    const parsed = PushSubscribeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid push subscription" });
    }
    try {
      await savePushSubscription(
        req.user.uid,
        parsed.data.endpoint,
        parsed.data.keys.p256dh,
        parsed.data.keys.auth,
        req.header("user-agent") || ""
      );
      res.status(201).json({ subscribed: true });
    } catch (error) {
      return sendSafeServerError(res, "push.subscribe", error, "Failed to store push subscription");
    }
  });
  app.post("/api/push/test", requireAuth, rateLimit(10, 6e4), async (req, res) => {
    if (!vapidConfig.configured) {
      return res.status(503).json({ error: "Web Push notifications are not configured on this server." });
    }
    try {
      const subs = await getUserPushSubscriptions(req.user.uid);
      if (subs.length === 0) {
        return res.status(404).json({ error: "No active push subscription registered for this device." });
      }
      let sent = 0;
      for (const s of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({
              title: "Prioritize 2.0 Reminder",
              body: "Your upcoming focus block is ready when you are."
            })
          );
          sent += 1;
        } catch (pushErr) {
          console.warn("Web Push dispatch error:", pushErr.statusCode);
        }
      }
      res.json({ sent });
    } catch (error) {
      return sendSafeServerError(res, "push.test", error, "Failed to send test push");
    }
  });
  app.get("/api/account/export", requireAuth, rateLimit(5, 36e5), async (req, res) => {
    try {
      const uid = req.user.uid;
      const email = req.user.email || `${uid}@prioritize.day`;
      const data = await exportUserAccountData(uid, email);
      res.setHeader("Content-Disposition", 'attachment; filename="prioritize-export.json"');
      res.json(data);
    } catch (error) {
      return sendSafeServerError(res, "account.export", error, "Failed to export data");
    }
  });
  app.delete(
    "/api/account",
    requireAuth,
    rateLimit(5, 36e5, "account-delete"),
    createAccountDeletionHandler()
  );
  registerAiRoutes(app, rateLimit);
  registerBillingAndFeedbackRoutes(app, rateLimit);
  registerStoreLegalPages(app, { appUrl: runtimeConfig.appUrl });
  registerWebStandardRoutes(app, {
    appUrl: runtimeConfig.appUrl,
    securityContact: runtimeConfig.securityContact
  });
  const dispatchAutopilotPushes = createAutopilotDispatcher({
    getAllTargets: getAllAutopilotPushTargets,
    claimSlot: claimPushDispatchSlot,
    sendPush: (subscription, payload) => webpush.sendNotification(subscription, payload),
    deleteExpiredSubscription: deletePushSubscriptionById
  });
  app.post("/api/internal/dispatch-alarms", async (req, res) => {
    const authResult = await verifySchedulerRequest(req, process.env);
    if (!authResult.ok) {
      return res.status(authResult.status).json({ error: authResult.error });
    }
    if (!vapidConfig.configured) {
      return res.status(503).json({ error: "Web Push notifications are not configured on this server." });
    }
    const metrics = await dispatchAutopilotPushes();
    res.json({
      ok: true,
      dispatched: metrics.sentCount,
      metrics
    });
  });
  let devPushTimer = null;
  if (shouldRunInProcessScheduler(process.env)) {
    devPushTimer = setInterval(() => {
      void dispatchAutopilotPushes();
    }, 6e4);
    if (typeof devPushTimer.unref === "function") {
      devPushTimer.unref();
    }
  }
  if (process.env.NODE_ENV !== "production") {
    app.get("/@vite/client", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url) {
  return url;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configLoader: "native",
      cacheDir: path.join(os.tmpdir(), `prioritize-vite-cache-${process.getuid?.() ?? "dev"}`),
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false
      },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use("/api", (_req, res) => {
      res.status(404).json({ error: "API route not found" });
    });
    const distPath = resolveProductionDistPath();
    const indexHtmlPath = path.join(distPath, "index.html");
    const cachedIndexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, "utf-8") : null;
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, "/");
          if (normalized.includes("/assets/")) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          } else if (normalized.endsWith("/index.html") || normalized.endsWith("/sw.js") || normalized.endsWith("/registerSW.js") || normalized.endsWith("/manifest.webmanifest")) {
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          } else {
            res.setHeader("Cache-Control", "public, max-age=3600");
          }
        }
      })
    );
    app.get("*", (req, res) => {
      if (isStaticAssetRequestPath(req.path)) {
        return res.status(404).json({ error: "Asset not found" });
      }
      res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      if (cachedIndexHtml) {
        const origin = resolveCanonicalOrigin(runtimeConfig.appUrl, req);
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        return res.send(injectCanonicalHtmlMetadata(cachedIndexHtml, origin, req.path));
      }
      return res.sendFile(indexHtmlPath);
    });
  }
  app.use(
    (err, _req, res, _next) => {
      if (err.type === "entity.parse.failed" || err.status === 400) {
        return res.status(400).json({ error: "Malformed JSON request body." });
      }
      return sendSafeServerError(res, "express.unhandled", err, "Internal server error");
    }
  );
  const httpServer = http.createServer(app);
  const wss = attachLiveVoiceServer(httpServer, { allowedOrigins });
  const rawShutdownTimeout = Number.parseInt(process.env.SHUTDOWN_TIMEOUT_MS || "", 10);
  const shutdownTimeoutMs = Number.isFinite(rawShutdownTimeout) && rawShutdownTimeout >= 1e3 && rawShutdownTimeout <= 9500 ? rawShutdownTimeout : 8e3;
  const shutdownController = createGracefulShutdownController({
    httpServer,
    wss,
    timeoutMs: shutdownTimeoutMs,
    stopTimers: () => {
      shuttingDown = true;
      if (devPushTimer) {
        clearInterval(devPushTimer);
        devPushTimer = null;
      }
      rateLimiter.stop();
    },
    closeDatabase: closeDatabasePool
  });
  shutdownController.registerSignalHandlers();
  httpServer.listen(PORT, "0.0.0.0", () => {
    logStructured("INFO", "server_started", {
      port: PORT,
      mode: isProduction ? "production" : "development",
      database: runtimeConfig.summary.database,
      integrations: runtimeConfig.summary.integrations,
      vapidConfigured: vapidConfig.configured,
      vapidEphemeralDevKey: vapidConfig.isEphemeralDevKey,
      warnings: runtimeConfig.summary.warnings
    });
  });
}
startServer().catch((err) => {
  const message = err instanceof Error ? err.message : "Unknown startup error";
  logStructured("ERROR", "server_startup_failed", {
    name: err instanceof Error ? err.name : "Error",
    message
  });
  console.error(`Fatal startup error: ${message}`);
  process.exitCode = 1;
});
