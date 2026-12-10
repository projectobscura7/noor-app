/**
 * Service-worker push handlers.
 *
 * The browser cannot be made to accept a real Push subscription in automation
 * (Chrome refuses FCM registration for automated profiles), so the worker is
 * loaded into a sandbox with a fake `self` and its `push`/`notificationclick`
 * handlers are dispatched directly.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

interface SwEvent {
  waitUntil: (promise: Promise<unknown>) => void;
}

interface PushEvent extends SwEvent {
  data: { json: () => unknown } | null;
}

interface NotificationClickEvent extends SwEvent {
  notification: { close: () => void; data?: { url?: string } };
}

type PushHandler = (event: PushEvent) => void;
type ClickHandler = (event: NotificationClickEvent) => void;

interface FakeSelf {
  addEventListener: (type: string, handler: (...args: never[]) => void) => void;
  registration: { showNotification: Mock };
  clients: {
    matchAll: Mock;
    openWindow: Mock;
    claim: Mock;
  };
  location: { origin: string };
}

function loadServiceWorker() {
  const handlers: Record<string, (...args: never[]) => void> = {
    push: () => undefined,
    notificationclick: () => undefined,
  };

  const fakeSelf: FakeSelf = {
    addEventListener: (type, handler) => {
      handlers[type] = handler;
    },
    registration: { showNotification: vi.fn(async () => undefined) },
    clients: {
      matchAll: vi.fn(async () => [] as unknown[]),
      openWindow: vi.fn(async () => null),
      claim: vi.fn(async () => undefined),
    },
    location: { origin: 'https://noor.example' },
  };

  const source = readFileSync(join(process.cwd(), 'public', 'sw.js'), 'utf8');
  new Function('self', source)(fakeSelf);

  const push = handlers.push as unknown as PushHandler;
  const notificationclick = handlers.notificationclick as unknown as ClickHandler;

  async function dispatchPush(data: PushEvent['data']): Promise<void> {
    const pending: Promise<unknown>[] = [];
    push({ data, waitUntil: (promise) => pending.push(promise) });
    await Promise.all(pending);
  }

  async function dispatchClick(
    event: Omit<NotificationClickEvent, 'waitUntil'>
  ): Promise<void> {
    const pending: Promise<unknown>[] = [];
    notificationclick({ ...event, waitUntil: (promise) => pending.push(promise) });
    await Promise.all(pending);
  }

  return { fakeSelf, dispatchPush, dispatchClick };
}

let sw: ReturnType<typeof loadServiceWorker>;

beforeEach(() => {
  sw = loadServiceWorker();
});

describe('service worker push', () => {
  it('shows the notification from the push payload', async () => {
    await sw.dispatchPush({
      json: () => ({
        title: 'Noor · Fajr',
        body: "It's time for Fajr prayer.",
        url: '/ru/prayer-times',
        tag: 'prayer-2026-12-09-fajr',
      }),
    });

    expect(sw.fakeSelf.registration.showNotification).toHaveBeenCalledWith('Noor · Fajr', {
      body: "It's time for Fajr prayer.",
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: 'prayer-2026-12-09-fajr',
      data: { url: '/ru/prayer-times' },
    });
  });

  it('falls back to defaults for an empty payload', async () => {
    await sw.dispatchPush(null);

    expect(sw.fakeSelf.registration.showNotification).toHaveBeenCalledWith(
      'Noor',
      expect.objectContaining({
        body: '',
        tag: 'noor-prayer',
        data: { url: '/en/prayer-times' },
      })
    );
  });

  it('falls back to defaults for a malformed payload', async () => {
    await sw.dispatchPush({
      json: () => {
        throw new Error('not json');
      },
    });

    expect(sw.fakeSelf.registration.showNotification).toHaveBeenCalledWith(
      'Noor',
      expect.objectContaining({ tag: 'noor-prayer' })
    );
  });
});

describe('service worker notification click', () => {
  it('opens the notification target when no window exists', async () => {
    const close = vi.fn();

    await sw.dispatchClick({
      notification: { close, data: { url: '/en/prayer-times' } },
    });

    expect(close).toHaveBeenCalled();
    expect(sw.fakeSelf.clients.openWindow).toHaveBeenCalledWith(
      'https://noor.example/en/prayer-times'
    );
  });

  it('navigates an existing focused window', async () => {
    const navigate = vi.fn(async () => undefined);
    const focus = vi.fn(async () => undefined);
    sw.fakeSelf.clients.matchAll.mockResolvedValue([
      { url: 'https://noor.example/en/quran', focused: true, navigate, focus },
    ]);

    await sw.dispatchClick({
      notification: { close: vi.fn(), data: { url: '/en/prayer-times' } },
    });

    expect(navigate).toHaveBeenCalledWith('https://noor.example/en/prayer-times');
    expect(focus).toHaveBeenCalled();
    expect(sw.fakeSelf.clients.openWindow).not.toHaveBeenCalled();
  });

  it('focuses a window already on the target URL', async () => {
    const focus = vi.fn(async () => undefined);
    sw.fakeSelf.clients.matchAll.mockResolvedValue([
      { url: 'https://noor.example/en/prayer-times', focus },
    ]);

    await sw.dispatchClick({
      notification: { close: vi.fn(), data: { url: '/en/prayer-times' } },
    });

    expect(focus).toHaveBeenCalled();
    expect(sw.fakeSelf.clients.openWindow).not.toHaveBeenCalled();
  });

  it('ignores cross-origin targets', async () => {
    await sw.dispatchClick({
      notification: { close: vi.fn(), data: { url: 'https://evil.example/phish' } },
    });

    expect(sw.fakeSelf.clients.openWindow).not.toHaveBeenCalled();
  });
});
