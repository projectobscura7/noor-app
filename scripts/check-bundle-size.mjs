/**
 * JS bundle budget gate.
 *
 * Sums every emitted client chunk (including lazy chunks) in
 * `.next/static/chunks` and fails when the total exceeds BUNDLE_BUDGET_BYTES.
 * Raw (uncompressed) bytes are used deliberately: deterministic across CI
 * machines and stricter than gzip/brotli.
 *
 * Run after `npm run build`:
 *   node scripts/check-bundle-size.mjs
 *   BUNDLE_BUDGET_BYTES=5000000 node scripts/check-bundle-size.mjs
 */
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const CHUNKS_DIR = '.next/static/chunks';
const DEFAULT_BUDGET = 4_800_000; // 4.8 MB uncompressed
const BUDGET = Number(process.env.BUNDLE_BUDGET_BYTES || DEFAULT_BUDGET);

const chunks = [];

async function walk(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    console.error(`Bundle directory not found: ${dir} (run npm run build first)`);
    process.exit(1);
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await walk(path);
    } else if (entry.name.endsWith('.js')) {
      chunks.push({ path, size: (await stat(path)).size });
    }
  }
}

await walk(CHUNKS_DIR);

const total = chunks.reduce((sum, chunk) => sum + chunk.size, 0);
const largest = [...chunks].sort((a, b) => b.size - a.size).slice(0, 3);

console.log(`JS chunks: ${chunks.length} files, ${(total / 1024).toFixed(0)} KiB (budget ${(BUDGET / 1024).toFixed(0)} KiB)`);
for (const chunk of largest) {
  console.log(`  ${(chunk.size / 1024).toFixed(0).padStart(6)} KiB  ${chunk.path}`);
}

if (total > BUDGET) {
  console.error(`Bundle budget exceeded by ${((total - BUDGET) / 1024).toFixed(0)} KiB.`);
  process.exit(1);
}

console.log('✅ Bundle budget OK');
