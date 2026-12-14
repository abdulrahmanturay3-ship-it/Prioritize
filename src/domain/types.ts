export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type TaskStatus =
  | 'INBOX'
  | 'READY'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'MISSED'
  | 'ARCHIVED';
export type DeadlineKind = 'NONE' | 'HARD_INSTANT' | 'LOCAL_DATE_EOD';
export type EventCategory = 'MEETING' | 'CLASS_WORK' | 'LUNCH' | 'BREAK' | 'OTHER';
export type BlockStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'MISSED' | 'CANCELLED';

export type RecoveryStrategyId =
  | 'LOCAL_RIGHT_SHIFT'
  | 'SPLIT_AND_PACK'
  | 'PROTECT_DEADLINES_DEFER'
  | 'BOUNDARY_TRADEOFF';

export type TriggerType =
  | 'OVERRUN'
  | 'MISSED_CHECKIN'
  | 'CONFLICT_WITH_NEW_EVENT'
  | 'OVERLOAD_REPAIR'
  | 'MANUAL_REPLAN';

export type InfeasibilityKind = 'NONE' | 'PROVEN_CAPACITY_INFEASIBLE' | 'HEURISTIC_UNSOLVED';

export type UserPersona =
  | 'WORKER'
  | 'FREELANCER'
  | 'ARTIST'
  | 'STUDENT'
  | 'FOUNDER'
  | 'CUSTOM';

export type PeakFocus = 'MORNING' | 'MIDDAY' | 'EVENING';

export type MorningRitualId = 'water' | 'stretch' | 'coffee' | 'walk' | 'review';

export type PrimaryGoal = 'CALM_CONTROL' | 'DEEP_FOCUS' | 'WORK_LIFE' | 'BUILD_ROUTINE';

export type StressLevel = 'CALM' | 'BUSY' | 'OVERWHELMED';

export interface OnboardingAnchorDraft {
  id: string;
  title: string;
  category: EventCategory;
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  enabled: boolean;
}

export interface OnboardingTaskDraft {
  id: string;
  title: string;
  estimateMinutes: number;
  priority: Priority;
  scheduledDateKey?: string; // YYYY-MM-DD
  preferredStartTime?: string; // HH:MM
  dueByTime?: string; // HH:MM target completion deadline
}

export type UsageStyle = 'TIMELINE' | 'TIMERS' | 'RECOVERY';

export interface OnboardingDraft {
  displayName: string;
  careerTitle?: string;
  hobbies?: string[];
  likes?: string[];
  motto?: string;
  usageStyle?: UsageStyle;
  ianaTimezone: string;
  locationLabel: string;
  persona: UserPersona;
  primaryGoal: PrimaryGoal;
  stressLevel: StressLevel;
  wakeMinutes: number;
  sleepMinutes: number;
  morningRituals: MorningRitualId[];
  peakFocus: PeakFocus;
  dailyFocusHours: number;
  bufferMinutes: number;
  workStartMinutes: number;
  workEndMinutes: number;
  anchors: OnboardingAnchorDraft[];
  tasks: OnboardingTaskDraft[];
}

export type AlarmSoundStyle =
  | 'SIREN'
  | 'RADAR'
  | 'KLING'
  | 'BUZZER'
  | 'HORN'
  | 'BUGLE'
  | 'BELL'
  | 'CHIME'
  | 'PULSE';

export type TimelineItemType = 'anchor' | 'routine' | 'task';

export type RoutineCategory =
  | 'WORKOUT'
  | 'DEEP_WORK'
  | 'BUSINESS'
  | 'CREATIVE'
  | 'MEAL'
  | 'WIND_DOWN'
  | 'MEETING'
  | 'OTHER';

export interface RoutineDayOverride {
  startMinutes: number; // 0..1435 from local midnight
  durationMinutes?: number; // 10..480
}

export interface RoutineSlot {
  id: string;
  title: string;
  kind: 'TASK' | 'EVENT';
  itemType?: TimelineItemType;
  category: RoutineCategory;
  startMinutes: number; // 0..1435 from local midnight (default time)
  durationMinutes: number; // 10..480 (default duration)
  daysOfWeek: number[]; // 0=Sun..6=Sat
  dayOverrides?: Record<number, RoutineDayOverride>; // Per-weekday custom start time / duration
  excludedDates?: string[]; // Specific YYYY-MM-DD dates skipped without deleting the routine
  alarmEnabled: boolean;
  warnBeforeMinutes: number; // 0, 5, 10
  isActive: boolean;
  sortOrder: number;
  prepSteps?: string[];
  createdAt?: string;
}

export type PlanTier = 'FREE' | 'PRO';
export type SubscriptionStatus = 'inactive' | 'trialing' | 'active' | 'past_due' | 'canceled';

export interface UserSettings {
  uid: string;
  email: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  careerTitle?: string;
  hobbies?: string[];
  likes?: string[];
  motto?: string;
  usageStyle?: UsageStyle;
  ianaTimezone: string;
  bufferMinutes: number;
  workStartMinutes: number; // minutes since local midnight, e.g. 540 = 09:00
  workEndMinutes: number; // minutes since local midnight, e.g. 1020 = 17:00
  workDays: number[]; // 0=Sun..6=Sat
  persona?: UserPersona;
  primaryGoal?: PrimaryGoal;
  stressLevel?: StressLevel;
  wakeMinutes?: number;
  sleepMinutes?: number;
  peakFocus?: PeakFocus;
  morningRituals?: MorningRitualId[];
  autopilotEnabled?: boolean;
  alarmSound?: AlarmSoundStyle;
  alarmVibrate?: boolean;
  warnBeforeMinutes?: number;
  hasCompletedOnboarding: boolean;
  onboardingCompletedAt?: string;
  scheduleVersion: number;
  planTier?: PlanTier;
  subscriptionStatus?: SubscriptionStatus;
  currentPeriodEnd?: string | null;
}

export interface Project {
  id: string;
  name: string;
  colorToken: 'white' | 'cream' | 'lavender' | 'periwinkle';
  isInbox: boolean;
  sortOrder: number;
}

export interface Subtask {
  id: string;
  taskId: string;
  title: string;
  isCompleted: boolean;
  sortOrder: number;
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  notes: string;
  status: TaskStatus;
  priority: Priority;
  estimateMinutes: number;
  remainingMinutes: number;
  splittable: boolean;
  minChunkMinutes: number;
  deadlineKind: DeadlineKind;
  dueAt: string | null;
  dueLocalDate: string | null;
  version: number;
  subtasks: Subtask[];
  createdAt?: string;
}

export interface FixedEvent {
  id: string;
  title: string;
  itemType?: TimelineItemType;
  category: EventCategory;
  startAt: string; // ISO string
  endAt: string; // ISO string
  originIanaTz: string;
  localWallStart: string;
  isLocked: boolean;
  createdAt?: string;
}

export interface ScheduleBlock {
  id: string;
  taskId: string;
  startAt: string; // ISO string
  endAt: string; // ISO string
  originIanaTz: string;
  localWallStart: string;
  status: BlockStatus;
  isLocked: boolean;
  scheduleVersion: number;
  createdAt?: string;
}

export interface TimeInterval {
  startMs: number;
  endMs: number;
}

export interface DisruptionVector {
  sameDayBlocksMoved: number;
  sameDayMinutesShifted: number;
  cascadeDepth: number;
  tasksDeferredToNextDay: number;
  deferredPriorityImpact: number; // LOW=1, MEDIUM=2, HIGH=4
}

export interface DecisionExplanation {
  whatChanged: string;
  why: string;
  whatWasProtected: string;
  whatCanIDo: string;
}

export interface ProposedBlockChange {
  blockId: string;
  taskId: string;
  taskTitle: string;
  previousStartAt: string | null;
  previousEndAt: string | null;
  nextStartAt: string;
  nextEndAt: string;
  action: 'KEEP' | 'SHIFT' | 'SPLIT' | 'DEFER_TOMORROW' | 'CREATE';
}

export interface RecoveryOption {
  id: string;
  strategy: RecoveryStrategyId;
  title: string;
  subtitle: string;
  recommended: boolean;
  isAdvisoryOnly: boolean;
  hardValid: boolean;
  infeasibilityKind: InfeasibilityKind;
  disruptionVector: DisruptionVector;
  reasonCodes: string[];
  explanation: DecisionExplanation;
  proposedBlocks: ScheduleBlock[];
  changes: ProposedBlockChange[];
  protectedEventIds: string[];
  protectedSummary: string[];
}

export interface DecisionRecord {
  id: string;
  triggerType: TriggerType;
  affectedBlockIds: string[];
  protectedEventIds: string[];
  chosenStrategy: RecoveryStrategyId | 'MANUAL_SCHEDULE' | 'CHECKIN_COMPLETE' | 'UNDO';
  disruptionVector: DisruptionVector;
  reasonCodes: string[];
  explanationSnapshot: DecisionExplanation;
  previousSnapshot?: {
    blocks: ScheduleBlock[];
    tasks?: Array<{ id: string; status: TaskStatus; remainingMinutes: number }>;
  } | null;
  undoneAt: string | null;
  createdAt: string;
}

export interface DayCapacitySummary {
  dateKey: string; // YYYY-MM-DD
  workWindowMinutes: number;
  fixedEventMinutes: number;
  bufferMinutesReserved: number;
  openTaskCapacityMinutes: number;
  plannedTaskMinutes: number;
  remainingFreeMinutes: number;
  overflowMinutes: number;
  isOverloaded: boolean;
}

export type HabitCategory = 'HEALTH' | 'FOCUS' | 'CREATIVE' | 'MINDFUL' | 'FITNESS' | 'OTHER';

export interface Habit {
  id: string;
  title: string;
  category: HabitCategory;
  icon: string;
  targetPerDay: number;
  daysOfWeek: number[]; // 0=Sun..6=Sat
  reminderMinutes: number | null;
  durationMinutes?: number | null;
  goalDays?: number | null;
  isActive: boolean;
  sortOrder: number;
}

export interface HabitLog {
  id: string;
  habitId: string | null;
  routineId: string | null;
  localDate: string; // YYYY-MM-DD
  completedCount: number;
  completedAt: string;
}

export interface FocusSessionRecord {
  id: string;
  taskId: string | null;
  routineId: string | null;
  title: string;
  projectName: string;
  localDate: string; // YYYY-MM-DD
  plannedMinutes: number;
  actualMinutes: number;
  addedExtraMinutes: number;
  outcome: 'COMPLETED' | 'PARTIAL' | 'DEFERRED';
  energyAfter: 'ENERGIZED' | 'STEADY' | 'DRAINED';
  reflectionNote: string;
  completedAt: string;
}

export interface SyncedMemoryFact {
  id: string;
  category: 'RHYTHM' | 'BOUNDARY' | 'FOCUS' | 'GOAL';
  text: string;
  createdAt: string;
}

export interface ExecutionFeedbackRecord {
  id: string;
  taskTitle: string;
  plannedMinutes: number;
  actualMinutes: number;
  completedFully: boolean;
  startedOnTime: 'ON_TIME' | 'EARLY' | 'SLIGHTLY_LATE' | 'LATE';
  difficulty: string;
  note: string;
  createdAt: string;
}

export interface SearchGroundingSource {
  title: string;
  uri: string;
}

export interface WorkspaceState {
  user: UserSettings;
  projects: Project[];
  tasks: Task[];
  events: FixedEvent[];
  blocks: ScheduleBlock[];
  routines?: RoutineSlot[];
  habits?: Habit[];
  habitLogs?: HabitLog[];
  focusSessions?: FocusSessionRecord[];
  memoryFacts?: SyncedMemoryFact[];
  executionFeedback?: ExecutionFeedbackRecord[];
  decisionRecords: DecisionRecord[];
}
