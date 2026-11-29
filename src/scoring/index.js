// Scoring: pure functions from Balls to Totals, per Variant.
// No DOM, no storage, no imports from other layers; unit-tested with
// `node --test` (ADR-0002).

// Each Variant, defined once; state, storage and the UI read it from here.
// `pinValues` lists each pin's value by position: five-pin left to right,
// ten-pin pins 1–10. `mostBallsPerFrame` is the most Balls any Frame can
// take: a tenth Frame of Strikes.
export const VARIANTS = {
  'five-pin': { pinValues: [2, 3, 5, 3, 2], ballsPerFrame: 3, framesPerGame: 10, mostBallsPerFrame: 3 },
  'ten-pin': { pinValues: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1], ballsPerFrame: 2, framesPerGame: 10, mostBallsPerFrame: 3 },
};

// The Variant a new Score Sheet starts with.
export const DEFAULT_VARIANT = 'five-pin';

const sum = (balls) => balls.reduce((a, b) => a + b, 0);

// What all of a Variant's pins are worth together: 15 in five-pin, 10 in ten-pin.
export const allPins = (variant) => sum(VARIANTS[variant].pinValues);

// The rules scoring works with: the Variant's, plus its all-pins count.
const rulesOf = (variant) => ({ ...VARIANTS[variant], allPins: allPins(variant) });

// How many later Balls a Frame's Strike (2) or Spare (1) adds as a bonus,
// else 0.
function bonusBallsFor(frame, { allPins }) {
  if (frame[0] === allPins) return 2;
  if (frame.length >= 2 && frame[0] + frame[1] === allPins) return 1;
  return 0;
}

// How many Balls the tenth Frame takes, from the Pinfalls bowled in it so
// far: the Variant's Balls per Frame, or enough to bowl a Strike's two bonus
// Balls or a Spare's one within it. Five-pin: always three. Ten-pin: two
// when open, three after a Strike or Spare.
export function ballsInTenthFrame(frame, variant) {
  return tenthFrameBalls(frame, rulesOf(variant));
}

function tenthFrameBalls(frame, rules) {
  const bonusBalls = bonusBallsFor(frame, rules);
  const clearedOn = bonusBalls === 2 ? 1 : bonusBalls === 1 ? 2 : 0;
  return Math.max(rules.ballsPerFrame, clearedOn + bonusBalls);
}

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
  const rules = rulesOf(variant);
  const balls = frames.flat();
  const scoredFrames = [];
  let firstBall = 0; // index in `balls` of the current Frame's first Ball
  let total = 0;
  let final = true;
  let gameScore = 0;

  for (let frameIndex = 0; frameIndex < rules.framesPerGame; frameIndex++) {
    const frame = frames[frameIndex] ?? [];
    const later = balls.slice(firstBall + frame.length);
    const tenth = frameIndex === rules.framesPerGame - 1;
    const bonusBalls = tenth ? 0 : bonusBallsFor(frame, rules);
    const ownBallsBowled = tenth
      ? frame.length === tenthFrameBalls(frame, rules)
      : bonusBalls === 0
        ? frame.length === rules.ballsPerFrame
        : later.length >= bonusBalls;

    total += sum(frame) + sum(later.slice(0, bonusBalls));
    final = final && ownBallsBowled;
    if (frame.length > 0) gameScore = total;
    scoredFrames.push({ totalSoFar: frame.length > 0 ? total : null, final });
    firstBall += frame.length;
  }
  return { frames: scoredFrames, gameScore };
}
