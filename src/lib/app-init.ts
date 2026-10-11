/**
 * App Initialization (runs on server startup)
 *
 * Initializes background job queue with default handlers and scheduled jobs.
 * Runs once per process in production, or on each hot-reload in development.
 */

import { getJobQueue, initializeJobHandlers, scheduleDailyCacheWarm } from '@/lib/job-queue';

let initialized = false;

export async function initializeApp() {
  if (initialized) return;
  initialized = true;

  const queue = getJobQueue();
  await initializeJobHandlers(queue);

  // Start the queue processor
  queue.start();

  // Schedule daily cache warming at 3 AM
  scheduleDailyCacheWarm(queue);

  // Schedule daily DB cleanup at 4 AM
  const queue2 = getJobQueue();
  queue2.scheduleRecurring('cleanup-db', {}, 24 * 60 * 60 * 1000, { priority: 'low' });

  // Schedule daily analytics flush every 6 hours
  queue.scheduleRecurring('flush-analytics', { events: [] }, 6 * 60 * 60 * 1000, { priority: 'low' });

  console.log('[init] Background job queue started with scheduled tasks');
}

/** For use in API routes that need to ensure initialization */
export async function ensureInitialized() {
  if (!initialized) {
    await initializeApp();
  }
}