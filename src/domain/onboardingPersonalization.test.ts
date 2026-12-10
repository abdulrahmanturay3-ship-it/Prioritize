import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  HEAVIEST_LOAD_OPTIONS,
  deriveOnboardingProfileFromLoads,
  formatMirrorEchoLine,
  getTailoredStarterOptions,
  toggleHeavyLoadSelection,
} from './onboardingPersonalization';

describe('onboardingPersonalization domain', () => {
  it('exposes the exact 6 inclusive load pills without exclusion', () => {
    assert.deepEqual(
      HEAVIEST_LOAD_OPTIONS.map((o) => o.label),
      [
        'Building a business',
        'Work & career',
        'Personal goals',
        'Home & family',
        'Studies & exams',
        'Too many ideas at once',
      ]
    );
  });

  it('keeps 1–2 selected pills and smoothly replaces oldest on a 3rd tap', () => {
    let picked = toggleHeavyLoadSelection([], 'business');
    assert.deepEqual(picked, ['business']);

    picked = toggleHeavyLoadSelection(picked, 'personal');
    assert.deepEqual(picked, ['business', 'personal']);

    // Selecting a 3rd replaces the oldest pick cleanly
    picked = toggleHeavyLoadSelection(picked, 'studies');
    assert.deepEqual(picked, ['personal', 'studies']);

    // Deselecting works cleanly
    picked = toggleHeavyLoadSelection(picked, 'personal');
    assert.deepEqual(picked, ['studies']);
  });

  it('formats the exact Screen 2 dynamic echo sentence for 0, 1, and 2 picks', () => {
    assert.equal(
      formatMirrorEchoLine(['business', 'personal']),
      "Got it. Let's protect your time for Business & Personal Goals without burning you out."
    );

    assert.equal(
      formatMirrorEchoLine(['studies']),
      "Got it. Let's protect your time for Studies & Exams without burning you out."
    );

    assert.equal(
      formatMirrorEchoLine(['work', 'home']),
      "Got it. Let's protect your time for Work & Career and Home & Family without burning you out."
    );

    assert.equal(
      formatMirrorEchoLine([]),
      "Got it. Let's protect your time for what matters most without burning you out."
    );
  });

  it('ranks tailored starter tasks first based on Screen 1 choices', () => {
    const starters = getTailoredStarterOptions(['studies', 'home']);
    assert.equal(starters.length, 6);
    assert.equal(starters[0].matchedLoadId, 'studies');
    assert.equal(starters[1].matchedLoadId, 'studies');
    assert.equal(starters[2].matchedLoadId, 'home');
    assert.equal(starters[3].matchedLoadId, 'home');
  });

  it('derives persona and primary goal cleanly from selected loads', () => {
    assert.deepEqual(deriveOnboardingProfileFromLoads(['business', 'personal']), {
      persona: 'FOUNDER',
      primaryGoal: 'DEEP_FOCUS',
    });
    assert.deepEqual(deriveOnboardingProfileFromLoads(['studies']), {
      persona: 'STUDENT',
      primaryGoal: 'BUILD_ROUTINE',
    });
    assert.deepEqual(deriveOnboardingProfileFromLoads(['home']), {
      persona: 'CUSTOM',
      primaryGoal: 'WORK_LIFE',
    });
  });
});
