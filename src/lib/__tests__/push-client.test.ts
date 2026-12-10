import { describe, expect, it } from 'vitest';
import {
  bufferToBase64,
  normalizeEnabledPrayers,
  sameKeyBytes,
  subscriptionPayload,
  urlBase64ToUint8Array,
  type PushPreferences,
} from '@/lib/push-client';

const PREFS: PushPreferences = {
  timezone: 'Asia/Dubai',
  latitude: 25.2,
  longitude: 55.3,
  methodId: 'mwl',
  asrMethod: "Shafi'i",
  quietStart: 22,
  quietEnd: 6,
  reminders: ['fajr', 'isha', 'fajr'],
  locale: 'en',
  planReminderEnabled: false,
  planReminderHour: 20,
};

describe('urlBase64ToUint8Array', () => {
  it('decodes standard and URL-safe base64', () => {
    expect([...urlBase64ToUint8Array('AQID')]).toEqual([1, 2, 3]);
    expect([...urlBase64ToUint8Array('-_8')]).toEqual([251, 255]);
  });

  it('handles missing padding', () => {
    // "AQI" is the unpadded form of "AQI=".
    expect([...urlBase64ToUint8Array('AQI')]).toEqual([1, 2]);
  });
});

describe('bufferToBase64', () => {
  it('round-trips a key buffer', () => {
    const bytes = urlBase64ToUint8Array('AQID');
    expect(bufferToBase64(bytes.buffer as ArrayBuffer)).toBe('AQID');
  });

  it('returns an empty string for a missing key', () => {
    expect(bufferToBase64(null)).toBe('');
  });
});

describe('normalizeEnabledPrayers', () => {
  it('defaults to every prayer when nothing is stored', () => {
    expect(normalizeEnabledPrayers(undefined)).toEqual([
      'fajr',
      'dhuhr',
      'asr',
      'maghrib',
      'isha',
    ]);
  });

  it('keeps a stored subset in canonical order and drops duplicates/unknowns', () => {
    expect(normalizeEnabledPrayers(['isha', 'fajr', 'isha', 'tahajjud', 5])).toEqual([
      'fajr',
      'isha',
    ]);
  });

  it('keeps an explicitly empty selection empty', () => {
    expect(normalizeEnabledPrayers([])).toEqual([]);
  });
});

describe('sameKeyBytes', () => {
  const key = new Uint8Array([1, 2, 3]);

  it('matches equal bytes from an ArrayBuffer, typed array or view', () => {
    expect(sameKeyBytes(key.slice().buffer, key)).toBe(true);
    expect(sameKeyBytes(key, key)).toBe(true);
    expect(sameKeyBytes(new DataView(key.buffer), key)).toBe(true);
  });

  it('rejects missing, shorter or different keys', () => {
    expect(sameKeyBytes(null, key)).toBe(false);
    expect(sameKeyBytes(undefined, key)).toBe(false);
    expect(sameKeyBytes(new Uint8Array([1, 2]), key)).toBe(false);
    expect(sameKeyBytes(new Uint8Array([1, 2, 4]).buffer, key)).toBe(false);
  });
});

describe('subscriptionPayload', () => {
  it('copies the keys and dedupes the enabled prayers', () => {
    const payload = subscriptionPayload(
      'https://push.example.test/abc',
      { p256dh: 'p256dh', auth: 'auth' },
      PREFS
    );

    expect(payload.endpoint).toBe('https://push.example.test/abc');
    expect(payload.keys).toEqual({ p256dh: 'p256dh', auth: 'auth' });
    expect(payload.preferences.reminders).toEqual(['fajr', 'isha']);
    expect(payload.preferences).toMatchObject({
      timezone: 'Asia/Dubai',
      quietStart: 22,
      quietEnd: 6,
      locale: 'en',
    });
  });
});
