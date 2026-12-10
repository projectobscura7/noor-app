/**
 * Browser-side helpers for Web Push subscriptions.
 *
 * Pure and DOM-free where possible so they can be unit-tested: the VAPID key
 * arrives as URL-safe base64 and must be decoded to bytes for
 * `pushManager.subscribe`, and the subscription's key buffers must be encoded
 * back to base64 for the API.
 */

/** Prayers that can produce a reminder (sunrise is never a reminder). */
export const REMINDER_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type ReminderPrayerKey = (typeof REMINDER_PRAYERS)[number];

/**
 * Normalize a stored selection to the canonical order, dropping unknown
 * values. A non-array (no stored choice yet) means all prayers; an explicit
 * empty array means the reader turned every prayer reminder off.
 */
export function normalizeEnabledPrayers(value: unknown): ReminderPrayerKey[] {
  if (!Array.isArray(value)) return [...REMINDER_PRAYERS];
  const wanted = new Set(
    value.filter(
      (item): item is ReminderPrayerKey =>
        typeof item === 'string' &&
        (REMINDER_PRAYERS as readonly string[]).includes(item)
    )
  );
  return REMINDER_PRAYERS.filter((prayer) => wanted.has(prayer));
}

/** Decode a VAPID public key (URL-safe base64) for `applicationServerKey`. */
export function urlBase64ToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index++) {
    bytes[index] = raw.charCodeAt(index);
  }
  return bytes;
}

/** Encode an ArrayBuffer (a push subscription key) as standard base64. */
export function bufferToBase64(buffer: ArrayBuffer | null): string {
  if (!buffer) return '';
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let index = 0; index < bytes.length; index++) {
    binary += String.fromCharCode(bytes[index]);
  }
  return btoa(binary);
}

/**
 * True when a subscription was created with the given application server key.
 * After a VAPID key rotation the browser keeps the old subscription, which the
 * new server key cannot deliver to — the caller must resubscribe.
 */
export function sameKeyBytes(
  existing: ArrayBuffer | ArrayBufferView | null | undefined,
  expected: Uint8Array
): boolean {
  if (!existing) return false;
  const bytes =
    existing instanceof Uint8Array
      ? existing
      : ArrayBuffer.isView(existing)
        ? new Uint8Array(existing.buffer, existing.byteOffset, existing.byteLength)
        : new Uint8Array(existing);
  if (bytes.byteLength !== expected.byteLength) return false;
  for (let index = 0; index < bytes.byteLength; index++) {
    if (bytes[index] !== expected[index]) return false;
  }
  return true;
}

export interface PushPreferences {
  timezone: string;
  latitude: number;
  longitude: number;
  methodId: string;
  asrMethod: "Shafi'i" | 'Hanafi';
  quietStart: number;
  quietEnd: number;
  reminders: string[];
  locale: 'en' | 'az' | 'tr' | 'ka' | 'ru';
  planReminderEnabled: boolean;
  planReminderHour: number;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  preferences: PushPreferences;
}

/** Exact body accepted by `POST /api/push/subscribe`. */
export function subscriptionPayload(
  endpoint: string,
  keys: { p256dh: string; auth: string },
  preferences: PushPreferences
): PushSubscriptionPayload {
  return {
    endpoint,
    keys: { p256dh: keys.p256dh, auth: keys.auth },
    preferences: {
      ...preferences,
      reminders: [...new Set(preferences.reminders)],
    },
  };
}
