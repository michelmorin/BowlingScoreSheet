// Scoring: pure functions from Balls to Frame Scores and Totals, per Variant.
// No DOM, no storage, no imports from other layers; unit-tested with
// `node --test` (ADR-0002). Five-pin rules here, ten-pin lands in #6.

const FRAMES = 10;
const ALL_PINS = 15; // five-pin: 2 + 3 + 5 + 3 + 2
const BALLS_PER_FRAME = 3;

const sum = (balls) => balls.reduce((a, b) => a + b, 0);

// Score a five-pin Game. `frames` holds up to ten Frames, each an array of
// the Pinfall of each Ball bowled so far (a Miss is 0). Returns ten
// { frameScore, total } entries; both are null until every Ball they depend
// on has been bowled. A Strike scores 15 plus the next two Balls, a Spare
// 15 plus the next Ball; the tenth Frame's bonus Balls are bowled within it.
export function scoreGame(frames) {
  const balls = frames.flat();
  const scores = [];
  let firstBall = 0; // index in `balls` of the current Frame's first Ball
  let total = 0;

  for (let frameIndex = 0; frameIndex < FRAMES; frameIndex++) {
    const frame = frames[frameIndex] ?? [];
    const later = balls.slice(firstBall + frame.length);
    const frameScore = frameIndex === FRAMES - 1 ? scoreTenth(frame) : scoreFrame(frame, later);
    total = total === null || frameScore === null ? null : total + frameScore;
    scores.push({ frameScore, total });
    firstBall += frame.length;
  }
  return scores;
}

// Frames 1–9: how many later Balls are added as a bonus (2 for a Strike,
// 1 for a Spare, else 0).
function bonusBallsFor(frame) {
  if (frame[0] === ALL_PINS) return 2;
  if (frame.length >= 2 && frame[0] + frame[1] === ALL_PINS) return 1;
  return 0;
}

// Frames 1–9: the bonus comes from `later`, the Balls bowled after this Frame.
function scoreFrame(frame, later) {
  const bonusBalls = bonusBallsFor(frame);
  if (bonusBalls === 0) return frame.length === BALLS_PER_FRAME ? sum(frame) : null;
  return later.length >= bonusBalls ? ALL_PINS + sum(later.slice(0, bonusBalls)) : null;
}

// Tenth Frame: always three Balls; after a Strike or Spare the rest are bonus.
function scoreTenth(frame) {
  return frame.length === BALLS_PER_FRAME ? sum(frame) : null;
}

// Totals so far, for showing a Game in progress: like the Totals from
// scoreGame(), but a Frame counts as soon as it has a Ball, with any Strike
// or Spare bonus Balls bowled so far. Two Strikes alone give [30, 45]. A
// Frame with no Balls yet gives null. Once every Ball is bowled these
// equal the final Totals.
export function totalsSoFar(frames) {
  const balls = frames.flat();
  const totals = [];
  let firstBall = 0;
  let total = 0;

  for (let frameIndex = 0; frameIndex < FRAMES; frameIndex++) {
    const frame = frames[frameIndex] ?? [];
    const later = balls.slice(firstBall + frame.length);
    const bonusBalls = frameIndex < FRAMES - 1 ? bonusBallsFor(frame) : 0;

    total += sum(frame) + sum(later.slice(0, bonusBalls));
    totals.push(frame.length > 0 ? total : null);
    firstBall += frame.length;
  }
  return totals;
}
