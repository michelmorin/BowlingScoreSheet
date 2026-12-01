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
  assert.deepEqual(scanRanges(stdin, 'origin'), [`${REMOTE}..${LOCAL}`]);
});

test('a new branch scans the commits no branch on that remote has yet', () => {
  const stdin = `refs/heads/feature ${LOCAL} refs/heads/feature ${NONE}\n`;
  assert.deepEqual(scanRanges(stdin, 'origin'), [`${LOCAL} --not --remotes=origin`]);
});

test('deleting a remote branch publishes nothing, so there is nothing to scan', () => {
  const stdin = `(delete) ${NONE} refs/heads/feature ${REMOTE}\n`;
  assert.deepEqual(scanRanges(stdin, 'origin'), []);
});

test('without gitleaks installed, the push goes through with a warning', () => {
  const result = spawnSync(process.execPath, [hook, 'origin', 'url'], {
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
 */
function pushThroughHook(files) {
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
  const result = spawnSync(process.execPath, [hook, 'origin', 'url'], {
    cwd: dir,
    input: `refs/heads/main ${sha} refs/heads/main ${NONE}\n`,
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
