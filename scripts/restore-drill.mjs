#!/usr/bin/env node
/**
 * Postgres backup/restore drill.
 *
 * Proves that a custom-format dump of the configured database can be restored
 * into a fresh scratch database and that every public table comes back with
 * the same row count. The drill is non-destructive: it only reads the source
 * database, creates a temporary database, and drops it again (also on failure).
 *
 * Usage:
 *   node scripts/restore-drill.mjs [--container <name>] [--source <url>] [--keep-dump]
 *
 * Connection:
 *   --source, else DATABASE_URL, else DATABASE_URL from .env (process.loadEnvFile).
 *
 * Tooling:
 *   Defaults to local `pg_dump` / `pg_restore` / `psql` when they are on PATH.
 *   When they are missing and Docker is available, it runs the same commands
 *   inside a Postgres container (default `noor-postgres`, the compose name;
 *   inside the container localhost URLs are remapped to 127.0.0.1:5432).
 *   Override with --container / DRILL_PG_CONTAINER.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, openSync, closeSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const startedAt = Date.now();

function parseArgs(argv) {
  const options = {
    container: process.env.DRILL_PG_CONTAINER || null,
    source: null,
    keepDump: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--container') options.container = argv[++i] ?? null;
    else if (arg === '--source') options.source = argv[++i] ?? null;
    else if (arg === '--keep-dump') options.keepDump = true;
    else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/restore-drill.mjs [--container <name>] [--source <url>] [--keep-dump]'
      );
      process.exit(0);
    } else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function hasCommand(command) {
  const probe = spawnSync(command, ['--version'], { stdio: 'ignore' });
  return probe.status === 0;
}

function dockerContainerRunning(name) {
  const probe = spawnSync('docker', ['inspect', '-f', '{{.State.Running}}', name], {
    encoding: 'utf8',
  });
  return probe.status === 0 && probe.stdout.trim() === 'true';
}

function withDb(url, databaseName) {
  const parsed = new URL(url);
  parsed.pathname = `/${databaseName}`;
  return parsed.toString();
}

function remapForContainer(urlString) {
  const parsed = new URL(urlString);
  if (['localhost', '127.0.0.1', '::1', '[::1]'].includes(parsed.hostname)) {
    parsed.hostname = '127.0.0.1';
    parsed.port = '5432';
  }
  return parsed.toString();
}

function quoteIdent(name) {
  return `"${name.replace(/"/g, '""')}"`;
}

function main() {
  const options = parseArgs(process.argv.slice(2));

  if (!process.env.DATABASE_URL && existsSync('.env')) {
    try {
      process.loadEnvFile('.env');
    } catch {
      // Fall through to the explicit error below.
    }
  }
  const sourceUrl = options.source ?? process.env.DATABASE_URL;
  if (!sourceUrl) {
    throw new Error('DATABASE_URL not found (pass --source or set DATABASE_URL / .env).');
  }

  let mode;
  let container = options.container;
  if (container) {
    mode = 'docker';
  } else if (hasCommand('pg_dump') && hasCommand('pg_restore') && hasCommand('psql')) {
    mode = 'local';
  } else if (hasCommand('docker')) {
    container = 'noor-postgres';
    if (!dockerContainerRunning(container)) {
      throw new Error(
        'Local pg_dump/pg_restore/psql are not on PATH and the Docker Postgres container "noor-postgres" is not running. ' +
          'Start it with `docker compose up -d postgres` or pass --container <name>.'
      );
    }
    mode = 'docker';
  } else {
    throw new Error(
      'No Postgres tooling found: install postgresql-client (pg_dump, pg_restore, psql) or run a Docker Postgres container.'
    );
  }

  if (mode === 'docker' && !dockerContainerRunning(container)) {
    throw new Error(`Docker container "${container}" is not running.`);
  }

  // Prisma adds query parameters libpq rejects (schema, connection_limit…).
  const cleanForLibpq = (urlString) => {
    const parsed = new URL(urlString);
    for (const key of ['schema', 'connection_limit', 'pool_timeout', 'statement_cache_size', 'pgbouncer']) {
      parsed.searchParams.delete(key);
    }
    return parsed.toString();
  };
  const conn = (url) => cleanForLibpq(mode === 'docker' ? remapForContainer(url) : url);
  const stderrText = (result) => {
    const raw = result.stderr;
    if (!raw) return '';
    return (typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8')).trim();
  };

  const spawn = (command, args, stdio = ['ignore', 'pipe', 'pipe']) =>
    spawnSync(command, args, {
      ...(stdio[1] === 'pipe' ? { encoding: 'utf8' } : {}),
      stdio,
    });

  const pg = (binary, args, stdio) => {
    if (mode === 'docker') {
      const interactive = stdio !== undefined && stdio[0] !== 'ignore';
      return spawn(
        'docker',
        ['exec', ...(interactive ? ['-i'] : []), '-e', 'PGCONNECT_TIMEOUT=15', container, binary, ...args],
        stdio
      );
    }
    return spawn(binary, args, stdio);
  };

  const runPsql = (url, sql) =>
    pg('psql', ['-v', 'ON_ERROR_STOP=1', '-At', '-F', '|', '-c', sql, conn(url)]);

  const psql = (url, sql) => {
    const result = runPsql(url, sql);
    if (result.status !== 0) {
      const stderr = stderrText(result);
      throw new Error(`psql failed${result.status !== null ? ` (exit ${result.status})` : ''}${stderr ? `:\n${stderr}` : ''}`);
    }
    return result.stdout.trim();
  };

  const scratchDb = `noor_drill_${Date.now().toString(36)}_${process.pid}`;
  const scratchUrl = withDb(sourceUrl, scratchDb);
  const adminUrl = withDb(sourceUrl, 'postgres');
  const workDir = mkdtempSync(join(tmpdir(), 'noor-restore-drill-'));
  const dumpFile = join(workDir, 'drill.dump');
  let created = false;

  const dropScratch = () => {
    if (!created) return;
    try {
      runPsql(
        adminUrl,
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${scratchDb}' AND pid <> pg_backend_pid()`
      );
      const result = runPsql(adminUrl, `DROP DATABASE IF EXISTS ${quoteIdent(scratchDb)}`);
      if (result.status !== 0) {
        console.error(`⚠ Could not drop scratch database ${scratchDb}; drop it manually.`);
      }
    } catch {
      console.error(`⚠ Could not drop scratch database ${scratchDb}; drop it manually.`);
    }
  };

  try {
    console.log(`▶ Restore drill (${mode === 'docker' ? `docker:${container}` : 'local pg tools'})`);
    console.log(`  source database: ${new URL(sourceUrl).pathname.replace(/^\//, '')}`);

    // 1. Dump the source database in custom format.
    if (mode === 'docker') {
      const fd = openSync(dumpFile, 'w');
      let result;
      try {
        result = pg('pg_dump', ['--format=custom', '--no-owner', '--no-privileges', conn(sourceUrl)], [
          'ignore',
          fd,
          'pipe',
        ]);
      } finally {
        closeSync(fd);
      }
      if (result.status !== 0) {
        const stderr = stderrText(result);
        throw new Error(`pg_dump failed (exit ${result.status})${stderr ? `:\n${stderr}` : ''}`);
      }
    } else {
      const result = pg('pg_dump', [
        '--format=custom',
        '--no-owner',
        '--no-privileges',
        '--file',
        dumpFile,
        conn(sourceUrl),
      ]);
      if (result.status !== 0) {
        const stderr = stderrText(result);
        throw new Error(`pg_dump failed (exit ${result.status})${stderr ? `:\n${stderr}` : ''}`);
      }
    }
    const dumpBytes = statSync(dumpFile).size;
    if (dumpBytes === 0) throw new Error('pg_dump produced an empty file.');
    console.log(`  dump size: ${(dumpBytes / 1024).toFixed(1)} KiB`);

    // 2. Create the scratch database and restore into it.
    psql(adminUrl, `CREATE DATABASE ${quoteIdent(scratchDb)}`);
    created = true;

    if (mode === 'docker') {
      const fd = openSync(dumpFile, 'r');
      let result;
      try {
        result = pg('pg_restore', ['--no-owner', '--no-privileges', '--exit-on-error', '-d', conn(scratchUrl)], [
          fd,
          'pipe',
          'pipe',
        ]);
      } finally {
        closeSync(fd);
      }
      if (result.status !== 0) {
        const stderr = stderrText(result);
        throw new Error(`pg_restore failed (exit ${result.status})${stderr ? `:\n${stderr}` : ''}`);
      }
    } else {
      const result = pg('pg_restore', [
        '--no-owner',
        '--no-privileges',
        '--exit-on-error',
        '-d',
        conn(scratchUrl),
        dumpFile,
      ]);
      if (result.status !== 0) {
        const stderr = stderrText(result);
        throw new Error(`pg_restore failed (exit ${result.status})${stderr ? `:\n${stderr}` : ''}`);
      }
    }
    console.log(`  restored into scratch database ${scratchDb}`);

    // 3. Compare row counts for every public table.
    const countSql = `SELECT table_name || '=' || COALESCE((xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text, '0') FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`;

    const parseCounts = (output) => {
      const map = new Map();
      for (const line of output.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const index = line.indexOf('=');
        if (index === -1) throw new Error(`Unexpected count row: ${line}`);
        map.set(line.slice(0, index), Number(line.slice(index + 1)));
      }
      return map;
    };

    const sourceCounts = parseCounts(psql(sourceUrl, countSql));
    const restoredCounts = parseCounts(psql(scratchUrl, countSql));

    if (sourceCounts.size === 0) throw new Error('Source database has no public tables — nothing to verify.');

    const mismatches = [];
    for (const [table, count] of sourceCounts) {
      const restored = restoredCounts.get(table);
      if (restored === undefined) mismatches.push(`${table}: missing after restore (source ${count})`);
      else if (restored !== count) mismatches.push(`${table}: source ${count}, restored ${restored}`);
    }
    for (const table of restoredCounts.keys()) {
      if (!sourceCounts.has(table)) mismatches.push(`${table}: extra table after restore`);
    }

    if (mismatches.length > 0) {
      throw new Error(`Row counts differ after restore:\n${mismatches.map((m) => `  - ${m}`).join('\n')}`);
    }

    const totalRows = [...sourceCounts.values()].reduce((sum, n) => sum + n, 0);
    const migrations = sourceCounts.get('_prisma_migrations');
    console.log(
      `  verified ${sourceCounts.size} tables (${totalRows.toLocaleString()} rows) — all row counts match`
    );
    if (migrations !== undefined) {
      console.log(`  _prisma_migrations rows: ${migrations}`);
    }

    const elapsedMs = Date.now() - startedAt;
    console.log(`✅ Restore drill passed in ${(elapsedMs / 1000).toFixed(2)}s`);
    if (options.keepDump) {
      console.log(`  dump kept at: ${dumpFile}`);
    }
  } finally {
    dropScratch();
    if (!options.keepDump) {
      try {
        rmSync(workDir, { recursive: true, force: true });
      } catch {
        // Best effort cleanup.
      }
    }
  }
}

try {
  main();
} catch (error) {
  console.error(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
