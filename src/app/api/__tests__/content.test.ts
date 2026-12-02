/**
 * GET /api/content — public landing content with DB → static fallback.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  isDbAvailable: vi.fn(async () => true),
  findMany: vi.fn(async () => [] as unknown[]),
}));

vi.mock('@/lib/db', () => ({
  isDbAvailable: h.isDbAvailable,
  db: { siteContent: { findMany: h.findMany } },
}));

import { GET } from '@/app/api/content/route';
import defaultContent from '@/data/default-content.json';

const LANDING_SECTIONS = [
  'hero',
  'features',
  'how',
  'screenshots',
  'stats',
  'faq',
  'cta',
  'footer',
  'nav',
  'social',
  'download',
  'general',
];

beforeEach(() => {
  h.isDbAvailable.mockReset().mockResolvedValue(true);
  h.findMany.mockReset().mockResolvedValue([]);
});

describe('GET /api/content', () => {
  it('serves the static landing defaults when the database is unavailable', async () => {
    h.isDbAvailable.mockResolvedValue(false);
    const res = await GET();

    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toContain('s-maxage=300');
    const body = (await res.json()) as Array<{ key: string; value: unknown; type: string; section: string }>;
    expect(body.length).toBeGreaterThan(0);
    expect(body.some((item) => item.key === 'hero_title')).toBe(true);
    for (const item of body) {
      expect(LANDING_SECTIONS).toContain(item.section);
      expect(item).toHaveProperty('type');
      expect(item).toHaveProperty('value');
    }
    // Every default row belongs to a public landing section.
    expect(body).toHaveLength(
      Object.values(defaultContent).filter((item) => LANDING_SECTIONS.includes(item.section)).length
    );
  });

  it('returns CMS rows, dropping any settings row', async () => {
    h.findMany.mockResolvedValue([
      { key: 'hero_title', value: 'Noor', type: 'text', section: 'hero' },
      { key: 'settings_siteName', value: 'Secret', type: 'text', section: 'settings' },
      { key: 'settings_mislabeled', value: 'Leak', type: 'text', section: 'hero' },
    ]);

    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([
      { key: 'hero_title', value: 'Noor', type: 'text', section: 'hero' },
    ]);
    expect(h.findMany).toHaveBeenCalledWith({
      where: { section: { in: LANDING_SECTIONS } },
      orderBy: { section: 'asc' },
      select: { key: true, value: true, type: true, section: true },
    });
  });

  it('falls back to defaults when the CMS table is empty', async () => {
    const res = await GET();
    const body = (await res.json()) as Array<{ key: string }>;
    expect(body.some((item) => item.key === 'hero_title')).toBe(true);
  });

  it('returns 500 when the query throws', async () => {
    h.findMany.mockRejectedValue(new Error('db down'));
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to fetch content' });
  });
});
