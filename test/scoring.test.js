// Scoring rules for both Variants, checked through the scoring module's public
// functions: five-pin from issue #2, ten-pin from issue #6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreGame, totalsSoFar, ballsInTenthFrame, VARIANTS, allPins } from '../src/scoring/index.js';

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

// How many Balls the tenth Frame takes, from the Pinfalls bowled in it so far.
test('tenth Frame takes three Balls in five-pin, whatever is bowled', () => {
  for (const frame of [[], [5, 3], [15], [10, 5], [15, 10]]) {
    assert.equal(ballsInTenthFrame(frame, 'five-pin'), 3, `five-pin ${JSON.stringify(frame)}`);
  }
});

test('ten-pin tenth Frame takes two Balls when open, three after a Strike or Spare', () => {
  assert.equal(ballsInTenthFrame([], 'ten-pin'), 2);
  assert.equal(ballsInTenthFrame([6], 'ten-pin'), 2);
  assert.equal(ballsInTenthFrame([6, 2], 'ten-pin'), 2);
  assert.equal(ballsInTenthFrame([10], 'ten-pin'), 3);
  assert.equal(ballsInTenthFrame([6, 4], 'ten-pin'), 3);
});

test('a Game with no Balls yet has no Frame Scores, Totals or Totals so far', () => {
  const nothing = Array.from({ length: 10 }, () => null);
  for (const variant of ['five-pin', 'ten-pin']) {
    const game = scoreGame([], variant);
    assert.deepEqual(game.map((entry) => entry.frameScore), nothing, variant);
    assert.deepEqual(game.map((entry) => entry.total), nothing, variant);
    assert.deepEqual(totalsSoFar([], variant), nothing, variant);
  }
});

test('clearing every pin with the second Ball after a Miss is a Spare, not a Strike', () => {
  // Five-pin: 15 + the next one Ball (5) = 20, not 15 + the next two.
  const fivePin = scoreGame([[0, 15], [5, 3, 0]], 'five-pin');
  assert.deepEqual(fivePin[0], { frameScore: 20, total: 20 });
  assert.deepEqual(fivePin[1], { frameScore: 8, total: 28 });
  // Ten-pin: 10 + the next one Ball (4) = 14.
  const tenPin = scoreGame([[0, 10], [4, 2]], 'ten-pin');
  assert.deepEqual(tenPin[0], { frameScore: 14, total: 14 });
  assert.deepEqual(tenPin[1], { frameScore: 6, total: 20 });
});

test('five-pin: clearing the pins on the third Ball of an early Frame earns no bonus', () => {
  // 5 + 5 + 5 = 15 with no bonus Ball; the next Frame's 3 is not added to it.
  const game = scoreGame([[5, 5, 5], [3, 0, 0]], 'five-pin');
  assert.deepEqual(game[0], { frameScore: 15, total: 15 });
  assert.deepEqual(game[1], { frameScore: 3, total: 18 });
});

test('five-pin: an eighth-Frame Strike takes its bonus from the ninth and tenth Frames', () => {
  const game = scoreGame([...misses(7), [15], [15], [15, 5, 0]], 'five-pin');
  // Frame 8: 15 + 15 + 15 = 45. Frame 9: 15 + 15 + 5 = 35. Frame 10: 20.
  assert.deepEqual(game.slice(7).map((entry) => entry.total), [45, 80, 100]);
  assert.deepEqual(game.slice(7).map((entry) => entry.frameScore), [45, 35, 20]);
});

test('ten-pin: a ninth-Frame Strike takes its bonus from the tenth Frame', () => {
  const misses = repeat(8, [0, 0]);
  // Tenth Frame all Strikes: Frame 9 = 10 + 10 + 10 = 30, Frame 10 = 30.
  const strikes = scoreGame([...misses, [10], [10, 10, 10]], 'ten-pin');
  assert.deepEqual(strikes.slice(8), [{ frameScore: 30, total: 30 }, { frameScore: 30, total: 60 }]);
  // Open tenth Frame: Frame 9 = 10 + 3 + 4 = 17, Frame 10 = 7.
  const open = scoreGame([...misses, [10], [3, 4]], 'ten-pin');
  assert.deepEqual(open.slice(8), [{ frameScore: 17, total: 17 }, { frameScore: 7, total: 24 }]);
});

test('ten-pin: a mixed Game of Strikes, Spares, open Frames and Misses totals 167', () => {
  // X, 7/, 9-, X, -8, 8/, -6, X, X, X81: the widely published 167 example.
  const frames = [[10], [7, 3], [9, 0], [10], [0, 8], [8, 2], [0, 6], [10], [10], [10, 8, 1]];
  assert.deepEqual(tenPinTotals(frames), [20, 39, 48, 66, 74, 84, 90, 120, 148, 167]);
  assert.deepEqual(totalsSoFar(frames, 'ten-pin'), [20, 39, 48, 66, 74, 84, 90, 120, 148, 167]);
});

// Each Variant is defined once, in scoring/; state, storage and the UI read it.
test('every Variant defines its pin values, Balls per Frame, Frames per Game and most Balls per Frame', () => {
  assert.ok(Object.keys(VARIANTS).length > 0);
  for (const [variant, rules] of Object.entries(VARIANTS)) {
    // Nothing else: the all-pins count is worked out from the pin values.
    assert.deepEqual(Object.keys(rules).sort(), ['ballsPerFrame', 'framesPerGame', 'mostBallsPerFrame', 'pinValues'], variant);
    assert.ok(rules.pinValues.length > 0 && rules.pinValues.every((value) => Number.isInteger(value) && value > 0), variant);
    for (const count of [rules.ballsPerFrame, rules.framesPerGame, rules.mostBallsPerFrame]) {
      assert.ok(Number.isInteger(count) && count > 0, variant);
    }
    // No Frame takes more Balls than a Frame can show: a tenth Frame of Strikes is the longest.
    const strikes = Array.from({ length: rules.mostBallsPerFrame }, () => allPins(variant));
    assert.equal(ballsInTenthFrame(strikes, variant), rules.mostBallsPerFrame, variant);
  }
});

test('all the pins are worth 15 in five-pin and 10 in ten-pin', () => {
  assert.equal(allPins('five-pin'), 15);
  assert.equal(allPins('ten-pin'), 10);
});
