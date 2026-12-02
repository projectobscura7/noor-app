/**
 * Logout cache purge tests.
 *
 * The module runs in the browser; here `window`, `caches` and `navigator` are
 * stubbed so the Cache Storage interactions are observable.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { purgeUserCaches } from '@/lib/cache-purge';

interface FakeCache {
  keys: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
}

function fakeCaches(overrides: Partial<Record<'keys' | 'delete' | 'open', unknown>> = {}) {
  const appShell: FakeCache = {
    keys: vi.fn(async () => [
      { url: 'https://noor.test/' },
      { url: 'https://noor.test/manifest.json' },
      { url: 'https://noor.test/offline.html' },
      { url: 'https://noor.test/icons/app.png' },
      { url: 'https://noor.test/quran/1' },
    ]),
    delete: vi.fn(async () => true),
  };
  return {
    appShell,
    caches: {
      keys: vi.fn(async () => ['noor-api', 'noor-app-shell', 'quran-text']),
      delete: vi.fn(async () => true),
      open: vi.fn(async () => appShell),
      ...overrides,
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('purgeUserCaches', () => {
  it('is a no-op without a browser window', async () => {
    await expect(purgeUserCaches()).resolves.toBeUndefined();
  });

  it('is a no-op when Cache Storage is unavailable', async () => {
    vi.stubGlobal('window', {});
    await expect(purgeUserCaches()).resolves.toBeUndefined();
  });

  it('deletes API caches, trims the app shell, and leaves content caches alone', async () => {
    const { caches, appShell } = fakeCaches();
    const postMessage = vi.fn();
    vi.stubGlobal('window', { caches });
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('navigator', { serviceWorker: { controller: { postMessage } } });

    await purgeUserCaches();

    expect(postMessage).toHaveBeenCalledWith({ type: 'PURGE_USER_CACHES' });
    expect(caches.delete).toHaveBeenCalledWith('noor-api');
    expect(caches.delete).not.toHaveBeenCalledWith('noor-app-shell');
    expect(caches.delete).not.toHaveBeenCalledWith('quran-text');
    expect(caches.open).toHaveBeenCalledWith('noor-app-shell');

    const deletedUrls = appShell.delete.mock.calls.map((call) => call[0].url);
    expect(deletedUrls).toEqual(['https://noor.test/quran/1']);
  });

  it('works without a service worker controller', async () => {
    const { caches } = fakeCaches();
    vi.stubGlobal('window', { caches });
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('navigator', {});

    await expect(purgeUserCaches()).resolves.toBeUndefined();
    expect(caches.delete).toHaveBeenCalledWith('noor-api');
  });

  it('swallows messaging failures and still purges', async () => {
    const { caches } = fakeCaches();
    vi.stubGlobal('window', { caches });
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('navigator', {
      serviceWorker: {
        controller: {
          postMessage: () => {
            throw new Error('message port closed');
          },
        },
      },
    });

    await expect(purgeUserCaches()).resolves.toBeUndefined();
    expect(caches.delete).toHaveBeenCalledWith('noor-api');
  });

  it('swallows storage failures (private mode / quota)', async () => {
    const { caches } = fakeCaches({ keys: vi.fn(async () => { throw new Error('denied'); }) });
    vi.stubGlobal('window', { caches });
    vi.stubGlobal('caches', caches);
    vi.stubGlobal('navigator', {});

    await expect(purgeUserCaches()).resolves.toBeUndefined();
  });
});
