// Scoring: pure functions from Balls to Frame Scores and Totals, per Variant.
// No DOM, no storage, no imports from other layers; unit-tested with
// `node --test` (ADR-0002).

const FRAMES = 10;

// Each Variant's pin count and Balls per Frame. Five-pin pins are worth
// 2 + 3 + 5 + 3 + 2 = 15; ten-pin pins are worth 1 each.
export const RULES = {
  'five-pin': { allPins: 15, ballsPerFrame: 3 },
  'ten-pin': { allPins: 10, ballsPerFrame: 2 },
};

const sum = (balls) => balls.reduce((a, b) => a + b, 0);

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
  return tenthFrameBalls(frame, RULES[variant]);
}

function tenthFrameBalls(frame, rules) {
  const bonusBalls = bonusBallsFor(frame, rules);
  const clearedOn = bonusBalls === 2 ? 1 : bonusBalls === 1 ? 2 : 0;
  return Math.max(rules.ballsPerFrame, clearedOn + bonusBalls);
}

// Score a Game under `variant`. `frames` holds up to ten Frames, each an
// array of the Pinfall of each Ball bowled so far (a Miss is 0). Returns ten
// { frameScore, total } entries; both are null until every Ball they depend
// on has been bowled. A Strike scores all the pins plus the next two Balls,
// a Spare all the pins plus the next Ball; the tenth Frame's bonus Balls are
// bowled within it.
export function scoreGame(frames, variant) {
  const rules = RULES[variant];
  const balls = frames.flat();
  const scores = [];
  let firstBall = 0; // index in `balls` of the current Frame's first Ball
  let total = 0;

  for (let frameIndex = 0; frameIndex < FRAMES; frameIndex++) {
    const frame = frames[frameIndex] ?? [];
    const later = balls.slice(firstBall + frame.length);
    const frameScore = frameIndex === FRAMES - 1 ? scoreTenth(frame, rules) : scoreFrame(frame, later, rules);
    total = total === null || frameScore === null ? null : total + frameScore;
    scores.push({ frameScore, total });
    firstBall += frame.length;
  }
  return scores;
}

// Frames 1–9: the bonus comes from `later`, the Balls bowled after this Frame.
function scoreFrame(frame, later, rules) {
  const bonusBalls = bonusBallsFor(frame, rules);
  if (bonusBalls === 0) return frame.length === rules.ballsPerFrame ? sum(frame) : null;
  return later.length >= bonusBalls ? rules.allPins + sum(later.slice(0, bonusBalls)) : null;
}

// Tenth Frame: its bonus Balls are bowled within it, so it scores its Balls.
function scoreTenth(frame, rules) {
  return frame.length === tenthFrameBalls(frame, rules) ? sum(frame) : null;
}

// Totals so far, for showing a Game in progress: like the Totals from
// scoreGame(), but a Frame counts as soon as it has a Ball, with any Strike
// or Spare bonus Balls bowled so far. Two five-pin Strikes alone give
// [30, 45]. A Frame with no Balls yet gives null. Once every Ball is bowled
// these equal the final Totals.
export function totalsSoFar(frames, variant) {
  const rules = RULES[variant];
  const balls = frames.flat();
  const totals = [];
  let firstBall = 0;
  let total = 0;

  for (let frameIndex = 0; frameIndex < FRAMES; frameIndex++) {
    const frame = frames[frameIndex] ?? [];
    const later = balls.slice(firstBall + frame.length);
    const bonusBalls = frameIndex < FRAMES - 1 ? bonusBallsFor(frame, rules) : 0;

    total += sum(frame) + sum(later.slice(0, bonusBalls));
    totals.push(frame.length > 0 ? total : null);
    firstBall += frame.length;
  }
  return totals;
}
