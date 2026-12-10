'use client';

/**
 * Web Push reminder state for the Settings screen.
 *
 * Enabling asks for notification permission, subscribes the service worker
 * with the server's VAPID key and POSTs the subscription plus preferences.
 * Once subscribed, changes to location, calculation method, quiet hours or
 * language are debounced and re-sent, so the server always schedules with the
 * device's current settings.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAppSettings } from '@/lib/app-settings';
import { useI18nStore, useT } from '@/lib/i18n';
import {
  bufferToBase64,
  normalizeEnabledPrayers,
  REMINDER_PRAYERS,
  sameKeyBytes,
  subscriptionPayload,
  urlBase64ToUint8Array,
  type PushPreferences,
  type ReminderPrayerKey,
} from '@/lib/push-client';

const QUIET_HOURS_KEY = 'noor-push-quiet-hours';
const PLAN_REMINDER_KEY = 'noor-push-plan-reminder';
const ENABLED_PRAYERS_KEY = 'noor-push-prayers';

export type PushPermissionState = NotificationPermission | 'unsupported';

function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    typeof Notification !== 'undefined'
  );
}

export interface UsePushRemindersResult {
  supported: boolean;
  configured: boolean;
  subscribed: boolean;
  permission: PushPermissionState;
  busy: boolean;
  quietStart: number;
  quietEnd: number;
  planReminderEnabled: boolean;
  planReminderHour: number;
  enabledPrayers: ReminderPrayerKey[];
  enable: () => Promise<void>;
  disable: () => Promise<void>;
  setQuietHours: (start: number, end: number) => void;
  setPlanReminder: (enabled: boolean, hour: number) => void;
  togglePrayer: (prayer: ReminderPrayerKey, enabled: boolean) => void;
}

export function usePushReminders(): UsePushRemindersResult {
  const t = useT();
  const { settings } = useAppSettings();
  const locale = useI18nStore((s) => s.locale);

  const [supported, setSupported] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [permission, setPermission] = useState<PushPermissionState>('default');
  const [busy, setBusy] = useState(false);
  const [quietStart, setQuietStart] = useState(22);
  const [quietEnd, setQuietEnd] = useState(6);
  const [planReminderEnabled, setPlanReminderEnabled] = useState(false);
  const [planReminderHour, setPlanReminderHour] = useState(20);
  const [enabledPrayers, setEnabledPrayers] = useState<ReminderPrayerKey[]>([
    ...REMINDER_PRAYERS,
  ]);
  /** Serialized preferences the server last accepted. */
  const lastSavedRef = useRef('');

  const preferences = useCallback((): PushPreferences => ({
    timezone:
      settings.timezoneName ??
      (typeof Intl !== 'undefined'
        ? Intl.DateTimeFormat().resolvedOptions().timeZone
        : 'UTC'),
    latitude: settings.latitude,
    longitude: settings.longitude,
    methodId: settings.methodId,
    asrMethod: settings.asrMethod,
    quietStart,
    quietEnd,
    reminders: enabledPrayers,
    locale: locale as PushPreferences['locale'],
    planReminderEnabled,
    planReminderHour,
  }), [settings, quietStart, quietEnd, locale, planReminderEnabled, planReminderHour, enabledPrayers]);

  const saveSubscription = useCallback(
    async (subscription: PushSubscription): Promise<boolean> => {
      const payload = subscriptionPayload(
        subscription.endpoint,
        {
          p256dh: bufferToBase64(subscription.getKey('p256dh')),
          auth: bufferToBase64(subscription.getKey('auth')),
        },
        preferences()
      );

      try {
        const res = await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!res.ok) return false;
        lastSavedRef.current = JSON.stringify(payload.preferences);
        return true;
      } catch {
        return false;
      }
    },
    [preferences]
  );

  // Initial state: support, permission, server configuration, existing
  // subscription and the locally remembered quiet hours.
  useEffect(() => {
    const ok = pushSupported();
    setSupported(ok);
    if (!ok) {
      setPermission('unsupported');
      return;
    }
    setPermission(Notification.permission);

    try {
      const raw = localStorage.getItem(QUIET_HOURS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { start?: unknown; end?: unknown };
        if (Number.isInteger(parsed.start)) setQuietStart(parsed.start as number);
        if (Number.isInteger(parsed.end)) setQuietEnd(parsed.end as number);
      }
      const rawPlan = localStorage.getItem(PLAN_REMINDER_KEY);
      if (rawPlan) {
        const parsed = JSON.parse(rawPlan) as { enabled?: unknown; hour?: unknown };
        if (typeof parsed.enabled === 'boolean') setPlanReminderEnabled(parsed.enabled);
        if (Number.isInteger(parsed.hour)) setPlanReminderHour(parsed.hour as number);
      }
      const rawPrayers = localStorage.getItem(ENABLED_PRAYERS_KEY);
      if (rawPrayers) {
        setEnabledPrayers(normalizeEnabledPrayers(JSON.parse(rawPrayers)));
      }
    } catch {
      // Ignore unreadable storage.
    }

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/push/subscribe', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          configured?: boolean;
          publicKey?: string | null;
        };
        if (cancelled) return;
        setConfigured(Boolean(data.configured && data.publicKey));
        if (!data.configured) return;

        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (!cancelled) setSubscribed(Boolean(subscription));
      } catch {
        // Offline: leave the card in its default state.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const enable = useCallback(async () => {
    if (!pushSupported() || busy) return;
    setBusy(true);
    try {
      const configRes = await fetch('/api/push/subscribe', { cache: 'no-store' });
      const config = (await configRes.json().catch(() => null)) as
        | { configured?: boolean; publicKey?: string | null }
        | null;
      if (!config?.configured || !config.publicKey) {
        toast.error(t('settings.pushUnavailable'));
        return;
      }

      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') {
        toast.info(t('settings.pushPermissionDenied'));
        return;
      }

      const registration = await navigator.serviceWorker.ready;
      const applicationServerKey = urlBase64ToUint8Array(config.publicKey);
      let subscription = await registration.pushManager.getSubscription();

      // A rotated VAPID key leaves the old subscription undeliverable; replace
      // it instead of silently reusing it.
      if (
        subscription &&
        !sameKeyBytes(subscription.options.applicationServerKey, applicationServerKey)
      ) {
        await subscription.unsubscribe().catch(() => undefined);
        subscription = null;
      }

      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      }

      if (!(await saveSubscription(subscription))) {
        throw new Error('save failed');
      }

      setConfigured(true);
      setSubscribed(true);
      toast.success(t('settings.pushEnabled'));
    } catch {
      toast.error(t('settings.pushEnableFailed'));
    } finally {
      setBusy(false);
    }
  }, [busy, saveSubscription, t]);

  const disable = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await fetch('/api/push/subscribe', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        }).catch(() => undefined);
        await subscription.unsubscribe().catch(() => undefined);
      }
      lastSavedRef.current = '';
      setSubscribed(false);
      toast.success(t('settings.pushDisabled'));
    } catch {
      toast.error(t('settings.pushEnableFailed'));
    } finally {
      setBusy(false);
    }
  }, [busy, t]);

  const setQuietHours = useCallback((start: number, end: number) => {
    setQuietStart(start);
    setQuietEnd(end);
    try {
      localStorage.setItem(QUIET_HOURS_KEY, JSON.stringify({ start, end }));
    } catch {
      // Best effort; the choices still apply this session.
    }
  }, []);

  const setPlanReminder = useCallback((enabled: boolean, hour: number) => {
    setPlanReminderEnabled(enabled);
    setPlanReminderHour(hour);
    try {
      localStorage.setItem(PLAN_REMINDER_KEY, JSON.stringify({ enabled, hour }));
    } catch {
      // Best effort; the choice still applies this session.
    }
  }, []);

  const togglePrayer = useCallback((prayer: ReminderPrayerKey, enabled: boolean) => {
    setEnabledPrayers((current) => {
      const next = enabled
        ? REMINDER_PRAYERS.filter(
            (candidate) => candidate === prayer || current.includes(candidate)
          )
        : current.filter((candidate) => candidate !== prayer);
      try {
        localStorage.setItem(ENABLED_PRAYERS_KEY, JSON.stringify(next));
      } catch {
        // Best effort; the choice still applies this session.
      }
      return next;
    });
  }, []);

  // Keep the server's scheduling preferences in step once subscribed. The
  // serialized comparison skips re-sending when unrelated settings change.
  useEffect(() => {
    if (!subscribed) return;
    const key = JSON.stringify(preferences());
    if (key === lastSavedRef.current) return;

    const timer = setTimeout(() => {
      void (async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const subscription = await registration?.pushManager.getSubscription();
        if (subscription) await saveSubscription(subscription);
      })();
    }, 800);
    return () => clearTimeout(timer);
  }, [subscribed, preferences, saveSubscription]);

  return {
    supported,
    configured,
    subscribed,
    permission,
    busy,
    quietStart,
    quietEnd,
    planReminderEnabled,
    planReminderHour,
    enabledPrayers,
    enable,
    disable,
    setQuietHours,
    setPlanReminder,
    togglePrayer,
  };
}
