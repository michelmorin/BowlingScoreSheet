// Score Sheet state from issue #3: the date, pin deck entry, moving between
// Balls and Frames, and the marks shown for each Ball.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayISO, ballMarks, createScoreSheet, togglePin, pinDeck, next, previous, select, addGame, scoreOf, allGamesTotal, setVariant, canChooseVariant, hasScores } from '../src/state/index.js';

// Five-pin pins by position, left to right: 2, 3, 5 (head pin), 3, 2.
const LEFT_TWO = 0, LEFT_THREE = 1, HEAD = 2, RIGHT_THREE = 3, RIGHT_TWO = 4;
const ALL = [LEFT_TWO, LEFT_THREE, HEAD, RIGHT_THREE, RIGHT_TWO];

test('todayISO gives the local calendar date, not the UTC one', () => {
  // 23:30 local on 5 March, whatever the machine's offset from UTC.
  const lateEvening = new Date(2026, 2, 5, 23, 30);
  assert.equal(todayISO(lateEvening), '2026-03-05');
});

test('Ball marks: X for a Strike, / for a Spare, - for a Miss, else the Pinfall', () => {
  assert.deepEqual(ballMarks([ALL], 'five-pin'), ['X']);
  assert.deepEqual(ballMarks([[HEAD, LEFT_THREE], [LEFT_TWO, RIGHT_THREE, RIGHT_TWO]], 'five-pin'), ['8', '/']);
  assert.deepEqual(ballMarks([[HEAD], [], [LEFT_TWO]], 'five-pin'), ['5', '-', '2']);
});

test('Ball marks: clearing the pins on the third Ball is not a Spare', () => {
  assert.deepEqual(ballMarks([[HEAD], [LEFT_THREE, RIGHT_THREE], [LEFT_TWO, RIGHT_TWO]], 'five-pin'), ['5', '6', '4']);
});

test('Ball marks: tenth Frame bonus Balls are marked on a fresh rack', () => {
  assert.deepEqual(ballMarks([ALL, ALL, ALL], 'five-pin'), ['X', 'X', 'X']);
  assert.deepEqual(ballMarks([ALL, [HEAD], [LEFT_TWO, LEFT_THREE, RIGHT_THREE, RIGHT_TWO]], 'five-pin'), ['X', '5', '/']);
  assert.deepEqual(ballMarks([[HEAD], [LEFT_TWO, LEFT_THREE, RIGHT_THREE, RIGHT_TWO], ALL], 'five-pin'), ['5', '/', 'X']);
});

const tap = (state, ...pins) => pins.reduce(togglePin, state);
const deckStatus = (state) => pinDeck(state).map((pin) => pin.status);

test('a new Score Sheet has the given date, no Player name, and one empty Game on its first Ball', () => {
  const sheet = createScoreSheet({ date: '2026-11-28' });
  assert.equal(sheet.date, '2026-11-28');
  assert.equal(sheet.player, '');
  assert.equal(sheet.games.length, 1);
  assert.deepEqual(sheet.games[0], Array.from({ length: 10 }, () => []));
  assert.deepEqual(sheet.cursor, { game: 0, frame: 0, ball: 0 });
  assert.deepEqual(deckStatus(sheet), ['standing', 'standing', 'standing', 'standing', 'standing']);
});

test('tapping pins knocks them down on the current Ball; tapping again stands them up', () => {
  let sheet = tap(createScoreSheet({ date: '2026-11-28' }), HEAD, LEFT_TWO);
  assert.deepEqual(sheet.games[0][0], [[LEFT_TWO, HEAD]]);
  assert.deepEqual(deckStatus(sheet), ['down', 'standing', 'down', 'standing', 'standing']);

  sheet = tap(sheet, LEFT_TWO);
  assert.deepEqual(sheet.games[0][0], [[HEAD]]);
  assert.deepEqual(pinDeck(sheet).map((pin) => pin.value), [2, 3, 5, 3, 2]);
});

const newSheet = () => createScoreSheet({ date: '2026-11-28' });

test('Next on a Ball with no pins down records a Miss and moves to the next Ball', () => {
  const sheet = next(newSheet());
  assert.deepEqual(sheet.games[0][0], [[]]);
  assert.deepEqual(sheet.cursor, { game: 0, frame: 0, ball: 1 });
});

test('pins knocked down by earlier Balls of the Frame stay down and cannot be tapped', () => {
  let sheet = next(tap(newSheet(), HEAD));
  assert.deepEqual(deckStatus(sheet), ['standing', 'standing', 'earlier', 'standing', 'standing']);

  sheet = tap(sheet, HEAD, LEFT_TWO);
  assert.deepEqual(sheet.games[0][0], [[HEAD], [LEFT_TWO]]);
});

test('Next after a Strike, a Spare or a third Ball moves to the next Frame', () => {
  const strike = next(tap(newSheet(), ...ALL));
  assert.deepEqual(strike.cursor, { game: 0, frame: 1, ball: 0 });

  const spare = next(tap(next(tap(newSheet(), HEAD)), LEFT_TWO, LEFT_THREE, RIGHT_THREE, RIGHT_TWO));
  assert.deepEqual(spare.cursor, { game: 0, frame: 1, ball: 0 });

  const open = next(next(next(newSheet())));
  assert.deepEqual(open.games[0][0], [[], [], []]);
  assert.deepEqual(open.cursor, { game: 0, frame: 1, ball: 0 });
});

test('tenth Frame: three Balls, with the pins reset after a Strike or Spare', () => {
  let sheet = newSheet();
  for (let frame = 0; frame < 9; frame++) sheet = next(tap(sheet, ...ALL));
  assert.deepEqual(sheet.cursor, { game: 0, frame: 9, ball: 0 });

  sheet = next(tap(sheet, ...ALL));
  assert.deepEqual(sheet.cursor, { game: 0, frame: 9, ball: 1 });
  assert.deepEqual(deckStatus(sheet), ['standing', 'standing', 'standing', 'standing', 'standing']);

  sheet = next(tap(sheet, HEAD));
  assert.deepEqual(sheet.cursor, { game: 0, frame: 9, ball: 2 });
  assert.deepEqual(deckStatus(sheet), ['standing', 'standing', 'earlier', 'standing', 'standing']);

  // The Game is over: Next records the last Ball and stays on it.
  sheet = next(sheet);
  assert.deepEqual(sheet.games[0][9], [ALL, [HEAD], []]);
  assert.deepEqual(sheet.cursor, { game: 0, frame: 9, ball: 2 });
});

test('Previous moves back one Ball, into the last Ball of the Frame before', () => {
  let sheet = next(tap(next(tap(newSheet(), ...ALL)), HEAD)); // Strike, then 5 on Frame 2
  assert.deepEqual(sheet.cursor, { game: 0, frame: 1, ball: 1 });

  sheet = previous(sheet);
  assert.deepEqual(sheet.cursor, { game: 0, frame: 1, ball: 0 });
  assert.deepEqual(deckStatus(sheet), ['standing', 'standing', 'down', 'standing', 'standing']);

  sheet = previous(sheet);
  assert.deepEqual(sheet.cursor, { game: 0, frame: 0, ball: 0 });

  // Already on the first Ball of the Game: stays put.
  assert.deepEqual(previous(sheet).cursor, { game: 0, frame: 0, ball: 0 });
});

test('selecting an earlier Frame moves to its first Ball, ready to correct it', () => {
  let sheet = next(tap(next(tap(newSheet(), HEAD)), LEFT_TWO)); // Frame 1: 5, 2
  sheet = next(sheet); // Frame 1 third Ball: Miss
  sheet = select(sheet, { game: 0, frame: 0 });
  assert.deepEqual(sheet.cursor, { game: 0, frame: 0, ball: 0 });

  sheet = tap(sheet, RIGHT_THREE);
  assert.deepEqual(sheet.games[0][0], [[HEAD, RIGHT_THREE], [LEFT_TWO], []]);
});

test('correcting a Ball drops pins and Balls it makes impossible', () => {
  // Frame 1: 5, then the left 2.
  const sheet = select(next(tap(next(tap(newSheet(), HEAD)), LEFT_TWO)), { game: 0, frame: 0, ball: 0 });

  // The left 2 moves to the first Ball, so the second Ball no longer has it.
  assert.deepEqual(tap(sheet, LEFT_TWO).games[0][0], [[LEFT_TWO, HEAD], []]);

  // The first Ball becomes a Strike, so the Frame has no second Ball.
  assert.deepEqual(tap(sheet, LEFT_TWO, LEFT_THREE, RIGHT_THREE, RIGHT_TWO).games[0][0], [ALL]);
});

test('a Ball past the next one to bowl cannot be selected', () => {
  const sheet = next(tap(newSheet(), HEAD)); // Frame 1, second Ball next
  assert.deepEqual(select(sheet, { game: 0, frame: 4 }).cursor, sheet.cursor);
  assert.deepEqual(select(sheet, { game: 0, frame: 0, ball: 2 }).cursor, sheet.cursor);
  assert.deepEqual(select(sheet, { game: 1, frame: 0 }).cursor, sheet.cursor);
});

test('Add Game appends an empty Game and moves to its first Ball', () => {
  const sheet = addGame(next(tap(newSheet(), ...ALL)));
  assert.equal(sheet.games.length, 2);
  assert.deepEqual(sheet.games[0][0], [ALL]);
  assert.deepEqual(sheet.games[1], Array.from({ length: 10 }, () => []));
  assert.deepEqual(sheet.cursor, { game: 1, frame: 0, ball: 0 });
});

test('standing every pin back up on a Ball not yet bowled leaves it unbowled', () => {
  const sheet = tap(next(tap(newSheet(), HEAD)), LEFT_TWO, LEFT_TWO);
  assert.deepEqual(sheet.games[0][0], [[HEAD]]);
});

test('Next after the last Ball of the Game is recorded changes nothing', () => {
  let sheet = newSheet();
  for (let ball = 0; ball < 12; ball++) sheet = next(tap(sheet, ...ALL));
  assert.deepEqual(sheet.games[0][9], [ALL, ALL, ALL]);
  assert.equal(next(sheet), sheet);
});

test('a Game score counts every Ball so far, a Strike before its bonus included', () => {
  assert.equal(scoreOf(newSheet().games[0], 'five-pin').gameScore, 0);
  // Frame 1 open (5 + 2 + Miss = 7); Frame 2 a Strike, still waiting on its bonus: 7 + 15.
  const sheet = next(tap(next(next(tap(next(tap(newSheet(), HEAD)), LEFT_TWO))), ...ALL));
  const score = scoreOf(sheet.games[0], 'five-pin');
  assert.equal(score.gameScore, 22);
  assert.deepEqual(score.frames.slice(0, 3), [
    { totalSoFar: 7, final: true },
    { totalSoFar: 22, final: false },
    { totalSoFar: null, final: false },
  ]);
});

test('the all-Games total adds up every Game, including one in progress', () => {
  let sheet = newSheet();
  for (let ball = 0; ball < 12; ball++) sheet = next(tap(sheet, ...ALL)); // 450
  sheet = addGame(sheet);
  sheet = next(next(next(tap(sheet, HEAD)))); // 5, Miss, Miss = 5
  sheet = addGame(sheet);
  assert.equal(allGamesTotal(sheet), 455);
});

// Ten-pin from issue #6: pins 1–10 at positions 0–9, each worth 1.
const TEN_PINS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const tenPinSheet = () => createScoreSheet({ date: '2026-11-28', variant: 'ten-pin' });

test('ten-pin: the pin deck has ten pins, each worth 1', () => {
  const sheet = tenPinSheet();
  assert.equal(sheet.variant, 'ten-pin');
  assert.deepEqual(pinDeck(sheet).map((pin) => pin.value), [1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(tap(sheet, 0, 9).games[0][0], [[0, 9]]);
});

test('ten-pin: a Frame has two Balls, and a Strike ends it after one', () => {
  const open = next(next(tap(tenPinSheet(), 0, 1, 2)));
  assert.deepEqual(open.games[0][0], [[0, 1, 2], []]);
  assert.deepEqual(open.cursor, { game: 0, frame: 1, ball: 0 });

  const strike = next(tap(tenPinSheet(), ...TEN_PINS));
  assert.deepEqual(strike.cursor, { game: 0, frame: 1, ball: 0 });
});

test('ten-pin Ball marks: X, / and the Pinfall', () => {
  assert.deepEqual(ballMarks([TEN_PINS], 'ten-pin'), ['X']);
  assert.deepEqual(ballMarks([[0, 1, 2, 3, 4, 5, 6], [7, 8, 9]], 'ten-pin'), ['7', '/']);
  assert.deepEqual(ballMarks([[0, 1], []], 'ten-pin'), ['2', '-']);
});

test('ten-pin tenth Frame: a third Ball only after a Strike or Spare, on a fresh rack', () => {
  let sheet = tenPinSheet();
  for (let frame = 0; frame < 9; frame++) sheet = next(next(sheet));
  assert.deepEqual(sheet.cursor, { game: 0, frame: 9, ball: 0 });

  // Open tenth Frame: the Game is over after two Balls.
  const open = next(next(tap(sheet, 0)));
  assert.deepEqual(open.games[0][9], [[0], []]);
  assert.equal(next(open), open);

  // Spare: a third Ball on a fresh rack.
  const spare = next(tap(next(tap(sheet, 0, 1, 2)), 3, 4, 5, 6, 7, 8, 9));
  assert.deepEqual(spare.cursor, { game: 0, frame: 9, ball: 2 });
  assert.deepEqual(deckStatus(spare), Array(10).fill('standing'));
});

test('ten-pin: twelve Strikes total 300', () => {
  let sheet = tenPinSheet();
  for (let ball = 0; ball < 12; ball++) sheet = next(tap(sheet, ...TEN_PINS));
  assert.deepEqual(sheet.games[0][9], [TEN_PINS, TEN_PINS, TEN_PINS]);
  assert.equal(scoreOf(sheet.games[0], 'ten-pin').gameScore, 300);
  assert.equal(allGamesTotal(sheet), 300);
});

test('the Variant can be chosen until the first Ball is bowled', () => {
  const sheet = newSheet();
  assert.equal(canChooseVariant(sheet), true);
  assert.equal(setVariant(sheet, 'ten-pin').variant, 'ten-pin');
  assert.equal(setVariant(sheet, 'nine-pin'), sheet);

  const bowled = next(sheet); // a Miss
  assert.equal(canChooseVariant(bowled), false);
  assert.equal(setVariant(bowled, 'ten-pin'), bowled);
});

test('a Score Sheet has scores once any Ball is bowled, a Miss included', () => {
  assert.equal(hasScores(newSheet()), false);
  assert.equal(hasScores(addGame(newSheet())), false);
  assert.equal(hasScores(tap(newSheet(), HEAD)), true);
  assert.equal(hasScores(next(newSheet())), true);
  assert.equal(hasScores(addGame(next(newSheet()))), true);
});

// The UI enables Previous, Next and each Frame only when the action would
// change something, and redraws only when an action returns a new Score Sheet.
test('an action that changes nothing returns the very same Score Sheet', () => {
  const sheet = newSheet();
  assert.equal(previous(sheet), sheet, 'Previous on the first Ball');

  const second = next(tap(sheet, HEAD)); // Frame 1, second Ball: the head pin down earlier
  assert.equal(togglePin(second, HEAD), second, 'tapping a pin down on an earlier Ball');
  assert.equal(select(second, { game: 0, frame: 4 }), second, 'selecting a Frame not reached yet');
  assert.equal(select(second, { game: 0, frame: 0, ball: 2 }), second, 'selecting a Ball past the next one');
  assert.equal(select(second, { game: 1, frame: 0 }), second, 'selecting a Game that does not exist');

  assert.equal(setVariant(sheet, 'five-pin'), sheet, 'choosing the Variant already in use');
  assert.equal(setVariant(sheet, 'nine-pin'), sheet, 'choosing an unknown Variant');
  assert.equal(setVariant(second, 'ten-pin'), second, 'choosing a Variant once a Ball is bowled');

  let finished = sheet;
  for (let ball = 0; ball < 12; ball++) finished = next(tap(finished, ...ALL));
  assert.equal(next(finished), finished, 'Next after the last Ball of the Game');
});

test('an action that changes something returns a new Score Sheet', () => {
  const sheet = newSheet();
  for (const changed of [togglePin(sheet, HEAD), next(sheet), addGame(sheet), setVariant(sheet, 'ten-pin')]) {
    assert.notEqual(changed, sheet);
  }
  const second = next(sheet);
  assert.notEqual(previous(second), second);
  assert.notEqual(select(second, { game: 0, frame: 0 }), second);
});
