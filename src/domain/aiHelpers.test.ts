import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSafeGroundingSources,
  extractSuggestedStepsFromText,
  float32ToPcm16Bytes,
  isUuidString,
  pcm16BytesToFloat32,
} from './aiHelpers';

test('extractSafeGroundingSources filters unsafe protocols and deduplicates URLs', () => {
  const sources = extractSafeGroundingSources([
    { web: { uri: 'https://example.com/guide', title: 'Official Guide' } },
    { web: { uri: 'javascript:alert(1)', title: 'Bad Link' } },
    { web: { uri: 'data:text/html,hi', title: 'Data Link' } },
    { web: { uri: 'https://example.com/guide', title: 'Duplicate Guide' } },
    { web: { uri: 'http://docs.example.org/plan', title: '' } },
  ]);

  assert.equal(sources.length, 2);
  assert.deepEqual(sources[0], { title: 'Official Guide', uri: 'https://example.com/guide' });
  assert.deepEqual(sources[1], { title: 'docs.example.org', uri: 'http://docs.example.org/plan' });
});

test('extractSuggestedStepsFromText pulls clean actionable bulleted or numbered steps', () => {
  const md = [
    'Here is what to prepare for your trip:',
    '1. **Renew passport** and verify 6 months validity',
    '2. Book airport shuttle early',
    '- Pack travel adapter and charger',
    '- [Check weather](https://weather.example.com) before leaving',
  ].join('\n');

  const steps = extractSuggestedStepsFromText(md, 4);
  assert.deepEqual(steps, [
    'Renew passport',
    'Book airport shuttle early',
    'Pack travel adapter and charger',
    'Check weather before leaving',
  ]);
});

test('float32ToPcm16Bytes and pcm16BytesToFloat32 round-trip PCM audio accurately', () => {
  const input = new Float32Array([-1, -0.5, 0, 0.5, 1, 1.5, -1.5]);
  const bytes = float32ToPcm16Bytes(input);
  assert.equal(bytes.byteLength, input.length * 2);

  const decoded = pcm16BytesToFloat32(bytes);
  assert.equal(decoded.length, input.length);
  assert.ok(Math.abs(decoded[0] - -1) < 0.001);
  assert.ok(Math.abs(decoded[1] - -0.5) < 0.001);
  assert.equal(decoded[2], 0);
  assert.ok(Math.abs(decoded[3] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded[4] - 1) < 0.001);
  // Clamped extremes
  assert.ok(Math.abs(decoded[5] - 1) < 0.001);
  assert.ok(Math.abs(decoded[6] - -1) < 0.001);
});

test('isUuidString validates standard UUIDs and rejects malformed strings', () => {
  assert.equal(isUuidString('550e8400-e29b-41d4-a716-446655440000'), true);
  assert.equal(isUuidString('task-local-1'), false);
  assert.equal(isUuidString(''), false);
});
