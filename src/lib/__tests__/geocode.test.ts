/**
 * Geocoding cache tests.
 *
 * `fetch` and `sessionStorage` are stubbed globally; the module keeps a
 * module-level memory cache, so each test re-imports it after
 * `vi.resetModules()` to start from a clean cache.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '@/app/api/__tests__/test-db-mock';

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.has(key) ? this.values.get(key)! : null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, String(value));
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }

  clear(): void {
    this.values.clear();
  }

  get length(): number {
    return this.values.size;
  }
}

const SESSION_KEY = 'noor-geocode-cache';

let fetchMock: ReturnType<typeof vi.fn>;
let storage: MemoryStorage;

beforeEach(() => {
  vi.resetModules();
  storage = new MemoryStorage();
  fetchMock = vi.fn();
  vi.stubGlobal('sessionStorage', storage);
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function load() {
  return import('@/lib/geocode');
}

describe('reverseGeocodeCached', () => {
  it('formats city + country and caches the result in memory', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ address: { city: 'Baku', country: 'Azerbaijan' } }));
    const { reverseGeocodeCached } = await load();

    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('Baku, Azerbaijan');
    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('Baku, Azerbaijan');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/reverse?lat=40.4093&lon=49.8671');
  });

  it('falls back through town, village, county and country', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ address: { town: 'Ganja', country: 'Azerbaijan' } }))
      .mockResolvedValueOnce(jsonResponse({ address: { village: 'Quba', country: 'Azerbaijan' } }))
      .mockResolvedValueOnce(jsonResponse({ address: { county: 'Absheron', country: 'Azerbaijan' } }))
      .mockResolvedValueOnce(jsonResponse({ address: { country: 'Azerbaijan' } }));
    const { reverseGeocodeCached } = await load();

    expect(await reverseGeocodeCached(41.1, 45.1)).toBe('Ganja, Azerbaijan');
    expect(await reverseGeocodeCached(41.2, 45.2)).toBe('Quba, Azerbaijan');
    expect(await reverseGeocodeCached(41.3, 45.3)).toBe('Absheron, Azerbaijan');
    expect(await reverseGeocodeCached(41.4, 45.4)).toBe('Azerbaijan');
  });

  it('uses the first two display-name segments when no address fields exist', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ address: {}, display_name: 'Baku, Baku City, Azerbaijan' })
    );
    const { reverseGeocodeCached } = await load();
    expect(await reverseGeocodeCached(40.4, 49.9)).toBe('Baku, Baku City');
  });

  it('returns the coordinate fallback on an upstream error and does not cache it', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, { status: 503 }))
      .mockResolvedValueOnce(jsonResponse({ address: { city: 'Baku', country: 'Azerbaijan' } }));
    const { reverseGeocodeCached } = await load();

    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('40.41°, 49.87°');
    // A transient outage must not poison the 24h cache.
    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('Baku, Azerbaijan');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns the fallback when fetch throws', async () => {
    fetchMock.mockRejectedValueOnce(new Error('network down'));
    const { reverseGeocodeCached } = await load();
    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('40.41°, 49.87°');
  });

  it('reuses a fresh sessionStorage entry without a network call', async () => {
    storage.setItem(
      SESSION_KEY,
      JSON.stringify([['40.409,49.867', { name: 'Baku, Azerbaijan', timestamp: Date.now() }]])
    );
    const { reverseGeocodeCached } = await load();
    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('Baku, Azerbaijan');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('ignores an expired sessionStorage entry', async () => {
    storage.setItem(
      SESSION_KEY,
      JSON.stringify([
        ['40.409,49.867', { name: 'Old', timestamp: Date.now() - 25 * 60 * 60 * 1000 }],
      ])
    );
    fetchMock.mockResolvedValueOnce(jsonResponse({ address: { city: 'Baku', country: 'Azerbaijan' } }));
    const { reverseGeocodeCached } = await load();
    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('Baku, Azerbaijan');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('tolerates corrupt sessionStorage JSON', async () => {
    storage.setItem(SESSION_KEY, '{not-json');
    fetchMock.mockResolvedValueOnce(jsonResponse({ address: { city: 'Baku', country: 'Azerbaijan' } }));
    const { reverseGeocodeCached } = await load();
    expect(await reverseGeocodeCached(40.4093, 49.8671)).toBe('Baku, Azerbaijan');
  });
});

describe('searchCitiesCached', () => {
  it('maps Nominatim results and falls back through address fields', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([
        { lat: '40.4093', lon: '49.8671', display_name: 'Baku, Azerbaijan', address: { city: 'Baku' } },
        { lat: '41.0', lon: '45.0', display_name: 'Ganja, Azerbaijan', address: { town: 'Ganja' } },
        { lat: '41.1', lon: '45.1', display_name: 'Quba, Azerbaijan', address: { village: 'Quba' } },
        { lat: '41.2', lon: '45.2', display_name: 'Sheki, Azerbaijan', address: {} },
      ])
    );
    const { searchCitiesCached } = await load();

    const results = await searchCitiesCached('Azerbaijan');
    expect(results).toEqual([
      { lat: 40.4093, lon: 49.8671, displayName: 'Baku, Azerbaijan', shortName: 'Baku' },
      { lat: 41, lon: 45, displayName: 'Ganja, Azerbaijan', shortName: 'Ganja' },
      { lat: 41.1, lon: 45.1, displayName: 'Quba, Azerbaijan', shortName: 'Quba' },
      { lat: 41.2, lon: 45.2, displayName: 'Sheki, Azerbaijan', shortName: 'Sheki' },
    ]);
  });

  it('uses the query itself as the last-resort short name', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([{ lat: '1', lon: '2', display_name: '', address: {} }])
    );
    const { searchCitiesCached } = await load();
    const results = await searchCitiesCached('  Baku  ');
    expect(results[0].shortName).toBe('  Baku  ');
  });

  it('caches the encoded search key and reuses it', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse([{ lat: '40.4', lon: '49.8', display_name: 'Baku', address: { city: 'Baku' } }])
    );
    const { searchCitiesCached } = await load();

    await searchCitiesCached('New York');
    const second = await searchCitiesCached('new york');
    expect(second).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('q=New%20York');
  });

  it('returns [] on a non-OK response and on a network failure', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({}, { status: 429 }))
      .mockRejectedValueOnce(new Error('offline'));
    const { searchCitiesCached } = await load();

    expect(await searchCitiesCached('Baku')).toEqual([]);
    expect(await searchCitiesCached('Ganja')).toEqual([]);
  });

  it('does not cache an empty result set', async () => {
    fetchMock.mockResolvedValue(jsonResponse([]));
    const { searchCitiesCached } = await load();

    expect(await searchCitiesCached('Nowhere')).toEqual([]);
    expect(await searchCitiesCached('Nowhere')).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
