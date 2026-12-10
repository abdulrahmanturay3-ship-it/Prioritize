import type { HabitCategory, UserPersona } from './types';

export interface PersonaVoiceExamples {
  quickIdeas: Array<{ label: string; prompt: string }>;
  liveHint: string;
  placeholder: string;
}

export interface PersonaStarterHabit {
  title: string;
  category: HabitCategory;
  daysOfWeek: number[];
  reminderMinutes: number | null;
  durationMinutes: number | null;
  goalDays: number | null;
}

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];

/**
 * Returns persona-aware voice planning prompts & quick examples so non-artist users
 * never see hardcoded "music practice" or artist examples unless they actually chose ARTIST.
 */
export function getPersonaVoiceExamples(
  persona?: UserPersona,
  careerRole?: string
): PersonaVoiceExamples {
  const roleSuffix =
    careerRole && careerRole.trim().length > 0 && careerRole.trim().length <= 42
      ? ` as a ${careerRole.trim()}`
      : '';

  switch (persona) {
    case 'ARTIST':
      return {
        quickIdeas: [
          {
            label: 'Creative & Craft Day',
            prompt:
              'I wake up at 7:30 AM. I need 2 hours of deep creative practice or music, 2 hours on business & promotion, a workout, lunch, and dinner before winding down at 10 PM.',
          },
          {
            label: 'Studio Sprint',
            prompt:
              'Today I have a 3-hour studio or art block in the morning, messages after lunch, a quick walk at 5 PM, and dinner at 7 PM.',
          },
          {
            label: 'Balanced Recovery',
            prompt:
              'Keep today calm: one 90-minute creative session, errands after lunch, light movement, and screen-free rest tonight.',
          },
        ],
        liveHint:
          'Speak naturally — e.g. "Set my studio practice for 2 hours, lunch at 1, and wrap up by 9 PM."',
        placeholder:
          'Tell Charlie about your day — e.g. "2 hours of practice in the afternoon, client messages at 11, workout at 6 PM..."',
      };

    case 'STUDENT':
      return {
        quickIdeas: [
          {
            label: 'Classes & Study Day',
            prompt:
              'I wake up at 7:30 AM. I have lectures from 9 AM to 12 PM, lunch at 12:30, a 2-hour study sprint in the afternoon, workout at 5 PM, and dinner at 7 PM.',
          },
          {
            label: 'Exam Prep Focus',
            prompt:
              'Help me plan two 90-minute study sessions with real breaks in between, lunch at 1 PM, and an early wind-down at 10 PM.',
          },
          {
            label: 'Assignment Catch-up',
            prompt:
              'I need to finish two assignments today without burning out. Protect my meals and leave 1 hour free this evening.',
          },
        ],
        liveHint:
          'Speak naturally — e.g. "I have class at 10, need 2 hours to study math, and want to finish by 8 PM."',
        placeholder:
          'Tell Charlie about your day — e.g. "Class from 9 to 11, 90-minute study block after lunch, gym at 5 PM..."',
      };

    case 'FOUNDER':
      return {
        quickIdeas: [
          {
            label: 'Founder Deep Build',
            prompt:
              'I wake up at 7:00 AM. Protect 3 hours of deep product building in the morning, lunch at 12:30, customer calls & growth in the afternoon, workout at 6 PM, and dinner at 7:30 PM.',
          },
          {
            label: 'Sales & Outreach Day',
            prompt:
              'Plan 2 hours of high-leverage outreach and follow-ups, 90 minutes on roadmap work, a proper lunch break, and a clean 7 PM stop.',
          },
          {
            label: 'Reset & Strategy',
            prompt:
              'Keep today focused: 2 hours of weekly planning and priorities, team check-ins at 2 PM, and an unhurried evening.',
          },
        ],
        liveHint:
          'Speak naturally — e.g. "Block 3 hours for product work, calls at 2 PM, and protect dinner at 7."',
        placeholder:
          'Tell Charlie about your day — e.g. "Deep build sprint 9 to 12, partner calls at 2 PM, gym at 6 PM..."',
      };

    case 'FREELANCER':
      return {
        quickIdeas: [
          {
            label: 'Client Delivery Day',
            prompt:
              'I wake up at 7:30 AM. Block 2 hours for my top client deliverable, lunch at 12:30, client emails & invoicing at 2 PM, a 30-minute walk, and dinner at 7 PM.',
          },
          {
            label: 'Deep Work + Admin',
            prompt:
              'Give me two 90-minute focus blocks for client work, batch messages into one 45-minute window, and stop work by 6 PM.',
          },
          {
            label: 'Light Recharge Day',
            prompt:
              'One key client milestone this morning, errands and lunch midday, and a calm afternoon off screens.',
          },
        ],
        liveHint:
          'Speak naturally — e.g. "Client project from 9 to 11:30, invoices at 3 PM, and finish work by 6."',
        placeholder:
          'Tell Charlie about your day — e.g. "Client sprint 9–11, lunch at 12:30, proposals at 2 PM, walk at 5:30..."',
      };

    case 'WORKER':
      return {
        quickIdeas: [
          {
            label: 'Focused Workday',
            prompt:
              'I work 9 AM to 5 PM. Protect a 2-hour deep work block before lunch, handle meetings and email in the afternoon, workout at 6 PM, and dinner at 7:30 PM.',
          },
          {
            label: 'Meeting-Heavy Day',
            prompt:
              'I have meetings across midday. Fit my top two work tasks into the open gaps, protect lunch, and keep my evening free.',
          },
          {
            label: 'Calm Catch-up',
            prompt:
              'Help me clear my backlog calmly: three 45-minute focus blocks with breathing room, lunch at 12:30, and off work at 5:30 PM.',
          },
        ],
        liveHint:
          'Speak naturally — e.g. "Standup at 9:30, deep work on the report before lunch, and gym at 6 PM."',
        placeholder:
          'Tell Charlie about your day — e.g. "Work 9 to 5, report draft in the morning, team sync at 2, dinner at 7..."',
      };

    case 'CUSTOM':
    default:
      return {
        quickIdeas: [
          {
            label: 'Balanced Focus Day',
            prompt: `I wake up at 7:30 AM${roleSuffix}. Plan a 2-hour main focus block in the morning, lunch at 12:30, a second project block in the afternoon, movement at 5:30 PM, and a calm evening.`,
          },
          {
            label: 'Calm & Steady',
            prompt:
              'Today feels full. Pick my top 2 priorities, protect breakfast, lunch, and dinner, and leave breathing room between blocks.',
          },
          {
            label: 'Personal Projects Day',
            prompt:
              'Give me two focused sessions on my personal goals, time for errands and reading, and a clean wind-down by 10 PM.',
          },
        ],
        liveHint:
          'Speak naturally — e.g. "Plan my morning focus block, lunch at 1 PM, and an evening walk at 6."',
        placeholder:
          'Tell Charlie what matters today — e.g. "2 hours on my main project, lunch at 12:30, walk at 5:30 PM..."',
      };
  }
}

/**
 * Returns 5 persona-tailored starter habit ideas with sensible default times, durations, and challenge goals.
 */
export function getPersonaStarterHabits(persona?: UserPersona): PersonaStarterHabit[] {
  switch (persona) {
    case 'ARTIST':
      return [
        { title: 'Practice craft or instrument', category: 'CREATIVE', daysOfWeek: EVERY_DAY, reminderMinutes: 1020, durationMinutes: 60, goalDays: 14 },
        { title: 'Warm up & stretch', category: 'FITNESS', daysOfWeek: EVERY_DAY, reminderMinutes: 480, durationMinutes: 20, goalDays: 14 },
        { title: 'Drink 2L water', category: 'HEALTH', daysOfWeek: EVERY_DAY, reminderMinutes: null, durationMinutes: null, goalDays: 30 },
        { title: 'Share or document progress', category: 'FOCUS', daysOfWeek: WEEKDAYS, reminderMinutes: 900, durationMinutes: 30, goalDays: 14 },
        { title: 'Screen-free wind down', category: 'MINDFUL', daysOfWeek: EVERY_DAY, reminderMinutes: 1320, durationMinutes: 30, goalDays: 14 },
      ];

    case 'STUDENT':
      return [
        { title: 'Focused review session', category: 'FOCUS', daysOfWeek: WEEKDAYS, reminderMinutes: 960, durationMinutes: 60, goalDays: 14 },
        { title: 'Read 15 pages', category: 'FOCUS', daysOfWeek: EVERY_DAY, reminderMinutes: 1260, durationMinutes: 20, goalDays: 30 },
        { title: 'Move body 25m', category: 'FITNESS', daysOfWeek: [1, 3, 5, 6], reminderMinutes: 1050, durationMinutes: 25, goalDays: 14 },
        { title: 'Drink 2L water', category: 'HEALTH', daysOfWeek: EVERY_DAY, reminderMinutes: null, durationMinutes: null, goalDays: 30 },
        { title: 'No phone 30m before sleep', category: 'MINDFUL', daysOfWeek: EVERY_DAY, reminderMinutes: 1350, durationMinutes: 30, goalDays: 7 },
      ];

    case 'FOUNDER':
      return [
        { title: 'Daily product or growth sprint', category: 'FOCUS', daysOfWeek: WEEKDAYS, reminderMinutes: 540, durationMinutes: 60, goalDays: 14 },
        { title: 'Morning workout or walk', category: 'FITNESS', daysOfWeek: [1, 2, 3, 4, 5, 6], reminderMinutes: 450, durationMinutes: 30, goalDays: 30 },
        { title: '5-minute evening review', category: 'MINDFUL', daysOfWeek: WEEKDAYS, reminderMinutes: 1140, durationMinutes: 15, goalDays: 14 },
        { title: 'Drink 2L water', category: 'HEALTH', daysOfWeek: EVERY_DAY, reminderMinutes: null, durationMinutes: null, goalDays: 30 },
        { title: 'Read industry or book 20m', category: 'FOCUS', daysOfWeek: EVERY_DAY, reminderMinutes: 1290, durationMinutes: 20, goalDays: 30 },
      ];

    case 'FREELANCER':
      return [
        { title: 'Deep client focus sprint', category: 'FOCUS', daysOfWeek: WEEKDAYS, reminderMinutes: 570, durationMinutes: 60, goalDays: 14 },
        { title: 'Midday walk outdoors', category: 'FITNESS', daysOfWeek: EVERY_DAY, reminderMinutes: 780, durationMinutes: 20, goalDays: 14 },
        { title: 'Inbox zero check-in', category: 'FOCUS', daysOfWeek: WEEKDAYS, reminderMinutes: 960, durationMinutes: 20, goalDays: 7 },
        { title: 'Drink 2L water', category: 'HEALTH', daysOfWeek: EVERY_DAY, reminderMinutes: null, durationMinutes: null, goalDays: 30 },
        { title: 'Evening disconnect ritual', category: 'MINDFUL', daysOfWeek: EVERY_DAY, reminderMinutes: 1140, durationMinutes: 30, goalDays: 14 },
      ];

    case 'WORKER':
      return [
        { title: 'Morning movement 20m', category: 'FITNESS', daysOfWeek: [1, 2, 3, 4, 5, 6], reminderMinutes: 450, durationMinutes: 20, goalDays: 14 },
        { title: 'One distraction-free hour', category: 'FOCUS', daysOfWeek: WEEKDAYS, reminderMinutes: 570, durationMinutes: 60, goalDays: 14 },
        { title: 'Drink 2L water', category: 'HEALTH', daysOfWeek: EVERY_DAY, reminderMinutes: null, durationMinutes: null, goalDays: 30 },
        { title: 'Read 15 minutes', category: 'FOCUS', daysOfWeek: EVERY_DAY, reminderMinutes: 1260, durationMinutes: 15, goalDays: 30 },
        { title: 'Screen-free wind down', category: 'MINDFUL', daysOfWeek: EVERY_DAY, reminderMinutes: 1320, durationMinutes: 30, goalDays: 14 },
      ];

    case 'CUSTOM':
    default:
      return [
        { title: 'Practice a personal skill', category: 'CREATIVE', daysOfWeek: EVERY_DAY, reminderMinutes: 1020, durationMinutes: 45, goalDays: 14 },
        { title: 'Move body 20m', category: 'FITNESS', daysOfWeek: [1, 2, 3, 4, 5, 6], reminderMinutes: 480, durationMinutes: 20, goalDays: 14 },
        { title: 'Drink 2L water', category: 'HEALTH', daysOfWeek: EVERY_DAY, reminderMinutes: null, durationMinutes: null, goalDays: 30 },
        { title: 'Read or learn 20m', category: 'FOCUS', daysOfWeek: EVERY_DAY, reminderMinutes: 1260, durationMinutes: 20, goalDays: 30 },
        { title: 'Screen-free wind down', category: 'MINDFUL', daysOfWeek: EVERY_DAY, reminderMinutes: 1320, durationMinutes: 30, goalDays: 14 },
      ];
  }
}
