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
});
