import * as Sentry from '@sentry/nextjs';
import { assertValidEnv } from '@/lib/env';
import { sampleRate } from '@/lib/sentry-rate';
import { appEnvironment, appRelease } from '@/lib/app-release';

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
  // Validate production secrets before serving traffic. Skip during the build
  // (secrets may intentionally only exist on the runtime host) and on Edge.
  if (
    process.env.NEXT_RUNTIME === 'nodejs' &&
    process.env.NEXT_PHASE !== 'phase-production-build'
  ) {
    assertValidEnv();
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      release: appRelease(),
      environment: appEnvironment(),
      tracesSampleRate: sampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE, 0.1),
    });
  }
  if (process.env.NEXT_RUNTIME === 'edge') {
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      release: appRelease(),
      environment: appEnvironment(),
      tracesSampleRate: sampleRate(process.env.SENTRY_TRACES_SAMPLE_RATE, 0.1),
    });
  }
}

/**
 * Instrument nested/dynamic-server errors (Next 15.2+ `onRequestError` hook),
 * recommended by @sentry/nextjs.
 */
export const onRequestError = Sentry.captureRequestError;