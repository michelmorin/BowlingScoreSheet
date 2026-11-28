// UI: renders the Score Sheet and turns taps into state changes.
// The only layer that touches the DOM. Build nodes with
// createElement/textContent, never innerHTML (ADR-0002).

import {
  createScoreSheet,
  todayISO,
  togglePin,
  pinDeck,
  next,
  previous,
  select,
  addGame,
  ballMarks,
  scoreOf,
  gameTotal,
  allGamesTotal,
  setPlayer,
  setDate,
  setVariant,
  canChooseVariant,
  PLAYER_MAX_LENGTH,
} from '../state/index.js';
import { toScoreFile, parseScoreFile, scoreFileName, ScoreFileError, autoSave, restoreAutoSave, clearAutoSave } from '../storage/index.js';
import fivePinImage from '../assets/five-pin.gif';
import tenPinImage from '../assets/ten-pin.png';

// Each Variant's name, pin names, and the pin image drawn on its deck with
// that image's width and height.
const VARIANT_VIEWS = {
  'five-pin': {
    name: 'Five-pin',
    pinNames: ['Left 2', 'Left 3', 'Head pin', 'Right 3', 'Right 2'],
    image: fivePinImage,
    width: 155,
    height: 335,
  },
  'ten-pin': {
    name: 'Ten-pin',
    pinNames: Array.from({ length: 10 }, (_, index) => (index === 0 ? 'Head pin' : `Pin ${index + 1}`)),
    image: tenPinImage,
    width: 512,
    height: 1733,
  },
};
const STATUS_NAMES = { standing: 'standing', down: 'down', earlier: 'down on an earlier Ball' };
const BALLS_SHOWN = 3;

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
  let state = restoreAutoSave(storage) ?? createScoreSheet({ date: todayISO() });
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
      // A cleared date falls back to today, on screen as well as in state.
      setState(setDate(state, e.target.value || todayISO()));
      e.target.value = state.date;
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
  function buildPins() {
    const { image, width, height } = VARIANT_VIEWS[state.variant];
    pins = pinDeck(state).map((pin, index) =>
      h(
        'button',
        { type: 'button', class: `pin pin-${index}`, onclick: () => update(togglePin)(index) },
        h('img', { src: image, alt: '', width, height, draggable: false }),
        h('span', { class: 'pin-value' }, String(pin.value)),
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

  // Score File: export to keep the Score Sheet, import to restore one.
  const fileMessage = h('p', { class: 'file-message', role: 'alert' });
  const fileInput = h('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: () => importScoreFile(fileInput.files[0]),
  });
  const exportButton = h('button', { type: 'button', class: 'file-button', onclick: exportScoreFile }, icon('export'), 'Export');
  const importButton = h('button', { type: 'button', class: 'file-button', onclick: () => fileInput.click() }, icon('import'), 'Import');
  const resetButton = h('button', { type: 'button', class: 'file-button reset', onclick: reset }, icon('reset'), 'Reset');
  const scoreFile = h(
    'section',
    { class: 'score-file', 'aria-label': 'Score File' },
    h('div', { class: 'file-buttons' }, exportButton, importButton, resetButton, fileInput),
    fileMessage,
  );

  root.replaceChildren(
    header,
    deck,
    h('section', { class: 'sheet', 'aria-label': 'Score Sheet' }, games, allGames, addGameButton, scoreFile),
  );

  // Throw the Score Sheet away, auto-save included, and start a new one.
  function reset() {
    fileMessage.textContent = '';
    if (!window.confirm('Clear this Score Sheet and start a new one? Export a Score File first to keep it.')) return;
    clearAutoSave(storage);
    showScoreSheet(createScoreSheet({ date: todayISO(), variant: state.variant }));
  }

  // Put a whole new Score Sheet on screen, header fields included.
  function showScoreSheet(sheet) {
    state = sheet;
    player.value = state.player;
    date.value = state.date;
    render();
  }

  function exportScoreFile() {
    fileMessage.textContent = '';
    const url = URL.createObjectURL(new Blob([toScoreFile(state)], { type: 'application/json' }));
    h('a', { href: url, download: scoreFileName(state) }).click();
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
    if (!window.confirm('Replace the current Score Sheet with the one in this Score File?')) return;
    setState(imported);
    showScoreSheet(state);
  }

  function render() {
    const { game, frame, ball } = state.cursor;
    variant.value = state.variant;
    variant.disabled = !canChooseVariant(state);
    if (pinBox.dataset.variant !== state.variant) buildPins();
    where.textContent = `Game ${game + 1} · Frame ${frame + 1} · Ball ${ball + 1}`;

    pinDeck(state).forEach(({ status }, index) => {
      const button = pins[index];
      button.dataset.status = status;
      button.disabled = status === 'earlier';
      button.setAttribute('aria-pressed', String(status === 'down'));
      button.setAttribute('aria-label', `${VARIANT_VIEWS[state.variant].pinNames[index]}, ${STATUS_NAMES[status]}`);
    });
    prevButton.disabled = previous(state) === state;
    nextButton.disabled = next(state) === state;

    games.replaceChildren(...state.games.map(renderGame));
    allGames.hidden = state.games.length < 2;
    allGamesCount.textContent = `(${state.games.length})`;
    allGamesValue.textContent = String(allGamesTotal(state));
  }

  function renderGame(frames, gameIndex) {
    const scores = scoreOf(frames, state.variant);
    return h(
      'article',
      { class: 'game' },
      h(
        'h2',
        {},
        `Game ${gameIndex + 1}`,
        h('span', { class: 'game-total', 'aria-label': 'Total' }, String(gameTotal(frames, state.variant))),
      ),
      h('ol', { class: 'frames' }, ...frames.map((balls, frameIndex) => renderFrame(balls, scores[frameIndex], gameIndex, frameIndex))),
    );
  }

  function renderFrame(balls, { total, totalSoFar }, gameIndex, frameIndex) {
    const { cursor } = state;
    const current = cursor.game === gameIndex && cursor.frame === frameIndex;
    const marks = ballMarks(balls, state.variant);
    const boxes = Array.from({ length: BALLS_SHOWN }, (_, ballIndex) =>
      h('span', { class: current && cursor.ball === ballIndex ? 'ball current' : 'ball' }, marks[ballIndex] ?? ''),
    );
    const target = { game: gameIndex, frame: frameIndex };
    // Until its bonus Balls are bowled, a Frame shows its Total so far, dimmed.
    const final = total !== null;
    const totalText = final ? String(total) : totalSoFar === null ? '' : String(totalSoFar);
    const totalLabel = totalText && `, ${final ? 'Total' : 'Total so far'} ${totalText}`;
    const label = `Frame ${frameIndex + 1}${marks.length ? `, Balls ${marks.join(' ')}` : ''}${totalLabel}`;
    return h(
      'li',
      {},
      h(
        'button',
        {
          type: 'button',
          class: current ? 'frame current' : 'frame',
          disabled: !current && select(state, target) === state,
          'aria-label': label,
          'aria-current': current ? 'step' : 'false',
          onclick: () => update(select)(target),
        },
        h('span', { class: 'frame-number' }, String(frameIndex + 1)),
        h('span', { class: 'balls' }, ...boxes),
        h('span', { class: final ? 'total' : 'total so-far' }, totalText),
      ),
    );
  }

  render();
}
