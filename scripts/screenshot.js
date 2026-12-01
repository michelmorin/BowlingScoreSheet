// Screenshot a seeded Score Sheet in headless Chrome (issue #37), to check a
// UI change by eye. Builds the site, serves it, seeds localStorage through
// the app's own auto-save, and writes one PNG per viewport width.
// `npm run screenshot -- --help` lists the options (USAGE below).
//
// No dependency beyond Vite and Chrome:
// Chrome is driven over its DevTools protocol with Node's own WebSocket.

import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createScoreSheet, togglePin, next, todayISO, isVariant } from '../src/state/index.js';
import { autoSave } from '../src/storage/index.js';

const root = fileURLToPath(new URL('..', import.meta.url));

const USAGE = `Usage: npm run screenshot -- --balls JSON --out DIR [options]

  --balls JSON     Balls to bowl, in order: each a list of pin indices knocked
                   down, as in the tests. Five-pin pins left to right are
                   0-4 (worth 2, 3, 5, 3, 2); ten-pin pins are 0-9.
                   An empty list is a Ball that knocked nothing down.
  --variant NAME   five-pin (default) or ten-pin
  --widths LIST    viewport widths in CSS pixels, comma-separated (default 390,1000)
  --out DIR        directory for the PNGs: games-<width>.png, or page-<width>.png

Example: npm run screenshot -- --balls '[[0,1,2,3],[4],[2]]' --widths 390,1000 --out shots
  --page           capture the whole page instead of only the Games area
  --scale N        device scale factor (default 3), so a Ball mark touching
                   its box's edge is visible
  --chrome PATH    Chrome or Chromium binary (default: $CHROME_PATH, the macOS
                   app, or google-chrome/chromium on PATH)`;

// The localStorage entries that make the app reopen a Score Sheet with
// these Balls bowled, written by the app's own auto-save.
export function seedStorage({ balls, variant = 'five-pin', date = todayISO() }) {
  let sheet = createScoreSheet({ date, variant });
  for (const pins of balls) sheet = next(pins.reduce(togglePin, sheet));
  const items = new Map();
  autoSave(sheet, {
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: (key) => items.delete(key),
  });
  return [...items];
}

// What a screenshot covers: its file name prefix and the element clipped to.
const AREAS = {
  games: { name: 'games', selector: '.games' },
  page: { name: 'page', selector: 'body' },
};

function parseOptions(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      balls: { type: 'string' },
      variant: { type: 'string', default: 'five-pin' },
      widths: { type: 'string', default: '390,1000' },
      out: { type: 'string' },
      page: { type: 'boolean', default: false },
      scale: { type: 'string', default: '3' },
      chrome: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) return null;
  if (!values.balls || !values.out) throw new Error('--balls and --out are required');
  let balls;
  try {
    balls = JSON.parse(values.balls);
  } catch {
    balls = null;
  }
  if (!Array.isArray(balls) || !balls.every((ball) => Array.isArray(ball) && ball.every(Number.isInteger))) {
    throw new Error('--balls must be a JSON list of lists of pin indices, e.g. [[0,1],[2],[]]');
  }
  if (!isVariant(values.variant)) throw new Error(`unknown --variant ${values.variant}`);
  const widths = values.widths.split(',').map(Number);
  if (!widths.every((width) => Number.isInteger(width) && width > 0)) throw new Error('--widths must be positive integers');
  return {
    balls,
    variant: values.variant,
    widths,
    out: resolve(values.out),
    area: values.page ? AREAS.page : AREAS.games,
    scale: Number(values.scale),
    chrome: values.chrome ?? findChrome(),
  };
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ];
  const found = candidates.find((path) => path && existsSync(path));
  if (found) return found;
  for (const name of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try {
      return execFileSync('which', [name], { encoding: 'utf8' }).trim();
    } catch {
      // Not on PATH; try the next name.
    }
  }
  throw new Error('Chrome not found: pass --chrome PATH or set CHROME_PATH');
}

function build(outDir) {
  execFileSync(
    process.execPath,
    [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error'],
    { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] },
  );
}

const CONTENT_TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};

// Serve the built site on a free localhost port; resolves to its origin.
function serve(dir, server) {
  server.on('request', (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const file = join(dir, path === '/' ? 'index.html' : path);
      if (!file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, { 'content-type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream' });
      response.end(readFileSync(file));
    } catch {
      // A malformed URL is the page's problem, not a reason to stop.
      response.writeHead(400).end();
    }
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)));
}

// Start headless Chrome. The caller owns the process from here, so it can
// stop it even when Chrome never becomes ready.
function launchChrome(binary, profileDir) {
  return spawn(
    binary,
    ['--headless', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      // No disk cache: its writer processes outlive Chrome and race the cleanup.
      '--disk-cache-size=1', `--user-data-dir=${profileDir}`, '--remote-debugging-port=0', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
}

// The WebSocket URL of Chrome's first page, once it is ready.
async function pageSocketUrl(chrome, binary) {
  const port = await new Promise((done, fail) => {
    let log = '';
    chrome.stderr.on('data', (chunk) => {
      log += chunk;
      const match = log.match(/DevTools listening on ws:\/\/[^:]+:(\d+)\//);
      if (match) done(match[1]);
    });
    chrome.on('error', (error) => fail(new Error(`cannot start Chrome at ${binary}: ${error.message}`)));
    chrome.on('exit', (code) => fail(new Error(`Chrome exited (${code}) before it was ready:\n${log}`)));
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = targets.find((target) => target.type === 'page');
  if (!page) throw new Error('Chrome opened no page');
  return page.webSocketDebuggerUrl;
}

const hasExited = (process) => process.exitCode !== null || process.signalCode !== null;

// A minimal DevTools protocol client: send(method, params) and once(event).
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = () => fail(new Error(`cannot connect to Chrome at ${url}`));
  });
  let lastId = 0;
  // Replies by command id, and event waiters by event name: each settles once.
  const replies = new Map();
  const waiters = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { done, fail } = replies.get(message.id);
      replies.delete(message.id);
      if (message.error) fail(new Error(message.error.message));
      else done(message.result);
      return;
    }
    for (const waiter of waiters.filter((w) => w.method === message.method)) {
      waiters.splice(waiters.indexOf(waiter), 1);
      waiter.done(message.params);
    }
  };
  // Chrome gone: fail everything still waiting rather than hang.
  socket.onclose = () => {
    const gone = new Error('Chrome closed the DevTools connection');
    for (const { fail } of replies.values()) fail(gone);
    for (const { fail } of waiters.splice(0)) fail(gone);
    replies.clear();
  };
  return {
    send: (method, params = {}) =>
      new Promise((done, fail) => {
        const id = ++lastId;
        replies.set(id, { done, fail });
        socket.send(JSON.stringify({ id, method, params }));
      }),
    once: (method) => new Promise((done, fail) => waiters.push({ method, done, fail })),
    close: () => socket.close(),
  };
}

async function evaluate(page, expression) {
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) throw new Error(`in page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  return result.value;
}

/**
 * Call `fn` in the page with `args` passed as values, so no data is ever
 * spliced into code the page runs.
 * @template {unknown[]} A
 * @param {(...args: A) => unknown} fn runs in the page: it can't close over anything here
 * @param {A} args JSON-serialisable
 */
async function call(page, fn, ...args) {
  const { result: global } = await page.send('Runtime.evaluate', { expression: 'globalThis' });
  const { result, exceptionDetails } = await page.send('Runtime.callFunctionOn', {
    objectId: global.objectId,
    functionDeclaration: fn.toString(),
    arguments: args.map((value) => ({ value })),
    awaitPromise: true,
    returnByValue: true,
  });
  if (exceptionDetails) throw new Error(`in page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
  return result.value;
}

async function open(page, url) {
  const loaded = page.once('Page.loadEventFired');
  await page.send('Page.navigate', { url });
  await loaded;
  await evaluate(page, 'document.fonts.ready.then(() => new Promise(requestAnimationFrame))');
}

async function main(argv) {
  const options = parseOptions(argv);
  if (!options) {
    console.log(USAGE);
    return;
  }
  const workDir = mkdtempSync(join(tmpdir(), 'bss-screenshot-'));
  const server = createServer();
  let chrome;
  let page;
  // Stop Chrome, then drop the temp folder: Chrome writes its profile there
  // until it has exited.
  async function cleanUp() {
    page?.close();
    server.close();
    if (chrome && !hasExited(chrome)) {
      const exited = new Promise((done) => chrome.once('exit', done));
      chrome.kill();
      await exited;
    }
    try {
      rmSync(workDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch (error) {
      // The screenshots are written; a leftover temp folder is not a failure.
      console.warn(`screenshot: could not remove ${workDir}: ${error.message}`);
    }
  }
  // Ctrl-C skips `finally`.
  const interrupted = () => cleanUp().then(() => process.exit(130));
  process.once('SIGINT', interrupted);
  try {
    build(join(workDir, 'site'));
    const origin = await serve(join(workDir, 'site'), server);
    chrome = launchChrome(options.chrome, join(workDir, 'profile'));
    page = await connect(await pageSocketUrl(chrome, options.chrome));
    await page.send('Page.enable');

    // Seed on the site's own origin, so the app reads it at startup.
    await open(page, `${origin}/index.html`);
    const entries = seedStorage({ balls: options.balls, variant: options.variant });
    await call(
      page,
      (/** @type {[string, string][]} */ seed) => {
        localStorage.clear();
        for (const [key, value] of seed) localStorage.setItem(key, value);
      },
      entries,
    );

    mkdirSync(options.out, { recursive: true });
    for (const width of options.widths) {
      await page.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: options.scale,
        mobile: width < 600,
      });
      await open(page, `${origin}/index.html`);
      const box = await call(
        page,
        (/** @type {string} */ selector) => {
          const r = /** @type {Element} */ (document.querySelector(selector)).getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height };
        },
        options.area.selector,
      );
      const { data } = await page.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { ...box, scale: 1 },
      });
      const file = join(options.out, `${options.area.name}-${width}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(file);
    }
  } finally {
    process.off('SIGINT', interrupted);
    await cleanUp();
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`screenshot: ${error.message}`);
    process.exitCode = 1;
  });
}
