/**
 * Runtime-reachability audit gate.
 *
 * `npm audit --omit=dev` still reports the Prisma CLI's peerOptional tree
 * (cross-spawn, effect, minimatch, prisma) even though the server never loads
 * those packages. This gate fails only when a high/critical advisory affects a
 * package that is actually imported by `src/`.
 *
 * Run after `npm ci`:  node scripts/check-runtime-audit.mjs
 */
import { execSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const SEVERITIES = new Set(['critical', 'high']);

let raw;
try {
  raw = execSync('npm audit --omit=dev --json', {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
} catch (error) {
  // npm audit exits non-zero when advisories exist; the JSON is still stdout.
  raw = error.stdout?.toString() ?? '';
  if (!raw) {
    console.error('npm audit failed:', error.message);
    process.exit(1);
  }
}

let audit;
try {
  audit = JSON.parse(raw);
} catch {
  console.error('Could not parse npm audit JSON.');
  process.exit(1);
}

const vulnerable = Object.entries(audit.vulnerabilities ?? {})
  .filter(([, info]) => SEVERITIES.has(info.severity))
  .map(([name, info]) => ({ name, severity: info.severity }));

if (vulnerable.length === 0) {
  console.log('✅ No high/critical advisories.');
  process.exit(0);
}

const sources = [];
async function walk(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(path);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      sources.push(await readFile(path, 'utf8'));
    }
  }
}
await walk('src');

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const importedByRuntime = vulnerable.filter(({ name }) => {
  const pattern = new RegExp(
    `(from\\s+['"]${escape(name)}(/|['"])|require\\(\\s*['"]${escape(name)}(/|['"]))`
  );
  return sources.some((source) => pattern.test(source));
});

if (importedByRuntime.length > 0) {
  console.error(
    `Runtime-reachable advisories: ${importedByRuntime
      .map(({ name, severity }) => `${name} (${severity})`)
      .join(', ')}`
  );
  process.exit(1);
}

console.log(
  `✅ ${vulnerable.length} high/critical advisories, none imported by runtime source ` +
    `(${vulnerable.map(({ name }) => name).join(', ')}).`
);
