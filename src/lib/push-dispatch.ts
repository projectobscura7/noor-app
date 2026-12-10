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
/** Successful claims only need to outlive their local day by a margin. */
const CLAIM_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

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

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

/**
 * Claim a reminder before sending it. The unique
 * (subscriptionId, dateKey, kind) constraint makes this atomic across
 * processes: exactly one overlapping dispatch pass wins. A database error
 * other than a duplicate claim fails closed — a delayed reminder is better
 * than a duplicate one.
 */
async function claimSend(
  subscriptionId: string,
  dateKey: string,
  kind: string
): Promise<boolean> {
  try {
    await db.pushSendClaim.create({ data: { subscriptionId, dateKey, kind } });
    return true;
  } catch (error) {
    if (isUniqueViolation(error)) return false;
    log.warn('failed to claim push reminder; skipping send', { error });
    return false;
  }
}

/** Undo a claim so a later pass can retry a send that did not go out. */
async function releaseClaim(
  subscriptionId: string,
  dateKey: string,
  kind: string
): Promise<void> {
  await db.pushSendClaim
    .deleteMany({ where: { subscriptionId, dateKey, kind } })
    .catch((error) => log.warn('failed to release push claim', { error }));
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

  // Expired claims only serve cross-pass dedupe; prune them once per pass.
  // The createdAt index keeps this a cheap no-op most of the time.
  await db.pushSendClaim
    .deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - CLAIM_RETENTION_MS) } } })
    .catch((error) => log.warn('failed to prune old push claims', { error }));

  // Fair-share rotation: least recently scanned first (nulls first), so rows
  // beyond the first MAX_SUBSCRIPTIONS_PER_RUN are reached by later passes
  // instead of the same first page being re-scanned forever.
  const subscriptions = await db.pushSubscription.findMany({
    take: MAX_SUBSCRIPTIONS_PER_RUN,
    orderBy: [{ lastDispatchedAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
  });

  const deadline = Date.now() + DISPATCH_BUDGET_MS;
  let truncated = false;
  const scannedIds: string[] = [];

  for (const subscription of subscriptions) {
    if (Date.now() > deadline) {
      truncated = true;
      break;
    }
    result.scanned++;
    scannedIds.push(subscription.id);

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
    let claimConflict = false;
    for (const prayer of plan.send) {
      if (Date.now() > deadline) {
        truncated = true;
        break;
      }
      if (!(await claimSend(subscription.id, plan.dateKey, prayer))) {
        // Another dispatch pass (or an earlier one whose state write was
        // lost) owns this reminder: never send twice, and never overwrite
        // state owned by the pass that is actively sending.
        claimConflict = true;
        continue;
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
        // Release the claim so the next pass inside the window retries.
        await releaseClaim(subscription.id, plan.dateKey, prayer);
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
      } else if (
        !(await claimSend(subscription.id, plan.dateKey, PLAN_REMINDER_KEY))
      ) {
        claimConflict = true;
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
            await releaseClaim(subscription.id, plan.dateKey, PLAN_REMINDER_KEY);
          }
        }
      }
    }

    // A reminder due just before midnight can still be inside its window
    // after midnight. It belongs to the previous local day, so its claim and
    // payload tag use that day's key; today's sentToday stays untouched.
    if (
      plan.previousDateKey &&
      (plan.lateSend.length > 0 || plan.lateQuiet.length > 0)
    ) {
      for (const prayer of plan.lateQuiet) {
        if (await claimSend(subscription.id, plan.previousDateKey, prayer)) {
          result.skipped++;
        }
      }
      for (const prayer of plan.lateSend) {
        if (Date.now() > deadline) {
          truncated = true;
          break;
        }
        if (!(await claimSend(subscription.id, plan.previousDateKey, prayer))) continue;
        const outcome = await sendPushNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          notificationPayload(subscription.locale, plan.previousDateKey, prayer)
        );

        if (outcome === 'sent') {
          result.sent++;
        } else if (outcome === 'gone') {
          result.removed++;
          await db.pushSubscription
            .deleteMany({ where: { id: subscription.id } })
            .catch((error) => log.warn('failed to prune subscription', { error }));
          removed = true;
          break;
        } else {
          result.failed++;
          await releaseClaim(subscription.id, plan.previousDateKey, prayer);
        }
      }
      if (removed) continue;
    }

    // Avoid a write per subscription per tick: only persist when the local
    // date moved or the handled set changed. A conflicting pass owns the
    // state, so leave its (fresher) row untouched.
    const needsUpdate =
      !claimConflict &&
      (plan.dateKey !== subscription.lastSentDate ||
        !sameSet([...sentToday], subscription.sentToday));
    if (needsUpdate) {
      await db.pushSubscription
        .update({
          where: { id: subscription.id },
          data: { lastSentDate: plan.dateKey, sentToday: [...sentToday] },
        })
        .catch((error) => log.warn('failed to save dispatch state', { error }));
    }
  }

  // Advance the rotation cursor for every row this pass looked at — including
  // rows with nothing due — so later passes reach subscribers not in this
  // page. One bulk write instead of one per subscription.
  if (scannedIds.length > 0) {
    await db.pushSubscription
      .updateMany({ where: { id: { in: scannedIds } }, data: { lastDispatchedAt: now } })
      .catch((error) => log.warn('failed to advance dispatch rotation', { error }));
  }

  if (truncated) {
    log.warn('push dispatch reached its time budget', { ...result });
  }
  if (result.sent > 0 || result.failed > 0 || result.removed > 0) {
    log.info('push dispatch completed', { ...result });
  }
  return result;
}
