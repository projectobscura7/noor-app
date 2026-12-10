import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env.VAPID_PUBLIC_KEY = 'test-public-key';
  process.env.VAPID_PRIVATE_KEY = 'test-private-key';
  process.env.VAPID_SUBJECT = 'mailto:test@example.com';
});

const webpushMock = vi.hoisted(() => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(async () => undefined),
}));

vi.mock('web-push', () => ({ default: webpushMock }));

const SUBSCRIPTION = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/test-endpoint',
  keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
};

/** Each test gets a fresh module so the one-time VAPID setup runs again. */
async function loadTransport() {
  vi.resetModules();
  return import('@/lib/push-transport');
}

beforeEach(() => {
  webpushMock.setVapidDetails.mockReset();
  webpushMock.sendNotification.mockReset().mockResolvedValue(undefined);
});

describe('sendPushNotification', () => {
  it('configures VAPID once and sends with a TTL and a bounded timeout', async () => {
    const { sendPushNotification } = await loadTransport();

    await expect(sendPushNotification(SUBSCRIPTION, 'payload')).resolves.toBe('sent');

    expect(webpushMock.setVapidDetails).toHaveBeenCalledWith(
      'mailto:test@example.com',
      'test-public-key',
      'test-private-key'
    );
    expect(webpushMock.sendNotification).toHaveBeenCalledWith(SUBSCRIPTION, 'payload', {
      TTL: 3600,
      timeout: 10_000,
    });
  });

  it('accepts a custom timeout', async () => {
    const { sendPushNotification } = await loadTransport();

    await sendPushNotification(SUBSCRIPTION, 'payload', { timeoutMs: 2500 });

    expect(webpushMock.sendNotification).toHaveBeenCalledWith(SUBSCRIPTION, 'payload', {
      TTL: 3600,
      timeout: 2500,
    });
  });

  it('reports 404/410 as gone so dead subscriptions are pruned', async () => {
    const { sendPushNotification } = await loadTransport();

    webpushMock.sendNotification.mockRejectedValueOnce({ statusCode: 410 });
    await expect(sendPushNotification(SUBSCRIPTION, 'payload')).resolves.toBe('gone');

    webpushMock.sendNotification.mockRejectedValueOnce({ statusCode: 404 });
    await expect(sendPushNotification(SUBSCRIPTION, 'payload')).resolves.toBe('gone');
  });

  it('reports other failures without throwing', async () => {
    const { sendPushNotification } = await loadTransport();

    webpushMock.sendNotification.mockRejectedValueOnce(new Error('timeout'));
    await expect(sendPushNotification(SUBSCRIPTION, 'payload')).resolves.toBe('failed');
  });

  it('turns an invalid VAPID configuration into a failed send, not a crash', async () => {
    webpushMock.setVapidDetails.mockImplementationOnce(() => {
      throw new Error('invalid key');
    });
    const { sendPushNotification } = await loadTransport();

    await expect(sendPushNotification(SUBSCRIPTION, 'payload')).resolves.toBe('failed');
    expect(webpushMock.sendNotification).not.toHaveBeenCalled();
  });
});
