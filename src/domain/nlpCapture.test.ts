import test from 'node:test';
import assert from 'node:assert/strict';
import { parseNaturalCapture } from './nlpCapture';
import type { Project } from './types';

const SAMPLE_PROJECTS: Project[] = [
  { id: 'p-client', name: 'Client Launch', colorToken: 'white', isInbox: false, sortOrder: 0 },
  { id: 'p-personal', name: 'Personal', colorToken: 'lavender', isInbox: false, sortOrder: 1 },
];

test('parseNaturalCapture extracts title, tomorrow, 3pm, duration, priority, and project tag', () => {
  const res = parseNaturalCapture(
    'Client pitch tomorrow at 3pm 45m !high #client',
    '2026-11-28',
    SAMPLE_PROJECTS
  );

  assert.equal(res.cleanTitle, 'Client pitch');
  assert.equal(res.suggestedKind, 'EVENT');
  assert.equal(res.dateKey, '2026-11-29');
  assert.equal(res.dateLabel, 'Tomorrow');
  assert.equal(res.startTime, '15:00');
  assert.equal(res.endTime, '15:45');
  assert.equal(res.durationMinutes, 45);
  assert.equal(res.priority, 'HIGH');
  assert.equal(res.matchedProjectId, 'p-client');
  assert.equal(res.hasSmartTokens, true);
});

test('parseNaturalCapture handles flexible task without clock time cleanly', () => {
  const res = parseNaturalCapture('Write sprint summary 1.5h p2 #personal', '2026-11-28', SAMPLE_PROJECTS);

  assert.equal(res.cleanTitle, 'Write sprint summary');
  assert.equal(res.suggestedKind, 'TASK');
  assert.equal(res.startTime, null);
  assert.equal(res.durationMinutes, 90);
  assert.equal(res.priority, 'MEDIUM');
  assert.equal(res.matchedProjectId, 'p-personal');
});

test('parseNaturalCapture parses multi-hour compound durations like 2h 30m and 3 hours', () => {
  const compound = parseNaturalCapture('Architecture deep dive 2h 30m tomorrow', '2026-11-28', SAMPLE_PROJECTS);
  assert.equal(compound.cleanTitle, 'Architecture deep dive');
  assert.equal(compound.durationMinutes, 150);
  assert.equal(compound.dateKey, '2026-11-29');

  const threeHrs = parseNaturalCapture('Studio mastering 3 hours', '2026-11-28', SAMPLE_PROJECTS);
  assert.equal(threeHrs.cleanTitle, 'Studio mastering');
  assert.equal(threeHrs.durationMinutes, 180);
});
