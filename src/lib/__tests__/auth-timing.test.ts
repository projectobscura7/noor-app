import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_RESPONSE_JITTER_MS,
  AUTH_RESPONSE_MIN_MS,
  authResponseDelay,
} from '@/lib/auth-timing';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('auth response timing', () => {
  it('pads a fast response to the minimum plus jitter', () => {
    const delay = authResponseDelay(1_000, 1_000, () => 0.5);
    expect(delay).toBe(AUTH_RESPONSE_MIN_MS + AUTH_RESPONSE_JITTER_MS / 2);
  });

  it('never returns a negative delay for slow responses', () => {
    expect(authResponseDelay(0, AUTH_RESPONSE_MIN_MS + AUTH_RESPONSE_JITTER_MS + 1)).toBe(0);
  });

  it('applies jitter within the configured range', () => {
    const low = authResponseDelay(0, 0, () => 0);
    const high = authResponseDelay(0, 0, () => 0.999);
    expect(low).toBe(AUTH_RESPONSE_MIN_MS);
    expect(high).toBeGreaterThanOrEqual(AUTH_RESPONSE_MIN_MS);
    expect(high).toBeLessThan(AUTH_RESPONSE_MIN_MS + AUTH_RESPONSE_JITTER_MS);
  });
});
