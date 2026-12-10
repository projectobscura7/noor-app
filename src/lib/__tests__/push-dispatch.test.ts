import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  pushConfigured: vi.fn(() => true),
  featureEnabled: true,
  readingPlansEnabled: true,
  sendPushNotification: vi.fn(
    async (
      _subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
      _payload: string
    ): Promise<'sent' | 'gone' | 'failed'> => 'sent'
  ),
  planPushReminders: vi.fn(),
  findMany: vi.fn(async () => [] as unknown[]),
  findPlan: vi.fn(async () => null as unknown),
  update: vi.fn(async (_args: { where: { id: string }; data: unknown }) => ({})),
  updateMany: vi.fn(async (_args: unknown) => ({ count: 0 })),
  deleteMany: vi.fn(async () => ({ count: 1 })),
  claimCreate: vi.fn(async (_args: unknown) => ({})),
  claimDeleteMany: vi.fn(async (_args: unknown) => ({ count: 0 })),
}));

vi.mock('@/lib/push-config', () => ({
  pushConfigured: mocks.pushConfigured,
}));

vi.mock('@/lib/feature-flags-server', () => ({
  isFeatureEnabled: vi.fn(async (key: string) =>
    key === 'reading_plans' ? mocks.readingPlansEnabled : mocks.featureEnabled
  ),
}));

vi.mock('@/lib/push-transport', () => ({
  sendPushNotification: mocks.sendPushNotification,
}));

vi.mock('@/lib/push-scheduler', () => ({
  planPushReminders: mocks.planPushReminders,
  PLAN_REMINDER_KEY: 'plan',
}));

vi.mock('@/lib/db', () => ({
  db: {
    pushSubscription: {
      findMany: mocks.findMany,
      update: mocks.update,
      updateMany: mocks.updateMany,
      deleteMany: mocks.deleteMany,
    },
    pushSendClaim: {
      create: mocks.claimCreate,
      deleteMany: mocks.claimDeleteMany,
    },
    readingPlan: {
      findUnique: mocks.findPlan,
    },
  },
}));

import { dispatchDuePushReminders } from '@/lib/push-dispatch';

function subscriptionRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'sub-1',
    userId: null as string | null,
    endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
    p256dh: 'p256dh-key',
    auth: 'auth-key',
    timezone: 'UTC',
    latitude: 41.7,
    longitude: 44.8,
    methodId: 'mwl',
    asrMethod: "Shafi'i",
    quietStart: 22,
    quietEnd: 6,
    reminders: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'],
    planReminderEnabled: false,
    planReminderHour: 20,
    locale: 'en',
    lastSentDate: null as string | null,
    sentToday: [] as string[],
    ...overrides,
  };
}

const DUE_PLAN = {
  dateKey: '2026-12-09',
  send: ['fajr'],
  quiet: [],
  sendPlan: false,
  quietPlan: false,
};

beforeEach(() => {
  mocks.pushConfigured.mockReturnValue(true);
  mocks.featureEnabled = true;
  mocks.readingPlansEnabled = true;
  mocks.sendPushNotification.mockResolvedValue('sent');
  mocks.planPushReminders.mockReturnValue(DUE_PLAN);
  mocks.findMany.mockResolvedValue([subscriptionRow()]);
  mocks.findPlan.mockReset().mockResolvedValue(null);
  mocks.update.mockClear();
  mocks.updateMany.mockClear();
  mocks.deleteMany.mockClear();
  mocks.claimCreate.mockReset().mockResolvedValue({});
  mocks.claimDeleteMany.mockReset().mockResolvedValue({ count: 0 });
});

describe('dispatchDuePushReminders', () => {
  it('is a no-op when VAPID is not configured', async () => {
    mocks.pushConfigured.mockReturnValue(false);

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ configured: false, scanned: 0, sent: 0 });
    expect(mocks.findMany).not.toHaveBeenCalled();
  });

  it('is a no-op when the push_reminders feature flag is off', async () => {
    mocks.featureEnabled = false;

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ configured: false, scanned: 0, sent: 0 });
    expect(mocks.findMany).not.toHaveBeenCalled();
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
  });

  it('sends a due prayer and records it as handled', async () => {
    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ configured: true, scanned: 1, sent: 1, failed: 0 });
    expect(mocks.sendPushNotification).toHaveBeenCalledTimes(1);

    const [subscription, payload] = mocks.sendPushNotification.mock.calls[0];
    expect(subscription).toEqual({
      endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    });
    expect(JSON.parse(payload as string)).toEqual({
      title: 'Noor · Fajr',
      body: "It's time for Fajr prayer.",
      url: '/en/prayer-times',
      tag: 'prayer-2026-12-09-fajr',
    });

    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: ['fajr'] },
    });
  });

  it('marks quiet-hour prayers as handled without sending', async () => {
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-09',
      send: [],
      quiet: ['fajr'],
    });

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ sent: 0, skipped: 1 });
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: ['fajr'] },
    });
  });

  it('resets the handled set on a new local day even with nothing due', async () => {
    mocks.planPushReminders.mockReturnValue({ dateKey: '2026-12-09', send: [], quiet: [] });
    mocks.findMany.mockResolvedValue([
      subscriptionRow({ lastSentDate: '2026-12-08', sentToday: ['isha'] }),
    ]);

    await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: [] },
    });
  });

  it('prunes a subscription the push service reports as gone', async () => {
    mocks.sendPushNotification.mockResolvedValue('gone');

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ removed: 1, sent: 0 });
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { id: 'sub-1' } });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('leaves a failed send unmarked so the next run retries', async () => {
    mocks.sendPushNotification.mockResolvedValue('failed');

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ failed: 1, sent: 0 });
    // The date may still be recorded, but the failed prayer is not marked as
    // handled, so the next run inside the window retries it.
    const update = mocks.update.mock.calls[0]?.[0] as
      | { data?: { sentToday?: string[] } }
      | undefined;
    expect(update?.data?.sentToday ?? []).not.toContain('fajr');
  });

  it('skips subscriptions with an invalid timezone', async () => {
    mocks.planPushReminders.mockReturnValue({ dateKey: null, send: [], quiet: [] });

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result.scanned).toBe(1);
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('uses the localized copy for the subscription locale', async () => {
    mocks.findMany.mockResolvedValue([subscriptionRow({ locale: 'ru' })]);

    await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    const payload = JSON.parse(mocks.sendPushNotification.mock.calls[0][1] as string);
    expect(payload).toMatchObject({
      title: 'Noor · Фаджр',
      body: 'Время молитвы Фаджр.',
      url: '/ru/prayer-times',
    });
  });

  it('sends the daily reading-plan reminder for a signed-in user with an active plan', async () => {
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-09',
      send: [],
      quiet: [],
      sendPlan: true,
      quietPlan: false,
    });
    mocks.findMany.mockResolvedValue([
      subscriptionRow({ userId: 'user-1', planReminderEnabled: true }),
    ]);
    mocks.findPlan.mockResolvedValue({
      planDays: 30,
      endedAt: null,
      completedDays: [1, 2],
    });

    const result = await dispatchDuePushReminders(new Date('2026-12-09T20:00:00Z'));

    expect(result.sent).toBe(1);
    expect(mocks.findPlan).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    const payload = JSON.parse(mocks.sendPushNotification.mock.calls[0][1] as string);
    expect(payload).toEqual({
      title: 'Noor · Reading plan',
      body: 'Continue your Quran reading plan — Day 3 of 30.',
      url: '/en/prayer-times',
      tag: 'plan-2026-12-09',
    });
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: ['plan'] },
    });
  });

  it('marks the plan slot handled without sending when no active plan exists', async () => {
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-09',
      send: [],
      quiet: [],
      sendPlan: true,
      quietPlan: false,
    });
    mocks.findMany.mockResolvedValue([subscriptionRow({ userId: 'user-1' })]);
    mocks.findPlan.mockResolvedValue({
      planDays: 30,
      endedAt: new Date('2026-12-08T00:00:00Z'),
      completedDays: [1],
    });

    await dispatchDuePushReminders(new Date('2026-12-09T20:00:00Z'));

    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: ['plan'] },
    });
  });

  it('skips plan reminders for anonymous subscriptions', async () => {
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-09',
      send: [],
      quiet: [],
      sendPlan: true,
      quietPlan: false,
    });

    await dispatchDuePushReminders(new Date('2026-12-09T20:00:00Z'));

    expect(mocks.findPlan).not.toHaveBeenCalled();
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: ['plan'] },
    });
  });

  it('marks a quiet-hours plan reminder as handled', async () => {
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-09',
      send: [],
      quiet: [],
      sendPlan: false,
      quietPlan: true,
    });

    const result = await dispatchDuePushReminders(new Date('2026-12-09T20:00:00Z'));

    expect(result.skipped).toBe(1);
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: ['plan'] },
    });
  });

  it('prunes a stored endpoint outside the push-service allowlist', async () => {
    mocks.findMany.mockResolvedValue([
      subscriptionRow({ endpoint: 'https://evil.example/push' }),
    ]);

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ scanned: 1, removed: 1, sent: 0 });
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { id: 'sub-1' } });
  });

  it('does not send a plan reminder while reading_plans is disabled', async () => {
    mocks.readingPlansEnabled = false;
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-09',
      send: [],
      quiet: [],
      sendPlan: true,
      quietPlan: false,
    });
    mocks.findMany.mockResolvedValue([
      subscriptionRow({ userId: 'user-1', planReminderEnabled: true }),
    ]);

    const result = await dispatchDuePushReminders(new Date('2026-12-09T20:00:00Z'));

    expect(result.sent).toBe(0);
    expect(mocks.findPlan).not.toHaveBeenCalled();
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-09', sentToday: ['plan'] },
    });
  });

  it('claims each reminder before sending and keeps the claim on success', async () => {
    await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(mocks.claimCreate).toHaveBeenCalledWith({
      data: { subscriptionId: 'sub-1', dateKey: '2026-12-09', kind: 'fajr' },
    });
    // A successful claim is kept for the retention window; only the expired
    // claim sweep deletes anything.
    expect(mocks.claimDeleteMany).toHaveBeenCalledTimes(1);
    expect(mocks.claimDeleteMany.mock.calls[0][0]).toEqual({
      where: { createdAt: { lt: expect.any(Date) } },
    });
  });

  it('skips a reminder another pass has already claimed without overwriting its state', async () => {
    mocks.claimCreate.mockRejectedValue({ code: 'P2002' });

    const result = await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(result).toMatchObject({ scanned: 1, sent: 0, failed: 0 });
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('releases the claim when the send fails so a later pass retries', async () => {
    mocks.sendPushNotification.mockResolvedValue('failed');

    await dispatchDuePushReminders(new Date('2026-12-09T05:00:00Z'));

    expect(mocks.claimDeleteMany).toHaveBeenCalledWith({
      where: { subscriptionId: 'sub-1', dateKey: '2026-12-09', kind: 'fajr' },
    });
  });

  it('scans least-recently dispatched subscriptions first and advances the cursor', async () => {
    const now = new Date('2026-12-09T05:00:00Z');
    mocks.findMany.mockResolvedValue([
      subscriptionRow({ id: 'sub-1' }),
      subscriptionRow({ id: 'sub-2' }),
    ]);

    await dispatchDuePushReminders(now);

    expect(mocks.findMany).toHaveBeenCalledWith({
      take: 500,
      orderBy: [{ lastDispatchedAt: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }],
    });
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['sub-1', 'sub-2'] } },
      data: { lastDispatchedAt: now },
    });
  });

  it('prunes claims past the retention window each pass', async () => {
    const now = new Date('2026-12-09T05:00:00Z');

    await dispatchDuePushReminders(now);

    const where = (
      mocks.claimDeleteMany.mock.calls[0][0] as { where: { createdAt: { lt: Date } } }
    ).where;
    const ageMs = now.getTime() - where.createdAt.lt.getTime();
    expect(ageMs).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('sends a reminder that crossed midnight under the previous date key', async () => {
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-10',
      send: [],
      quiet: [],
      sendPlan: false,
      quietPlan: false,
      previousDateKey: '2026-12-09',
      lateSend: ['isha'],
      lateQuiet: [],
    });

    const result = await dispatchDuePushReminders(new Date('2026-12-10T00:03:00Z'));

    expect(result.sent).toBe(1);
    expect(mocks.claimCreate).toHaveBeenCalledWith({
      data: { subscriptionId: 'sub-1', dateKey: '2026-12-09', kind: 'isha' },
    });
    const payload = JSON.parse(mocks.sendPushNotification.mock.calls[0][1] as string);
    expect(payload.tag).toBe('prayer-2026-12-09-isha');
    // The new day's state is independent of the late reminder.
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: 'sub-1' },
      data: { lastSentDate: '2026-12-10', sentToday: [] },
    });
  });

  it('marks a quiet late reminder handled with a claim and no send', async () => {
    mocks.planPushReminders.mockReturnValue({
      dateKey: '2026-12-10',
      send: [],
      quiet: [],
      sendPlan: false,
      quietPlan: false,
      previousDateKey: '2026-12-09',
      lateSend: [],
      lateQuiet: ['isha'],
    });

    const result = await dispatchDuePushReminders(new Date('2026-12-10T00:03:00Z'));

    expect(result.skipped).toBe(1);
    expect(result.sent).toBe(0);
    expect(mocks.sendPushNotification).not.toHaveBeenCalled();
    expect(mocks.claimCreate).toHaveBeenCalledWith({
      data: { subscriptionId: 'sub-1', dateKey: '2026-12-09', kind: 'isha' },
    });
  });
});
