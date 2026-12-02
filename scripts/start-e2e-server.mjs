/**
 * Starts the Next standalone server for Playwright on a dedicated port.
 *
 * `next build` emits `.next/standalone/server.js`, which reads PORT/HOSTNAME
 * from the environment at startup. Playwright's webServer runs this wrapper so
 * E2E never collides with the dev server or the Lighthouse run on port 3000.
 */
import { createRequire } from 'node:module';
import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

// `next build` does not copy `.next/static` into the standalone output
// (AGENTS.md). Without it every JS chunk 404s and client components never
// hydrate, which makes the smoke tests fail in confusing ways. Stage it here
// so the E2E harness is self-contained after any build.
const staticSource = resolve('.next/static');
const staticDestination = resolve('.next/standalone/.next/static');
if (existsSync(staticSource)) {
  mkdirSync(resolve('.next/standalone/.next'), { recursive: true });
  cpSync(staticSource, staticDestination, { recursive: true });
}

process.env.PORT = process.env.E2E_PORT ?? '3100';
process.env.HOSTNAME = process.env.E2E_HOSTNAME ?? '127.0.0.1';

// The standalone server runs with NODE_ENV=production and `src/lib/env.ts`
// requires an https public URL. The developer `.env` points at
// http://localhost, which is correct for `next dev` but fails that check.
// Explicit process env wins over .env in Next's loader, so give E2E safe
// test-only values unless the caller already provided them.
process.env.NEXTAUTH_URL ??= 'https://e2e.noor.test';
process.env.NEXT_PUBLIC_SITE_URL ??= 'https://e2e.noor.test';
// Production startup requires an explicit proxy trust policy. Playwright talks
// to the server directly, so one trusted hop keeps the rate limiter happy.
process.env.TRUSTED_PROXY_COUNT ??= '1';

// Deterministic admin credentials: the developer .env is not guaranteed to
// contain a usable pair (and placeholders are rejected).
process.env.ADMIN_PASSWORD ??= 'e2e-admin-password-123';
process.env.ADMIN_SECRET ??= 'e2e-admin-secret-0123456789abcdef';

// Authenticated E2E needs a migrated database with a verified seeded user.
// CI supplies its Postgres service through DATABASE_URL; locally a dedicated
// Docker instance is started on 5433. The dev database is never used.
process.env.DATABASE_URL =
  process.env.E2E_DATABASE_URL ||
  (process.env.CI ? process.env.DATABASE_URL : undefined) ||
  'postgresql://noor:noor@127.0.0.1:5433/noor_e2e';

if (process.env.E2E_SKIP_DB_SETUP !== '1') {
  execFileSync(process.execPath, ['scripts/e2e/ensure-db.mjs'], {
    stdio: 'inherit',
    env: process.env,
  });
  execFileSync(process.execPath, ['scripts/e2e/prepare-db.mjs'], {
    stdio: 'inherit',
    env: process.env,
  });
}

createRequire(import.meta.url)('../.next/standalone/server.js');
