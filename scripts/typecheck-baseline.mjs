/**
 * Typecheck regression guard (docs/BACKEND-AUDIT.md §10 Phase D5).
 *
 * The repo carries a known backlog of TypeScript errors that predate the
 * backend work (masked at build time by `typescript.ignoreBuildErrors`). This
 * script makes sure the count never *grows*: new code must not add errors.
 *
 *   node scripts/typecheck-baseline.mjs          → check (exit 1 on regression)
 *   node scripts/typecheck-baseline.mjs --update → record the current count
 */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..');
const BASELINE_FILE = join(HERE, 'typecheck-baseline.json');

let output = '';
try {
  output = execSync('npx tsc --noEmit', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
} catch (error) {
  output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
}

const errors = output
  .split(/\r?\n/)
  // Ignore errors raised inside generated build output (`.next/**`): Next.js
  // regenerates these on every dev/build run, and a deleted route can leave a
  // stale validator behind until the next compile. They are not source errors.
  .filter((line) => !/^\s*\.next[\\/]/.test(line))
  .map((line) => line.replace(/^.*?[\\/](src[\\/].*)$/, '$1').trim())
  .filter((line) => /error TS\d+/.test(line));

const count = errors.length;
const baseline = existsSync(BASELINE_FILE)
  ? JSON.parse(readFileSync(BASELINE_FILE, 'utf8'))
  : { errors: count };

if (process.argv.includes('--update')) {
  writeFileSync(
    BASELINE_FILE,
    `${JSON.stringify(
      {
        errors: count,
        recordedAt: new Date().toISOString(),
        note: 'Count of pre-existing TypeScript errors. Reduce over time; never increase.',
      },
      null,
      2
    )}\n`
  );
  console.log(`Baseline updated: ${count} errors`);
  process.exit(0);
}

const limit = baseline.errors ?? count;
console.log(`TypeScript errors: ${count} (baseline ${limit})`);

if (count > limit) {
  console.error('\n❌ Typecheck regression — new errors introduced:\n');
  const baselined = new Set(baseline.files ?? []);
  for (const line of errors.slice(-25)) console.error(`   ${line}`);
  if (baselined.size === 0) void 0;
  process.exit(1);
}

if (count < limit) {
  console.log(`✅ Improved by ${limit - count} error(s) — run with --update to lock it in.`);
} else {
  console.log('✅ No new type errors.');
}
