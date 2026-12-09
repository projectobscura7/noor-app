/**
 * A tiny FIFO counting semaphore for bounding process-wide upstream fetches.
 *
 * The audio-bundle route caps each request at 12 workers, but rate limiting
 * is per IP: many clients can still open bundles at once. A module-level
 * semaphore shared by every request keeps the aggregate number of open
 * upstream audio streams bounded regardless of how many bundles are live.
 *
 * `acquire()` resolves with an idempotent `release()`. When a signal is
 * passed and aborts while queued, the waiter is removed and the promise
 * rejects with an `AbortError`, so a disconnected client never holds a slot.
 */

export interface UpstreamSemaphore {
  readonly limit: number;
  readonly active: number;
  readonly pending: number;
  acquire(signal?: AbortSignal): Promise<() => void>;
}

interface Waiter {
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
}

function abortError(): Error {
  const error = new Error('The operation was aborted');
  error.name = 'AbortError';
  return error;
}

export function createSemaphore(limit: number): UpstreamSemaphore {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('Semaphore limit must be a positive integer');
  }

  let active = 0;
  const queue: Waiter[] = [];

  function makeRelease(): () => void {
    let released = false;
    return () => {
      if (released) return;
      released = true;
      active--;

      // Hand the freed slot to the oldest waiter without touching `active`
      // for more than a tick, keeping the invariant active <= limit.
      const next = queue.shift();
      if (next) {
        if (next.onAbort) next.signal?.removeEventListener('abort', next.onAbort);
        active++;
        next.resolve(makeRelease());
      }
    };
  }

  return {
    limit,
    get active() {
      return active;
    },
    get pending() {
      return queue.length;
    },

    acquire(signal?: AbortSignal): Promise<() => void> {
      if (signal?.aborted) return Promise.reject(abortError());

      return new Promise<() => void>((resolve, reject) => {
        if (active < limit && queue.length === 0) {
          active++;
          resolve(makeRelease());
          return;
        }

        const waiter: Waiter = { resolve, reject };
        if (signal) {
          waiter.signal = signal;
          waiter.onAbort = () => {
            const index = queue.indexOf(waiter);
            if (index !== -1) queue.splice(index, 1);
            reject(abortError());
          };
          signal.addEventListener('abort', waiter.onAbort, { once: true });
        }
        queue.push(waiter);
      });
    },
  };
}
