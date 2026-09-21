/**
 * Password hashing with Node's built-in scrypt (Phase B1).
 * No external dependency needed. Format: `scrypt$<saltHex>$<hashHex>`.
 */
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

const KEYLEN = 64;
const COST = 16384; // scrypt N
const MAXMEM = 64 * 1024 * 1024; // 64 MB — required for N=16384

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, KEYLEN, { N: COST, maxmem: MAXMEM });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, saltHex, hashHex] = stored.split('$');
    if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hashHex, 'hex');
    const actual = scryptSync(password, salt, expected.length, { N: COST, maxmem: MAXMEM });
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

