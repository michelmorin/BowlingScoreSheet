// The Score Sheets on this device from issue #20 (ADR-0001): which one opens
// at startup and on a date change, and what Reset, Export and Import ask.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScoreSheet, togglePin, next, setPlayer } from '../src/state/index.js';
import { autoSave, replaceAllScoreSheets, savedScoreSheet } from '../src/storage/index.js';
import { openAtStartup, openDate, resetQuestion, resetScoreSheets, exportQuestion, sheetsToExport, datesImportReplaces, importScoreSheets } from '../src/sheets/index.js';
import { memoryStorage } from './memory-storage.js';

const HEAD = 2;
const TODAY = '2026-11-29';
// A Score Sheet for `date` with one Ball bowled: the head pin.
const bowled = (date, variant = 'five-pin') => next(togglePin(createScoreSheet({ date, variant }), HEAD));
const dates = (sheets) => sheets.map(({ date }) => date);

test('at startup the auto-saved Score Sheet opens, whatever its date', () => {
  const storage = memoryStorage();
  autoSave(bowled(TODAY), storage);
  autoSave(setPlayer(createScoreSheet({ date: '2026-11-20' }), 'Sam'), storage);
  const opened = openAtStartup(storage, TODAY);
  assert.equal(opened.date, '2026-11-20');
  assert.equal(opened.player, 'Sam');
});

test('at startup with no auto-save, today\'s saved Score Sheet opens', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled('2026-11-28'), bowled(TODAY, 'ten-pin')], storage);
  const opened = openAtStartup(storage, TODAY);
  assert.equal(opened.date, TODAY);
  assert.equal(opened.variant, 'ten-pin');
});

test('at startup with nothing saved for today, a new Score Sheet opens on today', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled('2026-11-28')], storage);
  assert.deepEqual(openAtStartup(storage, TODAY), createScoreSheet({ date: TODAY }));
  assert.deepEqual(openAtStartup(undefined, TODAY), createScoreSheet({ date: TODAY }));
});

test('changing the date opens that date\'s saved Score Sheet', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([setPlayer(bowled('2026-11-20', 'ten-pin'), 'Alex')], storage);
  const opened = openDate('2026-11-20', setPlayer(bowled(TODAY), 'Sam'), storage, TODAY);
  assert.equal(opened.date, '2026-11-20');
  assert.equal(opened.player, 'Alex');
  assert.equal(opened.variant, 'ten-pin');
  assert.equal(opened.games[0][0].length, 1);
});

test('changing to a date with nothing saved opens a new Score Sheet for the same Player and Variant', () => {
  const current = setPlayer(bowled(TODAY, 'ten-pin'), 'Sam');
  const opened = openDate('2026-11-20', current, memoryStorage(), TODAY);
  assert.deepEqual(opened, setPlayer(createScoreSheet({ date: '2026-11-20', variant: 'ten-pin' }), 'Sam'));
});

test('Reset asks "this date or every date" only when other dates have scores', () => {
  const storage = memoryStorage();
  autoSave(bowled(TODAY), storage);
  assert.deepEqual(resetQuestion(bowled(TODAY), storage), { askScope: false, count: 1 });
  replaceAllScoreSheets([bowled('2026-11-20'), bowled('2026-11-28'), bowled(TODAY)], storage);
  assert.deepEqual(resetQuestion(bowled(TODAY), storage), { askScope: true, count: 3 });
  // A Score Sheet on screen with no Ball bowled is not counted.
  assert.deepEqual(resetQuestion(createScoreSheet({ date: '2026-11-21' }), storage), { askScope: true, count: 3 });
});

test('Reset of this date starts a new Score Sheet on the same date, keeping the Variant', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled('2026-11-20')], storage);
  const current = setPlayer(bowled(TODAY, 'ten-pin'), 'Sam');
  assert.deepEqual(resetScoreSheets(current, 'current', storage), createScoreSheet({ date: TODAY, variant: 'ten-pin' }));
  assert.equal(savedScoreSheet('2026-11-20', storage).date, '2026-11-20');
});

test('Reset of every date forgets every date\'s Score Sheet', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled('2026-11-20'), bowled(TODAY)], storage);
  assert.deepEqual(resetScoreSheets(bowled(TODAY), 'all', storage), createScoreSheet({ date: TODAY }));
  assert.equal(savedScoreSheet('2026-11-20', storage), null);
});

test('Export asks "this Score Sheet or every date\'s" only when more than one date has scores', () => {
  const storage = memoryStorage();
  assert.deepEqual(exportQuestion(bowled(TODAY), storage), { askScope: false, count: 1 });
  replaceAllScoreSheets([bowled('2026-11-20')], storage);
  assert.deepEqual(exportQuestion(createScoreSheet({ date: TODAY }), storage), { askScope: false, count: 1 });
  assert.deepEqual(exportQuestion(bowled(TODAY), storage), { askScope: true, count: 2 });
});

test('Export of this Score Sheet holds the one on screen; of every date\'s, each date with scores', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled('2026-11-28'), bowled('2026-11-20')], storage);
  const current = bowled(TODAY, 'ten-pin');
  assert.deepEqual(sheetsToExport(current, 'current', storage), [current]);
  assert.deepEqual(dates(sheetsToExport(current, 'all', storage)), ['2026-11-20', '2026-11-28', TODAY]);
});

test('Export with only another date\'s scores holds that date\'s, not the empty one on screen', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled('2026-11-20')], storage);
  assert.deepEqual(dates(sheetsToExport(createScoreSheet({ date: TODAY }), 'all', storage)), ['2026-11-20']);
  const empty = createScoreSheet({ date: TODAY });
  assert.deepEqual(sheetsToExport(empty, 'all', memoryStorage()), [empty]);
});

test('Import warns before replacing whenever any date has scores, naming those dates', () => {
  const storage = memoryStorage();
  assert.deepEqual(datesImportReplaces(createScoreSheet({ date: TODAY }), storage), []);
  assert.deepEqual(datesImportReplaces(bowled(TODAY), storage), [TODAY]);
  replaceAllScoreSheets([bowled('2026-11-28'), bowled('2026-11-20')], storage);
  assert.deepEqual(datesImportReplaces(createScoreSheet({ date: TODAY }), storage), ['2026-11-20', '2026-11-28']);
  assert.deepEqual(datesImportReplaces(bowled(TODAY), storage), ['2026-11-20', '2026-11-28', TODAY]);
});

test('Import replaces every date\'s Score Sheet with the Score File\'s', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled('2026-11-20')], storage);
  importScoreSheets([bowled('2026-11-27', 'ten-pin'), bowled('2026-11-28')], bowled(TODAY), storage);
  assert.equal(savedScoreSheet('2026-11-20', storage), null);
  assert.equal(savedScoreSheet('2026-11-27', storage).variant, 'ten-pin');
  assert.equal(savedScoreSheet('2026-11-28', storage).date, '2026-11-28');
});

test('after an Import the date on screen shows if the Score File holds it, else the file\'s last date', () => {
  const imported = [bowled('2026-11-20'), bowled(TODAY, 'ten-pin'), bowled('2026-11-30')];
  const onScreen = importScoreSheets(imported, createScoreSheet({ date: TODAY }), memoryStorage());
  assert.equal(onScreen, imported[1]);
  const last = importScoreSheets(imported, createScoreSheet({ date: '2026-11-25' }), memoryStorage());
  assert.equal(last, imported[2]);
});

test('clearing the date opens today\'s Score Sheet', () => {
  const storage = memoryStorage();
  replaceAllScoreSheets([bowled(TODAY, 'ten-pin')], storage);
  const opened = openDate('', createScoreSheet({ date: '2026-11-20' }), storage, TODAY);
  assert.equal(opened.date, TODAY);
  assert.equal(opened.variant, 'ten-pin');
});
