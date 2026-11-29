// State: the current Score Sheet (date, Player, Variant, Games) and the
// operations that change it. Uses scoring/; knows nothing of the DOM or storage.
//
// An action that changes nothing returns the very same Score Sheet, not an
// equal copy: the UI compares with === to enable Previous, Next and each
// Frame, and to skip redrawing and auto-saving.

import { scoreGame, frameShape, VARIANTS, DEFAULT_VARIANT } from '../scoring/index.js';

// Each Variant's rules, defined once in scoring/.
export { VARIANTS };

// A Ball is the list of pin positions it knocked down (empty for a Miss);
// a Frame is the list of its Balls bowled so far. Positions index the
// Variant's pin values: five-pin left to right; ten-pin pins 1–10.
const pinValues = (variant) => VARIANTS[variant].pinValues;
const pinCount = (variant) => pinValues(variant).length;
const pinfall = (ball, variant) => ball.reduce((sum, pin) => sum + pinValues(variant)[pin], 0);
const framesPerGame = (variant) => VARIANTS[variant].framesPerGame;
const pinfalls = (frame, variant) => frame.map((ball) => pinfall(ball, variant));

// A Frame's shape (Strike, Spare or open, Balls it takes, marks, rack), as
// scoring/ works it out from its Pinfalls.
const shapeOf = (frame, frameIndex, variant) => frameShape(pinfalls(frame, variant), frameIndex, variant);

// Whether `variant` names a Variant a Score Sheet can use.
export const isVariant = (variant) => typeof variant === 'string' && Object.hasOwn(VARIANTS, variant);

// How each Ball of a Frame is shown on the Score Sheet: X, /, - or the
// Pinfall. Marks are the same in every Frame, the tenth's fresh racks included.
export const ballMarks = (frame, variant) => shapeOf(frame, 0, variant).marks;

// The local calendar date as YYYY-MM-DD, the value an <input type="date"> takes.
// toISOString() would give the UTC date, a day off in the evening west of UTC.
export function todayISO(now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The longest Player name the Score Sheet takes.
export const PLAYER_MAX_LENGTH = 60;

const emptyGame = (variant) => Array.from({ length: framesPerGame(variant) }, () => []);

// A new Score Sheet: one empty Game, entry starting on its first Ball.
// `cursor` is the Ball the pin deck is editing.
export function createScoreSheet({ date, variant = DEFAULT_VARIANT }) {
  return {
    date,
    player: '',
    variant,
    games: [emptyGame(variant)],
    cursor: { game: 0, frame: 0, ball: 0 },
  };
}

// A Score Sheet rebuilt from saved parts (a Score File or auto-save), on
// the next Ball to bowl in its last Game, or that Game's last Ball once
// it is finished.
export function restoreScoreSheet({ date, player, variant, games }) {
  const game = games.length - 1;
  const frames = games[game];
  const frame = frames.findIndex((balls, frameIndex) => !isComplete(balls, frameIndex, variant));
  const last = framesPerGame(variant) - 1;
  const cursor =
    frame === -1
      ? { game, frame: last, ball: frames[last].length - 1 }
      : { game, frame, ball: frames[frame].length };
  return { date, player, variant, games, cursor };
}

const currentFrame = ({ games, cursor }) => games[cursor.game][cursor.frame];

// Return `state` with the current Frame replaced by `frame`.
function withFrame(state, frame) {
  const { game, frame: frameIndex } = state.cursor;
  const games = state.games.map((g, i) =>
    i === game ? g.map((f, j) => (j === frameIndex ? frame : f)) : g,
  );
  return { ...state, games };
}

// Pins already down on the rack before Ball `index` of the Frame: those
// of the Balls bowled on that rack so far. Racks are walked the same way in
// every Frame, so any Frame index will do.
function downBefore(frame, index, variant) {
  const before = frame.slice(0, index);
  const { nextRackBall } = shapeOf(before, 0, variant);
  return before.slice(before.length - nextRackBall).flat();
}

// How many Balls Frame `frameIndex` takes, as scoring/ works it out.
const ballsInFrame = (frame, frameIndex, variant) => shapeOf(frame, frameIndex, variant).ballsTaken;

// Whether a value is a Ball under `variant`: a list of distinct pin positions.
export const isBall = (ball, variant) =>
  Array.isArray(ball) &&
  ball.every((pin) => Number.isInteger(pin) && pin >= 0 && pin < pinCount(variant)) &&
  new Set(ball).size === ball.length;

// Whether a Frame's Balls (each passing isBall) could have been bowled: no
// pin knocked down twice on one rack, and no more Balls than the Frame takes.
export function isPossibleFrame(frame, frameIndex, variant) {
  if (frame.length > ballsInFrame(frame, frameIndex, variant)) return false;
  return frame.every((ball, index) => {
    const down = downBefore(frame, index, variant);
    return ball.every((pin) => !down.includes(pin));
  });
}

// Knock a pin down on the current Ball, or stand it back up. Pins already
// down from earlier Balls of the Frame cannot be tapped.
export function togglePin(state, pin) {
  const frame = currentFrame(state);
  if (downBefore(frame, state.cursor.ball, state.variant).includes(pin)) return state;
  const ball = frame[state.cursor.ball] ?? [];
  const toggled = ball.includes(pin) ? ball.filter((p) => p !== pin) : [...ball, pin].sort((a, b) => a - b);
  const balls = frame.slice();
  balls[state.cursor.ball] = toggled;
  // Untapping the last pin of a Ball not yet followed by another leaves it
  // unbowled, so a stray tap does not record a Miss; Next still can.
  if (toggled.length === 0 && state.cursor.ball === balls.length - 1) balls.pop();
  return withFrame(state, settleFrame(balls, state.cursor.frame, state.variant));
}

// After a Ball is corrected, make the later Balls of its Frame possible
// again: drop pins an earlier Ball now knocks down, and drop Balls past a
// Strike or Spare that now ends the Frame.
function settleFrame(frame, frameIndex, variant) {
  const settled = [];
  for (const ball of frame) {
    if (settled.length === ballsInFrame(settled, frameIndex, variant)) break;
    const down = downBefore(settled, settled.length, variant);
    settled.push(ball.filter((pin) => !down.includes(pin)));
  }
  return settled;
}

// Each pin's value and status on the current Ball: 'standing', 'down'
// (knocked down by this Ball) or 'earlier' (by an earlier Ball of the Frame).
export function pinDeck(state) {
  const frame = currentFrame(state);
  const ball = frame[state.cursor.ball] ?? [];
  const earlier = downBefore(frame, state.cursor.ball, state.variant);
  return pinValues(state.variant).map((value, pin) => ({
    value,
    status: earlier.includes(pin) ? 'earlier' : ball.includes(pin) ? 'down' : 'standing',
  }));
}

// Record the current Ball (a Miss if no pins were tapped) and move to the
// next Ball: the next Frame after a Strike, Spare or the Frame's last Ball.
// After the last Ball of the Game the cursor stays put, and once that Ball
// is recorded Next returns `state` unchanged.
export function next(state) {
  const { frame: frameIndex, ball } = state.cursor;
  const frame = currentFrame(state);
  const recorded = ball < frame.length ? state : withFrame(state, [...frame, []]);
  if (ball + 1 < ballsInFrame(currentFrame(recorded), frameIndex, state.variant)) {
    return { ...recorded, cursor: { ...state.cursor, ball: ball + 1 } };
  }
  if (frameIndex + 1 < framesPerGame(state.variant)) {
    return { ...recorded, cursor: { ...state.cursor, frame: frameIndex + 1, ball: 0 } };
  }
  return recorded;
}

// Move back one Ball: to the last Ball bowled in the Frame before when on a
// Frame's first Ball. On the Game's first Ball the cursor stays put.
export function previous(state) {
  const { game, frame, ball } = state.cursor;
  if (ball > 0) return { ...state, cursor: { game, frame, ball: ball - 1 } };
  if (frame === 0) return state;
  const before = state.games[game][frame - 1];
  return { ...state, cursor: { game, frame: frame - 1, ball: Math.max(before.length - 1, 0) } };
}

// A Frame is complete once all the Balls it takes have been bowled.
const isComplete = (frame, frameIndex, variant) => frame.length === ballsInFrame(frame, frameIndex, variant);

// Move to a Frame's Ball (its first by default) to correct it or carry on.
// Only Balls already bowled, or the next one to bowl, can be selected.
export function select(state, { game, frame, ball = 0 }) {
  const frames = state.games[game];
  if (!frames || !frames[frame]) return state;
  const balls = frames[frame];
  const reachable =
    balls.length > 0 || frames.slice(0, frame).every((earlier, index) => isComplete(earlier, index, state.variant));
  if (!reachable || ball > balls.length || ball >= ballsInFrame(balls, frame, state.variant)) return state;
  return { ...state, cursor: { game, frame, ball } };
}

// Start another Game on the Score Sheet and move to its first Ball.
export function addGame(state) {
  const games = [...state.games, emptyGame(state.variant)];
  return { ...state, games, cursor: { game: games.length - 1, frame: 0, ball: 0 } };
}

// Whether the Score Sheet has scores: any Ball bowled on it, a Miss included.
export const hasScores = ({ games }) => games.some((game) => game.some((frame) => frame.length > 0));

// The Variant is chosen once per Score Sheet: it can change only while no
// Ball has been bowled.
export const canChooseVariant = (state) => !hasScores(state);

export function setVariant(state, variant) {
  if (!isVariant(variant) || variant === state.variant || !canChooseVariant(state)) return state;
  return { ...state, variant };
}

// A Game scored from its Balls, by scoring/: each Frame's Total so far and
// whether it is final, and the Game score so far (0 before the first Ball).
export const scoreOf = (game, variant) => scoreGame(game.map((frame) => pinfalls(frame, variant)), variant);

// Every Game on the Score Sheet added together, Games in progress included.
export const allGamesTotal = (state) =>
  state.games.reduce((sum, game) => sum + scoreOf(game, state.variant).gameScore, 0);

export const setPlayer = (state, player) => ({ ...state, player });
