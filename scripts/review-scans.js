// The scans /code-review runs before its sub-agents (#44): the secret and
// personal-data scan from #42 on the commits since the fixed point, then the
// dependency audit from #43. Prints a markdown "Scans" block for the top of
// the review report.
//
//   node scripts/review-scans.js <fixed-point>
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// gitleaks exits 1 on its own errors too; a distinct code tells a finding apart.
const LEAKS_FOUND = 3;

/**
 * @typedef {object} ScanResult
 * @property {string} name what was scanned, and with which tool
 * @property {'pass' | 'fail' | 'not run'} status
 * @property {string[]} details markdown lines under the heading
 */

/**
 * The secret and personal-data scan on the commits since `fixedPoint`.
 * @param {string} fixedPoint
 * @returns {ScanResult}
 */
function secretScan(fixedPoint) {
  const name = 'Secret and personal-data scan (gitleaks)';
  const config = fileURLToPath(new URL('../.gitleaks.toml', import.meta.url));
  const scan = spawnSync(
    'gitleaks',
    [
      'git',
      '--config',
      config,
      '--log-opts',
      `${fixedPoint}..HEAD`,
      '--exit-code',
      String(LEAKS_FOUND),
      '--redact',
      '--no-banner',
      '--log-level',
      'error',
      '--report-format',
      'json',
      '--report-path',
      '-',
    ],
    { encoding: 'utf8' },
  );
  if (scan.error) {
    return {
      name,
      status: 'not run',
      details: [
        'gitleaks is not installed. Install it (macOS: `brew install gitleaks`; others:',
        'https://github.com/gitleaks/gitleaks#installing), then run the scan from the repo root:',
        `\`gitleaks git --config .gitleaks.toml --log-opts "${fixedPoint}..HEAD" --redact --verbose\``,
      ],
    };
  }
  if (scan.status === 0) return { name, status: 'pass', details: [] };
  if (scan.status !== LEAKS_FOUND) {
    return { name, status: 'not run', details: ['gitleaks could not complete the scan:', '```', scan.stderr.trim(), '```'] };
  }
  const findings = JSON.parse(scan.stdout);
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
  const resolved = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${fixedPoint}^{commit}`]);
  if (!fixedPoint || resolved.status !== 0) {
    process.stderr.write(`review-scans: fixed point "${fixedPoint ?? ''}" is not a commit in this repo.\n`);
    return 2;
  }
  const results = [secretScan(fixedPoint), dependencyAudit()];
  process.stdout.write(['## Scans', ...results.map(render)].join('\n\n') + '\n');
  return results.some((r) => r.status === 'fail') ? 1 : 0;
}

process.exitCode = run(process.argv[2]);
