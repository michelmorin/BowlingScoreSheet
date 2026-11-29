// View: what the UI shows for a Score Sheet, worked out without the DOM so
// it can be tested with node --test. The UI builds the page from it and
// wires up events; it makes no display decisions of its own.

import {
  ballMarks,
  scoreOf,
  allGamesTotal,
  select,
  pinDeck,
  next,
  previous,
  canChooseVariant,
  VARIANTS,
} from '../state/index.js';
import { VARIANT_VIEWS } from './variants.js';

const STATUS_NAMES = { standing: 'standing', down: 'down', earlier: 'down on an earlier Ball' };

// Everything shown for a Score Sheet.
export function sheetView(state) {
  const { game, frame, ball } = state.cursor;
  const { pinNames } = VARIANT_VIEWS[state.variant];
  return {
    where: `Game ${game + 1} · Frame ${frame + 1} · Ball ${ball + 1}`,
    pins: pinDeck(state).map(({ value, status }, index) => ({
      value: String(value),
      status,
      label: `${pinNames[index]}, ${STATUS_NAMES[status]}`,
      pressed: status === 'down',
      // Pins already down from earlier Balls of the Frame cannot be tapped.
      disabled: status === 'earlier',
    })),
    previousDisabled: previous(state) === state,
    nextDisabled: next(state) === state,
    variant: { value: state.variant, disabled: !canChooseVariant(state) },
    games: state.games.map((frames, gameIndex) => gameView(state, frames, gameIndex)),
    // All Games is shown once there is more than one Game.
    allGames: {
      hidden: state.games.length < 2,
      count: `(${state.games.length})`,
      total: String(allGamesTotal(state)),
    },
  };
}

function gameView(state, frames, gameIndex) {
  const score = scoreOf(frames, state.variant);
  return {
    title: `Game ${gameIndex + 1}`,
    total: String(score.gameScore),
    frames: frames.map((balls, frameIndex) => frameView(state, balls, score.frames[frameIndex], gameIndex, frameIndex)),
  };
}

function frameView(state, balls, { totalSoFar, final }, gameIndex, frameIndex) {
  const { cursor } = state;
  const current = cursor.game === gameIndex && cursor.frame === frameIndex;
  const target = { game: gameIndex, frame: frameIndex };
  const marks = ballMarks(balls, state.variant);
  // Until every Ball it waits on is bowled, in this Frame or an earlier one,
  // a Frame shows its Total so far, dimmed.
  const totalText = totalSoFar === null ? '' : String(totalSoFar);
  const totalLabel = totalText && `, ${final ? 'Total' : 'Total so far'} ${totalText}`;
  return {
    number: String(frameIndex + 1),
    balls: Array.from({ length: VARIANTS[state.variant].mostBallsPerFrame }, (_, ballIndex) => {
      const mark = marks[ballIndex] ?? '';
      return {
        mark,
        current: current && cursor.ball === ballIndex,
        // A two-digit Pinfall (five-pin's 10 to 13) is drawn narrower to fit its box.
        twoDigit: mark.length > 1,
      };
    }),
    total: { text: totalText, final },
    label: `Frame ${frameIndex + 1}${marks.length ? `, Balls ${marks.join(' ')}` : ''}${totalLabel}`,
    current,
    // What choosing the Frame selects.
    target,
    // Only Balls already bowled, or the next one to bowl, can be selected.
    disabled: !current && select(state, target) === state,
  };
}
