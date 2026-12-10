import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialTiltState,
  resolveCharlieIdleLifecycle,
  stepCharlieTiltSlide,
} from './charlieTiltPhysics';

test('stepCharlieTiltSlide keeps Charlie steady inside deadzone tremor', () => {
  const initial = createInitialTiltState();
  const next = stepCharlieTiltSlide({
    state: initial,
    gammaDeg: 3.5,
    betaDeg: 40,
    dtSec: 0.016,
    bounds: { minX: -280, maxX: 0, minY: -500, maxY: 0 },
  });

  assert.equal(next.x, 0);
  assert.equal(next.y, 0);
  assert.equal(next.isSliding, false);
});

test('stepCharlieTiltSlide slides smoothly in tilt direction and clamps at viewport edge', () => {
  let state = createInitialTiltState();
  const bounds = { minX: -260, maxX: 0, minY: -460, maxY: 0 };

  // Tilt phone sharply to the left & upward
  for (let i = 0; i < 40; i += 1) {
    state = stepCharlieTiltSlide({
      state,
      gammaDeg: -36,
      betaDeg: 10,
      dtSec: 0.02,
      bounds,
    });
  }

  assert.ok(state.x < -40, `Expected leftward slide, got x=${state.x}`);
  assert.ok(state.y < -30, `Expected upward slide, got y=${state.y}`);
  assert.ok(state.x >= bounds.minX);
  assert.ok(state.y >= bounds.minY);
  assert.ok(state.tiltRollDeg < 0);
});

test('resolveCharlieIdleLifecycle transitions cleanly from active to sitting_low to sleeping', () => {
  assert.equal(resolveCharlieIdleLifecycle(4_000), 'active');
  assert.equal(resolveCharlieIdleLifecycle(14_000), 'sitting_low');
  assert.equal(resolveCharlieIdleLifecycle(32_000), 'sleeping');
});
