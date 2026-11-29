// Storage: localStorage auto-save and Score File export/import with strict
// validation (ADR-0001). Uses state/; knows nothing of the DOM.

import { restoreScoreSheet, hasScores, isBall, isPossibleFrame, isVariant, VARIANTS, PLAYER_MAX_LENGTH } from '../state/index.js';

const VERSION = 2;

// The Score File for some Score Sheets: versioned JSON listing each one
// with its date, Player, Variant and Games, in date order. The cursor is
// not saved; restoring puts it on the next Ball to bowl.
export function toScoreFile(sheets) {
  const byDate = [...sheets].sort((a, b) => a.date.localeCompare(b.date));
  return JSON.stringify({
    version: VERSION,
    sheets: byDate.map(({ date, player, variant, games }) => ({ date, player, variant, games })),
  });
}

// Why a file could not be imported, in words to show the Player.
export class ScoreFileError extends Error {
  name = 'ScoreFileError';
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// Read a Score File back into its Score Sheets, in date order, or throw a
// ScoreFileError. A version 1 Score File holds a single Score Sheet.
export function parseScoreFile(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    file = undefined;
  }
  if (!isObject(file)) throw new ScoreFileError('This file is not a Score File.');
  if (file.version === 1) return [readSheet(file, { name: 'This Score File', prefixErrors: false })];
  if (file.version !== VERSION) throw new ScoreFileError("This Score File's version is not supported.");
  if (!Array.isArray(file.sheets) || file.sheets.length === 0) throw new ScoreFileError('This Score File has no Score Sheets.');
  const sheets = file.sheets.map((sheet, index) => {
    if (!isObject(sheet)) throw new ScoreFileError(`Score Sheet ${index + 1} in this Score File is not a Score Sheet.`);
    const name = isCalendarDate(sheet.date) ? `The Score Sheet for ${sheet.date}` : `Score Sheet ${index + 1}`;
    return readSheet(sheet, { name, prefixErrors: true });
  });
  const dates = sheets.map(({ date }) => date);
  const repeated = dates.find((date, index) => dates.indexOf(date) !== index);
  if (repeated) throw new ScoreFileError(`This Score File has more than one Score Sheet for ${repeated}.`);
  return sheets.sort((a, b) => a.date.localeCompare(b.date));
}

// One Score Sheet from a Score File, or a ScoreFileError naming it as
// `name`. With `prefixErrors`, a refused Game or Frame is named after
// `name` too: needed to tell several Score Sheets apart.
function readSheet({ date, player, variant, games }, { name, prefixErrors }) {
  if (!isVariant(variant)) throw new ScoreFileError(`${name} has an unknown Variant.`);
  if (!isCalendarDate(date)) throw new ScoreFileError(`${name} has no valid date.`);
  if (typeof player !== 'string' || player.length > PLAYER_MAX_LENGTH) {
    throw new ScoreFileError(`${name} has a Player name that is not text of up to ${PLAYER_MAX_LENGTH} characters.`);
  }
  if (!Array.isArray(games) || games.length === 0) throw new ScoreFileError(`${name} has no Games.`);
  try {
    return restoreScoreSheet({ date, player, variant, games: games.map((frames, gameIndex) => readGame(frames, gameIndex, variant)) });
  } catch (error) {
    if (error instanceof ScoreFileError && prefixErrors) throw new ScoreFileError(`${name}: ${error.message}`);
    throw error;
  }
}

// A real YYYY-MM-DD calendar date, as an <input type="date"> gives.
function isCalendarDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

// A Game's Frames (the Variant's Frames per Game), each Ball's pins in
// order, or a ScoreFileError naming the first Frame or Ball that could not
// have been bowled.
function readGame(frames, gameIndex, variant) {
  const game = `Game ${gameIndex + 1}`;
  const { framesPerGame } = VARIANTS[variant];
  // Both Variants have ten Frames per Game; the message says so in words.
  if (!Array.isArray(frames) || frames.length !== framesPerGame) throw new ScoreFileError(`${game} does not have ten Frames.`);
  return frames.map((balls, frameIndex) => {
    const where = `${game}, Frame ${frameIndex + 1}`;
    if (!Array.isArray(balls)) throw new ScoreFileError(`${where} is not a list of Balls.`);
    const frame = balls.map((ball, ballIndex) => {
      if (!isBall(ball, variant)) throw new ScoreFileError(`${where}, Ball ${ballIndex + 1} does not list pins that exist, each once.`);
      return [...ball].sort((a, b) => a - b); // not toSorted(): Safari 16+ only
    });
    if (!isPossibleFrame(frame, frameIndex, variant)) throw new ScoreFileError(`${where} has Balls that could not have been bowled.`);
    return frame;
  });
}

// The Score File's name, from its Score Sheets' dates:
// bowling-scoresheet-YYYY-MM-DD.json for one date, or
// bowling-scoresheet-YYYY-MM-DD-to-YYYY-MM-DD.json from the first to the last.
export function scoreFileName(sheets) {
  const dates = sheets.map(({ date }) => date).sort();
  const span = dates.length === 1 ? dates[0] : `${dates[0]}-to-${dates.at(-1)}`;
  return `bowling-scoresheet-${span}.json`;
}

const AUTO_SAVE_KEY = 'bowling-score-sheet';
const DATE_PREFIX = `${AUTO_SAVE_KEY}:`;
const dateKey = (date) => `${DATE_PREFIX}${date}`;

// Keep a Score Sheet under its date so it comes back when that date is
// chosen again, or forget that date's when it has no Ball bowled.
function keep(sheet, storage) {
  if (hasScores(sheet)) storage.setItem(dateKey(sheet.date), toScoreFile([sheet]));
  else storage.removeItem(dateKey(sheet.date));
}

// Keep the in-progress Score Sheet in `storage` (localStorage), as a Score
// File, and under its date too. Storage blocked or full is not worth
// interrupting the Player for.
export function autoSave(state, storage) {
  try {
    storage.setItem(AUTO_SAVE_KEY, toScoreFile([state]));
    keep(state, storage);
  } catch {
    // Scores stay on screen; exporting a Score File still works.
  }
}

// Import: forget every date's Score Sheet and keep the Score File's
// instead, each under its date. Fails quietly like autoSave.
export function replaceAllScoreSheets(sheets, storage) {
  forgetAllScoreSheets(storage);
  try {
    for (const sheet of sheets) keep(sheet, storage);
  } catch {
    // The Score File itself still holds them.
  }
}

// The single Score Sheet in a saved Score File, or null when there is none,
// it is unusable, or storage cannot be read.
function restore(storage, key) {
  try {
    const text = storage.getItem(key);
    if (text === null) return null;
    const sheets = parseScoreFile(text);
    return sheets.length === 1 ? sheets[0] : null;
  } catch {
    return null;
  }
}

// The auto-saved Score Sheet, the one open when the app was left.
export const restoreAutoSave = (storage) => restore(storage, AUTO_SAVE_KEY);

// The Score Sheet kept for `date` (bowled or imported on it), or null.
export function savedScoreSheet(date, storage) {
  const sheet = restore(storage, dateKey(date));
  return sheet?.date === date ? sheet : null;
}

// Every Score Sheet kept for a date, in date order, with `current` (the one
// on screen) in place of what its date kept. `current` is left out only
// when it has no Ball bowled and other dates have Score Sheets.
export function allScoreSheets(current, storage) {
  let keys = [];
  try {
    keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  } catch {
    // Storage cannot be read: only the Score Sheet on screen is known.
  }
  const others = keys
    .filter((key) => key?.startsWith(DATE_PREFIX) && key !== dateKey(current.date))
    .map((key) => savedScoreSheet(key.slice(DATE_PREFIX.length), storage))
    .filter(Boolean);
  const sheets = hasScores(current) || others.length === 0 ? [...others, current] : others;
  return sheets.sort((a, b) => a.date.localeCompare(b.date));
}

// Forget every date's Score Sheet (Reset of all dates, or Import). The auto-save is
// left for the caller to overwrite with the new Score Sheet.
export function forgetAllScoreSheets(storage) {
  try {
    const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
    for (const key of keys) if (key?.startsWith(DATE_PREFIX)) storage.removeItem(key);
  } catch {
    // Storage cannot be read or changed: nothing more can be done.
  }
}
