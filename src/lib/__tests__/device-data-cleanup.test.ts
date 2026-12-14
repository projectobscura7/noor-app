import { describe, expect, it } from 'vitest';
import {
  USER_DATA_STORAGE_KEYS,
  clearLocalUserData,
} from '@/lib/device-data-cleanup';

class FakeStorage {
  private data = new Map<string, string>();
  failRemove = false;

  get length() {
    return this.data.size;
  }
  key(index: number) {
    return [...this.data.keys()][index] ?? null;
  }
  set(key: string, value: string) {
    this.data.set(key, value);
  }
  has(key: string) {
    return this.data.has(key);
  }
  removeItem(key: string) {
    if (this.failRemove) throw new Error('storage unavailable');
    this.data.delete(key);
  }
}

describe('clearLocalUserData', () => {
  it('is a no-op without a browser storage', () => {
    expect(clearLocalUserData(undefined)).toEqual([]);
  });

  it('removes every user-owned key and per-ebook PDF bookmarks', () => {
    const storage = new FakeStorage();
    for (const key of USER_DATA_STORAGE_KEYS) storage.set(key, '{"personal":true}');
    storage.set('noor-pdf-bookmarks-book-1', '[1,2]');
    storage.set('noor-pdf-bookmarks-book-2', '[3]');

    const removed = clearLocalUserData(storage);

    expect(removed.sort()).toEqual(
      [...USER_DATA_STORAGE_KEYS, 'noor-pdf-bookmarks-book-1', 'noor-pdf-bookmarks-book-2'].sort()
    );
    for (const key of USER_DATA_STORAGE_KEYS) expect(storage.has(key)).toBe(false);
    expect(storage.has('noor-pdf-bookmarks-book-1')).toBe(false);
    expect(storage.has('noor-pdf-bookmarks-book-2')).toBe(false);
  });

  it('keeps device preferences and admin/session keys', () => {
    const storage = new FakeStorage();
    const keep = [
      'noor-i18n-locale',
      'theme',
      'noor-pdf-reader-settings',
      'noor-content-reader-settings',
      'noor-install-dismissed',
      'quran-onboarding-done',
      'noor-admin-auth',
      'unrelated-key',
    ];
    for (const key of keep) storage.set(key, 'keep');
    storage.set('quran-app-storage', '{"bookmarks":[]}');

    const removed = clearLocalUserData(storage);

    expect(removed).toEqual(['quran-app-storage']);
    for (const key of keep) expect(storage.has(key)).toBe(true);
  });

  it('continues removing the remaining keys when one removal throws', () => {
    const storage = new FakeStorage();
    const originalRemove = storage.removeItem.bind(storage);
    let calls = 0;
    storage.removeItem = (key: string) => {
      calls += 1;
      if (calls === 1) throw new Error('locked');
      originalRemove(key);
    };
    storage.set('quran-app-storage', 'x');
    storage.set('noor-prayer-logs', 'y');

    const removed = clearLocalUserData(storage);

    expect(removed).toEqual(['noor-prayer-logs']);
    expect(storage.has('quran-app-storage')).toBe(true);
    expect(storage.has('noor-prayer-logs')).toBe(false);
  });
});
