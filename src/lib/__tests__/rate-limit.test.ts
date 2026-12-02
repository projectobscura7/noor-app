/**
 * Rate limiter tests (Phase D5) — local sliding window + IP extraction.
 *
 * The Redis branch is exercised in kv.test.ts; here the key guarantee is that a
 * single instance never lets a caller exceed `limit` inside `windowMs`, and that
 * the window actually rolls over.
 */
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  checkRateLimit,
  checkRateLimitLocal,
  rateLimitBackend,
  getClientIp,
} from '@/lib/rate-limit';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('checkRateLimitLocal', () => {
  it('allows up to the limit, then blocks', () => {
    const key = 'test:allow-then-block';
    for (let i = 0; i < 3; i++) {
      expect(checkRateLimitLocal(key, { limit: 3 })).toBe(true);
    }
    expect(checkRateLimitLocal(key, { limit: 3 })).toBe(false);
    expect(checkRateLimitLocal(key, { limit: 3 })).toBe(false);
  });

  it('keeps independent buckets per key', () => {
    expect(checkRateLimitLocal('test:key-a', { limit: 1 })).toBe(true);
    expect(checkRateLimitLocal('test:key-b', { limit: 1 })).toBe(true);
    expect(checkRateLimitLocal('test:key-a', { limit: 1 })).toBe(false);
    expect(checkRateLimitLocal('test:key-b', { limit: 1 })).toBe(false);
  });

  it('rolls the window over after windowMs', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const key = 'test:window-rollover';

    expect(checkRateLimitLocal(key, { limit: 2, windowMs: 1000 })).toBe(true);
    expect(checkRateLimitLocal(key, { limit: 2, windowMs: 1000 })).toBe(true);
    expect(checkRateLimitLocal(key, { limit: 2, windowMs: 1000 })).toBe(false);

    vi.setSystemTime(new Date('2026-01-01T00:00:02.000Z'));
    expect(checkRateLimitLocal(key, { limit: 2, windowMs: 1000 })).toBe(true);
  });

  it('does not purge long-window buckets during a short-window cleanup', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-01T00:00:00.000Z'));
    const key = 'test:long-window';
    const day = 24 * 60 * 60 * 1000;

    expect(checkRateLimitLocal(key, { limit: 2, windowMs: day })).toBe(true);
    expect(checkRateLimitLocal(key, { limit: 2, windowMs: day })).toBe(true);
    expect(checkRateLimitLocal(key, { limit: 2, windowMs: day })).toBe(false);

    // Past the cleanup interval: a 60s request triggers the global sweep.
    vi.setSystemTime(new Date('2027-01-01T00:06:00.000Z'));
    expect(checkRateLimitLocal('test:short-window', { limit: 5, windowMs: 60_000 })).toBe(true);

    // The 24h bucket must still remember its two hits.
    expect(checkRateLimitLocal(key, { limit: 2, windowMs: day })).toBe(false);
  });
});

describe('checkRateLimit (async facade)', () => {
  it('falls back to the local limiter when Redis is not configured', async () => {
    expect(rateLimitBackend()).toBe('memory');
    const key = 'test:async-facade';
    expect(await checkRateLimit(key, { limit: 1 })).toBe(true);
    expect(await checkRateLimit(key, { limit: 1 })).toBe(false);
  });

  it('applies a default limit of 30 per minute', async () => {
    const key = 'test:default-limit';
    let allowed = 0;
    for (let i = 0; i < 35; i++) {
      if (await checkRateLimit(key)) allowed++;
    }
    expect(allowed).toBe(30);
  });
});

describe('getClientIp', () => {
  it('ignores forwarded headers when no proxy is configured', () => {
    vi.stubEnv('TRUSTED_PROXY_COUNT', '0');
    const request = new Request('https://app.test/api/x', {
      headers: { 'x-forwarded-for': '203.0.113.9', 'x-real-ip': '10.0.0.1' },
    });
    // Direct exposure: both headers are client-controlled.
    expect(getClientIp(request)).toBe('unknown');
  });

  it('uses the right-most untrusted hop for one trusted proxy', () => {
    vi.stubEnv('TRUSTED_PROXY_COUNT', '1');
    const request = new Request('https://app.test/api/x', {
      // The left value is a spoof; the proxy appended the real client.
      headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1', 'x-real-ip': '10.0.0.1' },
    });
    expect(getClientIp(request)).toBe('10.0.0.1');
  });

  it('skips the configured number of trusted hops', () => {
    vi.stubEnv('TRUSTED_PROXY_COUNT', '2');
    const request = new Request('https://app.test/api/x', {
      headers: { 'x-forwarded-for': '198.51.100.7, 10.0.0.1' },
    });
    expect(getClientIp(request)).toBe('198.51.100.7');
  });

  it('falls back to x-real-ip only when proxies are trusted', () => {
    vi.stubEnv('TRUSTED_PROXY_COUNT', '1');
    const onlyRealIp = new Request('https://app.test/api/x', {
      headers: { 'x-real-ip': '198.51.100.7' },
    });
    expect(getClientIp(onlyRealIp)).toBe('198.51.100.7');
    expect(getClientIp(new Request('https://app.test/api/x'))).toBe('unknown');
  });

  it('prefers a platform-provided socket IP', () => {
    vi.stubEnv('TRUSTED_PROXY_COUNT', '1');
    const request = Object.assign(new Request('https://app.test/api/x', {
      headers: { 'x-forwarded-for': '203.0.113.9' },
    }), { ip: '192.0.2.50' });
    expect(getClientIp(request)).toBe('192.0.2.50');
  });

  it('handles Node-style headers (next-auth passes IncomingMessage)', () => {
    vi.stubEnv('TRUSTED_PROXY_COUNT', '1');
    expect(getClientIp({ headers: { 'x-forwarded-for': '192.0.2.10, 10.0.0.1' } })).toBe('10.0.0.1');
    // Header values arrive as arrays when repeated
    expect(getClientIp({ headers: { 'x-forwarded-for': ['192.0.2.11'] } })).toBe('192.0.2.11');
    expect(getClientIp({ headers: { 'x-real-ip': '192.0.2.12' } })).toBe('192.0.2.12');
    expect(getClientIp({ headers: {} })).toBe('unknown');
  });
});
