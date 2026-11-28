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

// Frames 1–9: the bonus comes from `later`, the Balls bowled after this Frame.
function scoreFrame(frame, later) {
  let bonusBalls;
  if (frame[0] === ALL_PINS) bonusBalls = 2;
  else if (frame.length >= 2 && frame[0] + frame[1] === ALL_PINS) bonusBalls = 1;
  else if (frame.length === BALLS_PER_FRAME) return sum(frame);
  else return null;

  return later.length >= bonusBalls ? ALL_PINS + sum(later.slice(0, bonusBalls)) : null;
}

// Tenth Frame: always three Balls; after a Strike or Spare the rest are bonus.
function scoreTenth(frame) {
  return frame.length === BALLS_PER_FRAME ? sum(frame) : null;
}
