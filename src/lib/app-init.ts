/**
 * App Initialization (runs on server startup via instrumentation.ts register()).
 *
 * Initializes the background job queue with default handlers and scheduled jobs.
 * Runs once per process in production, or on each hot-reload in development.
 */

import { getJobQueue, initializeJobHandlers, scheduleDailyCacheWarm } from '@/lib/job-queue';
import { pushConfigured } from '@/lib/push-config';
import { createLogger } from '@/lib/logger';

const log = createLogger('app-init');

let initPromise: Promise<void> | null = null;

export async function initializeApp(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const queue = getJobQueue();
    await initializeJobHandlers(queue);

    // Start the queue processor
    queue.start();

    // Schedule daily cache warming at 3 AM
    scheduleDailyCacheWarm(queue);

    // Schedule daily DB cleanup at 4 AM
    const cleanupQueue = getJobQueue();
    cleanupQueue.scheduleRecurring('cleanup-db', {}, 24 * 60 * 60 * 1000, { priority: 'low' });

    // Schedule daily analytics flush every 6 hours
    queue.scheduleRecurring('flush-analytics', { events: [] }, 6 * 60 * 60 * 1000, { priority: 'low' });

    // Prayer reminders: one pass every 5 minutes (self-hosted long-running
    // server). Serverless targets use the secret-protected dispatch endpoint.
    if (pushConfigured()) {
      queue.scheduleRecurring('push-dispatch', {}, 5 * 60 * 1000, {
        priority: 'low',
        initialDelayMs: 30_000,
      });
    }

    log.info('background job queue started with scheduled tasks');
  })().catch((err) => {
    // A failed init must be retryable, not cached as a rejected promise (F055).
    initPromise = null;
    log.error('app init failed', { error: err });
    throw err;
  });

  return initPromise;
}

/** For use in API routes that need to ensure initialization */
export async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    await initializeApp();
  } else {
    await initPromise;
  }
}
