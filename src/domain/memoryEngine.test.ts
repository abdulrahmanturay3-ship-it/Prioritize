import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPersonalMemoryFact,
  computeMemoryInsights,
  createSeededMemoryState,
  recordSessionMemory,
  removePersonalMemoryFact,
} from './memoryEngine';

test('recordSessionMemory prepends new reflection and updates adaptive insights', () => {
  const base = createSeededMemoryState(new Date('2026-11-28T10:00:00Z').getTime());
  const next = recordSessionMemory(base, {
    taskId: 'task-1',
    taskTitle: 'Draft Proposal',
    projectName: 'Client Launch',
    plannedMinutes: 60,
    actualMinutes: 75,
    addedExtraMinutes: 15,
    outcome: 'COMPLETED',
    energyAfter: 'ENERGIZED',
    reflectionNote: 'Finished cleanly after adding 15 minutes for review.',
    completedAt: '2026-11-28T10:45:00Z',
  });

  assert.equal(next.sessions.length, base.sessions.length + 1);
  assert.equal(next.sessions[0].taskTitle, 'Draft Proposal');
  assert.equal(next.sessions[0].addedExtraMinutes, 15);

  const insights = computeMemoryInsights(next);
  assert.equal(insights.totalSessionsLogged, 5);
  assert.ok(insights.avgEstimationDeltaPct > 0);
  assert.equal(insights.bestEnergyWindow, 'Morning');
  assert.equal(insights.totalExtraMinutesAdded, 55);
  assert.ok(insights.adaptiveImprovements.length >= 2);
  assert.ok(!insights.adaptiveImprovements.some((i) => /execution window|cushion/i.test(i.title)));
});

test('personal memory facts can be added and removed cleanly', () => {
  const empty = { sessions: [], facts: [] };
  const added = addPersonalMemoryFact(empty, 'Always keep Fridays light after 2 PM', 'BOUNDARY');
  assert.equal(added.facts.length, 1);
  assert.equal(added.facts[0].category, 'BOUNDARY');

  const removed = removePersonalMemoryFact(added, added.facts[0].id);
  assert.equal(removed.facts.length, 0);
});
