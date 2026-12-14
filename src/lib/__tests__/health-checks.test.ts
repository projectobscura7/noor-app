import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  UPSTREAM_CACHE_TTL_MS,
  checkUpstream,
  checkUpstreams,
  getUpstreamHealth,
  getUpstreamProbes,
  resetUpstreamHealthCache,
} from '@/lib/health-checks';

afterEach(() => {
  resetUpstreamHealthCache();
  vi.unstubAllEnvs();
});

describe('getUpstreamProbes', () => {
  it('covers the proxied upstreams with lightweight endpoints', () => {
    vi.stubEnv('QURAN_API_BASE', 'https://q.test/v1');
    vi.stubEnv('QURAN_COM_API_BASE', 'https://qc.test/api/v4');
    vi.stubEnv('PRAYER_API_URL', 'https://p.test/v1');
    vi.stubEnv('AUDIO_CDN_BASE', 'https://cdn.test/audio');
    vi.stubEnv('VERSES_AUDIO_BASE', 'https://v.test');
    // Config module reads env at import time; assert shape from the loaded probes.
    const probes = getUpstreamProbes();
    expect(probes.map((probe) => probe.name)).toEqual([
      'quran-api',
      'quran-com',
      'prayer-api',
      'audio-cdn',
      'audio-verses',
    ]);
    expect(probes.find((p) => p.name === 'quran-api')?.url).toMatch(/\/meta$/);
    expect(probes.find((p) => p.name === 'quran-com')?.url).toContain('/chapters');
    expect(probes.find((p) => p.name === 'prayer-api')?.url).toMatch(/\/methods$/);
    expect(probes.find((p) => p.name === 'audio-cdn')?.headers).toEqual({ Range: 'bytes=0-0' });
    expect(probes.find((p) => p.name === 'audio-verses')?.url).toMatch(/\/mp3\/001001\.mp3$/);
  });
});

describe('checkUpstream', () => {
  it('reports ok with status and latency for a 2xx/206 response', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 206 }));
    const result = await checkUpstream(
      { name: 'audio', url: 'https://audio.test/a.mp3', headers: { Range: 'bytes=0-0' } },
      fetchImpl as unknown as typeof fetch
    );
    expect(result).toEqual({ name: 'audio', ok: true, status: 206, latencyMs: expect.any(Number) });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://audio.test/a.mp3');
    expect(init.method).toBe('GET');
    expect(init.cache).toBe('no-store');
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers).toEqual({ Accept: '*/*', Range: 'bytes=0-0' });
  });

  it('reports not-ok with status for 5xx responses', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 503 }));
    const result = await checkUpstream(
      { name: 'quran-api', url: 'https://q.test' },
      fetchImpl as unknown as typeof fetch
    );
    expect(result.ok).toBe(false);
    expect(result.status).toBe(503);
  });

  it('reports not-ok with null status when the request throws/times out', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new DOMException('timed out', 'TimeoutError');
    });
    const result = await checkUpstream(
      { name: 'quran-api', url: 'https://q.test' },
      fetchImpl as unknown as typeof fetch
    );
    expect(result).toEqual({ name: 'quran-api', ok: false, status: null, latencyMs: null });
  });
});

describe('checkUpstreams', () => {
  it('probes every upstream in parallel and reports the aggregate', async () => {
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) => {
      const href = String(url);
      return new Response(null, { status: href.includes('/methods') ? 500 : 200 });
    });
    const results = await checkUpstreams(fetchImpl as unknown as typeof fetch);
    expect(results).toHaveLength(5);
    expect(fetchImpl).toHaveBeenCalledTimes(5);
    expect(results.filter((r) => !r.ok).map((r) => r.name)).toEqual(['prayer-api']);
  });
});

describe('getUpstreamHealth cache', () => {
  it('caches results for the TTL and refetches on bypass or after reset', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 200 }));
    const first = await getUpstreamHealth({ fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(first.cached).toBe(false);
    expect(first.ok).toBe(true);
    expect(fetchImpl).toHaveBeenCalledTimes(5);

    const second = await getUpstreamHealth({ fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(second.cached).toBe(true);
    expect(second.checkedAt).toBe(first.checkedAt);
    expect(fetchImpl).toHaveBeenCalledTimes(5);

    const fresh = await getUpstreamHealth({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      bypassCache: true,
    });
    expect(fresh.cached).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(10);

    resetUpstreamHealthCache();
    await getUpstreamHealth({ fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl).toHaveBeenCalledTimes(15);
  });

  it('marks the aggregate not-ok when any upstream fails', async () => {
    const fetchImpl = vi.fn(async (url: RequestInfo | URL) =>
      new Response(null, { status: String(url).includes('quran.com') ? 502 : 200 })
    );
    const snapshot = await getUpstreamHealth({ fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(snapshot.ok).toBe(false);
    expect(snapshot.results.find((r) => r.name === 'quran-com')?.ok).toBe(false);
    expect(UPSTREAM_CACHE_TTL_MS).toBeGreaterThan(0);
  });
});
