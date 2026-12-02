import { describe, expect, it } from 'vitest';
import { poolConfig } from '@/lib/db-pool';

describe('poolConfig', () => {
  it('uses conservative defaults', () => {
    expect(poolConfig('postgresql://localhost/noor', {})).toEqual({
      connectionString: 'postgresql://localhost/noor',
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  });

  it('reads the pool environment overrides', () => {
    expect(
      poolConfig('postgresql://localhost/noor', {
        PG_POOL_MAX: '12',
        PG_POOL_IDLE_TIMEOUT_MS: '5000',
        PG_POOL_CONNECT_TIMEOUT_MS: '2500',
      })
    ).toEqual({
      connectionString: 'postgresql://localhost/noor',
      max: 12,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 2500,
    });
  });

  it('clamps unsafe values instead of passing them to pg', () => {
    expect(
      poolConfig('postgresql://localhost/noor', {
        PG_POOL_MAX: '9999',
        PG_POOL_IDLE_TIMEOUT_MS: '-1',
        PG_POOL_CONNECT_TIMEOUT_MS: 'nope',
      })
    ).toEqual({
      connectionString: 'postgresql://localhost/noor',
      max: 100,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  });
});
