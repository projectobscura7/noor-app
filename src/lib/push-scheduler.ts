/**
 * Pure reminder scheduling for web push.
 *
 * A dispatch run happens every few minutes. For each subscription we compute
 * the prayer times for the *subscription's* calendar date and timezone, then
 * decide which prayers just became due. `sentToday` (keyed by the local date)
 * makes the decision idempotent: a prayer is sent at most once, even if the
 * dispatcher runs several times inside its window.
 */
import { getPrayerTimes24, type AsrMethod, type PrayerTime24 } from '@/lib/prayer-times';
import { getTimeZoneOffsetHours, todayKeyInZone } from '@/lib/timezone';

export const REMINDER_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type ReminderPrayer = (typeof REMINDER_PRAYERS)[number];

/** How long after the prayer time a reminder may still be sent. */
export const REMINDER_WINDOW_MINUTES = 10;

export interface PushReminderPrefs {
  timezone: string;
  latitude: number;
  longitude: number;
  methodId: string;
  asrMethod: AsrMethod;
  /** Local hours (0-23); the window wraps when start > end. */
  quietStart: number;
  quietEnd: number;
  reminders: string[];
  /** Daily reading-plan nudge (signed-in subscriptions only). */
  planReminderEnabled: boolean;
  planReminderHour: number;
}

export interface PushReminderState {
  lastSentDate: string | null;
  sentToday: string[];
}

/** Dedupe key for the daily reading-plan reminder in `sentToday`. */
export const PLAN_REMINDER_KEY = 'plan';

export interface PushReminderPlan {
  /** Local calendar date in the subscription timezone; null when invalid. */
  dateKey: string | null;
  /** Prayers to notify now. */
  send: ReminderPrayer[];
  /** Due prayers suppressed by quiet hours; record them as handled. */
  quiet: ReminderPrayer[];
  /** A daily reading-plan reminder is due now. */
  sendPlan: boolean;
  /** The plan reminder was due but quiet hours suppressed it. */
  quietPlan: boolean;
}

export function isQuietHour(hour: number, start: number, end: number): boolean {
  if (start === end) return false;
  if (start < end) return hour >= start && hour < end;
  return hour >= start || hour < end;
}

function prayerSeconds(times: PrayerTime24, prayer: ReminderPrayer): number {
  return times[`${prayer}24` as keyof PrayerTime24];
}

export function planPushReminders(
  prefs: PushReminderPrefs,
  now: Date,
  state: PushReminderState
): PushReminderPlan {
  const offset = getTimeZoneOffsetHours(prefs.timezone, now);
  if (offset === null) {
    return { dateKey: null, send: [], quiet: [], sendPlan: false, quietPlan: false };
  }

  // Calendar date and wall clock at the subscription's location.
  const shifted = new Date(now.getTime() + offset * 3_600_000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  // Seconds precision: a minute-floor comparison could fire up to 59s before
  // the prayer time.
  const nowSeconds =
    shifted.getUTCHours() * 3600 +
    shifted.getUTCMinutes() * 60 +
    shifted.getUTCSeconds();
  const dateKey = todayKeyInZone(prefs.timezone, now);

  // The calculator only reads the date's Y/M/D fields; noon UTC keeps the
  // server-local date stable for every zone the app targets.
  const prayerDate = new Date(Date.UTC(year, month - 1, day, 12));
  const times = getPrayerTimes24({
    date: prayerDate,
    latitude: prefs.latitude,
    longitude: prefs.longitude,
    timezone: offset,
    methodId: prefs.methodId,
    asrMethod: prefs.asrMethod,
  });

  const alreadyHandled =
    state.lastSentDate === dateKey ? new Set(state.sentToday) : new Set<string>();
  const enabled = new Set(prefs.reminders);
  const hour = Math.floor(nowSeconds / 3600);
  const quietNow = isQuietHour(hour, prefs.quietStart, prefs.quietEnd);

  const send: ReminderPrayer[] = [];
  const quiet: ReminderPrayer[] = [];

  for (const prayer of REMINDER_PRAYERS) {
    if (!enabled.has(prayer) || alreadyHandled.has(prayer)) continue;
    const dueAt = prayerSeconds(times, prayer);
    if (
      nowSeconds < dueAt ||
      nowSeconds >= dueAt + REMINDER_WINDOW_MINUTES * 60
    ) {
      continue;
    }
    (quietNow ? quiet : send).push(prayer);
  }

  let sendPlan = false;
  let quietPlan = false;
  if (prefs.planReminderEnabled && !alreadyHandled.has(PLAN_REMINDER_KEY)) {
    const planHour = Math.min(23, Math.max(0, prefs.planReminderHour));
    const dueAt = planHour * 3600;
    if (
      nowSeconds >= dueAt &&
      nowSeconds < dueAt + REMINDER_WINDOW_MINUTES * 60
    ) {
      if (quietNow) quietPlan = true;
      else sendPlan = true;
    }
  }

  return { dateKey, send, quiet, sendPlan, quietPlan };
}
