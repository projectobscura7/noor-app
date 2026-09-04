import { PrismaClient } from '@prisma/client'

let _db: PrismaClient | null = null;
let _dbAvailable: boolean | null = null;

async function checkDbAvailable(): Promise<boolean> {
  if (_dbAvailable !== null) return _dbAvailable;
  try {
    const client = getDb();
    await client.$connect();
    await client.$queryRaw`SELECT 1`;
    _dbAvailable = true;
    return true;
  } catch {
    _dbAvailable = false;
    return false;
  }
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