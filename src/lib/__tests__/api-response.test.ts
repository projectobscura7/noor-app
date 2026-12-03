import { describe, expect, it } from 'vitest';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiNotFound,
  apiRateLimited,
  apiUnauthorized,
} from '@/lib/api-response';

describe('api-response', () => {
  it('builds the standard error envelope', async () => {
    const res = apiError('Nope', 418);
    expect(res.status).toBe(418);
    expect(await res.json()).toEqual({ error: 'Nope' });
  });

  it('keeps extra headers and body details', async () => {
    const res = apiErrorWithDetails('Invalid request', ['name'], 400, {
      headers: { 'Cache-Control': 'no-store' },
    });
    expect(res.status).toBe(400);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toEqual({ error: 'Invalid request', details: ['name'] });
  });

  it('provides the shared status shortcuts', async () => {
    expect(apiRateLimited().status).toBe(429);
    expect(await apiRateLimited().json()).toEqual({ error: 'Too many requests' });
    expect(apiRateLimited('Slow down').status).toBe(429);
    expect(await apiRateLimited('Slow down').json()).toEqual({ error: 'Slow down' });
    expect(apiDatabaseUnavailable().status).toBe(503);
    expect(apiUnauthorized().status).toBe(401);
    expect(apiNotFound().status).toBe(404);
  });
});
