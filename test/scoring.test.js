// Five-pin scoring rules from issue #2, checked through scoreGame().
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreGame, totalsSoFar } from '../src/scoring/index.js';

const totals = (frames) => scoreGame(frames).map((entry) => entry.total);
const repeat = (n, frame) => Array.from({ length: n }, () => frame);
const misses = (n) => repeat(n, [0, 0, 0]);

test('a Game of all Misses totals 0', () => {
  const frames = misses(10);
  assert.deepEqual(totals(frames), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test('a Spare scores 15 plus the next one Ball', () => {
  // Every Frame: 10 then 5 (Spare); tenth Frame bonus Ball is 10.
  const frames = [...repeat(9, [10, 5]), [10, 5, 10]];
  // Frames 1–9: 15 + 10 = 25; tenth: 10 + 5 + 10 = 25.
  assert.deepEqual(totals(frames), [25, 50, 75, 100, 125, 150, 175, 200, 225, 250]);
});

test('a perfect Game of Strikes totals 450', () => {
  const frames = [...repeat(9, [15]), [15, 15, 15]];
  assert.deepEqual(totals(frames), [45, 90, 135, 180, 225, 270, 315, 360, 405, 450]);
});

test('Frame Scores waiting on Balls not yet bowled are null', () => {
  // Frame 1 open (5+3+2 = 10), Frame 2 a Strike, Frame 3 one Ball so far.
  const game = scoreGame([[5, 3, 2], [15], [5]]);
  assert.equal(game.length, 10);
  assert.deepEqual(game[0], { frameScore: 10, total: 10 });
  assert.deepEqual(game[1], { frameScore: null, total: null });
  assert.deepEqual(game[2], { frameScore: null, total: null });
  assert.deepEqual(game[9], { frameScore: null, total: null });
});

test('a Spare is scored as soon as its bonus Ball is bowled', () => {
  const game = scoreGame([[10, 5], [3]]);
  assert.deepEqual(game[0], { frameScore: 18, total: 18 });
  assert.deepEqual(game[1], { frameScore: null, total: null });
});

test('tenth Frame: a Strike earns two bonus Balls', () => {
  const game = scoreGame([...misses(9), [15, 10, 3]]);
  assert.deepEqual(game[9], { frameScore: 28, total: 28 });
});

test('tenth Frame: a Spare earns one bonus Ball', () => {
  const game = scoreGame([...misses(9), [5, 10, 15]]);
  assert.deepEqual(game[9], { frameScore: 30, total: 30 });
});

test('tenth Frame: an open Frame scores its three Balls', () => {
  const game = scoreGame([...misses(9), [5, 3, 2]]);
  assert.deepEqual(game[9], { frameScore: 10, total: 10 });
});

test('tenth Frame: clearing the pins on the third Ball earns no bonus', () => {
  const game = scoreGame([...misses(9), [5, 5, 5]]);
  assert.deepEqual(game[9], { frameScore: 15, total: 15 });
});

test('tenth Frame: not scored until its bonus Balls are bowled', () => {
  assert.equal(scoreGame([...misses(9), [15, 15]])[9].frameScore, null);
  assert.equal(scoreGame([...misses(9), [10, 5]])[9].frameScore, null);
});

test('a ninth-Frame Strike takes its bonus from the tenth Frame', () => {
  const game = scoreGame([...misses(8), [15], [15, 5, 0]]);
  assert.deepEqual(game[8], { frameScore: 35, total: 35 });
  assert.deepEqual(game[9], { frameScore: 20, total: 55 });
});

test('a ninth-Frame Spare takes its bonus from the tenth Frame', () => {
  const game = scoreGame([...misses(8), [10, 5], [3, 2, 0]]);
  assert.deepEqual(game[8], { frameScore: 18, total: 18 });
  assert.deepEqual(game[9], { frameScore: 5, total: 23 });
});

test('re-entering a Ball recalculates every later Total', () => {
  const frames = [[15], [10, 5], [5, 3, 2], ...misses(7)];
  assert.deepEqual(totals(frames), [30, 50, 60, 60, 60, 60, 60, 60, 60, 60]);

  // Correct Frame 2's first Ball from 10 to 5: no longer a Spare.
  frames[1] = [5, 5, 3];
  assert.deepEqual(totals(frames), [25, 38, 48, 48, 48, 48, 48, 48, 48, 48]);
});

test('Totals so far count a Strike or Spare before its bonus Balls are bowled', () => {
  assert.deepEqual(totalsSoFar([[15]]).slice(0, 2), [15, null]);
  assert.deepEqual(totalsSoFar([[10, 5]]).slice(0, 2), [15, null]);
});

test('Totals so far: a double counts 30 for the first Strike plus 15 for the second', () => {
  assert.deepEqual(totalsSoFar([[15], [15]]).slice(0, 3), [30, 45, null]);
  // One more Ball of 5 completes Frame 1 (35) and adds to Frame 2 (55) and Frame 3 (60).
  assert.deepEqual(totalsSoFar([[15], [15], [5]]).slice(0, 4), [35, 55, 60, null]);
});

test('Totals so far count the Balls of a Frame still being bowled, and match final Totals once known', () => {
  assert.deepEqual(totalsSoFar([[5, 3, 2], [5]]).slice(0, 3), [10, 15, null]);
  const perfect = [...Array.from({ length: 9 }, () => [15]), [15, 15, 15]];
  assert.deepEqual(totalsSoFar(perfect), totals(perfect));
});
