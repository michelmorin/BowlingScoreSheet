// Score Sheet state from issue #3: the date, pin deck entry, moving between
// Balls and Frames, and the marks shown for each Ball.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todayISO, ballMarks, createScoreSheet, togglePin, pinDeck, next, previous, select, addGame, gameTotal, allGamesTotal } from '../src/state/index.js';

// Five-pin pins by position, left to right: 2, 3, 5 (head pin), 3, 2.
const LEFT_TWO = 0, LEFT_THREE = 1, HEAD = 2, RIGHT_THREE = 3, RIGHT_TWO = 4;
const ALL = [LEFT_TWO, LEFT_THREE, HEAD, RIGHT_THREE, RIGHT_TWO];

test('todayISO gives the local calendar date, not the UTC one', () => {
  // 23:30 local on 5 March, whatever the machine's offset from UTC.
  const lateEvening = new Date(2026, 2, 5, 23, 30);
  assert.equal(todayISO(lateEvening), '2026-03-05');
});

test('Ball marks: X for a Strike, / for a Spare, - for a Miss, else the Pinfall', () => {
  assert.deepEqual(ballMarks([ALL]), ['X']);
  assert.deepEqual(ballMarks([[HEAD, LEFT_THREE], [LEFT_TWO, RIGHT_THREE, RIGHT_TWO]]), ['8', '/']);
  assert.deepEqual(ballMarks([[HEAD], [], [LEFT_TWO]]), ['5', '-', '2']);
});

test('Ball marks: clearing the pins on the third Ball is not a Spare', () => {
  assert.deepEqual(ballMarks([[HEAD], [LEFT_THREE, RIGHT_THREE], [LEFT_TWO, RIGHT_TWO]]), ['5', '6', '4']);
});

test('Ball marks: tenth Frame bonus Balls are marked on a fresh rack', () => {
  assert.deepEqual(ballMarks([ALL, ALL, ALL]), ['X', 'X', 'X']);
  assert.deepEqual(ballMarks([ALL, [HEAD], [LEFT_TWO, LEFT_THREE, RIGHT_THREE, RIGHT_TWO]]), ['X', '5', '/']);
  assert.deepEqual(ballMarks([[HEAD], [LEFT_TWO, LEFT_THREE, RIGHT_THREE, RIGHT_TWO], ALL]), ['5', '/', 'X']);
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

test('a Game total counts every Ball so far, a Strike before its bonus included', () => {
  assert.equal(gameTotal(newSheet().games[0]), 0);
  // Frame 1 open (5 + 2 + Miss = 7); Frame 2 a Strike, still waiting on its bonus: 7 + 15.
  const sheet = next(tap(next(next(tap(next(tap(newSheet(), HEAD)), LEFT_TWO))), ...ALL));
  assert.equal(gameTotal(sheet.games[0]), 22);
});

test('the all-Games total adds up every Game, including one in progress', () => {
  let sheet = newSheet();
  for (let ball = 0; ball < 12; ball++) sheet = next(tap(sheet, ...ALL)); // 450
  sheet = addGame(sheet);
  sheet = next(next(next(tap(sheet, HEAD)))); // 5, Miss, Miss = 5
  sheet = addGame(sheet);
  assert.equal(allGamesTotal(sheet), 455);
});
