/**
 * Password hashing with Node's built-in scrypt (Phase B1).
 * Async scrypt — sync version blocked the event loop (auth/register are
 * unauthenticated surfaces; a flood of logins could CPU-starve the process).
 * Format: `scrypt$<saltHex>$<hashHex>`.
 */
import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; maxmem: number }
) => Promise<Buffer>;

const KEYLEN = 64;
const COST = 16384; // scrypt N
const MAXMEM = 64 * 1024 * 1024; // 64 MB — required for N=16384

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEYLEN, { N: COST, maxmem: MAXMEM });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [scheme, saltHex, hashHex] = stored.split('$');
    if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    const actual = await scryptAsync(password, salt, expected.length, { N: COST, maxmem: MAXMEM });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Precomputed hash used to equalize login timing when the account does not
// exist (otherwise "no such user" would return noticeably faster).
let dummyHashPromise: Promise<string> | null = null;
export function getDummyPasswordHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPassword('noor-timing-equalizer-constant');
  }
  return dummyHashPromise;
}
