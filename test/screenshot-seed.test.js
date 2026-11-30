// The screenshot tool (issue #37) seeds the browser's localStorage with a
// Score Sheet the app reopens at startup, through the app's own auto-save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seedStorage } from '../scripts/screenshot.js';
import { openAtStartup } from '../src/sheets/index.js';
import { ballMarks } from '../src/state/index.js';
import { memoryStorage } from './memory-storage.js';

const DATE = '2026-11-30';

// Load the seeded entries into a fresh storage and start the app's way.
function reopen(entries) {
  const storage = memoryStorage();
  for (const [key, value] of entries) storage.setItem(key, value);
  return openAtStartup(storage, DATE);
}

test('the app reopens a seeded five-pin Score Sheet, two-digit Pinfall included', () => {
  // Five-pin pins left to right are worth 2, 3, 5, 3, 2: every pin but the
  // right two is 13 on Ball 1, then the right two makes a Spare.
  const sheet = reopen(seedStorage({ balls: [[0, 1, 2, 3], [4], [2]], variant: 'five-pin', date: DATE }));
  assert.equal(sheet.variant, 'five-pin');
  assert.deepEqual(ballMarks(sheet.games[0][0], 'five-pin'), ['13', '/']);
  assert.deepEqual(ballMarks(sheet.games[0][1], 'five-pin'), ['5']);
});

test('the app reopens a seeded ten-pin Score Sheet', () => {
  const sheet = reopen(seedStorage({ balls: [[0, 1, 2], [3]], variant: 'ten-pin', date: DATE }));
  assert.equal(sheet.variant, 'ten-pin');
  assert.equal(sheet.games[0][0].length, 2);
});
