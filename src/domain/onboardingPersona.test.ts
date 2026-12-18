import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialOnboardingDraft } from './blueprint';
import {
  DAY_DERAILER_OPTIONS,
  LIFE_FIELD_OPTIONS,
  applyLifeFieldToDraft,
  buildCharlieIdentityReply,
  buildCharliePsychologySynthesis,
  getFieldStarterOptions,
  getTailoredMindFlowChoices,
} from './onboardingPersona';

test('LIFE_FIELD_OPTIONS covers diversified real-life roles with starters', () => {
  assert.ok(LIFE_FIELD_OPTIONS.length >= 8);
  const ids = new Set(LIFE_FIELD_OPTIONS.map((f) => f.id));
  assert.ok(ids.has('student'));
  assert.ok(ids.has('founder'));
  assert.ok(ids.has('corporate'));
  assert.ok(ids.has('creative'));
  assert.ok(ids.has('care'));
  assert.ok(ids.has('family'));
  for (const field of LIFE_FIELD_OPTIONS) {
    assert.ok(field.starters.length >= 2);
    assert.ok(field.charlieReaction.length > 20);
  }
});

test('buildCharlieIdentityReply adapts personally to name, preset field, and custom role', () => {
  const intro = buildCharlieIdentityReply('', null);
  assert.match(intro, /Charlie Blue/i);

  const founderReply = buildCharlieIdentityReply('Alex', 'founder');
  assert.match(founderReply, /Alex/);
  assert.match(founderReply, /needle-mover|hats/i);

  const customReply = buildCharlieIdentityReply('Maya', 'custom', 'Architecture + Night classes');
  assert.match(customReply, /Maya/);
  assert.match(customReply, /Architecture \+ Night classes/);
});

test('getTailoredMindFlowChoices adapts psychological choices to the user field', () => {
  const studentChoices = getTailoredMindFlowChoices('student');
  const founderChoices = getTailoredMindFlowChoices('founder');
  assert.equal(studentChoices.length, 3);
  assert.equal(founderChoices.length, 3);
  assert.notEqual(studentChoices[0].title, founderChoices[0].title);
  assert.match(studentChoices[0].title, /subject/i);
  assert.match(founderChoices[0].title, /needle-mover/i);
});

test('applyLifeFieldToDraft maps field persona and honors custom mind note', () => {
  const base = createInitialOnboardingDraft('UTC');
  const studentDraft = applyLifeFieldToDraft(base, 'student');
  assert.equal(studentDraft.persona, 'STUDENT');
  assert.match(studentDraft.motto ?? '', /study/i);

  const customDraft = applyLifeFieldToDraft(
    base,
    'custom',
    'Music producer',
    'Keep mornings clear for mixing sessions'
  );
  assert.equal(customDraft.persona, 'CUSTOM');
  assert.equal(customDraft.motto, 'Keep mornings clear for mixing sessions');

  assert.equal(getFieldStarterOptions('creative').length, 2);
});

test('buildCharliePsychologySynthesis synthesizes derailer, field, and pace into a protective rule', () => {
  assert.ok(DAY_DERAILER_OPTIONS.length >= 5);
  const synthesis = buildCharliePsychologySynthesis({
    firstName: 'Alex',
    fieldId: 'founder',
    psychologyStyle: 'deep_first',
    derailerId: 'context_switching',
  });
  assert.match(synthesis.reply, /Alex/);
  assert.match(synthesis.reply, /Founder \/ Business/);
  assert.match(synthesis.protectiveRule, /uninterrupted focus/i);
  assert.equal(synthesis.recommendedBufferMinutes, 10);

  const customRule = buildCharliePsychologySynthesis({
    firstName: 'Alex',
    fieldId: 'founder',
    psychologyStyle: 'gentle_pace',
    derailerId: 'overbooked',
    customMindNote: 'No calls before 11 AM',
  });
  assert.equal(customRule.protectiveRule, 'No calls before 11 AM');
  assert.equal(customRule.recommendedBufferMinutes, 15);

  // Single-choice Step 2 (derailerId: null) must match each pace option's real bufferMinutes
  const gentlePace = buildCharliePsychologySynthesis({
    firstName: 'Alex',
    fieldId: 'founder',
    psychologyStyle: 'gentle_pace',
    derailerId: null,
  });
  assert.equal(gentlePace.recommendedBufferMinutes, 20);
  assert.match(gentlePace.protectiveRule, /20m buffers/i);
  assert.match(gentlePace.reply, /Alex/);
  assert.ok(!gentlePace.reply.includes('Founder / Business'));

  const deepFirst = buildCharliePsychologySynthesis({
    firstName: 'Alex',
    fieldId: 'founder',
    psychologyStyle: 'deep_first',
    derailerId: null,
  });
  assert.equal(deepFirst.recommendedBufferMinutes, 15);

  const rhythmGuard = buildCharliePsychologySynthesis({
    firstName: 'Alex',
    fieldId: 'founder',
    psychologyStyle: 'rhythm_guard',
    derailerId: null,
  });
  assert.equal(rhythmGuard.recommendedBufferMinutes, 15);
});

