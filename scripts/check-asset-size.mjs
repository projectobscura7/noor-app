#!/usr/bin/env node
/**
 * Bounded asset budget for the large files that intentionally ship with the app.
 * The project ZIP and books PDFs dominate repository/deploy weight; this gate
 * stops them from growing without a deliberate decision (and a doc update).
 */
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const MiB = 1024 * 1024;

const budgets = [
  { path: 'public/books', max: 48 * MiB },
  { path: 'public/noor-app.zip', max: 40 * MiB },
  { path: 'public/audio', max: 10 * MiB },
  { path: 'public/galaxy', max: 5 * MiB },
  { path: 'public/screenshots', max: 5 * MiB },
  { path: 'public/icons', max: 2 * MiB },
  { path: 'public/pdf.worker.min.mjs', max: 2 * MiB },
];

function sizeOf(target) {
  const stat = statSync(target);
  if (!stat.isDirectory()) return stat.size;
  return readdirSync(target, { withFileTypes: true }).reduce((total, entry) => {
    return total + sizeOf(join(target, entry.name));
  }, 0);
}

function format(bytes) {
  return `${(bytes / MiB).toFixed(2)} MiB`;
}

let failed = false;
for (const budget of budgets) {
  const size = sizeOf(join(ROOT, budget.path));
  const ok = size <= budget.max;
  console.log(
    `${ok ? '✅' : '❌'} ${budget.path}: ${format(size)} / ${format(budget.max)}`
  );
  if (!ok) failed = true;
}

if (failed) {
  console.error('Asset budget exceeded. Move large assets to object storage or update the budget deliberately.');
  process.exit(1);
}
