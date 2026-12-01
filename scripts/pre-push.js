// Pre-push secret and PII scan (#42). Git runs .githooks/pre-push, which
// hands its stdin (the refs being pushed) to this script.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Git's all-zero object name: the ref does not exist on that side.
const NO_COMMIT = /^0+$/;

// gitleaks exits 1 on its own errors too; a distinct code tells a finding apart.
const LEAKS_FOUND = 3;

/**
 * The git log ranges gitleaks should scan for a push: one per pushed ref.
 * A new branch scans what no remote-tracking branch has yet: all remotes,
 * not just the one pushed to, since a push to a bare URL names no remote.
 * So does a push over a remote commit this repo never fetched (a force push),
 * since gitleaks scans nothing, and passes, for a range it cannot read.
 * @param {string} stdin git's pre-push input, `<local ref> <local sha> <remote ref> <remote sha>` per line
 * @param {(sha: string) => boolean} [hasCommit] whether this repo has that commit
 * @returns {string[]}
 */
export function scanRanges(stdin, hasCommit = () => true) {
  return stdin
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter(([, localSha]) => localSha && !NO_COMMIT.test(localSha))
    .map(([, localSha, , remoteSha]) =>
      NO_COMMIT.test(remoteSha) || !hasCommit(remoteSha)
        ? `${localSha} --not --remotes`
        : `${remoteSha}..${localSha}`,
    );
}

/** @param {string} sha */
function hasCommit(sha) {
  return spawnSync('git', ['cat-file', '-e', `${sha}^{commit}`], { stdio: 'ignore' }).status === 0;
}

const GITLEAKS_MISSING_WARNING = `
warning: gitleaks is not installed, so this push was not scanned for secrets
or personal data. Install it (macOS: brew install gitleaks; others:
https://github.com/gitleaks/gitleaks#installing). CI will still scan the
pull request.
`;

/**
 * Scan each pushed range; return the exit code for git (non-zero blocks).
 * @param {string} stdin
 */
function run(stdin) {
  const config = fileURLToPath(new URL('../.gitleaks.toml', import.meta.url));
  for (const range of scanRanges(stdin, hasCommit)) {
    const scan = spawnSync(
      'gitleaks',
      [
        'git',
        '--config',
        config,
        '--log-opts',
        range,
        '--exit-code',
        String(LEAKS_FOUND),
        '--redact',
        '--no-banner',
        '--verbose',
      ],
      { stdio: ['ignore', 'inherit', 'inherit'] },
    );
    if (scan.error) {
      process.stderr.write(GITLEAKS_MISSING_WARNING);
      return 0;
    }
    if (scan.status === LEAKS_FOUND) {
      process.stderr.write(
        '\nPush blocked: gitleaks found a secret or personal data above (file and rule\n' +
          'named in each finding). Remove it from the commits, or if it is a false\n' +
          'positive, allowlist it in .gitleaks.toml with a one-line reason.\n',
      );
      return 1;
    }
    if (scan.status !== 0) {
      process.stderr.write('\nPush blocked: gitleaks could not complete the scan (see its error above).\n');
      return 1;
    }
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(readFileSync(0, 'utf8'));
}
