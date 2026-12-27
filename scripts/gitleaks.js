// The secret and personal-data scan (#42), shared by the pre-push hook
// (scripts/pre-push.js) and /bowling-code-review's scans (scripts/review-scans.js).
// CI runs the same .gitleaks.toml in ci.yml.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// gitleaks exits 1 on its own errors too; a distinct code tells a finding apart.
export const LEAKS_FOUND = 3;

export const INSTALL_GITLEAKS =
  'Install it (macOS: brew install gitleaks; others:\nhttps://github.com/gitleaks/gitleaks#installing).';

/**
 * Scan the commits in a git log range with this repo's rules, secrets redacted.
 * gitleaks splits `range` on spaces, and scans nothing, and passes, for a range
 * it cannot read: callers pass commit SHAs they have checked exist.
 * @param {string} range `git log` options naming the commits
 * @param {string[]} extraArgs further gitleaks flags (output format, verbosity)
 * @param {import('node:child_process').SpawnSyncOptions} options
 */
export function scanCommits(range, extraArgs, options) {
  const config = fileURLToPath(new URL('../.gitleaks.toml', import.meta.url));
  return spawnSync(
    'gitleaks',
    ['git', '--config', config, '--log-opts', range, '--exit-code', String(LEAKS_FOUND), '--redact', '--no-banner', ...extraArgs],
    options,
  );
}
