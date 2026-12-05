import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDashboardAnalytics } from './insightsMetrics';
import { computeDayCapacity, dateKeyToDayStartMs } from './scheduler';
import { createSampleWorkspaceState } from './sampleData';

const TODAY = '2026-11-28';

test('computeDashboardAnalytics calculates real KPIs, donut segments, 7-day rhythm, and project rows', () => {
  const anchorMs = dateKeyToDayStartMs(TODAY) + 590 * 60_000;
  const workspace = createSampleWorkspaceState(anchorMs, 'UTC');

  // Mark the first block & its task as COMPLETED to verify reclaimed focus & completion rate
  workspace.blocks[0] = { ...workspace.blocks[0], status: 'COMPLETED' };
  workspace.tasks = workspace.tasks.map((t) =>
    t.id === workspace.blocks[0].taskId ? { ...t, status: 'COMPLETED', remainingMinutes: 0 } : t
  );

  const capacity = computeDayCapacity(TODAY, workspace.user, workspace.events, workspace.blocks, []);
  const analytics = computeDashboardAnalytics(workspace, capacity, TODAY);

  assert.equal(analytics.completedBlocksToday, 1);
  assert.ok(analytics.focusReclaimedMinutes >= 45);
  assert.ok(analytics.completionRatePercent > 0);
  assert.equal(analytics.weeklyRhythm.length, 7);
  assert.equal(analytics.weeklyRhythm.filter((d) => d.isToday).length, 1);
  assert.equal(analytics.donutSegments.length, 4);
  assert.ok(analytics.projectRows.length >= 1);
});

test('computeDashboardAnalytics handles empty workspace cleanly with zero NaN values', () => {
  const anchorMs = dateKeyToDayStartMs(TODAY) + 590 * 60_000;
  const workspace = createSampleWorkspaceState(anchorMs, 'UTC');
  workspace.tasks = [];
  workspace.blocks = [];
  workspace.events = [];

  const capacity = computeDayCapacity(TODAY, workspace.user, [], [], []);
  const analytics = computeDashboardAnalytics(workspace, capacity, TODAY);

  assert.equal(analytics.completionRatePercent, 0);
  assert.equal(analytics.focusReclaimedMinutes, 0);
  assert.equal(analytics.totalBlocksToday, 0);
  assert.equal(analytics.donutSegments.every((s) => Number.isFinite(s.percent)), true);
});
