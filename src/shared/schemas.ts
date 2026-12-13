import { z } from 'zod';

export const PrioritySchema = z.enum(['LOW', 'MEDIUM', 'HIGH']);
export const TaskStatusSchema = z.enum([
  'INBOX',
  'READY',
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'MISSED',
  'ARCHIVED',
]);
export const DeadlineKindSchema = z.enum(['NONE', 'HARD_INSTANT', 'LOCAL_DATE_EOD']);
export const EventCategorySchema = z.enum(['MEETING', 'CLASS_WORK', 'LUNCH', 'BREAK', 'OTHER']);
export const ProjectColorSchema = z.enum(['white', 'cream', 'lavender', 'periwinkle']);
export const UserPersonaSchema = z.enum([
  'WORKER',
  'FREELANCER',
  'ARTIST',
  'STUDENT',
  'FOUNDER',
  'CUSTOM',
]);
export const PeakFocusSchema = z.enum(['MORNING', 'MIDDAY', 'EVENING']);
export const MorningRitualSchema = z.enum(['water', 'stretch', 'coffee', 'walk', 'review']);
export const PrimaryGoalSchema = z.enum(['CALM_CONTROL', 'DEEP_FOCUS', 'WORK_LIFE', 'BUILD_ROUTINE']);
export const StressLevelSchema = z.enum(['CALM', 'BUSY', 'OVERWHELMED']);

export const OnboardingBlueprintSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80),
    careerTitle: z.string().trim().max(80).optional(),
    hobbies: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    likes: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    motto: z.string().trim().max(180).optional(),
    usageStyle: z.enum(['TIMELINE', 'TIMERS', 'RECOVERY']).optional(),
    ianaTimezone: z.string().trim().min(1).max(100),
    persona: UserPersonaSchema,
    primaryGoal: PrimaryGoalSchema.default('CALM_CONTROL'),
    stressLevel: StressLevelSchema.default('BUSY'),
    wakeMinutes: z.number().int().min(0).max(1439),
    sleepMinutes: z.number().int().min(0).max(1439),
    morningRituals: z.array(MorningRitualSchema).max(5).default(['water']),
    peakFocus: PeakFocusSchema,
    bufferMinutes: z.number().int().min(0).max(45),
    workStartMinutes: z.number().int().min(0).max(1380),
    workEndMinutes: z.number().int().min(60).max(1440),
    anchors: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(140),
          category: EventCategorySchema,
          startTime: z.string().regex(/^\d{2}:\d{2}$/),
          endTime: z.string().regex(/^\d{2}:\d{2}$/),
        })
      )
      .max(10)
      .default([]),
    tasks: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(180),
          estimateMinutes: z.number().int().min(10).max(480),
          priority: PrioritySchema.default('MEDIUM'),
          scheduledDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
          preferredStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
          dueByTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        })
      )
      .max(8)
      .default([]),
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    nowMs: z.number().int().positive().optional(),
  })
  .strict();

export const OnboardingCompleteSchema = z
  .object({
    title: z.string().trim().min(1, 'Task title is required').max(180),
    estimateMinutes: z.number().int().min(10).max(480),
    isFixedTime: z.boolean().default(false),
    fixedStartAt: z.string().datetime().optional(),
    fixedEndAt: z.string().datetime().optional(),
    ianaTimezone: z.string().min(1).max(100).optional(),
  })
  .strict();

export const CreateProjectSchema = z
  .object({
    name: z.string().trim().min(1, 'Project name is required').max(80),
    colorToken: ProjectColorSchema.default('lavender'),
  })
  .strict();

export const CreateTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(180),
    notes: z.string().max(1000).default(''),
    projectId: z.string().uuid().optional(),
    priority: PrioritySchema.default('MEDIUM'),
    estimateMinutes: z.number().int().min(10).max(480).default(30),
    splittable: z.boolean().default(false),
    minChunkMinutes: z.number().int().min(15).max(180).default(30),
    deadlineKind: DeadlineKindSchema.default('NONE'),
    dueAt: z.string().datetime().nullable().optional(),
    dueLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
    scheduleNow: z.boolean().default(false),
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    scheduledDateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    preferredStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    alertEnabled: z.boolean().optional(),
    repeatDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
    subtasks: z.array(z.string().trim().min(1).max(140)).max(20).optional(),
  })
  .strict();

export const UpdateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(180).optional(),
    notes: z.string().max(1000).optional(),
    projectId: z.string().uuid().optional(),
    status: TaskStatusSchema.optional(),
    priority: PrioritySchema.optional(),
    estimateMinutes: z.number().int().min(10).max(480).optional(),
    remainingMinutes: z.number().int().min(0).max(480).optional(),
    splittable: z.boolean().optional(),
    minChunkMinutes: z.number().int().min(15).max(180).optional(),
    deadlineKind: DeadlineKindSchema.optional(),
    dueAt: z.string().datetime().nullable().optional(),
    dueLocalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  })
  .strict();

export const CreateSubtaskSchema = z
  .object({
    title: z.string().trim().min(1).max(140),
  })
  .strict();

export const ToggleSubtaskSchema = z
  .object({
    isCompleted: z.boolean(),
  })
  .strict();

export const CreateEventSchema = z
  .object({
    title: z.string().trim().min(1, 'Event title is required').max(140),
    category: EventCategorySchema.default('MEETING'),
    startAt: z.string().datetime(),
    endAt: z.string().datetime(),
    originIanaTz: z.string().min(1).max(100).default('UTC'),
    localWallStart: z.string().max(20).default(''),
  })
  .strict();

export const UpdateEventSchema = z
  .object({
    title: z.string().trim().min(1).max(140).optional(),
    category: EventCategorySchema.optional(),
    startAt: z.string().datetime().optional(),
    endAt: z.string().datetime().optional(),
    originIanaTz: z.string().min(1).max(100).optional(),
    localWallStart: z.string().max(20).optional(),
  })
  .strict();

export const ScheduleTaskNowSchema = z
  .object({
    taskId: z.string().uuid(),
    dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    nowMs: z.number().int().optional(),
    startAt: z.string().datetime().optional(),
    endAt: z.string().datetime().optional(),
    isLocked: z.boolean().default(false),
  })
  .strict();

export const CheckInActionSchema = z
  .object({
    blockId: z.string().uuid(),
    taskId: z.string().uuid().optional(),
    action: z.enum(['COMPLETED', 'PARTWAY', 'DIDNT_HAPPEN']),
    remainingMinutes: z.number().int().min(5).max(480).optional(),
  })
  .strict();

export const ApplyRecoverySchema = z
  .object({
    scheduleVersion: z.number().int().min(1),
    triggerType: z.enum([
      'OVERRUN',
      'MISSED_CHECKIN',
      'CONFLICT_WITH_NEW_EVENT',
      'OVERLOAD_REPAIR',
      'MANUAL_REPLAN',
    ]),
    chosenStrategy: z.enum([
      'LOCAL_RIGHT_SHIFT',
      'SPLIT_AND_PACK',
      'PROTECT_DEADLINES_DEFER',
      'BOUNDARY_TRADEOFF',
    ]),
    protectedEventIds: z.array(z.string()).default([]),
    reasonCodes: z.array(z.string()).default([]),
    disruptionVector: z.object({
      sameDayBlocksMoved: z.number().int().min(0),
      sameDayMinutesShifted: z.number().int().min(0),
      cascadeDepth: z.number().int().min(0),
      tasksDeferredToNextDay: z.number().int().min(0),
      deferredPriorityImpact: z.number().int().min(0),
    }),
    explanationSnapshot: z.object({
      whatChanged: z.string().min(1),
      why: z.string().min(1),
      whatWasProtected: z.string().min(1),
      whatCanIDo: z.string().min(1),
    }),
    proposedBlocks: z.array(
      z.object({
        taskId: z.string().uuid(),
        startAt: z.string().datetime(),
        endAt: z.string().datetime(),
        originIanaTz: z.string().default('UTC'),
        localWallStart: z.string().default(''),
        status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'MISSED', 'CANCELLED']),
        isLocked: z.boolean().default(false),
      })
    ),
    updatedTaskRemaining: z
      .object({
        taskId: z.string().uuid(),
        remainingMinutes: z.number().int().min(5).max(480),
      })
      .optional(),
  })
  .strict();

export const AlarmSoundSchema = z.enum([
  'SIREN',
  'RADAR',
  'KLING',
  'BUZZER',
  'HORN',
  'BUGLE',
  'BELL',
  'CHIME',
  'PULSE',
]);
export const RoutineCategorySchema = z.enum([
  'WORKOUT',
  'DEEP_WORK',
  'BUSINESS',
  'CREATIVE',
  'MEAL',
  'WIND_DOWN',
  'MEETING',
  'OTHER',
]);

export const CreateRoutineSchema = z
  .object({
    title: z.string().trim().min(1, 'Title is required').max(140),
    kind: z.enum(['TASK', 'EVENT']).default('TASK'),
    category: RoutineCategorySchema.default('DEEP_WORK'),
    startMinutes: z.number().int().min(0).max(1435),
    durationMinutes: z.number().int().min(10).max(480),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
    alarmEnabled: z.boolean().default(true),
    warnBeforeMinutes: z.number().int().min(0).max(30).default(5),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(200).optional(),
  })
  .strict();

export const UpdateRoutineSchema = z
  .object({
    title: z.string().trim().min(1).max(140).optional(),
    kind: z.enum(['TASK', 'EVENT']).optional(),
    category: RoutineCategorySchema.optional(),
    startMinutes: z.number().int().min(0).max(1435).optional(),
    durationMinutes: z.number().int().min(10).max(480).optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    alarmEnabled: z.boolean().optional(),
    warnBeforeMinutes: z.number().int().min(0).max(30).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(200).optional(),
  })
  .strict();

export const ReplaceRoutinesSchema = z
  .object({
    routines: z.array(CreateRoutineSchema).max(24),
  })
  .strict();

export const UpdateSettingsSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    bio: z.string().trim().max(280).optional(),
    avatarUrl: z
      .string()
      .max(55_000)
      .refine(
        (v) =>
          v === '' || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
        'Profile picture must be a valid JPEG, PNG, or WebP image.'
      )
      .optional(),
    careerTitle: z.string().trim().max(80).optional(),
    hobbies: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    likes: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
    motto: z.string().trim().max(180).optional(),
    usageStyle: z.enum(['TIMELINE', 'TIMERS', 'RECOVERY']).optional(),
    ianaTimezone: z.string().trim().min(1).max(100).optional(),
    bufferMinutes: z.number().int().min(0).max(45).optional(),
    workStartMinutes: z.number().int().min(0).max(1380).optional(),
    workEndMinutes: z.number().int().min(60).max(1440).optional(),
    workDays: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    persona: UserPersonaSchema.optional(),
    primaryGoal: PrimaryGoalSchema.optional(),
    stressLevel: StressLevelSchema.optional(),
    wakeMinutes: z.number().int().min(0).max(1439).optional(),
    sleepMinutes: z.number().int().min(0).max(1439).optional(),
    peakFocus: PeakFocusSchema.optional(),
    morningRituals: z.array(MorningRitualSchema).max(5).optional(),
    autopilotEnabled: z.boolean().optional(),
    alarmSound: AlarmSoundSchema.optional(),
    alarmVibrate: z.boolean().optional(),
    warnBeforeMinutes: z.number().int().min(0).max(30).optional(),
  })
  .strict();

export const PushSubscribeSchema = z
  .object({
    endpoint: z
      .string()
      .url()
      .max(2000)
      .refine((u) => u.startsWith('https://'), 'Push endpoint must use HTTPS'),
    keys: z.object({
      p256dh: z.string().min(1).max(500),
      auth: z.string().min(1).max(500),
    }),
  })
  .strict();

export const HabitCategorySchema = z.enum([
  'HEALTH',
  'FOCUS',
  'CREATIVE',
  'MINDFUL',
  'FITNESS',
  'OTHER',
]);

export const CreateHabitSchema = z
  .object({
    title: z.string().trim().min(1, 'Habit name is required').max(120),
    category: HabitCategorySchema.default('HEALTH'),
    icon: z.string().trim().min(1).max(32).default('flame'),
    targetPerDay: z.number().int().min(1).max(20).default(1),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).default([0, 1, 2, 3, 4, 5, 6]),
    reminderMinutes: z.number().int().min(0).max(1435).nullable().optional(),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(200).optional(),
  })
  .strict();

export const UpdateHabitSchema = z
  .object({
    title: z.string().trim().min(1).max(120).optional(),
    category: HabitCategorySchema.optional(),
    icon: z.string().trim().min(1).max(32).optional(),
    targetPerDay: z.number().int().min(1).max(20).optional(),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    reminderMinutes: z.number().int().min(0).max(1435).nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(200).optional(),
  })
  .strict();

export const ToggleHabitLogSchema = z
  .object({
    habitId: z.string().uuid().optional(),
    routineId: z.string().uuid().optional(),
    localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    completed: z.boolean(),
  })
  .strict()
  .refine((d) => Boolean(d.habitId || d.routineId), 'Either habitId or routineId is required');

export const RecordFocusSessionSchema = z
  .object({
    taskId: z.string().max(80).nullable().optional(),
    routineId: z.string().max(80).nullable().optional(),
    title: z.string().trim().min(1).max(180),
    projectName: z.string().trim().max(80).default('General'),
    localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    plannedMinutes: z.number().int().min(1).max(720),
    actualMinutes: z.number().int().min(1).max(720),
    addedExtraMinutes: z.number().int().min(0).max(360).default(0),
    outcome: z.enum(['COMPLETED', 'PARTIAL', 'DEFERRED']).default('COMPLETED'),
    energyAfter: z.enum(['ENERGIZED', 'STEADY', 'DRAINED']).default('STEADY'),
    reflectionNote: z.string().max(500).default(''),
  })
  .strict();

export const CreateMemoryFactSchema = z
  .object({
    category: z.enum(['RHYTHM', 'BOUNDARY', 'FOCUS', 'GOAL']).default('FOCUS'),
    text: z.string().trim().min(1, 'Rule text is required').max(240),
  })
  .strict();

export const JarvisCommandSchema = z
  .object({
    message: z.string().trim().min(1).max(600),
    todayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    history: z
      .array(
        z.object({
          role: z.enum(['user', 'assistant']),
          text: z.string().max(1200),
        })
      )
      .max(10)
      .optional(),
  })
  .strict();

export const CreateCheckoutSchema = z
  .object({
    plan: z.enum(['monthly', 'annual']),
  })
  .strict();

export const CreateFeedbackSchema = z
  .object({
    category: z.enum(['BUG', 'IDEA', 'BILLING', 'OTHER']).default('BUG'),
    message: z.string().trim().min(5, 'Please share a few details so we can help.').max(1200),
    screen: z.string().trim().max(60).default('general'),
  })
  .strict();

export const CreateExecutionFeedbackSchema = z
  .object({
    taskTitle: z.string().trim().min(1).max(180),
    plannedMinutes: z.number().int().min(1).max(720),
    actualMinutes: z.number().int().min(1).max(720),
    completedFully: z.boolean().default(true),
    startedOnTime: z.enum(['ON_TIME', 'EARLY', 'LATE', 'SLIGHTLY_LATE']).default('ON_TIME'),
    difficulty: z.string().trim().min(1).max(60).default('SMOOTH'),
    note: z.string().trim().max(500).default(''),
  })
  .strict();

export const AiSearchSchema = z
  .object({
    query: z.string().trim().min(2, 'Enter a topic or question to research.').max(500),
    todayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

export const AiVoiceDayPlanSchema = z
  .object({
    spokenIdea: z
      .string()
      .trim()
      .min(4, 'Share a rough idea of how you want your day to go.')
      .max(1200),
    todayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();



