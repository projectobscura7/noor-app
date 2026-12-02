import { describe, expect, it } from 'vitest';
import { cdnCacheHeaders, NO_STORE } from '@/lib/cache-headers';

describe('cache headers', () => {
  it('adds a short browser max-age while keeping the CDN TTL', () => {
    expect(cdnCacheHeaders(300)['Cache-Control']).toBe(
      'public, max-age=60, s-maxage=300, stale-while-revalidate=600'
    );
  });

  it('never lets the browser TTL exceed the CDN TTL', () => {
    expect(cdnCacheHeaders(30)['Cache-Control']).toBe(
      'public, max-age=30, s-maxage=30, stale-while-revalidate=60'
    );
  });

  it('normalizes invalid TTLs to at least one second', () => {
    expect(cdnCacheHeaders(0)['Cache-Control']).toContain('max-age=1');
    expect(cdnCacheHeaders(-5)['Cache-Control']).toContain('s-maxage=1');
  });

  it('keeps per-user responses uncacheable', () => {
    expect(NO_STORE['Cache-Control']).toBe('no-store');
  });
});
