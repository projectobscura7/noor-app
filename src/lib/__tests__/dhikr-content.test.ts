import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DHIKR_CONTENT, dhikrOfTheDay } from '@/lib/dhikr-content';
import en from '@/lib/i18n/locales/en';

const dictionary = en.dhikr as unknown as {
  descriptions: Record<string, string>;
  reward: Record<string, string>;
};

describe('dhikr content', () => {
  it('has unique, fully populated entries with localized copy and sources', () => {
    expect(DHIKR_CONTENT.length).toBeGreaterThan(0);
    expect(new Set(DHIKR_CONTENT.map((item) => item.id)).size).toBe(DHIKR_CONTENT.length);

    for (const item of DHIKR_CONTENT) {
      expect(item.arabic).toBeTruthy();
      expect(item.transliteration).toBeTruthy();
      expect(item.source).toBeTruthy();
      expect(dictionary.descriptions[item.id]).toBeTruthy();
      expect(dictionary.reward[item.id]).toBeTruthy();
      expect(item.audioUrl).toBe(`/audio/dhikr/${item.id}.mp3`);
      expect(existsSync(join(process.cwd(), 'public', item.audioUrl!))).toBe(true);
    }
  });

  it('selects a stable dhikr for a local date and rotates the next day', () => {
    const first = new Date(2026, 11, 3);
    const next = new Date(2026, 11, 4);

    expect(dhikrOfTheDay(first)).toEqual(dhikrOfTheDay(first));
    expect(dhikrOfTheDay(next).id).not.toBe(dhikrOfTheDay(first).id);
  });

  it('rejects an empty catalogue', () => {
    expect(() => dhikrOfTheDay(new Date(), [])).toThrow(/at least one item/);
  });
});
