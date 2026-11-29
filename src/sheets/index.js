// Sheets: the Saved Score Sheets on this device, one per date (ADR-0001). Decides
// which Score Sheet opens at startup and on a date change, and what Reset,
// Export and Import ask the Player first. Uses state/ and storage/; knows
// nothing of the DOM. The UI asks the Player and shows what these return; it saves
// each Score Sheet it shows with autoSave.

import { createScoreSheet, setPlayer, hasScores } from '../state/index.js';
import { restoreAutoSave, savedScoreSheet, allScoreSheets, forgetAllScoreSheets, replaceAllScoreSheets } from '../storage/index.js';

// The Score Sheet that opens at startup: the auto-saved one, open when the
// app was left; else today's saved Score Sheet; else a new one for today.
export function openAtStartup(storage, today) {
  return restoreAutoSave(storage) ?? savedScoreSheet(today, storage) ?? createScoreSheet({ date: today });
}

// A new Score Sheet for `date` with the given Player and Variant.
const newScoreSheet = (date, { player, variant }) => setPlayer(createScoreSheet({ date, variant }), player);

// The Score Sheet that opens when the date changes from `current`'s to
// `date` (today when cleared): the one saved for that date, else a new one
// for the same Player and Variant.
export function openDate(date, current, storage, today) {
  const chosen = date || today;
  return savedScoreSheet(chosen, storage) ?? newScoreSheet(chosen, current);
}

// What Reset asks: "this date or every date" (`askScope`) only when other
// dates have scores, else just to confirm. `count` is how many Score Sheets
// every date's would be.
export function resetQuestion(current, storage) {
  const all = allScoreSheets(current, storage);
  return { askScope: all.some(({ date }) => date !== current.date), count: all.length };
}

// Reset `scope` ('current' or 'all'): forget every date's Score Sheet for
// 'all', and either way give the new Score Sheet for `current`'s date, with
// its Variant and no Player name. Showing it saves it over this date's.
export function resetScoreSheets(current, scope, storage) {
  if (scope === 'all') forgetAllScoreSheets(storage);
  return createScoreSheet({ date: current.date, variant: current.variant });
}

// What Export asks: "this Score Sheet or every date's" (`askScope`) only
// when more than one date has scores; `count` is how many every date's is.
// When it does not ask, the Score File holds every date's.
export function exportQuestion(current, storage) {
  const count = allScoreSheets(current, storage).length;
  return { askScope: count > 1, count };
}

// The Score Sheets an Export of `scope` holds: 'current', the one on screen;
// 'all', every date's with scores, with the one on screen as it is now (or
// only it, when no date has scores).
export function sheetsToExport(current, scope, storage) {
  return scope === 'current' ? [current] : allScoreSheets(current, storage);
}

// The dates whose scores an Import would replace, in date order, the one on
// screen included. Import warns first whenever there is any.
export function datesImportReplaces(current, storage) {
  return allScoreSheets(current, storage)
    .filter(hasScores)
    .map(({ date }) => date);
}

// Import Score Sheets read from a Score File: they replace every date's
// Score Sheet. Gives the one to show: for `current`'s date if the file holds
// it, else the file's last date.
export function importScoreSheets(imported, current, storage) {
  replaceAllScoreSheets(imported, storage);
  return imported.find(({ date }) => date === current.date) ?? imported.at(-1);
}
