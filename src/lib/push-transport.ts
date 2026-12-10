/**
 * Web Push transport (Node only).
 *
 * `web-push` must never reach the middleware bundle, so it lives in its own
 * module that only Node route handlers and the background job queue import.
 * Push-service 404/410 responses are normalized to `gone` so the dispatcher
 * can prune dead subscriptions.
 */
import webpush from 'web-push';
import { getVapidDetails } from '@/lib/push-config';

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export type PushSendResult = 'sent' | 'gone' | 'failed';

/**
 * A send must never hang: with no timeout, a push endpoint that completes TLS
 * and then stalls would occupy a dispatcher worker (and a job-queue slot)
 * forever. `web-push` accepts a request timeout in milliseconds.
 */
const DEFAULT_SEND_TIMEOUT_MS = 10_000;

let vapidApplied = false;

function ensureVapid(): boolean {
  if (vapidApplied) return true;
  const details = getVapidDetails();
  if (!details) return false;
  webpush.setVapidDetails(details.subject, details.publicKey, details.privateKey);
  vapidApplied = true;
  return true;
}

export interface SendPushOptions {
  timeoutMs?: number;
}

export async function sendPushNotification(
  subscription: PushSubscriptionRecord,
  payload: string,
  options: SendPushOptions = {}
): Promise<PushSendResult> {
  try {
    // Invalid VAPID material makes setVapidDetails throw; treat that as a
    // failed send instead of aborting the whole dispatch pass.
    if (!ensureVapid()) return 'failed';

    await webpush.sendNotification(subscription, payload, {
      TTL: 3600,
      timeout: options.timeoutMs ?? DEFAULT_SEND_TIMEOUT_MS,
    });
    return 'sent';
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return 'gone';
    return 'failed';
  }
}
