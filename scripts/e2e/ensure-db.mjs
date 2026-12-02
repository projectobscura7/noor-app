/**
 * Ensure a dedicated PostgreSQL instance exists for local E2E runs.
 *
 * CI provides a Postgres service and `DATABASE_URL`; this script is only for
 * developer machines. It starts (or restarts) the `noor-e2e-postgres`
 * container on 127.0.0.1:5433 with throwaway credentials, then waits until it
 * accepts connections. It is idempotent and never touches the dev database.
 */
import { execFileSync } from 'node:child_process';

const NAME = 'noor-e2e-postgres';
const PORT = '5433';
const IMAGE = 'postgres:16-alpine';

function docker(args, options = {}) {
  return execFileSync('docker', args, { encoding: 'utf8', ...options }).trim();
}

function isRunning() {
  try {
    return docker(['inspect', '-f', '{{.State.Running}}', NAME]) === 'true';
  } catch {
    return false;
  }
}

function exists() {
  try {
    // `stdio: 'ignore'` returns null from execFileSync, so do not reuse the
    // string-returning helper here.
    execFileSync('docker', ['inspect', '-f', '{{.Name}}', NAME], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// The E2E server always talks to a throwaway database. Never start this when
// the caller supplied its own (CI service or an explicit override).
if (process.env.CI || process.env.E2E_DATABASE_URL) {
  process.exit(0);
}

try {
  if (!exists()) {
    console.log(`[e2e-db] creating ${NAME} on 127.0.0.1:${PORT}`);
    docker([
      'run', '-d',
      '--name', NAME,
      '-e', 'POSTGRES_USER=noor',
      '-e', 'POSTGRES_PASSWORD=noor',
      '-e', 'POSTGRES_DB=noor_e2e',
      '-p', `${PORT}:5432`,
      IMAGE,
    ]);
  } else if (!isRunning()) {
    console.log(`[e2e-db] starting ${NAME}`);
    docker(['start', NAME]);
  }
} catch (error) {
  console.error(
    `[e2e-db] Docker is required for local E2E runs. Start ${NAME} manually or set E2E_DATABASE_URL.`
  );
  console.error(String(error?.message || error).slice(0, 300));
  process.exit(1);
}

const deadline = Date.now() + 30_000;
let ready = false;
while (Date.now() < deadline) {
  try {
    execFileSync('docker', ['exec', NAME, 'pg_isready', '-U', 'noor', '-d', 'noor_e2e'], {
      stdio: 'ignore',
    });
    ready = true;
    break;
  } catch {
    // Not accepting connections yet.
  }
}

if (!ready) {
  console.error(`[e2e-db] ${NAME} did not become ready within 30s`);
  process.exit(1);
}

console.log(`[e2e-db] ready at postgresql://noor:***@127.0.0.1:${PORT}/noor_e2e`);
