import { beforeEach, describe, expect, it } from 'vitest';
import { kvDelete, l1Stats, setCachedJson } from '@/lib/kv';

describe('L1 cache bounds', () => {
  beforeEach(async () => {
    await kvDelete(['test:small', 'test:large']);
  });

  it('tracks bytes and releases them on delete', async () => {
    await setCachedJson('test:small', { hello: 'world' }, 60);
    expect(l1Stats().entries).toBe(1);
    expect(l1Stats().bytes).toBeGreaterThan(0);

    await kvDelete(['test:small']);
    expect(l1Stats()).toEqual({ entries: 0, bytes: 0 });
  });

  it('keeps oversized payloads out of L1 (L2/CDN only)', async () => {
    await setCachedJson('test:large', { text: 'x'.repeat(300 * 1024) }, 60);
    expect(l1Stats().entries).toBe(0);
  });
});
