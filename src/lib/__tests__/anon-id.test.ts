/**
 * Anonymous device identity (F031).
 *
 * `next/headers` is mocked with an in-memory cookie jar. Signatures are
 * reproduced in the test with the same derivation chain the module uses, so a
 * valid cookie is distinguishable from a forged one without exporting the
 * secret-bearing internals.
 */
import { createHmac } from 'crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => ({
  value: undefined as string | undefined,
  lastOptions: undefined as Record<string, unknown> | undefined,
  setCalls: 0,
}));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.value === undefined ? undefined : { name, value: jar.value },
    set: (_name: string, value: string, options: Record<string, unknown>) => {
      jar.value = value;
      jar.lastOptions = options;
      jar.setCalls += 1;
    },
  }),
}));

import {
  ANON_COOKIE_NAME,
  getAnonymousId,
  getOrCreateAnonymousId,
  resolveDataOwner,
} from '@/lib/anon-id';

const ID = 'a'.repeat(32);

function signWith(secret: string, id: string): string {
  return createHmac('sha256', secret).update(id).digest('hex');
}

/** Matches the module's domain-separated derivation from NEXTAUTH_SECRET. */
function signWithNextAuthSecret(id: string): string {
  const derived = createHmac('sha256', process.env.NEXTAUTH_SECRET!).update('noor-anon-id-v1').digest('hex');
  return signWith(derived, id);
}

beforeEach(() => {
  jar.value = undefined;
  jar.lastOptions = undefined;
  jar.setCalls = 0;
});

afterEach(() => {
  delete process.env.ANON_ID_SECRET;
  process.env.NEXTAUTH_SECRET = 'test-nextauth-secret';
});

describe('getAnonymousId', () => {
  it('returns the id when the HMAC matches', async () => {
    jar.value = `${ID}.${signWithNextAuthSecret(ID)}`;
    expect(await getAnonymousId()).toBe(ID);
  });

  it('rejects a forged signature', async () => {
    jar.value = `${ID}.${'b'.repeat(64)}`;
    expect(await getAnonymousId()).toBeNull();
  });

  it('rejects malformed ids and signatures', async () => {
    expect(await getAnonymousId()).toBeNull();
    jar.value = `${ID}.${'b'.repeat(10)}`;
    expect(await getAnonymousId()).toBeNull();
    jar.value = `not-hex.${signWithNextAuthSecret('not-hex')}`;
    expect(await getAnonymousId()).toBeNull();
    jar.value = `${ID}${signWithNextAuthSecret(ID)}`; // no separator
    expect(await getAnonymousId()).toBeNull();
    jar.value = `.${signWithNextAuthSecret(ID)}`; // empty id
    expect(await getAnonymousId()).toBeNull();
  });

  it('accepts ANON_ID_SECRET when it is long enough', async () => {
    process.env.ANON_ID_SECRET = 'dedicated-anon-secret';
    jar.value = `${ID}.${signWith('dedicated-anon-secret', ID)}`;
    expect(await getAnonymousId()).toBe(ID);
  });

  it('ignores a too-short ANON_ID_SECRET and falls back to NEXTAUTH_SECRET', async () => {
    process.env.ANON_ID_SECRET = 'short';
    jar.value = `${ID}.${signWithNextAuthSecret(ID)}`;
    expect(await getAnonymousId()).toBe(ID);
  });
});

describe('getOrCreateAnonymousId', () => {
  it('mints a 32-hex id and sets a signed HttpOnly cookie', async () => {
    const id = await getOrCreateAnonymousId();
    expect(id).toMatch(/^[a-f0-9]{32}$/);
    expect(jar.value).toBe(`${id}.${signWithNextAuthSecret(id)}`);
    expect(jar.lastOptions).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      secure: false,
    });
    expect(jar.setCalls).toBe(1);
    expect(ANON_COOKIE_NAME).toBe('noor_anon');
  });

  it('reuses an existing valid cookie without writing', async () => {
    jar.value = `${ID}.${signWithNextAuthSecret(ID)}`;
    expect(await getOrCreateAnonymousId()).toBe(ID);
    expect(jar.setCalls).toBe(0);
  });

  it('replaces a forged cookie', async () => {
    jar.value = `${ID}.${'c'.repeat(64)}`;
    const id = await getOrCreateAnonymousId();
    expect(id).not.toBe(ID);
    expect(jar.value).toBe(`${id}.${signWithNextAuthSecret(id)}`);
    expect(jar.setCalls).toBe(1);
  });

  it('works without a configured secret (per-process fallback)', async () => {
    delete process.env.NEXTAUTH_SECRET;
    delete process.env.AUTH_SECRET;
    delete process.env.ANON_ID_SECRET;

    const first = await getOrCreateAnonymousId();
    expect(first).toMatch(/^[a-f0-9]{32}$/);
    // The same process-level secret verifies its own cookie.
    expect(await getAnonymousId()).toBe(first);
    expect(await getOrCreateAnonymousId()).toBe(first);
  });
});

describe('resolveDataOwner', () => {
  it('gives a signed-in user the userId and no anonymous id', async () => {
    expect(await resolveDataOwner('user-1')).toEqual({ userId: 'user-1', anonymousId: null });
    expect(jar.setCalls).toBe(0);
  });

  it('mints an anonymous id for a guest', async () => {
    const owner = await resolveDataOwner(null);
    expect(owner.userId).toBeNull();
    expect(owner.anonymousId).toMatch(/^[a-f0-9]{32}$/);
    expect(jar.setCalls).toBe(1);
  });
});
