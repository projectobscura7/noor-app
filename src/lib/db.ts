import { PrismaClient } from '@prisma/client'

let _db: PrismaClient | null = null;
let _dbAvailable: boolean | null = null;
let _dbCheckedAt = 0;
let _dbProbe: Promise<boolean> | null = null;

/**
 * How long an availability answer is trusted before re-probing (P2 backlog item
 * from docs/BACKEND-AUDIT.md §8). Without this the guard memoized forever: a DB
 * that went down after startup still reported `true`, and a DB that came up
 * later was never retried. Failing answers are cached briefly so a down database
 * is not hammered on every request.
 */
const DB_AVAILABLE_TTL_MS = 30_000;
const DB_UNAVAILABLE_TTL_MS = 5_000;

async function probeDbAvailable(): Promise<boolean> {
  try {
    const client = getDb();
    await client.$connect();
    await client.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

async function checkDbAvailable(): Promise<boolean> {
  if (_dbAvailable !== null && Date.now() - _dbCheckedAt < (_dbAvailable ? DB_AVAILABLE_TTL_MS : DB_UNAVAILABLE_TTL_MS)) {
    return _dbAvailable;
  }

  // Collapse concurrent probes (many requests hitting a cold/stale guard)
  if (!_dbProbe) {
    _dbProbe = probeDbAvailable().finally(() => {
      _dbProbe = null;
    });
  }

  _dbAvailable = await _dbProbe;
  _dbCheckedAt = Date.now();
  return _dbAvailable;
}

export function getDb(): PrismaClient {
  if (!_db) {
    const globalForPrisma = globalThis as unknown as {
      prisma: PrismaClient | undefined
    };
    _db = globalForPrisma.prisma ?? new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['error'] : [],
    });
    if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = _db;
  }
  return _db;
}

/** Legacy export for backward compat */
export const db = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getDb();
    const value = (client as unknown as Record<string | symbol, unknown>)[prop];
    if (typeof value === 'function') {
      return value.bind(client);
    }
    return value;
  },
});

/** Check if database is available (works on serverless/Vercel) */
export async function isDbAvailable(): Promise<boolean> {
  return checkDbAvailable();
}