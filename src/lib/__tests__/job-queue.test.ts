/**
 * Background job queue tests.
 *
 * The singleton is re-imported per test (fresh memory queue), timers are faked
 * so processing ticks and retry backoff are deterministic, and the dynamic
 * handler imports are mocked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  kvEnabled: vi.fn(() => false),
  getCachedJson: vi.fn(),
  setCachedJson: vi.fn(async () => undefined),
  kvDelete: vi.fn(async () => undefined),
  sendEmail: vi.fn(async () => undefined),
  fetchWithCache: vi.fn(async () => undefined),
  cleanupCache: vi.fn(async () => undefined),
  cleanupExpiredSessions: vi.fn(async () => 0),
  flushAnalytics: vi.fn(async () => undefined),
}));

vi.mock('@/lib/kv', () => ({
  kvEnabled: h.kvEnabled,
  getCachedJson: h.getCachedJson,
  setCachedJson: h.setCachedJson,
  kvDelete: h.kvDelete,
}));
vi.mock('@/lib/email', () => ({ sendEmail: h.sendEmail }));
vi.mock('@/lib/fetch-with-failover', () => ({ fetchWithCache: h.fetchWithCache }));
vi.mock('@/lib/cache', () => ({ cleanupCache: h.cleanupCache }));
vi.mock('@/lib/session-utils', () => ({ cleanupExpiredSessions: h.cleanupExpiredSessions }));
vi.mock('@/lib/analytics', () => ({ flushAnalytics: h.flushAnalytics }));

const ORIGINAL_ENV = { ...process.env };

async function load() {
  vi.resetModules();
  return import('@/lib/job-queue');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-15T00:00:00Z'));
  h.kvEnabled.mockReturnValue(false);
  h.getCachedJson.mockReset().mockResolvedValue(null);
  h.setCachedJson.mockReset().mockResolvedValue(undefined);
  vi.clearAllMocks();
});

afterEach(() => {
  vi.useRealTimers();
  process.env = { ...ORIGINAL_ENV };
});

describe('enqueue / getJob / stats', () => {
  it('creates a pending job with defaults', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();
    const id = await queue.enqueue('test', { value: 1 });
    expect(id).toMatch(/^job_\d+_[a-z0-9]+$/);

    const job = await queue.getJob(id);
    expect(job).toMatchObject({
      id,
      type: 'test',
      payload: { value: 1 },
      priority: 'normal',
      status: 'pending',
      attempts: 0,
      maxAttempts: 3,
    });
    expect(await queue.getStats()).toEqual({
      pending: 1,
      running: 0,
      completed: 0,
      failed: 0,
      scheduled: 0,
    });
  });

  it('honours priority and maxAttempts, treating invalid values as defaults', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();

    const custom = await queue.enqueue('a', null, { priority: 'critical', maxAttempts: 7 });
    expect(await queue.getJob(custom)).toMatchObject({ priority: 'critical', maxAttempts: 7 });

    const invalid = await queue.enqueue('b', null, { maxAttempts: 0 });
    expect(await queue.getJob(invalid)).toMatchObject({ maxAttempts: 3 });
  });

  it('classifies future and past scheduledAt values', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();
    const now = Date.now();

    const future = await queue.enqueue('a', null, { scheduledAt: now + 60_000 });
    expect(await queue.getJob(future)).toMatchObject({ status: 'scheduled' });

    const past = await queue.enqueue('b', null, { scheduledAt: now - 60_000 });
    expect(await queue.getJob(past)).toMatchObject({ status: 'pending' });
  });

  it('reads persisted jobs from Redis when it is enabled', async () => {
    const { getJobQueue } = await load();
    h.kvEnabled.mockReturnValue(true);
    h.getCachedJson.mockResolvedValue({ id: 'job-remote', status: 'completed' });

    const queue = getJobQueue();
    expect(await queue.getJob('job-remote')).toEqual({ id: 'job-remote', status: 'completed' });
    expect(h.getCachedJson).toHaveBeenCalledWith('job:job-remote');
  });

  it('persists jobs to Redis when it is enabled', async () => {
    h.kvEnabled.mockReturnValue(true);
    const { getJobQueue } = await load();
    const queue = getJobQueue({ jobTtlMs: 60_000 });

    const id = await queue.enqueue('test', { ok: true });
    expect(h.setCachedJson).toHaveBeenCalledWith(
      `job:${id}`,
      expect.objectContaining({ id, type: 'test', status: 'pending' }),
      60
    );
  });
});

describe('processing', () => {
  it('runs a registered handler and marks the job completed', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();
    const handler = vi.fn(async () => undefined);
    queue.register('work', handler);
    queue.start();

    const id = await queue.enqueue('work', { x: 1 });
    await vi.advanceTimersByTimeAsync(1000);

    expect(handler).toHaveBeenCalledWith({ x: 1 });
    expect(await queue.getJob(id)).toMatchObject({
      status: 'completed',
      attempts: 0,
      completedAt: expect.any(Number),
    });
    expect((await queue.getStats()).completed).toBe(1);
    queue.stop();
  });

  it('retries with backoff before succeeding', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue({ baseRetryDelayMs: 100 });
    const handler = vi.fn().mockRejectedValueOnce(new Error('transient')).mockResolvedValueOnce(undefined);
    queue.register('flaky', handler);
    queue.start();

    const id = await queue.enqueue('flaky', null);
    await vi.advanceTimersByTimeAsync(1000);
    let job = await queue.getJob(id);
    expect(job).toMatchObject({ status: 'pending', attempts: 1 });
    expect(job!.scheduledAt).toBe(Date.now() + 100);

    // The processor polls once per second; the backoff only gates eligibility.
    await vi.advanceTimersByTimeAsync(1000);
    job = await queue.getJob(id);
    expect(job).toMatchObject({ status: 'completed', attempts: 1 });
    expect(handler).toHaveBeenCalledTimes(2);
    queue.stop();
  });

  it('does not retry a pending job before its backoff delay elapsed', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue({ baseRetryDelayMs: 3000 });
    const handler = vi
      .fn()
      .mockRejectedValueOnce(new Error('transient'))
      .mockResolvedValueOnce(undefined);
    queue.register('flaky', handler);
    queue.start();

    await queue.enqueue('flaky', null);
    await vi.advanceTimersByTimeAsync(1000); // attempt 1 fails; backoff 3000
    expect(handler).toHaveBeenCalledTimes(1);

    // Two poll ticks pass; the retry is still scheduled in the future.
    await vi.advanceTimersByTimeAsync(2000);
    expect(handler).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1000); // backoff elapsed
    expect(handler).toHaveBeenCalledTimes(2);
    queue.stop();
  });

  it('fails a job that exhausts maxAttempts and records the error', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue({ baseRetryDelayMs: 100 });
    queue.register('always-fails', async () => {
      throw new Error('boom');
    });
    queue.start();

    const id = await queue.enqueue('always-fails', null, { maxAttempts: 2 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(await queue.getJob(id)).toMatchObject({ status: 'pending', attempts: 1 });

    await vi.advanceTimersByTimeAsync(1000);
    const job = await queue.getJob(id);
    expect(job).toMatchObject({ status: 'failed', attempts: 2, error: 'boom', failedAt: expect.any(Number) });
    queue.stop();
  });

  it('fails jobs with no registered handler', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue({ baseRetryDelayMs: 100, defaultMaxAttempts: 1 });
    queue.start();

    const id = await queue.enqueue('unknown', null);
    await vi.advanceTimersByTimeAsync(1000);

    expect(await queue.getJob(id)).toMatchObject({
      status: 'failed',
      error: 'No handler for job type: unknown',
    });
    queue.stop();
  });

  it('caps the retry delay at maxRetryDelayMs', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue({ baseRetryDelayMs: 100, maxRetryDelayMs: 150 });
    queue.register('flaky', async () => {
      throw new Error('x');
    });
    queue.start();

    const id = await queue.enqueue('flaky', null, { maxAttempts: 5 });
    await vi.advanceTimersByTimeAsync(1000); // attempt 1 → +100
    await vi.advanceTimersByTimeAsync(1000); // attempt 2 → +150 (capped from 200)

    const job = await queue.getJob(id);
    expect(job).toMatchObject({ status: 'pending', attempts: 2 });
    expect(job!.scheduledAt).toBe(Date.now() + 150);
    queue.stop();
  });

  it('does not process while stopped', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();
    const handler = vi.fn(async () => undefined);
    queue.register('work', handler);
    queue.start();
    queue.stop();

    await queue.enqueue('work', null);
    await vi.advanceTimersByTimeAsync(5000);

    expect(handler).not.toHaveBeenCalled();
    expect((await queue.getStats()).pending).toBe(1);
  });

  it('prunes terminal jobs older than the TTL', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue({ jobTtlMs: 1000 });
    queue.register('work', async () => undefined);
    queue.start();

    const first = await queue.enqueue('work', null);
    await vi.advanceTimersByTimeAsync(1000);
    expect((await queue.getJob(first))?.status).toBe('completed');

    await vi.advanceTimersByTimeAsync(2000);
    const second = await queue.enqueue('work', null);
    await vi.advanceTimersByTimeAsync(1000);

    expect(await queue.getJob(first)).toBeNull();
    expect((await queue.getJob(second))?.status).toBe('completed');
    queue.stop();
  });
});

describe('cancelJob', () => {
  it('cancels pending and scheduled jobs, mirroring the record to Redis', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();

    const pending = await queue.enqueue('a', null);
    expect(await queue.cancelJob(pending)).toBe(true);
    expect(await queue.getJob(pending)).toMatchObject({ status: 'failed', error: 'Cancelled' });

    const scheduled = await queue.enqueue('b', null, { scheduledAt: Date.now() + 60_000 });
    expect(await queue.cancelJob(scheduled)).toBe(true);
    expect(h.setCachedJson).toHaveBeenCalledTimes(2);

    const third = await queue.enqueue('c', null);
    expect(await queue.cancelJob('missing')).toBe(false);
    expect(await queue.cancelJob(third)).toBe(true);
  });

  it('refuses to cancel a completed job', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();
    queue.register('work', async () => undefined);
    queue.start();

    const id = await queue.enqueue('work', null);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await queue.cancelJob(id)).toBe(false);
    queue.stop();
  });
});

describe('scheduleRecurring', () => {
  it('waits for the initial delay, then repeats and can be cancelled', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();
    const enqueueSpy = vi.spyOn(queue, 'enqueue');

    const cancel = queue.scheduleRecurring('rec', { n: 1 }, 1000, {
      initialDelayMs: 500,
      priority: 'low',
    });

    await vi.advanceTimersByTimeAsync(499);
    expect(enqueueSpy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(enqueueSpy).toHaveBeenCalledWith('rec', { n: 1 }, { priority: 'low' });

    await vi.advanceTimersByTimeAsync(1000);
    expect(enqueueSpy).toHaveBeenCalledTimes(2);

    cancel();
    await vi.advanceTimersByTimeAsync(5000);
    expect(enqueueSpy).toHaveBeenCalledTimes(2);
  });

  it('fires immediately when no initial delay is given', async () => {
    const { getJobQueue } = await load();
    const queue = getJobQueue();
    const enqueueSpy = vi.spyOn(queue, 'enqueue');
    queue.scheduleRecurring('rec', null, 1000);
    await vi.advanceTimersByTimeAsync(0);
    expect(enqueueSpy).toHaveBeenCalledTimes(1);
  });
});

describe('initializeJobHandlers', () => {
  it('wires every built-in handler to its module', async () => {
    const { getJobQueue, initializeJobHandlers } = await load();
    const queue = getJobQueue();
    await initializeJobHandlers(queue);
    queue.start();

    await queue.enqueue('send-email', { to: 'a@b.co', subject: 'S', html: '<p>x</p>' });
    await queue.enqueue('warm-cache', { urls: ['https://noor.test/api/a', 'https://noor.test/api/b'] });
    await queue.enqueue('cleanup-cache', {});
    await queue.enqueue('cleanup-db', {});
    await queue.enqueue('flush-analytics', { events: [{ name: 'x' }] });
    await vi.advanceTimersByTimeAsync(5000);

    expect(h.sendEmail).toHaveBeenCalledWith('a@b.co', 'S', '<p>x</p>');
    expect(h.fetchWithCache).toHaveBeenCalledTimes(2);
    expect(h.cleanupCache).toHaveBeenCalledTimes(1);
    expect(h.cleanupExpiredSessions).toHaveBeenCalledTimes(1);
    expect(h.flushAnalytics).toHaveBeenCalledWith([{ name: 'x' }]);
    expect((await queue.getStats()).completed).toBe(5);
    queue.stop();
  });

  it('skips cleanup-cache when the cache module throws', async () => {
    h.cleanupCache.mockRejectedValueOnce(new Error('cache unavailable'));
    const { getJobQueue, initializeJobHandlers } = await load();
    const queue = getJobQueue();
    await initializeJobHandlers(queue);
    queue.start();

    await queue.enqueue('cleanup-cache', {});
    await vi.advanceTimersByTimeAsync(1000);

    // The try/catch inside the handler swallows the error and completes.
    expect((await queue.getStats()).completed).toBe(1);
    queue.stop();
  });
});

describe('resolveAppUrl', () => {
  it('passes absolute URLs through unchanged', async () => {
    const { resolveAppUrl } = await load();
    expect(resolveAppUrl('https://example.com/x')).toBe('https://example.com/x');
    expect(resolveAppUrl('http://example.com/x')).toBe('http://example.com/x');
  });

  it('resolves the canonical app URL in priority order', async () => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    delete process.env.NEXTAUTH_URL;
    delete process.env.APP_URL;
    delete process.env.VERCEL_URL;

    const { resolveAppUrl } = await load();
    expect(resolveAppUrl('/api/x')).toBe('http://localhost:3000/api/x');
    expect(resolveAppUrl('api/x')).toBe('http://localhost:3000/api/x');

    process.env.VERCEL_URL = 'noor.vercel.app';
    expect(resolveAppUrl('/api/x')).toBe('https://noor.vercel.app/api/x');

    process.env.APP_URL = 'https://app.test//';
    expect(resolveAppUrl('api/x')).toBe('https://app.test/api/x');

    process.env.NEXTAUTH_URL = 'https://auth.test/';
    expect(resolveAppUrl('/api/x')).toBe('https://auth.test/api/x');

    process.env.NEXT_PUBLIC_SITE_URL = 'https://site.test/';
    expect(resolveAppUrl('/api/x')).toBe('https://site.test/api/x');
  });
});

describe('scheduleDailyCacheWarm', () => {
  it('schedules the warm at the next 03:00 with absolute URLs', async () => {
    // Local time so the 03:00 calculation is timezone-independent.
    vi.setSystemTime(new Date(2026, 5, 15, 1, 0, 0));
    const { getJobQueue, scheduleDailyCacheWarm } = await load();
    process.env.APP_URL = 'https://noor.test';
    const queue = getJobQueue();
    const spy = vi.spyOn(queue, 'scheduleRecurring');

    scheduleDailyCacheWarm(queue);

    expect(spy).toHaveBeenCalledWith(
      'warm-cache',
      {
        urls: [
          'https://noor.test/api/prayer-times',
          'https://noor.test/api/quran/surah',
          'https://noor.test/api/editions',
          'https://noor.test/api/verse-of-the-day',
        ],
      },
      24 * 60 * 60 * 1000,
      { priority: 'low', initialDelayMs: expect.any(Number) }
    );
    const options = spy.mock.calls[0][3] as { initialDelayMs: number };
    // 01:00 → next 03:00 is two hours away.
    expect(options.initialDelayMs).toBe(2 * 60 * 60 * 1000);
  });
});
