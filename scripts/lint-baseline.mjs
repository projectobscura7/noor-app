/**
 * Lint regression guard (docs/BACKEND-AUDIT.md §10 Phase D5).
 *
 * The repo carries a pre-existing lint backlog (legacy React component rules in
 * `src/components`, unused vars, etc. — see the audit doc). CI must not fail on
 * that backlog, but new code must not make it worse. This mirrors the typecheck
 * baseline: record the current error/warning counts, then fail only when the
 * count *grows*.
 *
 *   node scripts/lint-baseline.mjs           → check (exit 1 on regression)
 *   node scripts/lint-baseline.mjs --update  → record the current counts
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const BASELINE_FILE = join(HERE, 'lint-baseline.json');
const MAX_BUFFER = 64 * 1024 * 1024;

let raw = '';
try {
  raw = execSync('npx eslint . -f json --no-color', {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: MAX_BUFFER,
  });
} catch (error) {
  raw = `${error.stdout ?? ''}`;
}

let errors = 0;
let warnings = 0;
let filesWithIssues = 0;

try {
  const results = JSON.parse(raw);
  for (const file of results) {
    errors += file.errorCount || 0;
    warnings += file.warningCount || 0;
    if ((file.errorCount || 0) + (file.warningCount || 0) > 0) filesWithIssues++;
  }
} catch {
  console.error('❌ Could not parse ESLint JSON output — is eslint installed?');
  process.exit(1);
}

const current = { errors, warnings, filesWithIssues };
const baseline = existsSync(BASELINE_FILE)
  ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8'))
  : { errors, warnings };

if (process.argv.includes('--update')) {
  writeFileSync(
    BASELINE_FILE,
    `${JSON.stringify(
      {
        ...current,
        recordedAt: new Date().toISOString(),
        note: 'Pre-existing ESLint errors/warnings. Reduce over time; never increase.',
      },
      null,
      2
    )}\n`
  );
  console.log(`Baseline updated: ${errors} errors, ${warnings} warnings`);
  process.exit(0);
}

const baselineErrors = baseline.errors ?? errors;
const baselineWarnings = baseline.warnings ?? warnings;
console.log(
  `ESLint: ${errors} errors, ${warnings} warnings ` +
    `(baseline ${baselineErrors} errors, ${baselineWarnings} warnings)`
);

if (errors > baselineErrors || warnings > baselineWarnings) {
  console.error('\n❌ Lint regression — new problems introduced. Run `npx eslint .` for details.\n');
  process.exit(1);
}

if (errors < baselineErrors || warnings < baselineWarnings) {
  console.log('✅ Improved — run with --update to lock the new baseline in.');
} else {
  console.log('✅ No new lint problems.');
}
