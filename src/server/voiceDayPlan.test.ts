import test from 'node:test';
import assert from 'node:assert/strict';
import { LIVE_VOICE_MODEL, VOICE_DAY_PLANNER_MODEL } from './aiRoutes.ts';
import { AiVoiceDayPlanSchema } from '../shared/schemas.ts';

test('Live Voice and Voice Day Planner use active supported Gemini models', () => {
  assert.equal(LIVE_VOICE_MODEL, 'gemini-4-live');
  assert.equal(VOICE_DAY_PLANNER_MODEL, 'gemini-4-hydrogen');
});

test('AiVoiceDayPlanSchema accepts spoken rough day idea and rejects invalid inputs', () => {
  const valid = AiVoiceDayPlanSchema.safeParse({
    spokenIdea:
      'I am an artist, plan my day from 7 AM wake up, workout, breakfast, 2 hours of music practice, lunch, and evening wind down.',
    todayKey: '2026-12-05',
  });
  assert.equal(valid.success, true);

  const tooShort = AiVoiceDayPlanSchema.safeParse({
    spokenIdea: 'hi',
    todayKey: '2026-12-05',
  });
  assert.equal(tooShort.success, false);

  const badDate = AiVoiceDayPlanSchema.safeParse({
    spokenIdea: 'Plan my day with morning workout and studio session',
    todayKey: '12-05-2026',
  });
  assert.equal(badDate.success, false);
});
