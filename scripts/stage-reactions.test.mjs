import assert from 'node:assert/strict';
import test from 'node:test';
import { gaze, seats, listeners } from '../src/lib/stage-reactions.ts';

test('the three listeners face the speaking chair without moving seats', () => {
  assert.deepEqual(seats.map(p => gaze(p, 'kanshan')), ['center','left','left','left']);
  assert.deepEqual(seats.map(p => gaze(p, 'shiba')), ['right','right','right','center']);
  assert.deepEqual(seats.map(p => gaze(p)), seats.map(() => 'center'));
});
test('only listeners interject, and a hurt listener stays sympathetic', () => {
  for (const speaker of seats) {
    const bubbles = listeners('hurt', speaker, 1);
    assert.equal(bubbles.length, 2);
    assert.equal(new Set(bubbles.map(b => b.pet)).size, 2);
    assert.ok(bubbles.every(b => b.pet !== speaker && b.text));
  }
});
