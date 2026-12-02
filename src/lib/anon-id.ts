/**
 * Signed per-visitor identity for anonymous data rows (F031).
 *
 * Before this, every anonymous visitor shared the single `userId = NULL`
 * bucket, so one visitor could read/delete another's bookmarks, prayer log,
 * progress and dhikr sessions. Anonymous rows are now owned by a random
 * device id stored in an HttpOnly, HMAC-signed cookie.
 *
 * Security notes:
 * - The id is NEVER written to `userId` — that column is a foreign key to
 *   `User`. Routes store it in the dedicated `anonymousId` column.
 * - The signature is checked with `timingSafeEqual`, so a forged/edited
 *   cookie is rejected and re-minted instead of being trusted.
 * - `ANON_ID_SECRET` is preferred; otherwise the secret is derived from
 *   `NEXTAUTH_SECRET` with domain separation so the raw JWT key is never
 *   reused. With no configured secret at all, a per-process random secret is
 *   used — weaker across restarts (visitors get a fresh id) but never a
 *   shared bucket.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';

const COOKIE_NAME = 'noor_anon';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
const ID_RE = /^[a-f0-9]{32}$/;
const SIG_RE = /^[a-f0-9]{64}$/;

function getSecret(): string {
  const dedicated = process.env.ANON_ID_SECRET;
  if (dedicated && dedicated.length >= 16) return dedicated;

  const base = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (base) {
    return createHmac('sha256', base).update('noor-anon-id-v1').digest('hex');
  }

  const g = globalThis as { __noorAnonSecret?: string };
  if (!g.__noorAnonSecret) g.__noorAnonSecret = randomBytes(32).toString('hex');
  return g.__noorAnonSecret;
}

function sign(id: string): string {
  return createHmac('sha256', getSecret()).update(id).digest('hex');
}

function isValidSignature(id: string, signature: string): boolean {
  if (!ID_RE.test(id) || !SIG_RE.test(signature)) return false;
  const expected = Buffer.from(sign(id), 'hex');
  const provided = Buffer.from(signature, 'hex');
  if (expected.length !== provided.length) return false;
  return timingSafeEqual(expected, provided);
}

/** Parse a signed cookie value, returning the id only when the HMAC matches. */
function readSignedId(raw: string | undefined): string | null {
  if (!raw) return null;
  const separator = raw.indexOf('.');
  if (separator <= 0) return null;
  const id = raw.slice(0, separator);
  const signature = raw.slice(separator + 1);
  return isValidSignature(id, signature) ? id : null;
}

/**
 * Returns the visitor's signed anonymous id, or null when no valid cookie is
 * present. Never mints a cookie — claim flows must not create a bucket.
 */
export async function getAnonymousId(): Promise<string | null> {
  const store = await cookies();
  return readSignedId(store.get(COOKIE_NAME)?.value);
}

/** Returns the visitor's signed anonymous id, minting the cookie if needed. */
export async function getOrCreateAnonymousId(): Promise<string> {
  const store = await cookies();
  const existing = readSignedId(store.get(COOKIE_NAME)?.value);
  if (existing) return existing;

  const id = randomBytes(16).toString('hex');
  store.set(COOKIE_NAME, `${id}.${sign(id)}`, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === 'production',
  });
  return id;
}

export interface DataOwner {
  userId: string | null;
  anonymousId: string | null;
}

/**
 * Resolves the owner columns for a request. A signed-in user always wins;
 * anonymous callers get (or are given) a device id. Use the returned pair
 * verbatim in `where` clauses and on `create`/`upsert`.
 */
export async function resolveDataOwner(userId: string | null): Promise<DataOwner> {
  if (userId) return { userId, anonymousId: null };
  return { userId: null, anonymousId: await getOrCreateAnonymousId() };
}

export const ANON_COOKIE_NAME = COOKIE_NAME;
