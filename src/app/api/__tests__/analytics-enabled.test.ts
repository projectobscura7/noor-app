import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/analytics-server', () => ({
  analyticsEnabled: vi.fn(async () => false),
}));

import { analyticsEnabled } from '@/lib/analytics-server';
import { GET } from '@/app/api/analytics-enabled/route';

describe('analytics-enabled contract', () => {
  beforeEach(() => {
    vi.mocked(analyticsEnabled).mockResolvedValue(false);
  });

  it('returns the current opt-in state with a short CDN cache', async () => {
    vi.mocked(analyticsEnabled).mockResolvedValue(true);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ enabled: true });
    expect(response.headers.get('cache-control')).toContain('public');
    expect(response.headers.get('cache-control')).toContain('s-maxage=60');
  });

  it('fails closed to disabled', async () => {
    const response = await GET();
    expect(await response.json()).toEqual({ enabled: false });
  });
});
