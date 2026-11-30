// ADR-0002: the UI builds nodes with createElement/textContent, never by
// parsing HTML strings, so imported Score Files cannot inject markup.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src', import.meta.url));

// Every way of turning a string into DOM nodes.
const HTML_SINKS = /\b(innerHTML|outerHTML|insertAdjacentHTML)\b/;

// Comments may name the rule ("never innerHTML"); only code counts.
function withoutComments(code) {
  // Keep a block comment's newlines so reported line numbers stay right.
  return code.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, '')).replace(/(^|[^:])\/\/.*$/gm, '$1');
}

test('no code under src/ builds DOM from HTML strings (ADR-0002)', () => {
  const files = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.js'));
  assert.ok(files.length > 0, 'found source files');
  const offenders = files.flatMap((file) =>
    withoutComments(readFileSync(join(src, file), 'utf8'))
      .split('\n')
      .flatMap((line, index) => (HTML_SINKS.test(line) ? [`src/${file}:${index + 1}: ${line.trim()}`] : [])),
  );
  assert.deepEqual(offenders, [], 'use createElement/textContent instead (ADR-0002)');
});
