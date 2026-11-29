// What the UI shows for a Score Sheet (issue #24), worked out without a
// browser: Totals final or so far, labels, and which Frames can be chosen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScoreSheet, togglePin, next, addGame } from '../src/state/index.js';
import { sheetView } from '../src/ui/view.js';

// Five-pin pins by position, left to right: 2, 3, 5 (head pin), 3, 2.
const LEFT_TWO = 0, LEFT_THREE = 1, HEAD = 2, RIGHT_THREE = 3, RIGHT_TWO = 4;
const ALL = [LEFT_TWO, LEFT_THREE, HEAD, RIGHT_THREE, RIGHT_TWO];

// Bowl each Ball (a list of pins) in turn, pressing Next after each.
const bowl = (state, ...balls) => balls.reduce((s, pins) => next(pins.reduce(togglePin, s)), state);
const sheet = (variant = 'five-pin') => createScoreSheet({ date: '2026-11-28', variant });
const frameView = (state, frame, game = 0) => sheetView(state).games[game].frames[frame];

test('an open Frame shows its final Total', () => {
  const state = bowl(sheet(), [HEAD, LEFT_THREE], [LEFT_TWO], []);
  const frame = frameView(state, 0);
  assert.deepEqual(frame.total, { text: '10', final: true });
  assert.deepEqual(frame.balls.map((ball) => ball.mark), ['8', '2', '-']);
});

test('a Strike shows its Total so far, dimmed, until its bonus Balls are bowled', () => {
  const state = bowl(sheet(), ALL, [HEAD]);
  assert.deepEqual(frameView(state, 0).total, { text: '20', final: false });
  assert.deepEqual(frameView(state, 1).total, { text: '25', final: false });
});

test('a Frame with no Balls yet shows empty boxes and no Total', () => {
  const frame = frameView(sheet(), 4);
  assert.deepEqual(frame.balls.map((ball) => ball.mark), ['', '', '']);
  assert.equal(frame.total.text, '');
});

test('each Frame is labelled with its number, Balls and Total, final or so far', () => {
  const state = bowl(sheet(), [HEAD, LEFT_THREE], [LEFT_TWO], [], ALL);
  assert.equal(frameView(state, 0).label, 'Frame 1, Balls 8 2 -, Total 10');
  assert.equal(frameView(state, 1).label, 'Frame 2, Balls X, Total so far 25');
  assert.equal(frameView(state, 2).label, 'Frame 3');
});

test('the current Frame and Ball are marked, and only reachable Frames can be chosen', () => {
  const state = bowl(sheet(), ALL, [HEAD]);
  const frames = sheetView(state).games[0].frames;
  assert.deepEqual(frames.map((frame) => frame.current), [false, true, ...Array(8).fill(false)]);
  assert.deepEqual(frames[1].balls.map((ball) => ball.current), [false, true, false]);
  assert.deepEqual(frames.map((frame) => frame.disabled), [false, false, ...Array(8).fill(true)]);
});

test('Frames already bowled stay choosable while the cursor is on an earlier one', () => {
  const state = { ...bowl(sheet(), ALL), cursor: { game: 0, frame: 0, ball: 0 } };
  const frames = sheetView(state).games[0].frames;
  assert.deepEqual(frames.slice(0, 3).map((frame) => frame.disabled), [false, false, true]);
});

test('the where text names the Game, Frame and Ball being entered', () => {
  const state = bowl(sheet(), [HEAD], []);
  assert.equal(sheetView(state).where, 'Game 1 · Frame 1 · Ball 3');
});

test('each pin is labelled with its name and status; pins down on an earlier Ball cannot be tapped', () => {
  const state = togglePin(bowl(sheet(), [HEAD]), LEFT_TWO);
  assert.deepEqual(sheetView(state).pins, [
    { value: '2', status: 'down', label: 'Left 2, down', pressed: true, disabled: false },
    { value: '3', status: 'standing', label: 'Left 3, standing', pressed: false, disabled: false },
    { value: '5', status: 'earlier', label: 'Head pin, down on an earlier Ball', pressed: false, disabled: true },
    { value: '3', status: 'standing', label: 'Right 3, standing', pressed: false, disabled: false },
    { value: '2', status: 'standing', label: 'Right 2, standing', pressed: false, disabled: false },
  ]);
});

test('ten-pin pins are labelled by number, the first as the head pin', () => {
  const labels = sheetView(sheet('ten-pin')).pins.map((pin) => pin.label);
  assert.equal(labels[0], 'Head pin, standing');
  assert.equal(labels[9], 'Pin 10, standing');
});

test('Previous is disabled on the first Ball, Next once the last Ball of the Game is recorded', () => {
  assert.equal(sheetView(sheet()).previousDisabled, true);
  assert.equal(sheetView(sheet()).nextDisabled, false);
  const finished = bowl(sheet('ten-pin'), ...Array(12).fill([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]));
  assert.equal(sheetView(finished).previousDisabled, false);
  assert.equal(sheetView(finished).nextDisabled, true);
});

test('each Game shows its score; All Games shows only once there are two or more', () => {
  const one = bowl(sheet(), [HEAD, LEFT_THREE], [LEFT_TWO], []);
  const game = sheetView(one).games[0];
  assert.deepEqual([game.title, game.total], ['Game 1', '10']);
  assert.equal(sheetView(one).allGames.hidden, true);
  const two = bowl(addGame(one), [HEAD]);
  assert.deepEqual(sheetView(two).allGames, { hidden: false, count: '(2)', total: '15' });
});

test('the Variant can be chosen only until the first Ball', () => {
  assert.deepEqual(sheetView(sheet()).variant, { value: 'five-pin', disabled: false });
  assert.deepEqual(sheetView(bowl(sheet(), [])).variant, { value: 'five-pin', disabled: true });
});

test('a two-digit Pinfall is flagged two-digit so it can be drawn to fit its box', () => {
  const state = bowl(sheet(), [LEFT_TWO, LEFT_THREE, HEAD], [RIGHT_THREE], []);
  assert.deepEqual(
    frameView(state, 0).balls.map(({ mark, twoDigit }) => [mark, twoDigit]),
    [['10', true], ['3', false], ['-', false]],
  );
});
