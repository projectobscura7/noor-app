/**
 * PostgreSQL pool configuration for Prisma's driver adapter.
 *
 * Prisma 7 talks to Postgres through `@prisma/adapter-pg`, which creates a
 * `pg.Pool`. Without explicit limits a serverless deployment can open far more
 * connections than the database allows, and an unreachable database can hang a
 * request indefinitely. These values are env-tunable with conservative
 * defaults that suit a small managed Postgres.
 */
export interface PoolConfig {
  connectionString: string;
  max: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
}

function positiveInt(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(value ?? '', 10);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return Math.min(parsed, max);
}

export function poolConfig(
  connectionString: string,
  env: Record<string, string | undefined> = process.env
): PoolConfig {
  return {
    connectionString,
    max: positiveInt(env.PG_POOL_MAX, 5, 1, 100),
    idleTimeoutMillis: positiveInt(env.PG_POOL_IDLE_TIMEOUT_MS, 30_000, 1_000, 600_000),
    connectionTimeoutMillis: positiveInt(env.PG_POOL_CONNECT_TIMEOUT_MS, 10_000, 1_000, 60_000),
  };
}
