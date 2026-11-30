// UI: renders the Score Sheet and turns taps into state changes.
// The only layer that touches the DOM. Build nodes with
// createElement/textContent, never innerHTML (ADR-0002).

import {
  todayISO,
  togglePin,
  next,
  previous,
  select,
  addGame,
  setPlayer,
  setVariant,
  PLAYER_MAX_LENGTH,
} from '../state/index.js';
import { toScoreFile, parseScoreFile, scoreFileName, ScoreFileError, autoSave } from '../storage/index.js';
import {
  openAtStartup,
  openDate,
  resetQuestion,
  resetScoreSheets,
  exportQuestion,
  sheetsToExport,
  datesImportReplaces,
  importScoreSheets,
} from '../sheets/index.js';
import { VARIANT_VIEWS } from './variants.js';
import { sheetView } from './view.js';

// Create an element with attributes/properties and children (nodes or text).
function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el) el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...children);
  return el;
}

// Inline SVG icons, 24×24 stroked paths that follow currentColor.
const ICONS = {
  previous: 'M15 6l-6 6 6 6',
  next: 'M9 6l6 6-6 6',
  add: 'M12 5v14M5 12h14',
  export: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  import: 'M12 20V9M7 14l5-5 5 5M5 4h14',
  reset: 'M4 12a8 8 0 1 0 2.3-5.7M4 4v4h4',
};

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'icon');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

// window.localStorage, or undefined where the browser refuses access to it.
function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

// Larger than any real Score Sheet; refused before it is read.
const SCORE_FILE_MAX_BYTES = 1_000_000;

export function mount(root) {
  const storage = browserStorage();
  // Carry on from the auto-saved Score Sheet after a reload (ADR-0001).
  let state = openAtStartup(storage, todayISO());
  // Keeps an auto-save from before Score Sheets were kept per date under its date.
  autoSave(state, storage);
  // Replace the Score Sheet and auto-save it.
  const setState = (changed) => {
    state = changed;
    autoSave(state, storage);
  };
  const update = (change) => (...args) => {
    const changed = change(state, ...args);
    if (changed === state) return;
    setState(changed);
    render();
  };

  // Why the last Export or Import failed; cleared by the next action.
  const fileMessage = h('p', { class: 'file-message', role: 'alert' });

  // Header: Player name and date, shown once for the whole Score Sheet.
  const player = h('input', {
    id: 'player',
    type: 'text',
    autocomplete: 'off',
    placeholder: 'Optional',
    maxLength: PLAYER_MAX_LENGTH,
    value: state.player,
    oninput: (e) => setState(setPlayer(state, e.target.value)),
  });
  const date = h('input', {
    id: 'date',
    type: 'date',
    required: true,
    value: state.date,
    onchange: (e) => {
      fileMessage.textContent = '';
      showScoreSheet(openDate(e.target.value, state, storage, todayISO()));
    },
  });
  // Chosen once per Score Sheet: locked from the first Ball until Reset.
  const variant = h(
    'select',
    { id: 'variant', onchange: (e) => update(setVariant)(e.target.value) },
    ...Object.entries(VARIANT_VIEWS).map(([value, { name }]) => h('option', { value }, name)),
  );
  const header = h(
    'header',
    { class: 'sheet-header' },
    h('h1', {}, 'Bowling Score Sheet'),
    h(
      'div',
      { class: 'fields' },
      h('label', { class: 'field player' }, h('span', {}, 'Player'), player),
      h('label', { class: 'field' }, h('span', {}, 'Date'), date),
      h('label', { class: 'field' }, h('span', {}, 'Variant'), variant),
    ),
  );

  // Pin deck: one button per pin, laid out as the pins stand. Rebuilt in
  // render() when the Variant changes.
  const where = h('p', { class: 'where', 'aria-live': 'polite' });
  const pinBox = h('div', { class: 'pins' });
  let pins = [];
  function buildPins(pinViews) {
    const { image, width, height } = VARIANT_VIEWS[state.variant];
    pins = pinViews.map((pin, index) =>
      h(
        'button',
        { type: 'button', class: `pin pin-${index}`, onclick: () => update(togglePin)(index) },
        h('img', { src: image, alt: '', width, height, draggable: false }),
        h('span', { class: 'pin-value' }, pin.value),
      ),
    );
    pinBox.className = `pins ${state.variant}`;
    pinBox.dataset.variant = state.variant;
    pinBox.replaceChildren(...pins);
  }
  const prevButton = h('button', { type: 'button', class: 'step', onclick: update(previous) }, icon('previous'), 'Previous');
  const nextButton = h('button', { type: 'button', class: 'step step-next', onclick: update(next) }, 'Next', icon('next'));
  const deck = h(
    'section',
    { class: 'deck', 'aria-label': 'Pin deck' },
    where,
    pinBox,
    h('div', { class: 'steps' }, prevButton, nextButton),
  );

  const games = h('div', { class: 'games' });
  // Shown once there is more than one Game.
  const allGamesValue = h('span', { class: 'all-games-total' });
  const allGamesCount = h('span', { class: 'all-games-count' });
  const allGames = h(
    'div',
    { class: 'all-games', 'aria-live': 'polite' },
    h('span', { class: 'all-games-label' }, 'All Games ', allGamesCount),
    allGamesValue,
  );
  const addGameButton = h('button', { type: 'button', class: 'add-game', onclick: update(addGame) }, icon('add'), 'Add Game');

  // Score File: export to keep Score Sheets, import to restore every date's.
  const fileInput = h('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: () => importScoreFile(fileInput.files[0]),
  });
  const exportButton = h('button', { type: 'button', class: 'file-button', onclick: exportScoreFile }, icon('export'), 'Export');
  const importButton = h('button', { type: 'button', class: 'file-button', onclick: () => fileInput.click() }, icon('import'), 'Import');
  const resetButton = h('button', { type: 'button', class: 'file-button reset', onclick: reset }, icon('reset'), 'Reset');
  // Asked on Export and Reset when other dates have Score Sheets too: this
  // date only, or all dates. The button pressed sets the dialog's
  // returnValue: 'current', 'all' or 'cancel'.
  const scopeTitle = h('h2');
  const scopeMessage = h('p');
  const scopeAll = h('button', { class: 'file-button', value: 'all' });
  /** @type {(scope: string) => void} */
  let scopeChosen = () => {};
  const scopeChoice = h(
    'dialog',
    { class: 'scope-choice', onclose: () => scopeChosen(scopeChoice.returnValue) },
    h(
      'form',
      { method: 'dialog' },
      scopeTitle,
      scopeMessage,
      h(
        'div',
        { class: 'choice-buttons' },
        h('button', { class: 'file-button', value: 'current' }, 'This date only'),
        scopeAll,
        h('button', { class: 'file-button', value: 'cancel' }, 'Cancel'),
      ),
    ),
  );
  // Ask for a scope; resolves to 'current', 'all' or 'cancel'. `danger`
  // marks All dates as destructive rather than the suggested choice.
  function askScope({ title, message, count, danger = false }) {
    scopeTitle.textContent = title;
    scopeMessage.textContent = message;
    scopeAll.textContent = `All dates (${count})`;
    scopeAll.className = danger ? 'file-button danger' : 'file-button primary';
    scopeChoice.returnValue = 'cancel'; // Escape closes it without a button
    scopeChoice.showModal();
    return new Promise((resolve) => {
      scopeChosen = resolve;
    });
  }
  const scoreFile = h(
    'section',
    { class: 'score-file', 'aria-label': 'Score File' },
    h('div', { class: 'file-buttons' }, exportButton, importButton, resetButton, fileInput),
    fileMessage,
    scopeChoice,
  );

  root.replaceChildren(
    header,
    deck,
    h('section', { class: 'sheet', 'aria-label': 'Score Sheet' }, games, allGames, addGameButton, scoreFile),
  );

  // Reset: ask the Player what sheets/ says to ask, then show the new Score
  // Sheet it gives.
  async function reset() {
    fileMessage.textContent = '';
    const question = resetQuestion(state, storage);
    let scope = 'current';
    if (question.askScope) {
      scope = await askScope({
        title: 'Reset',
        message: 'Clear the Score Sheet for this date only, or for every date? Export a Score File first to keep them.',
        count: question.count,
        danger: true,
      });
      if (scope === 'cancel') return;
    } else if (!window.confirm('Clear this Score Sheet and start a new one? Export a Score File first to keep it.')) {
      return;
    }
    showScoreSheet(resetScoreSheets(state, scope, storage));
  }

  // Put a whole new Score Sheet on screen, header fields included, and
  // auto-save it.
  function showScoreSheet(sheet) {
    setState(sheet);
    player.value = state.player;
    date.value = state.date;
    render();
  }

  // Export: ask the Player what sheets/ says to ask, then download the
  // Score Sheets it gives.
  async function exportScoreFile() {
    fileMessage.textContent = '';
    const question = exportQuestion(state, storage);
    const scope = question.askScope
      ? await askScope({ title: 'Export', message: 'Which Score Sheets should the Score File hold?', count: question.count })
      : 'all';
    if (scope !== 'cancel') download(sheetsToExport(state, scope, storage));
  }

  function download(sheets) {
    const url = URL.createObjectURL(new Blob([toScoreFile(sheets)], { type: 'application/json' }));
    h('a', { href: url, download: scoreFileName(sheets) }).click();
    // Revoked late: iOS Safari fails the download if the URL goes too soon.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  async function importScoreFile(file) {
    fileInput.value = ''; // choosing the same file again still fires change
    fileMessage.textContent = '';
    if (!file) return;
    if (file.size > SCORE_FILE_MAX_BYTES) {
      fileMessage.textContent = 'This file is too large to be a Score File.';
      return;
    }
    let imported;
    try {
      imported = parseScoreFile(await file.text());
    } catch (error) {
      fileMessage.textContent = error instanceof ScoreFileError ? error.message : 'This file could not be read.';
      return;
    }
    const replaced = datesImportReplaces(state, storage);
    if (replaced.length > 0) {
      const dates = replaced.length === 1 ? `the scores for ${replaced[0]}` : `the scores for all ${replaced.length} dates`;
      const message = `Importing replaces ${dates} saved here with the Score File's. This cannot be undone. Export a Score File first to keep them.`;
      if (!window.confirm(message)) return;
    }
    showScoreSheet(importScoreSheets(imported, state, storage));
  }

  // Build the page from what view.js says to show; no display rules here.
  function render() {
    const view = sheetView(state);
    variant.value = view.variant.value;
    variant.disabled = view.variant.disabled;
    if (pinBox.dataset.variant !== state.variant) buildPins(view.pins);
    where.textContent = view.where;

    view.pins.forEach((pin, index) => {
      const button = pins[index];
      button.dataset.status = pin.status;
      button.disabled = pin.disabled;
      button.setAttribute('aria-pressed', String(pin.pressed));
      button.setAttribute('aria-label', pin.label);
    });
    prevButton.disabled = view.previousDisabled;
    nextButton.disabled = view.nextDisabled;

    games.replaceChildren(...view.games.map(renderGame));
    allGames.hidden = view.allGames.hidden;
    allGamesCount.textContent = view.allGames.count;
    allGamesValue.textContent = view.allGames.total;
  }

  function renderGame(game) {
    return h(
      'article',
      { class: 'game' },
      h('h2', {}, game.title, h('span', { class: 'game-total', 'aria-label': 'Total' }, game.total)),
      h('ol', { class: 'frames' }, ...game.frames.map(renderFrame)),
    );
  }

  function renderFrame(frame) {
    const boxes = frame.balls.map(({ mark, current, twoDigit }) =>
      h('span', { class: ['ball', current && 'current', twoDigit && 'two-digit'].filter(Boolean).join(' ') }, mark),
    );
    return h(
      'li',
      {},
      h(
        'button',
        {
          type: 'button',
          class: frame.current ? 'frame current' : 'frame',
          disabled: frame.disabled,
          'aria-label': frame.label,
          'aria-current': frame.current ? 'step' : 'false',
          onclick: () => update(select)(frame.target),
        },
        h('span', { class: 'frame-number' }, frame.number),
        h('span', { class: 'balls' }, ...boxes),
        h('span', { class: frame.total.final ? 'total' : 'total so-far' }, frame.total.text),
      ),
    );
  }

  render();
}
