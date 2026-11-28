// Score Files and auto-save from issue #5 (ADR-0001): export, strict
// import, and keeping the in-progress Score Sheet in localStorage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScoreSheet, togglePin, next, addGame, setPlayer } from '../src/state/index.js';
import { toScoreFile, parseScoreFile, ScoreFileError, scoreFileName, autoSave, restoreAutoSave, clearAutoSave } from '../src/storage/index.js';

const LEFT_TWO = 0, LEFT_THREE = 1, HEAD = 2, RIGHT_THREE = 3, RIGHT_TWO = 4;
const ALL = [LEFT_TWO, LEFT_THREE, HEAD, RIGHT_THREE, RIGHT_TWO];
const tap = (state, ...pins) => pins.reduce(togglePin, state);

// A finished Game of Strikes, then a second Game with a Strike and a 5 bowled.
function playedSheet() {
  let sheet = setPlayer(createScoreSheet({ date: '2026-11-28' }), 'Sam');
  for (let ball = 0; ball < 12; ball++) sheet = next(tap(sheet, ...ALL));
  sheet = addGame(sheet);
  return next(tap(next(tap(sheet, ...ALL)), HEAD));
}

test('a Score File imports back as the Score Sheet it was exported from', () => {
  const sheet = playedSheet();
  const imported = parseScoreFile(toScoreFile(sheet));
  assert.equal(imported.date, '2026-11-28');
  assert.equal(imported.player, 'Sam');
  assert.equal(imported.variant, 'five-pin');
  assert.deepEqual(imported.games, sheet.games);
});

test('an imported Score Sheet resumes on the next Ball to bowl in its last Game', () => {
  assert.deepEqual(parseScoreFile(toScoreFile(playedSheet())).cursor, { game: 1, frame: 1, ball: 1 });

  const fresh = createScoreSheet({ date: '2026-11-28' });
  assert.deepEqual(parseScoreFile(toScoreFile(fresh)).cursor, { game: 0, frame: 0, ball: 0 });
});

test('an imported finished Game resumes on its last Ball', () => {
  let sheet = createScoreSheet({ date: '2026-11-28' });
  for (let ball = 0; ball < 12; ball++) sheet = next(tap(sheet, ...ALL));
  assert.deepEqual(parseScoreFile(toScoreFile(sheet)).cursor, { game: 0, frame: 9, ball: 2 });
});

test('a Score File is versioned JSON naming its Variant', () => {
  const file = JSON.parse(toScoreFile(playedSheet()));
  assert.equal(file.version, 1);
  assert.equal(file.variant, 'five-pin');
});

// A valid Score File's contents, with `changes` applied on top.
const scoreFile = (changes = {}) => JSON.stringify({ ...JSON.parse(toScoreFile(playedSheet())), ...changes });
const rejects = (text, message) => assert.throws(() => parseScoreFile(text), (error) => error instanceof ScoreFileError && message.test(error.message));

test('a file that is not a JSON object is not a Score File', () => {
  rejects('not json {', /not a Score File/);
  rejects('[]', /not a Score File/);
  rejects('null', /not a Score File/);
});

test('a Score File from another version is refused', () => {
  rejects(scoreFile({ version: 2 }), /version/);
  rejects(scoreFile({ version: '1' }), /version/);
  rejects(scoreFile({ version: undefined }), /version/);
});

test('a Score File with an unknown Variant is refused', () => {
  rejects(scoreFile({ variant: 'candlepin' }), /Variant/);
  rejects(scoreFile({ variant: undefined }), /Variant/);
});

test('a Score File needs a real date and a Player name of up to 60 characters', () => {
  rejects(scoreFile({ date: '28/11/2026' }), /date/);
  rejects(scoreFile({ date: '2026-13-01' }), /date/);
  rejects(scoreFile({ date: undefined }), /date/);
  rejects(scoreFile({ player: 7 }), /Player/);
  rejects(scoreFile({ player: 'x'.repeat(61) }), /Player/);
});

test('every Game in a Score File has ten Frames', () => {
  const tenFrames = Array.from({ length: 10 }, () => []);
  rejects(scoreFile({ games: [] }), /Game/);
  rejects(scoreFile({ games: 'none' }), /Game/);
  rejects(scoreFile({ games: [tenFrames, tenFrames.slice(1)] }), /Game 2.*ten Frames/);
  rejects(scoreFile({ games: [[...tenFrames, []]] }), /Game 1.*ten Frames/);
  rejects(scoreFile({ games: [tenFrames.with(3, 'x')] }), /Game 1, Frame 4/);
});

// A Score File with one Game whose Frame `frameIndex` holds `balls`.
const withFrame = (frameIndex, balls) =>
  scoreFile({ games: [Array.from({ length: 10 }, (_, i) => (i === frameIndex ? balls : []))] });

test('every Ball in a Score File lists pins that exist, each once', () => {
  rejects(withFrame(0, [[5]]), /Game 1, Frame 1, Ball 1/);
  rejects(withFrame(0, [[-1]]), /Ball 1/);
  rejects(withFrame(0, [[1.5]]), /Ball 1/);
  rejects(withFrame(0, [['2']]), /Ball 1/);
  rejects(withFrame(0, [[HEAD], 3]), /Ball 2/);
  rejects(withFrame(0, [[HEAD, HEAD]]), /Ball 1/);
});

test('a Score File cannot knock down a pin twice on one rack or bowl too many Balls', () => {
  rejects(withFrame(0, [[HEAD], [HEAD]]), /Game 1, Frame 1/);
  rejects(withFrame(0, [ALL, []]), /Frame 1/);
  rejects(withFrame(0, [[], [], [], []]), /Frame 1/);
  rejects(withFrame(9, [ALL, ALL, ALL, ALL]), /Frame 10/);
  rejects(withFrame(9, [[HEAD], [LEFT_TWO], [HEAD]]), /Frame 10/);
});

test('a Score File may list a Ball\'s pins in any order', () => {
  const imported = parseScoreFile(withFrame(0, [[RIGHT_TWO, HEAD, LEFT_TWO]]));
  assert.deepEqual(imported.games[0][0], [[LEFT_TWO, HEAD, RIGHT_TWO]]);
});

test('a Score File is named after the Score Sheet\'s date', () => {
  assert.equal(scoreFileName(createScoreSheet({ date: '2026-03-05' })), 'bowling-scoresheet-2026-03-05.json');
});

// An in-memory stand-in for window.localStorage.
function memoryStorage() {
  const items = new Map();
  return {
    getItem: (key) => (items.has(key) ? items.get(key) : null),
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
    items,
  };
}

test('an auto-saved Score Sheet is restored as it was left', () => {
  const storage = memoryStorage();
  const sheet = playedSheet();
  autoSave(sheet, storage);
  const restored = restoreAutoSave(storage);
  assert.equal(restored.player, 'Sam');
  assert.deepEqual(restored.games, sheet.games);
  assert.deepEqual(restored.cursor, { game: 1, frame: 1, ball: 1 });
});

test('with nothing usable auto-saved there is nothing to restore', () => {
  assert.equal(restoreAutoSave(memoryStorage()), null);

  // Whatever was saved, overwritten with something that is not a Score Sheet.
  const corrupt = memoryStorage();
  autoSave(playedSheet(), corrupt);
  for (const key of corrupt.items.keys()) corrupt.items.set(key, '{"version": 1}');
  assert.equal(restoreAutoSave(corrupt), null);
});

test('auto-save fails quietly when the browser blocks or fills storage', () => {
  const blocked = {
    getItem() { throw new Error('SecurityError'); },
    setItem() { throw new Error('QuotaExceededError'); },
  };
  assert.doesNotThrow(() => autoSave(playedSheet(), blocked));
  assert.equal(restoreAutoSave(blocked), null);
  assert.equal(restoreAutoSave(undefined), null);
});

test('after a reset there is no auto-saved Score Sheet to restore', () => {
  const storage = memoryStorage();
  autoSave(playedSheet(), storage);
  clearAutoSave(storage);
  assert.equal(restoreAutoSave(storage), null);
});

test('a reset fails quietly when the browser blocks storage', () => {
  const blocked = { removeItem() { throw new Error('SecurityError'); } };
  assert.doesNotThrow(() => clearAutoSave(blocked));
  assert.doesNotThrow(() => clearAutoSave(undefined));
});

// Ten-pin Score Files from issue #6.
const TEN_PINS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const tenPinFile = (games) =>
  JSON.stringify({ version: 1, variant: 'ten-pin', date: '2026-11-28', player: '', games });
const tenPinGame = (frames) => [...frames, ...Array.from({ length: 10 - frames.length }, () => [])];

test('a ten-pin Score File imports back with its Variant', () => {
  let sheet = createScoreSheet({ date: '2026-11-28', variant: 'ten-pin' });
  sheet = next(tap(sheet, ...TEN_PINS)); // Strike
  sheet = next(tap(sheet, 0, 1, 9)); // 3 on Frame 2's first Ball
  const imported = parseScoreFile(toScoreFile(sheet));
  assert.equal(imported.variant, 'ten-pin');
  assert.deepEqual(imported.games, sheet.games);
  assert.deepEqual(imported.cursor, { game: 0, frame: 1, ball: 1 });
});

test('a ten-pin Score File is checked against ten-pin rules', () => {
  // Pin 10 (position 9) exists in ten-pin but not five-pin.
  assert.deepEqual(parseScoreFile(tenPinFile([tenPinGame([[[9]]])])).games[0][0], [[9]]);
  rejects(scoreFile({ games: [tenPinGame([[[9]]])] }), /Ball 1 does not list pins that exist/);

  rejects(tenPinFile([tenPinGame([[[10]]])]), /Ball 1 does not list pins that exist/);
  // A third Ball in an open Frame, and in an open tenth Frame.
  rejects(tenPinFile([tenPinGame([[[0], [1], [2]]])]), /Frame 1 has Balls that could not have been bowled/);
  rejects(tenPinFile([[...Array(9).fill([[], []]), [[0], [1], [2]]]]), /Frame 10 has Balls that could not have been bowled/);
  // A Spare in the tenth Frame earns its third Ball.
  const spare = [...Array(9).fill([[], []]), [[0, 1, 2, 3, 4], [5, 6, 7, 8, 9], [0]]];
  assert.deepEqual(parseScoreFile(tenPinFile([spare])).games[0][9], spare[9]);
});

test('an imported finished ten-pin Game resumes on its last Ball', () => {
  let sheet = createScoreSheet({ date: '2026-11-28', variant: 'ten-pin' });
  for (let ball = 0; ball < 20; ball++) sheet = next(sheet); // twenty Misses: an open tenth Frame
  assert.deepEqual(sheet.games[0][9], [[], []]);
  assert.deepEqual(parseScoreFile(toScoreFile(sheet)).cursor, { game: 0, frame: 9, ball: 1 });
});
