/**
 * Upstream readiness checks for `GET /api/health?deep=1`.
 *
 * The default health probe stays fast and only checks local dependencies
 * (database, cache, storage). Deep mode additionally probes the third-party
 * services the app proxies: Quran text/search API, quran.com (word-by-word
 * and search fallback), prayer-times API and the audio CDN. Results are
 * cached in-process for a minute so health monitors cannot turn probes into
 * upstream load.
 */
import {
  AUDIO_CDN_BASE,
  PRAYER_API_URL,
  QURAN_API_BASE,
  QURAN_COM_API_BASE,
  VERSES_AUDIO_BASE,
} from '@/lib/api-config';

export interface UpstreamProbe {
  name: string;
  url: string;
  headers?: Record<string, string>;
}

export interface UpstreamHealth {
  name: string;
  ok: boolean;
  status: number | null;
  latencyMs: number | null;
}

export interface UpstreamHealthSnapshot {
  ok: boolean;
  cached: boolean;
  checkedAt: string;
  results: UpstreamHealth[];
}

export const UPSTREAM_PROBE_TIMEOUT_MS = 2500;
export const UPSTREAM_CACHE_TTL_MS = 60_000;

/** Small, cheap endpoints that still prove each upstream is answering. */
export function getUpstreamProbes(): UpstreamProbe[] {
  return [
    { name: 'quran-api', url: `${QURAN_API_BASE}/meta` },
    { name: 'quran-com', url: `${QURAN_COM_API_BASE}/chapters?language=en` },
    { name: 'prayer-api', url: `${PRAYER_API_URL}/methods` },
    // A one-byte Range request proves the CDN answers without downloading a file.
    {
      name: 'audio-cdn',
      url: `${AUDIO_CDN_BASE}/128/ar.alafasy/1.mp3`,
      headers: { Range: 'bytes=0-0' },
    },
    {
      name: 'audio-verses',
      url: `${VERSES_AUDIO_BASE}/Alafasy/mp3/001001.mp3`,
      headers: { Range: 'bytes=0-0' },
    },
  ];
}

export async function checkUpstream(
  probe: UpstreamProbe,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = UPSTREAM_PROBE_TIMEOUT_MS
): Promise<UpstreamHealth> {
  const started = Date.now();
  try {
    const response = await fetchImpl(probe.url, {
      method: 'GET',
      headers: { Accept: '*/*', ...probe.headers },
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    // Only headers matter; drop the body so probes stay lightweight.
    try {
      await response.body?.cancel();
    } catch {
      // Body already consumed/unavailable.
    }
    return {
      name: probe.name,
      ok: response.ok,
      status: response.status,
      latencyMs: Date.now() - started,
    };
  } catch {
    return { name: probe.name, ok: false, status: null, latencyMs: null };
  }
}

export async function checkUpstreams(
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = UPSTREAM_PROBE_TIMEOUT_MS
): Promise<UpstreamHealth[]> {
  return Promise.all(
    getUpstreamProbes().map((probe) => checkUpstream(probe, fetchImpl, timeoutMs))
  );
}

let cache: { at: number; results: UpstreamHealth[] } | null = null;

function snapshot(entry: { at: number; results: UpstreamHealth[] }, cached: boolean): UpstreamHealthSnapshot {
  return {
    ok: entry.results.every((result) => result.ok),
    cached,
    checkedAt: new Date(entry.at).toISOString(),
    results: entry.results,
  };
}

export async function getUpstreamHealth(options: {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  bypassCache?: boolean;
} = {}): Promise<UpstreamHealthSnapshot> {
  const now = Date.now();
  if (!options.bypassCache && cache && now - cache.at < UPSTREAM_CACHE_TTL_MS) {
    return snapshot(cache, true);
  }
  const results = await checkUpstreams(options.fetchImpl, options.timeoutMs);
  cache = { at: Date.now(), results };
  return snapshot(cache, false);
}

/** Test helper: clear the in-process deep-probe cache. */
export function resetUpstreamHealthCache(): void {
  cache = null;
}
