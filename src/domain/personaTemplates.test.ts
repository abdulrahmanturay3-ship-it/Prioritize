import test from 'node:test';
import assert from 'node:assert/strict';
import { getPersonaStarterHabits, getPersonaVoiceExamples } from './personaTemplates';
import type { UserPersona } from './types';

test('non-artist personas never receive hardcoded music practice or artist prompts', () => {
  const nonArtistPersonas: UserPersona[] = ['WORKER', 'FREELANCER', 'STUDENT', 'FOUNDER', 'CUSTOM'];

  for (const persona of nonArtistPersonas) {
    const voice = getPersonaVoiceExamples(persona);
    const combinedVoiceText = [
      voice.liveHint,
      voice.placeholder,
      ...voice.quickIdeas.flatMap((q) => [q.label, q.prompt]),
    ]
      .join(' ')
      .toLowerCase();

    assert.equal(
      combinedVoiceText.includes('music practice'),
      false,
      `${persona} should not mention music practice`
    );
    assert.equal(
      combinedVoiceText.includes('i am an artist'),
      false,
      `${persona} should not hardcode artist identity`
    );
    assert.ok(voice.quickIdeas.length >= 3, `${persona} should provide 3 quick ideas`);

    const starters = getPersonaStarterHabits(persona);
    assert.equal(starters.length, 5, `${persona} should provide 5 starter habits`);
    for (const habit of starters) {
      assert.equal(habit.title.toLowerCase().includes('music'), false);
    }
  }
});

test('ARTIST persona gets tailored creative/practice voice ideas and habits', () => {
  const voice = getPersonaVoiceExamples('ARTIST');
  assert.ok(
    voice.quickIdeas.some((q) => q.prompt.toLowerCase().includes('creative')),
    'ARTIST persona should include creative practice prompt'
  );
  const starters = getPersonaStarterHabits('ARTIST');
  assert.ok(starters.some((h) => h.category === 'CREATIVE'));
});
