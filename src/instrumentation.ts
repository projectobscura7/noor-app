import * as Sentry from '@sentry/nextjs';

/**
 * Server-side Sentry init (Next.js `instrumentation.ts` convention).
 * Replaces the legacy `sentry.server.config.ts` / `sentry.edge.config.ts`,
 * which must have their content inside `register()` for the SDK to be
 * initialized in the right runtime.
 *
 * NOTE: this file MUST stay edge-safe (it is bundled for both runtimes) —
 * app initialization (job queue / Prisma) lives in the nodejs middleware
 * (src/middleware.ts) instead.
 *
 * Note: no `debug` option — enabling `debug` in a non-debug (production)
 * bundle makes Sentry refuse to initialize.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      tracesSampleRate: 1.0,
    });
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      tracesSampleRate: 1.0,
    });
  }
}

/**
 * Instrument nested/dynamic-server errors (Next 15.2+ `onRequestError` hook),
 * recommended by @sentry/nextjs.
 */
export const onRequestError = Sentry.captureRequestError;