/**
 * Deploy preflight CLI.
 *
 * Run from the app directory on the VPS (`npm run deploy:preflight`, or
 * automatically by scripts/deploy-hostinger.sh). Loads `.env` when present
 * without overriding real environment variables, so systemd-provided values
 * work too. Prints variable names only, never secret values.
 */
import { existsSync } from 'node:fs';
import { runDeployPreflight } from '../src/lib/deploy-preflight';

try {
  if (existsSync('.env')) process.loadEnvFile('.env');
} catch {
  // Older Node without process.loadEnvFile: rely on the process environment.
}

const result = runDeployPreflight(process.env);

console.log('Deploy preflight');
for (const warning of result.warnings) console.log(`  ⚠ ${warning}`);
for (const error of result.errors) console.log(`  ✗ ${error}`);

if (!result.ok) {
  console.error(
    `\n✗ ${result.errors.length} problem(s). Fix the variables above before deploying;` +
      ' see .env.example and docs/DEPLOY-HOSTINGER.md.'
  );
  process.exit(1);
}

console.log(`\n✓ Production environment looks complete (${result.appUrl}).`);
