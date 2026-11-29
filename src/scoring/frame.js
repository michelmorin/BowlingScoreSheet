// Frame shape: the one place that decides, from the Pinfalls of a Frame's
// Balls bowled so far, whether it is a Strike, a Spare or open, how many
// Balls it takes, the bonus Balls it earns, and how its Balls are marked.
// Scoring and state both ask it.
//
// A Ball clears the rack when its Pinfall and the Pinfalls before it on the
// same rack add up to all the pins: every pin is down.

import { VARIANTS, allPins } from './variants.js';

// Walk the Balls rack by rack. For each Ball, `rackBall` is its place on
// its rack (0 = fresh rack) and `cleared` whether it left no pins standing;
// a cleared rack is reset for the next Ball (the tenth Frame's bonus Balls).
function walkRacks(pinfalls, everyPin) {
  let down = 0;
  let rackBall = 0;
  const steps = pinfalls.map((pinfall) => {
    const step = { pinfall, rackBall, cleared: down + pinfall === everyPin };
    down = step.cleared ? 0 : down + pinfall;
    rackBall = step.cleared ? 0 : rackBall + 1;
    return step;
  });
  return { steps, nextRackBall: rackBall };
}

function markOf({ pinfall, rackBall, cleared }) {
  if (cleared && rackBall === 0) return 'X';
  if (cleared && rackBall === 1) return '/';
  if (pinfall === 0) return '-';
  return String(pinfall);
}

// The shape of Frame `frameIndex` under `variant`, from the Pinfall of each
// of its Balls bowled so far (a Miss is 0):
// - result: 'strike' (all the pins on the first Ball), 'spare' (all the
//   pins with exactly two Balls) or 'open' (so far); clearing the pins on a
//   five-pin third Ball is open.
// - ballsTaken: how many Balls the Frame takes. Frames 1–9: one for a
//   Strike, two for a Spare, else the Variant's Balls per Frame. Tenth
//   Frame: its Strike's two bonus Balls or its Spare's one are bowled within
//   it, on fresh racks, so five-pin always takes three and ten-pin two when
//   open, three after a Strike or Spare.
// - laterBonusBalls: how many Balls after the Frame its Total adds: two for
//   a Strike, one for a Spare, else none; none in the tenth Frame.
// - marks: how each Ball is shown: X clears a fresh rack, / clears the rack
//   with its second Ball, - is a Miss, else the Pinfall.
// - nextRackBall: the next Ball's place on its rack (0 = fresh rack), so
//   the last `nextRackBall` Balls' pins are still down.
export function frameShape(pinfalls, frameIndex, variant) {
  const { ballsPerFrame, framesPerGame } = VARIANTS[variant];
  const { steps, nextRackBall } = walkRacks(pinfalls, allPins(variant));
  const clearedOn = steps.findIndex((step) => step.cleared);
  const result = clearedOn === 0 ? 'strike' : clearedOn === 1 ? 'spare' : 'open';
  const bonusBalls = { strike: 2, spare: 1, open: 0 }[result];
  const tenth = frameIndex === framesPerGame - 1;
  const ballsBeforeBonus = clearedOn === -1 ? ballsPerFrame : clearedOn + 1;
  return {
    result,
    ballsTaken: tenth ? Math.max(ballsPerFrame, ballsBeforeBonus + bonusBalls) : ballsBeforeBonus,
    laterBonusBalls: tenth ? 0 : bonusBalls,
    marks: steps.map(markOf),
    nextRackBall,
  };
}
