/**
 * Web Push reminder dispatcher.
 *
 * Runs from the in-process job queue (self-hosted) and from the
 * secret-protected `/api/push/dispatch` endpoint (external cron / Vercel cron).
 * One pass is idempotent: the subscription row records the local date and the
 * prayers already handled, so overlapping runs cannot double-notify.
 */
import { db } from '@/lib/db';
import { createLogger } from '@/lib/logger';
import { pushConfigured } from '@/lib/push-config';
import { isAllowedPushEndpoint } from '@/lib/push-endpoint';
import { isFeatureEnabled } from '@/lib/feature-flags-server';
import { sendPushNotification } from '@/lib/push-transport';
import {
  planPushReminders,
  PLAN_REMINDER_KEY,
  type PushReminderPrefs,
  type ReminderPrayer,
} from '@/lib/push-scheduler';
import type { AsrMethod } from '@/lib/prayer-times';

const log = createLogger('push-dispatch');

/** Bound one pass so the endpoint stays inside its 60s budget. */
const MAX_SUBSCRIPTIONS_PER_RUN = 500;
/** Stop starting new sends after this point; each send has its own timeout. */
const DISPATCH_BUDGET_MS = 45_000;

const PRAYER_LABELS: Record<string, Record<ReminderPrayer, string>> = {
  en: { fajr: 'Fajr', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' },
  az: { fajr: 'Sübh', dhuhr: 'Zöhr', asr: 'Əsr', maghrib: 'Məğrib', isha: 'İşa' },
  tr: { fajr: 'İmsak', dhuhr: 'Öğle', asr: 'İkindi', maghrib: 'Akşam', isha: 'Yatsı' },
  ka: { fajr: 'ფაჯრი', dhuhr: 'ზუჰრი', asr: 'ასრი', maghrib: 'მაღრიბი', isha: 'იშა' },
  ru: { fajr: 'Фаджр', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша' },
};

const BODY: Record<string, (prayer: string) => string> = {
  en: (prayer) => `It's time for ${prayer} prayer.`,
  az: (prayer) => `${prayer} namazı vaxtıdır.`,
  tr: (prayer) => `${prayer} namazı vakti geldi.`,
  ka: (prayer) => `${prayer} ლოცვის დროა.`,
  ru: (prayer) => `Время молитвы ${prayer}.`,
};

function notificationPayload(
  locale: string,
  dateKey: string,
  prayer: ReminderPrayer
): string {
  const language = PRAYER_LABELS[locale] ? locale : 'en';
  const label = PRAYER_LABELS[language][prayer];
  const siteLocale = language === 'ru' ? 'ru' : 'en';
  return JSON.stringify({
    title: `Noor · ${label}`,
    body: BODY[language](label),
    url: `/${siteLocale}/prayer-times`,
    tag: `prayer-${dateKey}-${prayer}`,
  });
}

const PLAN_TITLES: Record<string, string> = {
  en: 'Reading plan',
  az: 'Oxu planı',
  tr: 'Okuma planı',
  ka: 'კითხვის გეგმა',
  ru: 'План чтения',
};

const PLAN_BODY: Record<string, (day: number, total: number) => string> = {
  en: (day, total) => `Continue your Quran reading plan — Day ${day} of ${total}.`,
  az: (day, total) => `Quran oxu planınıza davam edin — ${total} gündən ${day}-ci gün.`,
  tr: (day, total) => `Kuran okuma planınıza devam edin — ${total} günün ${day}. günü.`,
  ka: (day, total) => `გააგრძელეთ ყურანის კითხვის გეგმა — დღე ${day} / ${total}.`,
  ru: (day, total) => `Продолжите план чтения Корана — день ${day} из ${total}.`,
};

function planNotificationPayload(
  locale: string,
  dateKey: string,
  day: number,
  total: number
): string {
  const language = PLAN_TITLES[locale] ? locale : 'en';
  const siteLocale = language === 'ru' ? 'ru' : 'en';
  return JSON.stringify({
    title: `Noor · ${PLAN_TITLES[language]}`,
    body: PLAN_BODY[language](day, total),
    url: `/${siteLocale}/prayer-times`,
    tag: `plan-${dateKey}`,
  });
}

/** First day not completed yet; null when the plan is finished. */
function nextPlanDay(planDays: number, completedDays: number[]): number | null {
  const completed = new Set(completedDays);
  for (let day = 1; day <= planDays; day++) {
    if (!completed.has(day)) return day;
  }
  return null;
}

export interface PushDispatchResult {
  configured: boolean;
  scanned: number;
  sent: number;
  /** Due prayers suppressed by quiet hours. */
  skipped: number;
  failed: number;
  removed: number;
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((value) => set.has(value));
}

export async function dispatchDuePushReminders(now: Date = new Date()): Promise<PushDispatchResult> {
  const result: PushDispatchResult = {
    configured: pushConfigured(),
    scanned: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    removed: 0,
  };
  if (!result.configured) return result;

  // Kill switch: stop delivering even if subscriptions still exist.
  if (!(await isFeatureEnabled('push_reminders'))) {
    result.configured = false;
    return result;
  }

  const subscriptions = await db.pushSubscription.findMany({
    take: MAX_SUBSCRIPTIONS_PER_RUN,
    orderBy: { createdAt: 'asc' },
  });

  const deadline = Date.now() + DISPATCH_BUDGET_MS;
  let truncated = false;

  for (const subscription of subscriptions) {
    if (Date.now() > deadline) {
      truncated = true;
      break;
    }
    result.scanned++;

    // Defence in depth: rows written before the allowlist existed (or any
    // future bypass) must never become an outbound request.
    if (!isAllowedPushEndpoint(subscription.endpoint)) {
      result.removed++;
      await db.pushSubscription
        .deleteMany({ where: { id: subscription.id } })
        .catch((error) => log.warn('failed to prune invalid subscription', { error }));
      continue;
    }

    const prefs: PushReminderPrefs = {
      timezone: subscription.timezone,
      latitude: subscription.latitude,
      longitude: subscription.longitude,
      methodId: subscription.methodId,
      asrMethod: (subscription.asrMethod === 'Hanafi' ? 'Hanafi' : "Shafi'i") as AsrMethod,
      quietStart: subscription.quietStart,
      quietEnd: subscription.quietEnd,
      reminders: subscription.reminders,
      planReminderEnabled: subscription.planReminderEnabled,
      planReminderHour: subscription.planReminderHour,
    };

    const plan = planPushReminders(prefs, now, {
      lastSentDate: subscription.lastSentDate,
      sentToday: subscription.sentToday,
    });
    if (!plan.dateKey) continue;

    const sentToday = new Set(
      subscription.lastSentDate === plan.dateKey ? subscription.sentToday : []
    );
    for (const prayer of plan.quiet) sentToday.add(prayer);
    result.skipped += plan.quiet.length;
    if (plan.quietPlan) {
      sentToday.add(PLAN_REMINDER_KEY);
      result.skipped++;
    }

    let removed = false;
    for (const prayer of plan.send) {
      if (Date.now() > deadline) {
        truncated = true;
        break;
      }
      const outcome = await sendPushNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        notificationPayload(subscription.locale, plan.dateKey, prayer)
      );

      if (outcome === 'sent') {
        result.sent++;
        sentToday.add(prayer);
      } else if (outcome === 'gone') {
        result.removed++;
        await db.pushSubscription
          .deleteMany({ where: { id: subscription.id } })
          .catch((error) => log.warn('failed to prune subscription', { error }));
        removed = true;
        break;
      } else {
        result.failed++;
      }
    }
    if (removed) continue;

    // Daily reading-plan nudge. The plan lives server-side only for signed-in
    // accounts, so anonymous subscriptions are skipped. With no active plan
    // (none, ended, or complete) the slot is marked handled so the window is
    // not re-checked on every dispatch tick. The plan feature's kill switch
    // also disables its notifications.
    if (plan.sendPlan) {
      if (!(await isFeatureEnabled('reading_plans'))) {
        sentToday.add(PLAN_REMINDER_KEY);
      } else {
        const readingPlan = subscription.userId
          ? await db.readingPlan
              .findUnique({ where: { userId: subscription.userId } })
              .catch(() => null)
          : null;
        const nextDay =
          readingPlan && !readingPlan.endedAt
            ? nextPlanDay(readingPlan.planDays, readingPlan.completedDays)
            : null;

        if (nextDay === null) {
          sentToday.add(PLAN_REMINDER_KEY);
        } else {
          const outcome = await sendPushNotification(
            {
              endpoint: subscription.endpoint,
              keys: { p256dh: subscription.p256dh, auth: subscription.auth },
            },
            planNotificationPayload(
              subscription.locale,
              plan.dateKey,
              nextDay,
              readingPlan!.planDays
            )
          );

          if (outcome === 'sent') {
            result.sent++;
            sentToday.add(PLAN_REMINDER_KEY);
          } else if (outcome === 'gone') {
            result.removed++;
            await db.pushSubscription
              .deleteMany({ where: { id: subscription.id } })
              .catch((error) => log.warn('failed to prune subscription', { error }));
            continue;
          } else {
            result.failed++;
          }
        }
      }
    }

    // Avoid a write per subscription per tick: only persist when the local
    // date moved or the handled set changed.
    const needsUpdate =
      plan.dateKey !== subscription.lastSentDate ||
      !sameSet([...sentToday], subscription.sentToday);
    if (needsUpdate) {
      await db.pushSubscription
        .update({
          where: { id: subscription.id },
          data: { lastSentDate: plan.dateKey, sentToday: [...sentToday] },
        })
        .catch((error) => log.warn('failed to save dispatch state', { error }));
    }
  }

  if (truncated) {
    log.warn('push dispatch reached its time budget', { ...result });
  }
  if (result.sent > 0 || result.failed > 0 || result.removed > 0) {
    log.info('push dispatch completed', { ...result });
  }
  return result;
}
