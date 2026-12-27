// #44: /bowling-code-review runs the secret scan and the dependency audit on the
// change before its sub-agents start, and puts the result at the top of the
// report.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../scripts/review-scans.js', import.meta.url));
const hasGitleaks = spawnSync('gitleaks', ['version']).status === 0;

/**
 * Commit `files` on top of a base commit in a scratch repo, then run the
 * scans on the change since that base.
 * @param {Record<string, string>} files
 * @param {NodeJS.ProcessEnv} [env]
 * @param {string} [fixedPoint] how to name the base commit; its SHA by default
 */
function scanChange(files, env = process.env, fixedPoint = undefined) {
  const dir = mkdtempSync(join(tmpdir(), 'review-scans-'));
  const git = (/** @type {string[]} */ ...args) =>
    spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
    }).stdout.trim();
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'Base commit');
  const base = git('rev-parse', 'HEAD');
  for (const [name, content] of Object.entries(files)) writeFileSync(join(dir, name), content);
  git('add', '.');
  git('commit', '-q', '-m', 'Change');
  const result = spawnSync(process.execPath, [script, fixedPoint ?? base], { cwd: dir, env, encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  return { status: result.status, output: result.stdout, errors: result.stderr };
}

// Fake credentials are assembled at run time so this file does not itself
// trip the scan.
const FAKE_GITHUB_TOKEN = 'ghp' + '_' + 'R7kXq2mZ9vLb4TnW8cYf3HsJ1dPa6GeU0iKo';

test('a change adding a token fails as a hard failure, naming the file and rule', { skip: !hasGitleaks }, () => {
  const { status, output } = scanChange({ 'config.js': `const token = '${FAKE_GITHUB_TOKEN}';\n` });
  assert.notEqual(status, 0);
  assert.match(output, /^## Scans/m);
  assert.match(output, /Secret and personal-data scan.*FAIL.*hard failure/);
  assert.match(output, /config\.js/);
  assert.match(output, /github-pat/);
  assert.doesNotMatch(output, new RegExp(FAKE_GITHUB_TOKEN), 'the secret itself is redacted');
});

test('a token added only while resolving a merge conflict fails', { skip: !hasGitleaks }, () => {
  // git log -p shows no patch for a merge commit unless asked to.
  const dir = mkdtempSync(join(tmpdir(), 'review-scans-'));
  const git = (/** @type {string[]} */ ...args) =>
    spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], {
      cwd: dir,
      encoding: 'utf8',
    }).stdout.trim();
  const commitFile = (/** @type {string} */ content, /** @type {string} */ message) => {
    writeFileSync(join(dir, 'config.js'), content);
    git('add', '.');
    git('commit', '-q', '-m', message);
  };
  git('init', '-q', '-b', 'main');
  commitFile('base\n', 'Base commit');
  const base = git('rev-parse', 'HEAD');
  git('checkout', '-q', '-b', 'side');
  commitFile('side\n', 'Side');
  git('checkout', '-q', 'main');
  commitFile('main\n', 'Main');
  git('merge', '-q', 'side');
  commitFile(`const token = '${FAKE_GITHUB_TOKEN}';\n`, 'Merge side');
  const result = spawnSync(process.execPath, [script, base], { cwd: dir, encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  assert.match(result.stdout, /Secret and personal-data scan.*FAIL/);
});

test('a fixed point at HEAD reports the secret scan as not run, not as a pass', { skip: !hasGitleaks }, () => {
  const { output } = scanChange({ 'notes.txt': 'nothing secret\n' }, process.env, 'HEAD');
  assert.match(output, /Secret and personal-data scan.*DID NOT RUN/);
  assert.match(output, /No commits in/);
});

// A PATH holding only git, so gitleaks and npm are missing.
const gitOnlyBin = mkdtempSync(join(tmpdir(), 'review-scans-bin-'));
symlinkSync(spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim(), join(gitOnlyBin, 'git'));
after(() => rmSync(gitOnlyBin, { recursive: true, force: true }));
const onlyGitOnPath = () => ({ ...process.env, PATH: gitOnlyBin });

test('a fixed point with a space in it still scans the change', { skip: !hasGitleaks }, () => {
  // gitleaks splits --log-opts on spaces, so it must be handed the resolved commit.
  const { output } = scanChange({ 'config.js': `const token = '${FAKE_GITHUB_TOKEN}';\n` }, process.env, 'HEAD^{/Base commit}');
  assert.match(output, /Secret and personal-data scan.*FAIL/);
});

test('a fixed point git cannot resolve stops the scans instead of passing them', () => {
  const result = spawnSync(process.execPath, [script, 'no-such-ref'], { encoding: 'utf8' });
  assert.equal(result.status, 2);
  assert.doesNotMatch(result.stdout, /pass/);
  assert.match(result.stderr, /no-such-ref/);
});

test('without gitleaks, the report says the secret scan did not run and how to run it', () => {
  const { output } = scanChange({ 'notes.txt': 'nothing secret\n' }, onlyGitOnPath());
  assert.match(output, /Secret and personal-data scan.*DID NOT RUN/);
  assert.match(output, /brew install gitleaks/);
  assert.match(output, /gitleaks git --config \.gitleaks\.toml --log-opts/);
});

test('without npm, the report says the dependency audit did not run and how to run it', () => {
  const { output } = scanChange({ 'notes.txt': 'nothing secret\n' }, onlyGitOnPath());
  assert.match(output, /Dependency audit \(npm audit\).*DID NOT RUN/);
  assert.match(output, /`npm audit`/);
});

test('an audit npm cannot complete is reported as not run, with its reason', () => {
  // The scratch repo has no package-lock.json, so npm audit stops with ENOLOCK.
  const { output } = scanChange({ 'notes.txt': 'nothing secret\n' });
  assert.match(output, /Dependency audit \(npm audit\).*DID NOT RUN/);
  assert.match(output, /ENOLOCK/);
});
