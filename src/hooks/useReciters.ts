'use client';

import { useState, useEffect, useCallback } from 'react';
import { reciters as staticReciters } from '@/data/surahs';
import { setReciterCatalog } from '@/lib/audio-cache';
import type { Reciter } from '@/lib/quran-types';

interface UseRecitersResult {
  reciters: Reciter[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/** The DB stores available bitrates as an array; the UI models one bitrate. */
interface ApiReciter extends Omit<Reciter, 'quality'> {
  quality?: unknown;
}

/** The client Reciter type only allows the two proxied CDN bitrates. */
function asBitrate(value: unknown): 64 | 128 | undefined {
  return value === 64 || value === 128 ? value : undefined;
}

/**
 * Normalize API rows to the client Reciter shape. Seeded rows carry
 * `quality: [64, 128]`, which used to leak into `getReciterBitrate` and turn
 * size estimates into NaN. Prefer the static per-reciter default, then the
 * first valid DB quality, and always return a number.
 */
function normalizeReciters(list: ApiReciter[]): Reciter[] {
  return list.map((raw) => {
    const fallback = staticReciters.find((r) => r.id === raw.id);
    const folder = raw.folder ?? fallback?.folder;
    const rawQuality = raw.quality;
    const apiQuality = Array.isArray(rawQuality)
      ? rawQuality.map(asBitrate).find((q): q is 64 | 128 => q !== undefined)
      : asBitrate(rawQuality);

    return {
      ...raw,
      nameArabic: raw.nameArabic ?? fallback?.nameArabic ?? '',
      style: raw.style ?? fallback?.style ?? 'Murattal',
      folder,
      // everyayah reciters derive their bitrate from the folder name; the DB's
      // generic [64, 128] array must not override it.
      quality: folder ? fallback?.quality : apiQuality ?? fallback?.quality,
    };
  });
}

export function useReciters(): UseRecitersResult {
  const [reciters, setReciters] = useState<Reciter[]>(staticReciters);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReciters = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/reciters', {
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) throw new Error('Failed to fetch');
      const data = await res.json();
      if (data.reciters && data.reciters.length > 0) {
        const normalized = normalizeReciters(data.reciters);
        setReciters(normalized);
        // Keep the downloader's reciter registry in step so streaming-only
        // reciters are rejected before an impossible per-ayah download starts.
        setReciterCatalog(normalized);
      }
      setError(null);
    } catch (err) {
      setError('Using fallback reciters');
      setReciters(staticReciters);
      setReciterCatalog(staticReciters);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReciters();
  }, [fetchReciters]);

  return { reciters, loading, error, refetch: fetchReciters };
}