import { describe, expect, it } from 'vitest';
import { createSemaphore } from '@/lib/upstream-semaphore';

describe('createSemaphore', () => {
  it('rejects an invalid limit', () => {
    expect(() => createSemaphore(0)).toThrow(RangeError);
    expect(() => createSemaphore(1.5)).toThrow(RangeError);
  });

  it('grants up to the limit immediately and queues the rest', async () => {
    const semaphore = createSemaphore(2);
    const releaseA = await semaphore.acquire();
    const releaseB = await semaphore.acquire();

    expect(semaphore.active).toBe(2);
    expect(semaphore.pending).toBe(0);

    let thirdGranted = false;
    const third = semaphore.acquire().then((release) => {
      thirdGranted = true;
      return release;
    });

    expect(semaphore.pending).toBe(1);
    expect(thirdGranted).toBe(false);

    releaseA();
    const releaseC = await third;
    expect(thirdGranted).toBe(true);
    expect(semaphore.active).toBe(2);
    expect(semaphore.pending).toBe(0);

    releaseB();
    releaseC();
    expect(semaphore.active).toBe(0);
  });

  it('hands freed slots to waiters in FIFO order', async () => {
    const semaphore = createSemaphore(1);
    const releaseFirst = await semaphore.acquire();

    const order: string[] = [];
    const second = semaphore.acquire().then((release) => {
      order.push('second');
      return release;
    });
    const third = semaphore.acquire().then((release) => {
      order.push('third');
      return release;
    });

    releaseFirst();
    const releaseSecond = await second;
    expect(order).toEqual(['second']);
    releaseSecond();
    const releaseThird = await third;
    expect(order).toEqual(['second', 'third']);
    releaseThird();
    expect(semaphore.active).toBe(0);
  });

  it('removes an aborted waiter without leaking its slot', async () => {
    const semaphore = createSemaphore(1);
    const releaseHolder = await semaphore.acquire();

    const controller = new AbortController();
    const queued = semaphore.acquire(controller.signal);
    expect(semaphore.pending).toBe(1);

    controller.abort();
    await expect(queued).rejects.toMatchObject({ name: 'AbortError' });
    expect(semaphore.pending).toBe(0);

    // The abort must not consume the holder's slot or a future grant.
    releaseHolder();
    expect(semaphore.active).toBe(0);
    const releaseNext = await semaphore.acquire();
    expect(semaphore.active).toBe(1);
    releaseNext();
    expect(semaphore.active).toBe(0);
  });

  it('rejects immediately when the signal is already aborted', async () => {
    const semaphore = createSemaphore(1);
    const controller = new AbortController();
    controller.abort();

    await expect(semaphore.acquire(controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(semaphore.active).toBe(0);
    expect(semaphore.pending).toBe(0);
  });

  it('ignores repeated release calls', async () => {
    const semaphore = createSemaphore(1);
    const release = await semaphore.acquire();

    release();
    release();

    expect(semaphore.active).toBe(0);
    const releaseAgain = await semaphore.acquire();
    expect(semaphore.active).toBe(1);
    releaseAgain();
  });
});
