// Scoring rules for both Variants, checked through the scoring module's public
// functions: five-pin from issue #2, ten-pin from issue #6.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreGame, ballsInTenthFrame, VARIANTS, allPins } from '../src/scoring/index.js';

const repeat = (n, frame) => Array.from({ length: n }, () => frame);
const misses = (n) => repeat(n, [0, 0, 0]);
// Each Frame's Total, or null while it is not yet final.
const totals = (frames, variant = 'five-pin') =>
  scoreGame(frames, variant).frames.map(({ totalSoFar, final }) => (final ? totalSoFar : null));
// Each Frame's Total so far, final or not.
const soFar = (frames, variant = 'five-pin') => scoreGame(frames, variant).frames.map(({ totalSoFar }) => totalSoFar);
const frame = (frames, index, variant = 'five-pin') => scoreGame(frames, variant).frames[index];
const final = (totalSoFar) => ({ totalSoFar, final: true });
const notFinal = (totalSoFar) => ({ totalSoFar, final: false });

test('a Game of all Misses totals 0', () => {
  const frames = misses(10);
  assert.deepEqual(totals(frames), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(scoreGame(frames, 'five-pin').gameScore, 0);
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
  assert.equal(scoreGame(frames, 'five-pin').gameScore, 450);
});

test('a Total waiting on Balls not yet bowled is not final', () => {
  // Frame 1 open (5+3+2 = 10), Frame 2 a Strike, Frame 3 one Ball so far.
  const game = scoreGame([[5, 3, 2], [15], [5]], 'five-pin');
  assert.equal(game.frames.length, 10);
  assert.deepEqual(game.frames[0], final(10));
  assert.deepEqual(game.frames[1], notFinal(30));
  assert.deepEqual(game.frames[2], notFinal(35));
  assert.deepEqual(game.frames[9], notFinal(null));
  assert.equal(game.gameScore, 35);
});

test('a Spare is final as soon as its bonus Ball is bowled', () => {
  const game = scoreGame([[10, 5], [3]], 'five-pin');
  assert.deepEqual(game.frames[0], final(18));
  assert.deepEqual(game.frames[1], notFinal(21));
});

test('tenth Frame: a Strike earns two bonus Balls', () => {
  assert.deepEqual(frame([...misses(9), [15, 10, 3]], 9), final(28));
});

test('tenth Frame: a Spare earns one bonus Ball', () => {
  assert.deepEqual(frame([...misses(9), [5, 10, 15]], 9), final(30));
});

test('tenth Frame: an open Frame scores its three Balls', () => {
  assert.deepEqual(frame([...misses(9), [5, 3, 2]], 9), final(10));
});

test('tenth Frame: clearing the pins on the third Ball earns no bonus', () => {
  assert.deepEqual(frame([...misses(9), [5, 5, 5]], 9), final(15));
});

test('tenth Frame: not final until its bonus Balls are bowled', () => {
  assert.deepEqual(frame([...misses(9), [15, 15]], 9), notFinal(30));
  assert.deepEqual(frame([...misses(9), [10, 5]], 9), notFinal(15));
});

test('a ninth-Frame Strike takes its bonus from the tenth Frame', () => {
  const game = scoreGame([...misses(8), [15], [15, 5, 0]], 'five-pin');
  assert.deepEqual(game.frames.slice(8), [final(35), final(55)]);
});

test('a ninth-Frame Spare takes its bonus from the tenth Frame', () => {
  const game = scoreGame([...misses(8), [10, 5], [3, 2, 0]], 'five-pin');
  assert.deepEqual(game.frames.slice(8), [final(18), final(23)]);
});

test('re-entering a Ball recalculates every later Total', () => {
  const frames = [[15], [10, 5], [5, 3, 2], ...misses(7)];
  assert.deepEqual(totals(frames), [30, 50, 60, 60, 60, 60, 60, 60, 60, 60]);

  // Correct Frame 2's first Ball from 10 to 5: no longer a Spare.
  frames[1] = [5, 5, 3];
  assert.deepEqual(totals(frames), [25, 38, 48, 48, 48, 48, 48, 48, 48, 48]);
});

test('Totals so far count a Strike or Spare before its bonus Balls are bowled', () => {
  assert.deepEqual(soFar([[15]]).slice(0, 2), [15, null]);
  assert.deepEqual(soFar([[10, 5]]).slice(0, 2), [15, null]);
});

test('Totals so far: a double counts 30 for the first Strike plus 15 for the second', () => {
  assert.deepEqual(soFar([[15], [15]]).slice(0, 3), [30, 45, null]);
  // One more Ball of 5 completes Frame 1 (35) and adds to Frame 2 (55) and Frame 3 (60).
  const game = scoreGame([[15], [15], [5]], 'five-pin');
  assert.deepEqual(game.frames.slice(0, 4), [final(35), notFinal(55), notFinal(60), notFinal(null)]);
});

test('Totals so far count the Balls of a Frame still being bowled', () => {
  assert.deepEqual(soFar([[5, 3, 2], [5]]).slice(0, 3), [10, 15, null]);
});

test('a Total stays final once an earlier Frame is final, but not before', () => {
  // Frame 2 is open and complete, yet waits on Frame 1's Strike bonus.
  const game = scoreGame([[15], [3, 2, 0]], 'five-pin');
  assert.deepEqual(game.frames.slice(0, 2), [final(20), final(25)]);
  const waiting = scoreGame([[15], [3]], 'five-pin');
  assert.deepEqual(waiting.frames.slice(0, 2), [notFinal(18), notFinal(21)]);
});

// Ten-pin scoring rules from issue #6: each pin is worth 1, a Frame has
// two Balls, and the tenth Frame earns a third Ball after a Strike or Spare.
const tenPinTotals = (frames) => totals(frames, 'ten-pin');
const tenPinFrame = (frames, index) => frame(frames, index, 'ten-pin');

test('ten-pin: a perfect Game of twelve Strikes totals 300', () => {
  const frames = [...repeat(9, [10]), [10, 10, 10]];
  assert.deepEqual(tenPinTotals(frames), [30, 60, 90, 120, 150, 180, 210, 240, 270, 300]);
  assert.equal(scoreGame(frames, 'ten-pin').gameScore, 300);
});

test('ten-pin: a Spare scores 10 plus the next one Ball', () => {
  const frames = [...repeat(9, [7, 3]), [7, 3, 7]];
  assert.deepEqual(tenPinTotals(frames), [17, 34, 51, 68, 85, 102, 119, 136, 153, 170]);
});

test('ten-pin: an open Frame is final after its two Balls', () => {
  const game = scoreGame([[4, 5], [3]], 'ten-pin');
  assert.deepEqual(game.frames.slice(0, 2), [final(9), notFinal(12)]);
});

test('ten-pin: a Strike waits on the next two Balls, across Frames', () => {
  assert.deepEqual(tenPinFrame([[10], [10]], 0), notFinal(20));
  assert.deepEqual(tenPinFrame([[10], [10], [4]], 0), final(24));
  assert.deepEqual(tenPinFrame([[10], [3, 4]], 0), final(17));
});

test('ten-pin tenth Frame: a Strike then an open pair scores all three Balls', () => {
  const misses = repeat(9, [0, 0]);
  assert.deepEqual(tenPinFrame([...misses, [10, 3, 4]], 9), final(17));
  assert.deepEqual(tenPinFrame([...misses, [10, 3, 7]], 9), final(20));
});

test('ten-pin tenth Frame: an open Frame takes only two Balls', () => {
  assert.deepEqual(tenPinFrame([...repeat(9, [0, 0]), [6, 2]], 9), final(8));
});

test('ten-pin tenth Frame: a Strike or Spare waits on its bonus Ball', () => {
  const misses = repeat(9, [0, 0]);
  assert.deepEqual(tenPinFrame([...misses, [10, 10]], 9), notFinal(20));
  assert.deepEqual(tenPinFrame([...misses, [6, 4]], 9), notFinal(10));
  assert.deepEqual(tenPinFrame([...misses, [6, 4, 10]], 9), final(20));
});

test('ten-pin Totals so far: a Strike counts 10 before its bonus Balls are bowled', () => {
  assert.deepEqual(soFar([[10], [10]], 'ten-pin').slice(0, 3), [20, 30, null]);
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

test('a Game with no Balls yet has no Totals so far, and scores 0', () => {
  const nothing = Array.from({ length: 10 }, () => notFinal(null));
  for (const variant of ['five-pin', 'ten-pin']) {
    const game = scoreGame([], variant);
    assert.deepEqual(game.frames, nothing, variant);
    assert.equal(game.gameScore, 0, variant);
  }
});

test('clearing every pin with the second Ball after a Miss is a Spare, not a Strike', () => {
  // Five-pin: 15 + the next one Ball (5) = 20, not 15 + the next two.
  assert.deepEqual(scoreGame([[0, 15], [5, 3, 0]], 'five-pin').frames.slice(0, 2), [final(20), final(28)]);
  // Ten-pin: 10 + the next one Ball (4) = 14.
  assert.deepEqual(scoreGame([[0, 10], [4, 2]], 'ten-pin').frames.slice(0, 2), [final(14), final(20)]);
});

test('five-pin: clearing the pins on the third Ball of an early Frame earns no bonus', () => {
  // 5 + 5 + 5 = 15 with no bonus Ball; the next Frame's 3 is not added to it.
  assert.deepEqual(scoreGame([[5, 5, 5], [3, 0, 0]], 'five-pin').frames.slice(0, 2), [final(15), final(18)]);
});

test('five-pin: an eighth-Frame Strike takes its bonus from the ninth and tenth Frames', () => {
  // Frame 8: 15 + 15 + 15 = 45. Frame 9: 15 + 15 + 5 = 35. Frame 10: 20.
  assert.deepEqual(totals([...misses(7), [15], [15], [15, 5, 0]]).slice(7), [45, 80, 100]);
});

test('ten-pin: a ninth-Frame Strike takes its bonus from the tenth Frame', () => {
  const misses = repeat(8, [0, 0]);
  // Tenth Frame all Strikes: Frame 9 = 10 + 10 + 10 = 30, Frame 10 = 30.
  assert.deepEqual(tenPinTotals([...misses, [10], [10, 10, 10]]).slice(8), [30, 60]);
  // Open tenth Frame: Frame 9 = 10 + 3 + 4 = 17, Frame 10 = 7.
  assert.deepEqual(tenPinTotals([...misses, [10], [3, 4]]).slice(8), [17, 24]);
});

test('ten-pin: a mixed Game of Strikes, Spares, open Frames and Misses totals 167', () => {
  // X, 7/, 9-, X, -8, 8/, -6, X, X, X81: the widely published 167 example.
  const frames = [[10], [7, 3], [9, 0], [10], [0, 8], [8, 2], [0, 6], [10], [10], [10, 8, 1]];
  assert.deepEqual(tenPinTotals(frames), [20, 39, 48, 66, 74, 84, 90, 120, 148, 167]);
  assert.equal(scoreGame(frames, 'ten-pin').gameScore, 167);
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
