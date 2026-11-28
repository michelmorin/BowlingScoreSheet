// Storage: localStorage auto-save and Score File export/import with strict
// validation (ADR-0001). Uses state/; knows nothing of the DOM.

import { restoreScoreSheet, isBall, isPossibleFrame, VARIANTS, PLAYER_MAX_LENGTH, FRAMES } from '../state/index.js';

const VERSION = 1;

// The Score File for a Score Sheet: versioned JSON with its Variant.
// The cursor is not saved; restoring puts it on the next Ball to bowl.
export function toScoreFile({ date, player, variant, games }) {
  return JSON.stringify({ version: VERSION, variant, date, player, games });
}

// Why a file could not be imported, in words to show the Player.
export class ScoreFileError extends Error {
  name = 'ScoreFileError';
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// Read a Score File back into a Score Sheet, or throw a ScoreFileError.
export function parseScoreFile(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    file = undefined;
  }
  if (!isObject(file)) throw new ScoreFileError('This file is not a Score File.');
  const { version, date, player, variant, games } = file;
  if (version !== VERSION) throw new ScoreFileError("This Score File's version is not supported.");
  if (!VARIANTS.includes(variant)) throw new ScoreFileError('This Score File has an unknown Variant.');
  if (!isCalendarDate(date)) throw new ScoreFileError('This Score File has no valid date.');
  if (typeof player !== 'string' || player.length > PLAYER_MAX_LENGTH) {
    throw new ScoreFileError(`This Score File's Player name is not text of up to ${PLAYER_MAX_LENGTH} characters.`);
  }
  if (!Array.isArray(games) || games.length === 0) throw new ScoreFileError('This Score File has no Games.');
  return restoreScoreSheet({ date, player, variant, games: games.map((frames, gameIndex) => readGame(frames, gameIndex, variant)) });
}

// A real YYYY-MM-DD calendar date, as an <input type="date"> gives.
function isCalendarDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

// A Game's ten Frames, each Ball's pins in order, or a ScoreFileError
// naming the first Frame or Ball that could not have been bowled.
function readGame(frames, gameIndex, variant) {
  const game = `Game ${gameIndex + 1}`;
  if (!Array.isArray(frames) || frames.length !== FRAMES) throw new ScoreFileError(`${game} does not have ten Frames.`);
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

// The Score File's name: bowling-scoresheet-YYYY-MM-DD.json, from the
// Score Sheet's date.
export const scoreFileName = ({ date }) => `bowling-scoresheet-${date}.json`;

const AUTO_SAVE_KEY = 'bowling-score-sheet';

// Keep the in-progress Score Sheet in `storage` (localStorage), as a Score
// File. Storage blocked or full is not worth interrupting the Player for.
export function autoSave(state, storage) {
  try {
    storage.setItem(AUTO_SAVE_KEY, toScoreFile(state));
  } catch {
    // Scores stay on screen; exporting a Score File still works.
  }
}

// The auto-saved Score Sheet, or null when there is none, it is unusable,
// or storage cannot be read.
export function restoreAutoSave(storage) {
  try {
    const text = storage.getItem(AUTO_SAVE_KEY);
    return text === null ? null : parseScoreFile(text);
  } catch {
    return null;
  }
}

// Forget the auto-saved Score Sheet, so a reload starts a new one.
export function clearAutoSave(storage) {
  try {
    storage.removeItem(AUTO_SAVE_KEY);
  } catch {
    // Nothing more can be done; the next change overwrites it anyway.
  }
}
