// Ball rules, checked at the Frame shape module's interface (issue #23):
// whether a Frame is a Strike, a Spare or open, how many Balls it takes,
// the bonus Balls it earns, and the marks shown for its Balls.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameShape } from '../src/scoring/frame.js';

const EARLY = 0; // any of Frames 1–9
const TENTH = 9;

test('all the pins on the first Ball is a Strike: one Ball, two later bonus Balls', () => {
  assert.deepEqual(frameShape([15], EARLY, 'five-pin'), {
    result: 'strike',
    ballsTaken: 1,
    laterBonusBalls: 2,
    marks: ['X'],
    nextRackBall: 0,
  });
  const tenPin = frameShape([10], EARLY, 'ten-pin');
  assert.equal(tenPin.result, 'strike');
  assert.equal(tenPin.ballsTaken, 1);
  assert.equal(tenPin.laterBonusBalls, 2);
});

test('a Spare after a first-Ball Miss is a Spare, not a Strike', () => {
  assert.deepEqual(frameShape([0, 15], EARLY, 'five-pin'), {
    result: 'spare',
    ballsTaken: 2,
    laterBonusBalls: 1,
    marks: ['-', '/'],
    nextRackBall: 0,
  });
  const tenPin = frameShape([0, 10], EARLY, 'ten-pin');
  assert.equal(tenPin.result, 'spare');
  assert.equal(tenPin.laterBonusBalls, 1);
  assert.deepEqual(tenPin.marks, ['-', '/']);
});

test('five-pin: clearing the pins on the third Ball is open and earns no bonus', () => {
  assert.deepEqual(frameShape([5, 5, 5], EARLY, 'five-pin'), {
    result: 'open',
    ballsTaken: 3,
    laterBonusBalls: 0,
    marks: ['5', '5', '5'],
    nextRackBall: 0,
  });
});

test('an open Frame takes the Variant\'s Balls per Frame, standing pins carried on the rack', () => {
  const fivePin = frameShape([5, 3], EARLY, 'five-pin');
  assert.equal(fivePin.result, 'open');
  assert.equal(fivePin.ballsTaken, 3);
  assert.deepEqual(fivePin.marks, ['5', '3']);
  assert.equal(fivePin.nextRackBall, 2);
  assert.equal(frameShape([], EARLY, 'five-pin').ballsTaken, 3);
  assert.equal(frameShape([6, 2], EARLY, 'ten-pin').ballsTaken, 2);
  assert.equal(frameShape([], EARLY, 'ten-pin').ballsTaken, 2);
});

test('tenth Frame takes three Balls in five-pin, whatever is bowled', () => {
  for (const pinfalls of [[], [5, 3], [15], [10, 5], [15, 10], [5, 5, 5]]) {
    assert.equal(frameShape(pinfalls, TENTH, 'five-pin').ballsTaken, 3, JSON.stringify(pinfalls));
  }
});

test('tenth Frame takes two Balls in ten-pin when open, three after a Strike or Spare', () => {
  assert.equal(frameShape([], TENTH, 'ten-pin').ballsTaken, 2);
  assert.equal(frameShape([6], TENTH, 'ten-pin').ballsTaken, 2);
  assert.equal(frameShape([6, 2], TENTH, 'ten-pin').ballsTaken, 2);
  assert.equal(frameShape([10], TENTH, 'ten-pin').ballsTaken, 3);
  assert.equal(frameShape([6, 4], TENTH, 'ten-pin').ballsTaken, 3);
});

test('tenth Frame: bonus Balls are bowled and marked on fresh racks, adding nothing later', () => {
  assert.deepEqual(frameShape([15, 15, 15], TENTH, 'five-pin').marks, ['X', 'X', 'X']);
  assert.deepEqual(frameShape([15, 5, 10], TENTH, 'five-pin').marks, ['X', '5', '/']);
  assert.deepEqual(frameShape([5, 10, 15], TENTH, 'five-pin').marks, ['5', '/', 'X']);
  assert.equal(frameShape([15], TENTH, 'five-pin').nextRackBall, 0);
  assert.equal(frameShape([15, 5], TENTH, 'five-pin').nextRackBall, 1);
  assert.equal(frameShape([15], TENTH, 'five-pin').laterBonusBalls, 0);
  assert.equal(frameShape([6, 4], TENTH, 'ten-pin').laterBonusBalls, 0);
});
