// Scoring: pure functions from Balls to Totals, per Variant, and each
// Frame's shape (Strike, Spare or open, Balls it takes, marks; frame.js).
// No DOM, no storage, no imports from other layers; unit-tested with
// `node --test` (ADR-0002).

import { VARIANTS, DEFAULT_VARIANT, allPins, sum } from './variants.js';
import { frameShape } from './frame.js';

// Each Variant's rules, and each Frame's shape, defined once in scoring/.
export { VARIANTS, DEFAULT_VARIANT, allPins, frameShape };

// Score a Game under `variant`. `frames` holds up to the Variant's Frames
// per Game, each an array of the Pinfall of each Ball bowled so far (a Miss
// is 0). One walk over the Balls gives, per Frame, its Total so far and
// whether that Total is final:
// - totalSoFar: every Ball bowled up to this Frame counts, and a Strike
//   (all the pins plus the next two Balls) or Spare (all the pins plus the
//   next Ball) counts its bonus Balls bowled so far; the tenth Frame's bonus
//   Balls are bowled within it. Two five-pin Strikes alone give 30 then 45.
//   null while the Frame has no Ball.
// - final: every Ball this Frame and the Frames before it wait on has been
//   bowled, so totalSoFar is the Total.
// `gameScore` is the last Total so far, or 0 before the first Ball.
export function scoreGame(frames, variant) {
  const balls = frames.flat();
  const scoredFrames = [];
  let firstBall = 0; // index in `balls` of the current Frame's first Ball
  let total = 0;
  let final = true;
  let gameScore = 0;

  for (let frameIndex = 0; frameIndex < VARIANTS[variant].framesPerGame; frameIndex++) {
    const frame = frames[frameIndex] ?? [];
    const later = balls.slice(firstBall + frame.length);
    const { ballsTaken, laterBonusBalls } = frameShape(frame, frameIndex, variant);

    total += sum(frame) + sum(later.slice(0, laterBonusBalls));
    final = final && frame.length === ballsTaken && later.length >= laterBonusBalls;
    if (frame.length > 0) gameScore = total;
    scoredFrames.push({ totalSoFar: frame.length > 0 ? total : null, final });
    firstBall += frame.length;
  }
  return { frames: scoredFrames, gameScore };
}
