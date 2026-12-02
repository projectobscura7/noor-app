import { describe, expect, it } from 'vitest';
import { loadDictionary, translate } from '@/lib/i18n';

describe('lazy locale dictionaries', () => {
  it('falls back to English before a locale chunk is loaded', () => {
    expect(translate('az', 'nav.home')).toBe('Home');
  });

  it('loads and caches a locale dictionary on demand', async () => {
    expect(translate('ru', 'nav.home')).toBe('Home');

    const ru = await loadDictionary('ru');
    expect(ru).toBeTruthy();
    expect(translate('ru', 'nav.home')).toBe('Главная');
    await expect(loadDictionary('ru')).resolves.toBe(ru);
  });
});
