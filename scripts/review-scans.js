// The scans /bowling-code-review runs before its sub-agents (#44): the secret and
// personal-data scan from #42 on the commits since the fixed point, then the
// dependency audit from #43. Prints a markdown "Scans" block for the top of
// the review report.
//
//   node scripts/review-scans.js <fixed-point>
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { INSTALL_GITLEAKS, LEAKS_FOUND, MERGE_DIFFS, scanCommits } from './gitleaks.js';

/**
 * @typedef {object} ScanResult
 * @property {string} name what was scanned, and with which tool
 * @property {'pass' | 'fail' | 'not run'} status
 * @property {string[]} details markdown lines under the heading
 */

/**
 * The secret and personal-data scan on the commits since `base`.
 * @param {string} base the fixed point's commit SHA
 * @returns {ScanResult}
 */
function secretScan(base) {
  const name = 'Secret and personal-data scan (gitleaks)';
  const range = `${base}..HEAD`;
  // gitleaks passes a range with no commits in it, having scanned nothing.
  const commits = spawnSync('git', ['rev-list', '--count', range], { encoding: 'utf8' });
  if (commits.status !== 0 || Number(commits.stdout.trim()) === 0) {
    return { name, status: 'not run', details: [`No commits in \`${range}\` to scan: is the fixed point behind HEAD?`] };
  }
  const scan = scanCommits(range, ['--log-level', 'error', '--report-format', 'json', '--report-path', '-'], {
    encoding: 'utf8',
  });
  if (scan.error) {
    return {
      name,
      status: 'not run',
      details: [
        `gitleaks is not installed. ${INSTALL_GITLEAKS} Then run the scan from the repo root:`,
        `\`gitleaks git --config .gitleaks.toml --log-opts "${MERGE_DIFFS} ${range}" --redact --verbose\``,
      ],
    };
  }
  if (scan.status === 0) return { name, status: 'pass', details: [] };
  let findings;
  try {
    findings = scan.status === LEAKS_FOUND ? JSON.parse(String(scan.stdout)) : null;
  } catch {
    findings = null;
  }
  if (!Array.isArray(findings)) {
    return { name, status: 'not run', details: ['gitleaks could not complete the scan:', '```', String(scan.stderr).trim(), '```'] };
  }
  return {
    name,
    status: 'fail',
    details: findings.map(
      (/** @type {{File: string, StartLine: number, RuleID: string, Commit: string}} */ f) =>
        `- \`${f.File}:${f.StartLine}\`: ${f.RuleID} (commit ${f.Commit.slice(0, 7)})`,
    ),
  };
}

/**
 * The dependency audit of the installed tree, dev dependencies included, as
 * CI runs it.
 * @returns {ScanResult}
 */
function dependencyAudit() {
  const name = 'Dependency audit (npm audit)';
  const audit = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8' });
  if (audit.error) {
    return { name, status: 'not run', details: ['npm is not installed. Install Node.js, then run `npm audit`.'] };
  }
  /** @type {{error?: {code: string, summary: string}, vulnerabilities?: Record<string, Vulnerability>}} */
  let report;
  try {
    report = JSON.parse(audit.stdout);
  } catch {
    report = { error: { code: `exit ${audit.status}`, summary: audit.stderr.trim() } };
  }
  if (report.error) {
    return {
      name,
      status: 'not run',
      details: [`npm audit could not complete: ${report.error.code}, ${report.error.summary}. Fix that, then run \`npm audit\`.`],
    };
  }
  const vulnerable = Object.values(report.vulnerabilities ?? {});
  if (vulnerable.length === 0) return { name, status: 'pass', details: [] };
  return {
    name,
    status: 'fail',
    details: [
      ...vulnerable.map((v) => `- ${v.name} (${v.severity}): ${advisories(v)}`),
      'Run `npm audit` for the full report, and `npm audit fix` to upgrade.',
    ],
  };
}

/**
 * @typedef {object} Vulnerability
 * @property {string} name
 * @property {string} severity
 * @property {(string | {title: string})[]} via advisories, or the packages that bring them in
 */

/** @param {Vulnerability} v */
function advisories(v) {
  return v.via.map((via) => (typeof via === 'string' ? `through ${via}` : via.title)).join('; ');
}

/** @param {ScanResult} result */
function render({ name, status, details }) {
  const verdict = { pass: 'pass', fail: 'FAIL (hard failure)', 'not run': 'DID NOT RUN' }[status];
  return [`**${name}: ${verdict}**`, ...details].join('\n');
}

/** @param {string} fixedPoint */
function run(fixedPoint) {
  // gitleaks scans nothing, and passes, for a range it cannot read.
  // Hand it the resolved SHA: gitleaks also splits the range on spaces.
  const resolved =
    fixedPoint && spawnSync('git', ['rev-parse', '--verify', '--quiet', `${fixedPoint}^{commit}`], { encoding: 'utf8' });
  if (!resolved || resolved.status !== 0) {
    process.stderr.write(`review-scans: fixed point "${fixedPoint ?? ''}" is not a commit in this repo.\n`);
    return 2;
  }
  const results = [secretScan(resolved.stdout.trim()), dependencyAudit()];
  process.stdout.write(['## Scans', ...results.map(render)].join('\n\n') + '\n');
  return results.some((r) => r.status === 'fail') ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = run(process.argv[2]);
}
