import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getLoadingJourneySnapshot,
  SLOW_CONNECTION_THRESHOLD_MS,
} from './loadingJourney';

test('auth loading journey progresses cleanly from starting to almost there', () => {
  const s0 = getLoadingJourneySnapshot('auth', 0);
  const s1 = getLoadingJourneySnapshot('auth', 750);
  const s2 = getLoadingJourneySnapshot('auth', 1800);
  const s3 = getLoadingJourneySnapshot('auth', 3000);

  assert.equal(s0.activeIndex, 0);
  assert.match(s0.activeStep.label, /Starting Prioritize/i);
  assert.equal(s1.activeIndex, 1);
  assert.match(s1.activeStep.label, /account & privacy/i);
  assert.equal(s2.activeIndex, 2);
  assert.match(s2.activeStep.label, /vital schedule data/i);
  assert.equal(s3.activeIndex, 3);
  assert.match(s3.activeStep.label, /Almost there/i);

  assert.ok(s0.progressPercent < s1.progressPercent);
  assert.ok(s1.progressPercent < s2.progressPercent);
  assert.ok(s2.progressPercent < s3.progressPercent);
  assert.ok(s3.progressPercent <= 98);
  assert.equal(s3.isSlowConnection, false);
});

test('workspace loading journey shows vital data, scanning, tuning, and almost ready', () => {
  const s0 = getLoadingJourneySnapshot('workspace', 0);
  const s1 = getLoadingJourneySnapshot('workspace', 700);
  const s2 = getLoadingJourneySnapshot('workspace', 1700);
  const s3 = getLoadingJourneySnapshot('workspace', 2700);

  assert.equal(s0.activeIndex, 0);
  assert.match(s0.activeStep.label, /vital schedule data/i);
  assert.equal(s1.activeIndex, 1);
  assert.match(s1.activeStep.label, /Scanning habits/i);
  assert.equal(s2.activeIndex, 2);
  assert.match(s2.activeStep.label, /Tuning your visual timeline/i);
  assert.equal(s3.activeIndex, 3);
  assert.match(s3.activeStep.label, /Almost ready/i);
});

test('handles negative or NaN elapsed times safely and flags slow connections after threshold', () => {
  const neg = getLoadingJourneySnapshot('auth', -500);
  const nan = getLoadingJourneySnapshot('workspace', Number.NaN);
  assert.equal(neg.activeIndex, 0);
  assert.equal(nan.activeIndex, 0);

  const slow = getLoadingJourneySnapshot('workspace', SLOW_CONNECTION_THRESHOLD_MS + 1000);
  assert.equal(slow.isSlowConnection, true);
  assert.ok(slow.slowConnectionMessage && slow.slowConnectionMessage.length > 10);
  assert.ok(slow.progressPercent <= 98);
});
