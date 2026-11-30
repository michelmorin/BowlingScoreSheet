// Screenshot a seeded Score Sheet in headless Chrome (issue #37), to check a
// UI change by eye. Builds the site, serves it, seeds localStorage through
// the app's own auto-save, and writes one PNG per viewport width.
//
//   npm run screenshot -- --balls '[[0,1,2,3],[4],[]]' --widths 390,1000 --out DIR
//
// Run with --help for every option. No dependency beyond Vite and Chrome:
// Chrome is driven over its DevTools protocol with Node's own WebSocket.

import { spawn, execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    area: values.page ? 'page' : 'games',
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

const TYPES = {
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
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = join(dir, path === '/' ? 'index.html' : path);
    if (!file.startsWith(dir + sep) || !existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    response.end(readFileSync(file));
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`)));
}

// Start headless Chrome; resolves to the WebSocket URL of its first page.
async function launchChrome(binary, profileDir) {
  const chrome = spawn(
    binary,
    ['--headless', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
      `--user-data-dir=${profileDir}`, '--remote-debugging-port=0', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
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
  return { chrome, pageUrl: page.webSocketDebuggerUrl };
}

// A minimal DevTools protocol client: send(method, params) and once(event).
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = () => fail(new Error(`cannot connect to Chrome at ${url}`));
  });
  let lastId = 0;
  const pending = new Map();
  const waiting = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { done, fail } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) fail(new Error(message.error.message));
      else done(message.result);
    } else {
      waiting.get(message.method)?.(message.params);
      waiting.delete(message.method);
    }
  };
  return {
    send: (method, params = {}) =>
      new Promise((done, fail) => {
        const id = ++lastId;
        pending.set(id, { done, fail });
        socket.send(JSON.stringify({ id, method, params }));
      }),
    once: (method) => new Promise((done) => waiting.set(method, done)),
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
  const work = mkdtempSync(join(tmpdir(), 'bss-screenshot-'));
  const server = createServer();
  let chrome;
  let page;
  try {
    build(join(work, 'site'));
    const origin = await serve(join(work, 'site'), server);
    const launched = await launchChrome(options.chrome, join(work, 'profile'));
    chrome = launched.chrome;
    page = await connect(launched.pageUrl);
    await page.send('Page.enable');

    // Seed on the site's own origin, so the app reads it at startup.
    await open(page, `${origin}/index.html`);
    const entries = seedStorage({ balls: options.balls, variant: options.variant });
    await evaluate(
      page,
      `localStorage.clear(); for (const [key, value] of ${JSON.stringify(entries)}) localStorage.setItem(key, value);`,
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
      const selector = options.area === 'games' ? '.games' : 'body';
      const box = await evaluate(
        page,
        `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
          return { x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })()`,
      );
      const { data } = await page.send('Page.captureScreenshot', {
        format: 'png',
        captureBeyondViewport: true,
        clip: { ...box, scale: 1 },
      });
      const file = join(options.out, `${options.area}-${width}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log(file);
    }
  } finally {
    page?.close();
    chrome?.kill();
    server.close();
    if (chrome) await new Promise((done) => (chrome.exitCode === null ? chrome.once('exit', done) : done()));
    rmSync(work, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(`screenshot: ${error.message}`);
    process.exitCode = 1;
  });
}
