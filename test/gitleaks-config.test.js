// #42: .gitleaks.toml catches secrets and personal data, and lets the
// deliberate exceptions through. Skipped where gitleaks is not installed;
// CI's secret scan job installs it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const config = fileURLToPath(new URL('../.gitleaks.toml', import.meta.url));
const hasGitleaks = spawnSync('gitleaks', ['version']).status === 0;

/**
 * The rule ids gitleaks reports for a file holding `text`.
 * @param {string} text
 * @returns {string[]}
 */
function findings(text) {
  const dir = mkdtempSync(join(tmpdir(), 'gitleaks-config-'));
  writeFileSync(join(dir, 'sample.txt'), text);
  const scan = spawnSync(
    'gitleaks',
    ['dir', dir, '--config', config, '--no-banner', '--log-level', 'error', '--report-format', 'json', '--report-path', '-'],
    { encoding: 'utf8' },
  );
  rmSync(dir, { recursive: true, force: true });
  assert.ok(scan.status === 0 || scan.status === 1, `gitleaks ran: ${scan.stderr}`);
  return JSON.parse(scan.stdout || '[]').map((/** @type {{RuleID: string}} */ f) => f.RuleID);
}

// Fake credentials and personal data are assembled at run time so this file
// does not itself trip the scan.
const at = '@';

test('an AWS access key is flagged', { skip: !hasGitleaks }, () => {
  assert.notDeepEqual(findings(`key = "AKIA${'QZ7HXK2LMV4NB8RT'}"\n`), []);
});

test('a private email address is flagged', { skip: !hasGitleaks }, () => {
  assert.deepEqual(findings(`Contact: jane.doe${at}gmail.com\n`), ['email-address']);
});

test('noreply and example addresses are allowed', { skip: !hasGitleaks }, () => {
  const text = [
    `Co-Authored-By: Claude <noreply${at}anthropic.com>`,
    `Co-authored-by: someone <12345+someone${at}users.noreply.github.com>`,
    `git -c user.email=test${at}example.com commit`,
    `"email": "player${at}example.org"`,
    `<img src="icon${at}2x.png" srcset="logo${at}3x.webp 3x">`,
  ].join('\n');
  assert.deepEqual(findings(text), []);
});

test('phone numbers are flagged', { skip: !hasGitleaks }, () => {
  const phones = [
    ['(514)', '555-0123'].join(' '),
    ['514', '555', '0123'].join('-'),
    ['514', '555', '0123'].join('.'),
    ['+1', '514', '555', '0123'].join(' '),
    ['+33', '6', '12', '34', '56', '78'].join(' '),
    ['+33', '612345678'].join(''),
  ];
  for (const phone of phones) {
    assert.deepEqual(findings(`Call ${phone}\n`), ['phone-number'], phone);
  }
});

test('dates, scores, versions and numbers in code are not phone numbers', { skip: !hasGitleaks }, () => {
  const text = [
    'date: 2026-12-01, time 18:30:00',
    'scores: 180 205 231 450',
    '"vite": "8.3.8", node 22.11.0',
    'const MAX = 1234567890;',
    '<path d="M12 2 L22 12 L12 22"/>',
    'commit 36918b5 bea2687',
    'series: 800 600 1200, totals 300 200 1000',
    'counts +1 2 3 4 and +1.2.3.4',
    'version 1.0.0+20130313144700',
  ].join('\n');
  assert.deepEqual(findings(text), []);
});
