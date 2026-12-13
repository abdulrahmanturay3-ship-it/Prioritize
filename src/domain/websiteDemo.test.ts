import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PAIN_SCENARIOS,
  applyLiveTimeShift,
  computeDayHealth,
  formatClockMinutes,
  formatCountdownClock,
  formatDurationCompact,
  getPainScenarioById,
  resolveInstallGuideTab,
  type DemoTimelineBlock,
} from './websiteDemo';

describe('websiteDemo domain', () => {
  it('exposes 3 distinct real-life pain scenarios with chaos and structured blocks', () => {
    assert.equal(PAIN_SCENARIOS.length, 3);
    for (const scenario of PAIN_SCENARIOS) {
      assert.ok(scenario.chaosItems.length >= 4);
      assert.ok(scenario.structuredBlocks.length >= 4);
      assert.ok(scenario.structuredBlocks.some((b) => b.protected));
      assert.ok(scenario.structuredBlocks.some((b) => b.isLive));
    }
    assert.equal(getPainScenarioById('messy-day').id, 'messy-day');
  });

  it('formats clock minutes, compact durations, and countdowns cleanly', () => {
    assert.equal(formatClockMinutes(9 * 60 + 45), '9:45 AM');
    assert.equal(formatClockMinutes(12 * 60 + 30), '12:30 PM');
    assert.equal(formatClockMinutes(0), '12:00 AM');
    assert.equal(formatDurationCompact(90), '1h 30m');
    assert.equal(formatDurationCompact(45), '45m');
    assert.equal(formatDurationCompact(120), '2h');
    assert.equal(formatCountdownClock(1499), '24:59');
  });

  it('shifts flexible blocks cleanly while locking protected anchors and avoiding overlaps', () => {
    const blocks: DemoTimelineBlock[] = [
      {
        id: 'b1',
        title: 'Design sprint',
        startMinutes: 11 * 60 + 15,
        durationMinutes: 60,
        category: 'focus',
        protected: false,
        chimeLabel: 'Gentle chime',
      },
      {
        id: 'b2',
        title: 'Lunch & walk',
        startMinutes: 12 * 60 + 30,
        durationMinutes: 45,
        category: 'protected',
        protected: true,
        chimeLabel: 'Protected',
      },
      {
        id: 'b3',
        title: 'Publish & share',
        startMinutes: 14 * 60,
        durationMinutes: 45,
        category: 'routine',
        protected: false,
        chimeLabel: 'Batch',
      },
    ];

    const shifted = applyLiveTimeShift(blocks, 30);
    // Protected lunch stays exactly at 12:30 PM (750)
    assert.equal(shifted[1].startMinutes, 12 * 60 + 30);
    // Design sprint would have overlapped 12:30–1:15 PM (11:45–12:45), so it leaps cleanly after lunch (1:30 PM)
    assert.equal(shifted[0].startMinutes, 13 * 60 + 30);
    // Publish & share follows after shifted design sprint without colliding (14:45 = 2:45 PM)
    assert.equal(shifted[2].startMinutes, 14 * 60 + 45);
    // Original blocks remain unmutated
    assert.equal(blocks[0].startMinutes, 11 * 60 + 15);
  });

  it('computes honest day capacity metrics directly from scheduled blocks', () => {
    const scenario = getPainScenarioById('school-career');
    const health = computeDayHealth(
      scenario.structuredBlocks,
      scenario.wakeMinutes,
      scenario.sleepMinutes
    );
    assert.equal(health.wakingMinutes, 16 * 60);
    assert.equal(health.plannedMinutes, 60 + 75 + 75 + 60);
    assert.equal(health.protectedMinutes, 60 + 75);
    assert.equal(health.openMinutes, health.wakingMinutes - health.plannedMinutes);
    assert.ok(health.capacityPercent > 0 && health.capacityPercent <= 100);
  });

  it('maps detected device platform to the right PWA install tab', () => {
    assert.equal(resolveInstallGuideTab('android'), 'android');
    assert.equal(resolveInstallGuideTab('ios'), 'ios');
    assert.equal(resolveInstallGuideTab('desktop'), 'desktop');
    assert.equal(resolveInstallGuideTab(undefined), 'desktop');
  });

  it('sanitizes visitor first names and builds personalized timeline copy cleanly', async () => {
    const mod = await import('./websiteDemo');
    assert.equal(mod.sanitizeVisitorName('  Maya   Lin!  '), 'Maya');
    assert.equal(mod.sanitizeVisitorName('   '), '');
    assert.equal(mod.buildPersonalizedTimelineTitle('Maya'), 'Maya’s Calm Day');
    assert.equal(mod.buildPersonalizedTimelineTitle(''), 'Your Calm Day');

    const scenario = getPainScenarioById('messy-day');
    const chaosNote = mod.buildPersonalizedCharlieNote('Maya', scenario, 'chaos', 0);
    assert.ok(chaosNote.startsWith('Maya, '));

    const shiftedNote = mod.buildPersonalizedCharlieNote('Maya', scenario, 'flow', 30);
    assert.ok(shiftedNote.includes('Maya'));
    assert.ok(shiftedNote.includes('+30m'));

    assert.ok(mod.CRAFT_HABIT_DEMOS.length >= 3);
    assert.ok(mod.CRAFT_HABIT_DEMOS.every((h) => h.completedDays <= h.targetDays));
  });

  it('builds /app query params for hero drafts, persona slugs, and quick-action modes', async () => {
    const mod = await import('./websiteDemo');
    assert.equal(mod.buildAppLaunchQuery({ draft: '  Ship deck  ' }), '?draft=Ship%20deck');
    assert.equal(mod.buildAppLaunchQuery({ draft: '   ', persona: 'student' }), '?persona=student');
    assert.equal(mod.buildAppLaunchQuery({ modeQuery: '?action=voice' }), '?action=voice');
    assert.equal(mod.buildAppLaunchQuery(), '');
    assert.equal(mod.PERSONA_CARDS.length, 4);
    assert.equal(mod.QUICK_ACTION_MODES.length, 4);
    assert.equal(mod.FIRST_60_STEPS.length, 4);
  });
});
