// Five-pin scoring rules from issue #2, checked through scoreGame(, 'five-pin').
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreGame, totalsSoFar } from '../src/scoring/index.js';

const totals = (frames) => scoreGame(frames, 'five-pin').map((entry) => entry.total);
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
  const game = scoreGame([[5, 3, 2], [15], [5]], 'five-pin');
  assert.equal(game.length, 10);
  assert.deepEqual(game[0], { frameScore: 10, total: 10 });
  assert.deepEqual(game[1], { frameScore: null, total: null });
  assert.deepEqual(game[2], { frameScore: null, total: null });
  assert.deepEqual(game[9], { frameScore: null, total: null });
});

test('a Spare is scored as soon as its bonus Ball is bowled', () => {
  const game = scoreGame([[10, 5], [3]], 'five-pin');
  assert.deepEqual(game[0], { frameScore: 18, total: 18 });
  assert.deepEqual(game[1], { frameScore: null, total: null });
});

test('tenth Frame: a Strike earns two bonus Balls', () => {
  const game = scoreGame([...misses(9), [15, 10, 3]], 'five-pin');
  assert.deepEqual(game[9], { frameScore: 28, total: 28 });
});

test('tenth Frame: a Spare earns one bonus Ball', () => {
  const game = scoreGame([...misses(9), [5, 10, 15]], 'five-pin');
  assert.deepEqual(game[9], { frameScore: 30, total: 30 });
});

test('tenth Frame: an open Frame scores its three Balls', () => {
  const game = scoreGame([...misses(9), [5, 3, 2]], 'five-pin');
  assert.deepEqual(game[9], { frameScore: 10, total: 10 });
});

test('tenth Frame: clearing the pins on the third Ball earns no bonus', () => {
  const game = scoreGame([...misses(9), [5, 5, 5]], 'five-pin');
  assert.deepEqual(game[9], { frameScore: 15, total: 15 });
});

test('tenth Frame: not scored until its bonus Balls are bowled', () => {
  assert.equal(scoreGame([...misses(9), [15, 15]], 'five-pin')[9].frameScore, null);
  assert.equal(scoreGame([...misses(9), [10, 5]], 'five-pin')[9].frameScore, null);
});

test('a ninth-Frame Strike takes its bonus from the tenth Frame', () => {
  const game = scoreGame([...misses(8), [15], [15, 5, 0]], 'five-pin');
  assert.deepEqual(game[8], { frameScore: 35, total: 35 });
  assert.deepEqual(game[9], { frameScore: 20, total: 55 });
});

test('a ninth-Frame Spare takes its bonus from the tenth Frame', () => {
  const game = scoreGame([...misses(8), [10, 5], [3, 2, 0]], 'five-pin');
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
  assert.deepEqual(totalsSoFar([[15]], 'five-pin').slice(0, 2), [15, null]);
  assert.deepEqual(totalsSoFar([[10, 5]], 'five-pin').slice(0, 2), [15, null]);
});

test('Totals so far: a double counts 30 for the first Strike plus 15 for the second', () => {
  assert.deepEqual(totalsSoFar([[15], [15]], 'five-pin').slice(0, 3), [30, 45, null]);
  // One more Ball of 5 completes Frame 1 (35) and adds to Frame 2 (55) and Frame 3 (60).
  assert.deepEqual(totalsSoFar([[15], [15], [5]], 'five-pin').slice(0, 4), [35, 55, 60, null]);
});

test('Totals so far count the Balls of a Frame still being bowled, and match final Totals once known', () => {
  assert.deepEqual(totalsSoFar([[5, 3, 2], [5]], 'five-pin').slice(0, 3), [10, 15, null]);
  const perfect = [...Array.from({ length: 9 }, () => [15]), [15, 15, 15]];
  assert.deepEqual(totalsSoFar(perfect, 'five-pin'), totals(perfect));
});

// Ten-pin scoring rules from issue #6: each pin is worth 1, a Frame has
// two Balls, and the tenth Frame earns a third Ball after a Strike or Spare.
const tenPinTotals = (frames) => scoreGame(frames, 'ten-pin').map((entry) => entry.total);

test('ten-pin: a perfect Game of twelve Strikes totals 300', () => {
  const frames = [...repeat(9, [10]), [10, 10, 10]];
  assert.deepEqual(tenPinTotals(frames), [30, 60, 90, 120, 150, 180, 210, 240, 270, 300]);
});

test('ten-pin: a Spare scores 10 plus the next one Ball', () => {
  const frames = [...repeat(9, [7, 3]), [7, 3, 7]];
  assert.deepEqual(tenPinTotals(frames), [17, 34, 51, 68, 85, 102, 119, 136, 153, 170]);
});

test('ten-pin: an open Frame is scored after its two Balls', () => {
  const game = scoreGame([[4, 5], [3]], 'ten-pin');
  assert.deepEqual(game[0], { frameScore: 9, total: 9 });
  assert.deepEqual(game[1], { frameScore: null, total: null });
});

test('ten-pin: a Strike waits on the next two Balls, across Frames', () => {
  assert.equal(scoreGame([[10], [10]], 'ten-pin')[0].frameScore, null);
  assert.deepEqual(scoreGame([[10], [10], [4]], 'ten-pin')[0], { frameScore: 24, total: 24 });
  assert.deepEqual(scoreGame([[10], [3, 4]], 'ten-pin')[0], { frameScore: 17, total: 17 });
});

test('ten-pin tenth Frame: a Strike then an open pair scores all three Balls', () => {
  const misses = repeat(9, [0, 0]);
  assert.deepEqual(scoreGame([...misses, [10, 3, 4]], 'ten-pin')[9], { frameScore: 17, total: 17 });
  assert.deepEqual(scoreGame([...misses, [10, 3, 7]], 'ten-pin')[9], { frameScore: 20, total: 20 });
});

test('ten-pin tenth Frame: an open Frame takes only two Balls', () => {
  const game = scoreGame([...repeat(9, [0, 0]), [6, 2]], 'ten-pin');
  assert.deepEqual(game[9], { frameScore: 8, total: 8 });
});

test('ten-pin tenth Frame: a Strike or Spare waits on its bonus Ball', () => {
  const misses = repeat(9, [0, 0]);
  assert.equal(scoreGame([...misses, [10, 10]], 'ten-pin')[9].frameScore, null);
  assert.equal(scoreGame([...misses, [6, 4]], 'ten-pin')[9].frameScore, null);
  assert.deepEqual(scoreGame([...misses, [6, 4, 10]], 'ten-pin')[9], { frameScore: 20, total: 20 });
});

test('ten-pin Totals so far: a Strike counts 10 before its bonus Balls are bowled', () => {
  assert.deepEqual(totalsSoFar([[10], [10]], 'ten-pin').slice(0, 3), [20, 30, null]);
  const perfect = [...repeat(9, [10]), [10, 10, 10]];
  assert.deepEqual(totalsSoFar(perfect, 'ten-pin'), tenPinTotals(perfect));
});
