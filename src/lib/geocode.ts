/**
 * Shared geocoding service with in-memory + sessionStorage caching.
 * All location lookups go through here so repeated calls don't hit Nominatim.
 */
import { GEOCODE_BASE } from '@/lib/api-config';

const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

interface CacheEntry {
  name: string;
  timestamp: number;
}

// In-memory cache (fastest, per-session)
const memoryCache = new Map<string, CacheEntry>();
const MAX_MEMORY = 200;

// sessionStorage persistence (survives reloads)
function getSessionCache(): Map<string, CacheEntry> {
  try {
    const raw = sessionStorage.getItem('noor-geocode-cache');
    return raw ? new Map(JSON.parse(raw)) : new Map();
  } catch {
    return new Map();
  }
}

function saveSessionCache(map: Map<string, CacheEntry>) {
  try {
    // Cap at 200 entries
    const entries = [...map.entries()].slice(-MAX_MEMORY);
    sessionStorage.setItem('noor-geocode-cache', JSON.stringify(entries));
  } catch {
    // Ignore quota errors
  }
}

function cacheKey(lat: number, lon: number): string {
  return `${lat.toFixed(3)},${lon.toFixed(3)}`;
}

/** Reverse geocode with caching. Returns "lat°, lon°" on failure. */
export async function reverseGeocodeCached(lat: number, lon: number): Promise<string> {
  const key = cacheKey(lat, lon);

  // 1. Memory cache
  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.timestamp < CACHE_TTL) return mem.name;

  // 2. Session cache
  const session = getSessionCache();
  const sess = session.get(key);
  if (sess && Date.now() - sess.timestamp < CACHE_TTL) {
    memoryCache.set(key, sess);
    return sess.name;
  }

  // 3. Network
  const name = await fetchReverseGeocode(lat, lon);
  const fallback = `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
  // Never cache a failure fallback: a transient Nominatim outage must not
  // poison the 24-hour cache with a coordinate string.
  if (!name) return fallback;

  // Store in both caches
  const entry = { name, timestamp: Date.now() };
  memoryCache.set(key, entry);
  if (memoryCache.size > MAX_MEMORY) {
    const oldest = memoryCache.keys().next().value;
    if (oldest) memoryCache.delete(oldest);
  }
  session.set(key, entry);
  saveSessionCache(session);

  return name;
}

async function fetchReverseGeocode(lat: number, lon: number): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `${GEOCODE_BASE}/reverse?lat=${lat}&lon=${lon}&format=json&zoom=10&accept-language=en`,
      { headers: { 'User-Agent': 'NoorApp/1.0' }, signal: controller.signal }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data.address || {};
    const city = addr.city || addr.town || addr.village || addr.county || '';
    const country = addr.country || '';
    if (city && country) return `${city}, ${country}`;
    if (country) return country;
    return data.display_name?.split(',').slice(0, 2).join(',').trim() || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Forward geocode (search city) with caching. Returns empty array on failure. */
export async function searchCitiesCached(query: string): Promise<Array<{ lat: number; lon: number; displayName: string; shortName: string }>> {
  const key = `search:${query.toLowerCase().trim()}`;

  const mem = memoryCache.get(key);
  if (mem && Date.now() - mem.timestamp < CACHE_TTL) {
    try { return JSON.parse(mem.name); } catch { /* fall through */ }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(
      `${GEOCODE_BASE}/search?q=${encodeURIComponent(query)}&format=json&limit=8&addressdetails=1&accept-language=en`,
      { headers: { 'User-Agent': 'NoorApp/1.0' }, signal: controller.signal }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const results = (data || []).map((r: { lat: string; lon: string; display_name: string; address?: { city?: string; town?: string; village?: string; country?: string } }) => ({
      lat: parseFloat(r.lat),
      lon: parseFloat(r.lon),
      displayName: r.display_name,
      shortName: r.address?.city || r.address?.town || r.address?.village || r.display_name?.split(',')[0] || query,
    }));

    if (results.length > 0) {
      const entry = { name: JSON.stringify(results), timestamp: Date.now() };
      memoryCache.set(key, entry);
    }
    return results;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
