import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyMiddleAnchorsOrder,
  computeNextQuarterHourHHMM,
  computeNowBeamInsertIndex,
  computeTaskVerticalProgress,
  deduplicateTimelineEntries,
  format12hPartsToHHMM,
  moveMiddleAnchorById,
  parseHHMMTo12hParts,
  partitionAnchors,
} from './timelineHelpers';

test('parseHHMMTo12hParts handles midnight, noon, morning, and evening times cleanly', () => {
  assert.deepEqual(parseHHMMTo12hParts('00:00'), { hour12: 12, minute: 0, meridiem: 'AM' });
  assert.deepEqual(parseHHMMTo12hParts('07:30'), { hour12: 7, minute: 30, meridiem: 'AM' });
  assert.deepEqual(parseHHMMTo12hParts('12:00'), { hour12: 12, minute: 0, meridiem: 'PM' });
  assert.deepEqual(parseHHMMTo12hParts('16:15'), { hour12: 4, minute: 15, meridiem: 'PM' });
  assert.deepEqual(parseHHMMTo12hParts('23:45'), { hour12: 11, minute: 45, meridiem: 'PM' });
  assert.deepEqual(parseHHMMTo12hParts(''), { hour12: 9, minute: 0, meridiem: 'AM' });
});

test('format12hPartsToHHMM converts back to canonical 2-digit HH:MM', () => {
  assert.equal(format12hPartsToHHMM(12, 0, 'AM'), '00:00');
  assert.equal(format12hPartsToHHMM(7, 5, 'AM'), '07:05');
  assert.equal(format12hPartsToHHMM(12, 30, 'PM'), '12:30');
  assert.equal(format12hPartsToHHMM(4, 0, 'PM'), '16:00');
  assert.equal(format12hPartsToHHMM(11, 45, 'PM'), '23:45');
});

test('moveMiddleAnchorById keeps wake first and sleep last while swapping middle habits and slots', () => {
  const anchors = [
    { id: 'essential-wake', startTime: '07:00', endTime: '07:30' },
    { id: 'essential-breakfast', startTime: '07:30', endTime: '08:00' },
    { id: 'essential-workout', startTime: '08:15', endTime: '09:00' },
    { id: 'essential-lunch', startTime: '12:30', endTime: '13:15' },
    { id: 'essential-dinner', startTime: '19:00', endTime: '19:45' },
    { id: 'essential-sleep', startTime: '22:30', endTime: '23:00' },
  ];

  // Move workout before breakfast
  const movedUp = moveMiddleAnchorById(anchors, 'essential-workout', 'up');
  assert.deepEqual(
    movedUp.map((a) => a.id),
    [
      'essential-wake',
      'essential-workout',
      'essential-breakfast',
      'essential-lunch',
      'essential-dinner',
      'essential-sleep',
    ]
  );
  // Workout takes the earlier 7:30 slot and Breakfast shifts to 8:15
  assert.equal(movedUp[1].startTime, '07:30');
  assert.equal(movedUp[2].startTime, '08:15');
  // Boundaries untouched
  assert.equal(movedUp[0].id, 'essential-wake');
  assert.equal(movedUp[5].id, 'essential-sleep');

  // Trying to move first middle item further up is a no-op (never displaces wake)
  const noOp = moveMiddleAnchorById(movedUp, 'essential-workout', 'up');
  assert.deepEqual(noOp.map((a) => a.id), movedUp.map((a) => a.id));
});

test('applyMiddleAnchorsOrder preserves wake and sleep boundaries after drag reorder', () => {
  const anchors = [
    { id: 'essential-wake', startTime: '07:00', endTime: '07:30' },
    { id: 'essential-breakfast', startTime: '08:00', endTime: '08:30' },
    { id: 'essential-lunch', startTime: '12:30', endTime: '13:15' },
    { id: 'essential-workout', startTime: '17:30', endTime: '18:15' },
    { id: 'essential-sleep', startTime: '22:30', endTime: '23:00' },
  ];
  const { middle } = partitionAnchors(anchors);
  // Drag workout to the top of middle list
  const draggedMiddle = [middle[2], middle[0], middle[1]];
  const reordered = applyMiddleAnchorsOrder(anchors, draggedMiddle, { swapTimeSlots: true });

  assert.equal(reordered[0].id, 'essential-wake');
  assert.equal(reordered[1].id, 'essential-workout');
  assert.equal(reordered[1].startTime, '08:00');
  assert.equal(reordered[2].id, 'essential-breakfast');
  assert.equal(reordered[2].startTime, '12:30');
  assert.equal(reordered[4].id, 'essential-sleep');
});

test('computeTaskVerticalProgress clamps between 0 and 100 accurately', () => {
  const start = 1_000_000;
  const end = start + 60 * 60_000; // 60 mins
  assert.equal(computeTaskVerticalProgress(start, end, start - 10_000), 0);
  assert.equal(computeTaskVerticalProgress(start, end, start), 0);
  assert.equal(computeTaskVerticalProgress(start, end, start + 15 * 60_000), 25);
  assert.equal(computeTaskVerticalProgress(start, end, start + 30 * 60_000), 50);
  assert.equal(computeTaskVerticalProgress(start, end, end), 100);
  assert.equal(computeTaskVerticalProgress(start, end, end + 50_000), 100);
});

test('deduplicateTimelineEntries suppresses duplicate EVENT/REPEAT when a BLOCK exists for Lunch', () => {
  const base = Date.UTC(2026, 11, 3, 13, 30, 0); // 1:30 PM
  const end = base + 45 * 60_000; // 2:15 PM
  const result = deduplicateTimelineEntries([
    { id: 'blk-lunch', kind: 'BLOCK', title: 'Lunch', startMs: base, endMs: end, isCompleted: false },
    { id: 'ev-lunch', kind: 'EVENT', title: 'Lunch', startMs: base, endMs: end, isCompleted: false },
    { id: 'rep-lunch', kind: 'REPEAT', title: '  lunch ', startMs: base, endMs: end, isCompleted: false },
    { id: 'blk-app', kind: 'BLOCK', title: 'Finish my app', startMs: base + 150 * 60_000, endMs: base + 270 * 60_000, isCompleted: false },
    // Distinct BLOCKs with same title at different times should both remain
    { id: 'blk-focus-am', kind: 'BLOCK', title: 'Deep Work', startMs: base - 240 * 60_000, endMs: base - 180 * 60_000, isCompleted: false },
    { id: 'blk-focus-pm', kind: 'BLOCK', title: 'Deep Work', startMs: base + 300 * 60_000, endMs: base + 360 * 60_000, isCompleted: false },
  ]);

  assert.equal(result.filter((e) => e.title.trim().toLowerCase() === 'lunch').length, 1);
  assert.equal(result.find((e) => e.title === 'Lunch')?.kind, 'BLOCK');
  assert.equal(result.filter((e) => e.title === 'Deep Work').length, 2);
  assert.equal(result.length, 4);
});

test('computeNowBeamInsertIndex hides Now beam during active Lunch slot and shows it in free gaps', () => {
  const h = (hour: number, min = 0) => Date.UTC(2026, 11, 3, hour, min, 0);
  const entries = [
    { startMs: h(9, 0), endMs: h(10, 0) },
    { startMs: h(13, 30), endMs: h(14, 15) }, // Lunch 1:30 PM - 2:15 PM
    { startMs: h(16, 0), endMs: h(18, 0) },   // Finish my app 4:00 PM - 6:00 PM
  ];

  // At 1:46 PM during Lunch -> suppress separate Now beam (never appears below 2:15 PM)
  assert.equal(computeNowBeamInsertIndex(entries, h(13, 46), true), -1);
  // At 8:15 AM before first entry -> index 0
  assert.equal(computeNowBeamInsertIndex(entries, h(8, 15), true), 0);
  // At 2:45 PM in gap between Lunch and Finish my app -> index 2
  assert.equal(computeNowBeamInsertIndex(entries, h(14, 45), true), 2);
  // At 7:00 PM after all entries -> index 3 (bottom)
  assert.equal(computeNowBeamInsertIndex(entries, h(19, 0), true), 3);
  // Not today -> always -1
  assert.equal(computeNowBeamInsertIndex(entries, h(14, 45), false), -1);
});

test('computeNextQuarterHourHHMM suggests upcoming 15-minute slot including late evening', () => {
  assert.equal(computeNextQuarterHourHHMM(new Date(2026, 11, 6, 9, 4, 0)), '09:15');
  assert.equal(computeNextQuarterHourHHMM(new Date(2026, 11, 6, 21, 47, 0)), '22:00');
  assert.equal(computeNextQuarterHourHHMM(new Date(2026, 11, 6, 22, 0, 0)), '22:15');
  assert.equal(computeNextQuarterHourHHMM(new Date(2026, 11, 6, 23, 52, 0)), '23:45');
});
