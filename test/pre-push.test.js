// #42: the pre-push hook scans only the commits a push would publish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanRanges } from '../scripts/pre-push.js';

const hook = fileURLToPath(new URL('../scripts/pre-push.js', import.meta.url));

const LOCAL = 'a'.repeat(40);
const REMOTE = 'b'.repeat(40);
const NONE = '0'.repeat(40);

test('an update to an existing branch scans the commits the remote lacks', () => {
  const stdin = `refs/heads/feature ${LOCAL} refs/heads/feature ${REMOTE}\n`;
  assert.deepEqual(scanRanges(stdin), [`${REMOTE}..${LOCAL}`]);
});

test('a new branch scans the commits no remote branch has yet', () => {
  const stdin = `refs/heads/feature ${LOCAL} refs/heads/feature ${NONE}\n`;
  assert.deepEqual(scanRanges(stdin), [`${LOCAL} --not --remotes`]);
});

test('deleting a remote branch publishes nothing, so there is nothing to scan', () => {
  const stdin = `(delete) ${NONE} refs/heads/feature ${REMOTE}\n`;
  assert.deepEqual(scanRanges(stdin), []);
});

test('without gitleaks installed, the push goes through with a warning', () => {
  const result = spawnSync(process.execPath, [hook], {
    input: `refs/heads/feature ${LOCAL} refs/heads/feature ${REMOTE}\n`,
    env: { PATH: '' },
    encoding: 'utf8',
  });
  assert.equal(result.status, 0);
  assert.match(result.stderr, /gitleaks is not installed/);
  assert.match(result.stderr, /brew install gitleaks/);
  assert.match(result.stderr, /CI will still/);
});

const hasGitleaks = spawnSync('gitleaks', ['version']).status === 0;

/**
 * Push a commit holding `files` from a scratch repo through the hook.
 * @param {Record<string, string>} files
 * @param {string} remoteSha the remote branch's commit, as git reports it
 */
function pushThroughHook(files, remoteSha = NONE) {
  const dir = mkdtempSync(join(tmpdir(), 'pre-push-'));
  const git = (/** @type {string[]} */ ...args) =>
    spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
    }).stdout.trim();
  git('init', '-q');
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  git('add', '.');
  git('commit', '-q', '-m', 'Add files');
  const sha = git('rev-parse', 'HEAD');
  const result = spawnSync(process.execPath, [hook], {
    cwd: dir,
    input: `refs/heads/main ${sha} refs/heads/main ${remoteSha}\n`,
    encoding: 'utf8',
  });
  rmSync(dir, { recursive: true, force: true });
  return { status: result.status, output: result.stdout + result.stderr };
}

// Fake credentials are assembled at run time so this file does not itself
// trip the scan.
const FAKE_GITHUB_TOKEN = 'ghp' + '_' + 'R7kXq2mZ9vLb4TnW8cYf3HsJ1dPa6GeU0iKo';

test('a push adding a GitHub token is blocked, naming the file and rule', { skip: !hasGitleaks }, () => {
  const { status, output } = pushThroughHook({ 'config.js': `const token = '${FAKE_GITHUB_TOKEN}';\n` });
  assert.notEqual(status, 0);
  assert.match(output, /config\.js/);
  assert.match(output, /github-pat/);
  assert.doesNotMatch(output, new RegExp(FAKE_GITHUB_TOKEN), 'the secret itself is redacted');
});

test('a push over a remote commit never fetched is still scanned', { skip: !hasGitleaks }, () => {
  // A force push over a branch someone else updated: git names a remote commit
  // this repo does not have, so a remote..local range cannot be read.
  const unfetched = 'c'.repeat(40);
  const { status, output } = pushThroughHook({ 'config.js': `const token = '${FAKE_GITHUB_TOKEN}';\n` }, unfetched);
  assert.notEqual(status, 0);
  assert.match(output, /github-pat/);
});
