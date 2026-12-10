import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { parseJsonBody } from '@/lib/read-json';
import {
  apiDatabaseUnavailable,
  apiError,
  apiErrorWithDetails,
  apiRateLimited,
} from '@/lib/api-response';
import { NO_STORE } from '@/lib/cache-headers';
import { db, isDbAvailable } from '@/lib/db';
import { getSessionUserId } from '@/lib/auth';
import { resolveDataOwner } from '@/lib/anon-id';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';
import { publicVapidKey } from '@/lib/push-config';
import { isAllowedPushEndpoint } from '@/lib/push-endpoint';
import { isFeatureEnabled } from '@/lib/feature-flags-server';
import { normalizeTimeZone } from '@/lib/timezone';
import { createLogger } from '@/lib/logger';

const log = createLogger('push/subscribe');

export const maxDuration = 30;

const REMINDER_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;

const subscribeSchema = z
  .object({
    endpoint: z.string().max(2000),
    keys: z.object({
      p256dh: z.string().min(1).max(512),
      auth: z.string().min(1).max(256),
    }),
    preferences: z.object({
      timezone: z
        .string()
        .min(1)
        .max(64)
        .refine((value) => normalizeTimeZone(value) !== null, 'Invalid timezone'),
      latitude: z.number().min(-90).max(90),
      longitude: z.number().min(-180).max(180),
      methodId: z.string().min(1).max(64),
      asrMethod: z.enum(["Shafi'i", 'Hanafi']),
      quietStart: z.number().int().min(0).max(23),
      quietEnd: z.number().int().min(0).max(23),
      reminders: z.array(z.enum(REMINDER_PRAYERS)).max(5),
      locale: z.enum(['en', 'az', 'tr', 'ka', 'ru']),
      // Optional so older clients keep working; the DB defaults match these.
      planReminderEnabled: z.boolean().default(false),
      planReminderHour: z.number().int().min(0).max(23).default(20),
    }),
  })
  // The endpoint is later fetched by the dispatcher; only the browser push
  // services are allowed (otherwise this is a blind SSRF primitive).
  .refine((data) => isAllowedPushEndpoint(data.endpoint), {
    message: 'Unsupported push service',
    path: ['endpoint'],
  });

const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(2000),
});

/**
 * Public push configuration for the client. The VAPID public key is not a
 * secret; exposing it is what lets a browser subscribe.
 */
export async function GET(request: NextRequest) {
  if (!(await checkRateLimit(`push-config:${getClientIp(request)}`, { limit: 60 }))) {
    return apiRateLimited();
  }
  // A disabled feature reports itself as unconfigured, so the client cannot
  // create new subscriptions.
  const enabled = await isFeatureEnabled('push_reminders');
  const publicKey = enabled ? publicVapidKey() : null;
  return NextResponse.json(
    { configured: publicKey !== null, publicKey },
    { headers: NO_STORE }
  );
}

/**
 * Register or refresh this browser's push subscription. Signed-in and
 * anonymous visitors are both supported; an anonymous row is claimed by the
 * account when the same browser later signs in.
 */
export async function POST(request: NextRequest) {
  if (!(await checkRateLimit(`push-subscribe:${getClientIp(request)}`, { limit: 20 }))) {
    return apiRateLimited();
  }
  if (!(await isFeatureEnabled('push_reminders'))) {
    return apiError('Prayer reminders are disabled', 503);
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  try {
    const parsed = await parseJsonBody(request, subscribeSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const { endpoint, keys, preferences } = parsed.data;
    const userId = await getSessionUserId();
    const owner = await resolveDataOwner(userId);

    const existing = await db.pushSubscription.findUnique({ where: { endpoint } });
    if (existing) {
      const sameUser = Boolean(owner.userId && existing.userId === owner.userId);
      const sameAnon = Boolean(
        !owner.userId && existing.anonymousId && existing.anonymousId === owner.anonymousId
      );
      // A signed-in visitor may claim the anonymous subscription of the same
      // browser; otherwise the endpoint cannot be reassigned to another owner.
      const claim = Boolean(owner.userId && !existing.userId);
      if (!sameUser && !sameAnon && !claim) {
        return apiError('This subscription belongs to another account', 403);
      }
    }

    const data = {
      userId: owner.userId,
      anonymousId: owner.anonymousId,
      p256dh: keys.p256dh,
      auth: keys.auth,
      timezone: preferences.timezone,
      latitude: preferences.latitude,
      longitude: preferences.longitude,
      methodId: preferences.methodId,
      asrMethod: preferences.asrMethod,
      quietStart: preferences.quietStart,
      quietEnd: preferences.quietEnd,
      reminders: [...new Set(preferences.reminders)],
      locale: preferences.locale,
      planReminderEnabled: preferences.planReminderEnabled,
      planReminderHour: preferences.planReminderHour,
    };

    await db.pushSubscription.upsert({
      where: { endpoint },
      create: { endpoint, ...data },
      update: data,
    });

    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    log.error('subscribe failed', { error });
    return apiError('Failed to save push subscription', 500);
  }
}

/** Remove this browser's subscription (best effort). */
export async function DELETE(request: NextRequest) {
  if (!(await checkRateLimit(`push-unsubscribe:${getClientIp(request)}`, { limit: 20 }))) {
    return apiRateLimited();
  }
  if (!(await isDbAvailable())) return apiDatabaseUnavailable();

  try {
    const parsed = await parseJsonBody(request, unsubscribeSchema);
    if (!parsed.success) {
      return apiErrorWithDetails(
        'Invalid request',
        parsed.error.issues.map((issue) => issue.message),
        400
      );
    }

    const userId = await getSessionUserId();
    const owner = await resolveDataOwner(userId);
    const deleted = await db.pushSubscription.deleteMany({
      where: {
        endpoint: parsed.data.endpoint,
        ...(owner.userId ? { userId: owner.userId } : { anonymousId: owner.anonymousId }),
      },
    });

    return NextResponse.json(
      { success: true, removed: deleted.count },
      { headers: NO_STORE }
    );
  } catch (error) {
    log.error('unsubscribe failed', { error });
    return apiError('Failed to remove push subscription', 500);
  }
}
