import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canRedo,
  canUndo,
  createEmptyHistory,
  peekRedoLabel,
  peekUndoLabel,
  pushHistoryEntry,
  stepRedo,
  stepUndo,
} from './undoHistory';

test('undoHistory pushes entries, steps undo/redo cleanly, and exposes labels', () => {
  let stack = createEmptyHistory<string>(10);
  assert.equal(canUndo(stack), false);
  assert.equal(canRedo(stack), false);
  assert.equal(stepUndo(stack), null);
  assert.equal(stepRedo(stack), null);

  stack = pushHistoryEntry(stack, {
    label: 'Edited "Deep Work"',
    before: 'v1',
    after: 'v2',
  });
  stack = pushHistoryEntry(stack, {
    label: 'Deleted "Groceries"',
    before: 'v2',
    after: 'v3',
  });

  assert.equal(canUndo(stack), true);
  assert.equal(canRedo(stack), false);
  assert.equal(peekUndoLabel(stack), 'Deleted "Groceries"');

  const u1 = stepUndo(stack);
  assert.ok(u1);
  assert.equal(u1.entry.before, 'v2');
  stack = u1.nextStack;
  assert.equal(peekUndoLabel(stack), 'Edited "Deep Work"');
  assert.equal(peekRedoLabel(stack), 'Deleted "Groceries"');

  const r1 = stepRedo(stack);
  assert.ok(r1);
  assert.equal(r1.entry.after, 'v3');
  stack = r1.nextStack;
  assert.equal(canRedo(stack), false);
  assert.equal(peekUndoLabel(stack), 'Deleted "Groceries"');
});

test('undoHistory clears redo branch on new mutation and enforces maxSize cap', () => {
  let stack = createEmptyHistory<number>(2);
  stack = pushHistoryEntry(stack, { label: 'a', before: 0, after: 1 });
  stack = pushHistoryEntry(stack, { label: 'b', before: 1, after: 2 });
  stack = pushHistoryEntry(stack, { label: 'c', before: 2, after: 3 });

  // maxSize=2 drops 'a'
  assert.equal(stack.past.length, 2);
  assert.equal(stack.past[0].label, 'b');

  const u1 = stepUndo(stack)!;
  stack = u1.nextStack;
  assert.equal(canRedo(stack), true);

  // Pushing a new change wipes the redo future branch
  stack = pushHistoryEntry(stack, { label: 'd', before: 2, after: 4 });
  assert.equal(canRedo(stack), false);
  assert.equal(peekUndoLabel(stack), 'd');
});
