/**
 * Background Job Queue System (Phase: Background Jobs)
 *
 * Lightweight job queue with:
 * - In-memory queue (dev/fallback)
 * - Optional Upstash Redis backend (production)
 * - Job retries with exponential backoff
 * - Priority levels
 * - Scheduled jobs (cron-like)
 * - Job persistence for recovery
 */

import { kvEnabled, getCachedJson, setCachedJson, kvDelete } from './kv';
import { getAppUrl } from './env';

export type JobPriority = 'low' | 'normal' | 'high' | 'critical';

export interface Job<T = unknown> {
  id: string;
  type: string;
  payload: T;
  priority: JobPriority;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'scheduled';
  attempts: number;
  maxAttempts: number;
  scheduledAt?: number; // Unix ms, for delayed jobs
  startedAt?: number;
  completedAt?: number;
  failedAt?: number;
  error?: string;
  createdAt: number;
}

export interface JobQueueConfig {
  concurrency: number;
  defaultMaxAttempts: number;
  baseRetryDelayMs: number;
  maxRetryDelayMs: number;
  jobTtlMs: number; // How long to keep completed/failed jobs
}

const DEFAULT_CONFIG: JobQueueConfig = {
  concurrency: 3,
  defaultMaxAttempts: 3,
  baseRetryDelayMs: 1000,
  maxRetryDelayMs: 60000,
  jobTtlMs: 7 * 24 * 60 * 60 * 1000, // 7 days
};

type JobHandler<T = unknown> = (payload: T) => Promise<void>;

class JobQueue {
  private config: JobQueueConfig;
  private handlers = new Map<string, JobHandler>();
  private memoryQueue: Job[] = [];
  private running = 0;
  private processing = false;
  private pollInterval: ReturnType<typeof setInterval> | null = null;

  constructor(config: Partial<JobQueueConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /** Register a job handler */
  register<T>(type: string, handler: JobHandler<T>) {
    this.handlers.set(type, handler as JobHandler);
  }

  /** Add a job to the queue */
  async enqueue<T>(type: string, payload: T, options: {
    priority?: JobPriority;
    maxAttempts?: number;
    scheduledAt?: number; // Delay execution
  } = {}): Promise<string> {
    const maxAttempts = Number.isFinite(options.maxAttempts) && (options.maxAttempts as number) > 0
      ? (options.maxAttempts as number)
      : this.config.defaultMaxAttempts;
    const job: Job<T> = {
      id: `job_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      type,
      payload,
      priority: options.priority ?? 'normal',
      status: options.scheduledAt && options.scheduledAt > Date.now() ? 'scheduled' : 'pending',
      attempts: 0,
      maxAttempts,
      scheduledAt: options.scheduledAt,
      createdAt: Date.now(),
    };

    // The in-memory queue is ALWAYS the processing source of truth.
    // When Redis is enabled the job is additionally persisted as a backup
    // record — previously jobs were persisted to Redis and never processed
    // (docs/BACKEND-AUDIT-2026-11.md F002), orphaning all scheduled work.
    this.memoryQueue.push(job);
    this.memoryQueue.sort((a, b) => this.compareJobs(a, b));
    if (kvEnabled()) {
      await this.persistJob(job);
    }

    this.scheduleProcessing();
    return job.id;
  }

  /**
   * Schedule a recurring job (cron-like).
   *
   * `initialDelayMs` delays the FIRST run; without it the job fires
   * immediately. Previously this always ran on boot, so a daily 3 AM cache
   * warm also ran at every startup.
   */
  scheduleRecurring(
    type: string,
    payload: unknown,
    cronMs: number,
    options: { priority?: JobPriority; initialDelayMs?: number } = {}
  ) {
    const run = async () => {
      await this.enqueue(type, payload, { priority: options.priority });
    };

    // Self-rescheduling timeout so the cadence stays anchored to the first run
    // (a setInterval started now would fire 24h after boot, not 24h after 3 AM).
    let timer: ReturnType<typeof setTimeout>;
    const scheduleNext = (ms: number) => {
      timer = setTimeout(async () => {
        try {
          await run();
        } finally {
          scheduleNext(cronMs);
        }
      }, ms);
    };

    scheduleNext(options.initialDelayMs && options.initialDelayMs > 0 ? options.initialDelayMs : 0);
    return () => clearTimeout(timer);
  }

  /** Get job status */
  async getJob(id: string): Promise<Job | null> {
    if (kvEnabled()) {
      const data = await getCachedJson<Job>(`job:${id}`);
      return data;
    }
    return this.memoryQueue.find(j => j.id === id) ?? null;
  }

  /** Cancel a pending/scheduled job. Memory is the source of truth in both modes. */
  async cancelJob(id: string): Promise<boolean> {
    const idx = this.memoryQueue.findIndex(j => j.id === id);
    if (
      idx >= 0 &&
      (this.memoryQueue[idx].status === 'pending' || this.memoryQueue[idx].status === 'scheduled')
    ) {
      this.memoryQueue[idx].status = 'failed';
      this.memoryQueue[idx].error = 'Cancelled';
      // Mirror the cancellation to Redis (the record was persisted by enqueue).
      await this.persistJob(this.memoryQueue[idx]);
      return true;
    }
    return false;
  }

  /** Get queue stats */
  async getStats(): Promise<{
    pending: number;
    running: number;
    completed: number;
    failed: number;
    scheduled: number;
  }> {
    // Memory queue is the source of truth in both modes; Redis is a backup
    // mirror of job records (see enqueue()).
    const jobs = this.memoryQueue;
    return {
      pending: jobs.filter(j => j.status === 'pending').length,
      running: jobs.filter(j => j.status === 'running').length,
      completed: jobs.filter(j => j.status === 'completed').length,
      failed: jobs.filter(j => j.status === 'failed').length,
      scheduled: jobs.filter(j => j.status === 'scheduled').length,
    };
  }

  /** Start the queue processor */
  start() {
    if (this.processing) return;
    this.processing = true;
    this.scheduleProcessing();
  }

  /** Stop the queue processor */
  stop() {
    this.processing = false;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  private scheduleProcessing() {
    if (this.pollInterval) return;
    this.pollInterval = setInterval(() => this.processQueue(), 1000);
    // Also process immediately
    this.processQueue();
  }

  private async processQueue() {
    if (!this.processing || this.running >= this.config.concurrency) return;

    let job: Job | null = null;

    // Find next job (respecting priority and scheduled time). A retry is left
    // in `pending` with a future scheduledAt, so pending jobs must honour it
    // too — otherwise exponential backoff was silently ignored.
    const now = Date.now();
    const idx = this.memoryQueue.findIndex(j =>
      (j.status === 'pending' || j.status === 'scheduled') &&
      (j.scheduledAt === undefined || j.scheduledAt <= now)
    );

    if (idx === -1) return;

    job = this.memoryQueue[idx];
    job.status = 'running';
    job.startedAt = Date.now();
    this.running++;

    try {
      const handler = this.handlers.get(job.type);
      if (!handler) {
        throw new Error(`No handler for job type: ${job.type}`);
      }

      await handler(job.payload);

      job.status = 'completed';
      job.completedAt = Date.now();
    } catch (err) {
      job.attempts++;
      const error = err instanceof Error ? err.message : String(err);

      if (job.attempts >= job.maxAttempts) {
        job.status = 'failed';
        job.error = error;
        job.failedAt = Date.now();
      } else {
        job.status = 'pending';
        // Exponential backoff
        const delay = Math.min(
          this.config.baseRetryDelayMs * Math.pow(2, job.attempts - 1),
          this.config.maxRetryDelayMs
        );
        job.scheduledAt = Date.now() + delay;
      }
    } finally {
      this.running--;
      this.scheduleProcessing();
    }

    // Persist/update job
    if (job) {
      if (kvEnabled()) {
        await this.persistJob(job);
      }
      // Clean up old completed/failed jobs periodically
      this.cleanupOldJobs();
    }
  }

  private compareJobs(a: Job, b: Job): number {
    // Priority order: critical > high > normal > low
    const priorityOrder = { critical: 4, high: 3, normal: 2, low: 1 };
    const priorityDiff = priorityOrder[b.priority] - priorityOrder[a.priority];
    if (priorityDiff !== 0) return priorityDiff;
    // Earlier scheduled/created first
    const timeA = a.scheduledAt ?? a.createdAt;
    const timeB = b.scheduledAt ?? b.createdAt;
    return timeA - timeB;
  }

  private async persistJob(job: Job) {
    await setCachedJson(`job:${job.id}`, job, Math.ceil(this.config.jobTtlMs / 1000));
  }

  private cleanupOldJobs() {
    // Always prune terminal jobs from memory — with Redis enabled this used to
    // grow without bound for the process lifetime.
    const cutoff = Date.now() - this.config.jobTtlMs;
    this.memoryQueue = this.memoryQueue.filter(j =>
      j.status === 'running' ||
      j.status === 'pending' ||
      j.status === 'scheduled' ||
      (j.completedAt ?? j.failedAt ?? 0) > cutoff
    );
  }
}

// Singleton instance
let jobQueueInstance: JobQueue | null = null;

export function getJobQueue(config?: Partial<JobQueueConfig>): JobQueue {
  if (!jobQueueInstance) {
    jobQueueInstance = new JobQueue(config);
  }
  return jobQueueInstance;
}

/** Initialize default job handlers */
export async function initializeJobHandlers(queue: JobQueue) {
  // Email jobs
  queue.register('send-email', async (payload: { to: string; subject: string; html: string }) => {
    const { sendEmail } = await import('./email');
    await sendEmail(payload.to, payload.subject, payload.html);
  });

  // Cache warming jobs
  queue.register('warm-cache', async (payload: { urls: string[] }) => {
    const { fetchWithCache } = await import('./fetch-with-failover');
    await Promise.allSettled(payload.urls.map(u => fetchWithCache(u)));
  });

  // Cache cleanup (no-op if cache module not available)
  queue.register('cleanup-cache', async () => {
    try {
      const { cleanupCache } = await import('./cache');
      await cleanupCache();
    } catch {
      // Cache module not available, skip
    }
  });

  // Database cleanup
  queue.register('cleanup-db', async () => {
    const { cleanupExpiredSessions } = await import('./session-utils');
    await cleanupExpiredSessions();
  });

  // Web Push prayer reminders (no-op when VAPID is not configured)
  queue.register('push-dispatch', async () => {
    const { dispatchDuePushReminders } = await import('./push-dispatch');
    await dispatchDuePushReminders();
  });

  // Analytics flush
  queue.register('flush-analytics', async (payload: { events: unknown[] }) => {
    const { flushAnalytics } = await import('./analytics');
    await flushAnalytics(payload.events);
  });
}

/** Resolve an app-relative path to an absolute URL for server-side fetches. */
export function resolveAppUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${getAppUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}

/** Helper to schedule daily cache warming at 3 AM */
export function scheduleDailyCacheWarm(queue: JobQueue) {
  const now = new Date();
  const next3am = new Date();
  next3am.setHours(3, 0, 0, 0);
  if (next3am <= now) next3am.setDate(next3am.getDate() + 1);
  const delay = next3am.getTime() - now.getTime();

  // Absolute URLs — fetch() throws on relative URLs in Node (F049).
  const urls = [
    '/api/prayer-times',
    '/api/quran/surah',
    '/api/editions',
    '/api/verse-of-the-day',
  ].map(resolveAppUrl);

  // One cadence only: the recurring timer fires first at 03:00, then daily.
  // (The extra one-off enqueue made the warm run at boot AND at 3 AM.)
  queue.scheduleRecurring('warm-cache', { urls }, 24 * 60 * 60 * 1000, {
    priority: 'low',
    initialDelayMs: delay,
  });
}