import * as Sentry from '@sentry/nextjs';
import { sampleRate } from '@/lib/sentry-rate';
import { appEnvironment, appRelease } from '@/lib/app-release';

/**
 * Client-side Sentry init (Next.js `instrumentation-client.ts` convention).
 * Replaces the legacy `sentry.client.config.ts`, which Next 15.5 deprecates
 * and Turbopack will stop supporting.
 *
 * Note: no `debug` option — enabling `debug` in a non-debug (production)
 * bundle makes Sentry refuse to initialize.
 */
// Tracing every page view is costly for a marketing + app bundle. Sample 10%
// by default; error replays stay at 100% so failures remain fully observable.
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  release: appRelease(),
  environment: appEnvironment(),
  tracesSampleRate: sampleRate(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE, 0.1),
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: sampleRate(
    process.env.NEXT_PUBLIC_SENTRY_REPLAY_SESSION_SAMPLE_RATE,
    0
  ),
  integrations: [
    // Keep Sentry's privacy defaults: replay text and media stay masked so
    // activating a DSN later cannot start recording account or content data.
    Sentry.replayIntegration(),
  ],
  beforeSend(event) {
    // Filter out known non-errors
    if (event.exception) {
      for (const exception of event.exception.values || []) {
        if (exception.type === 'ChunkLoadError' || exception.type === 'NetworkError') {
          return null;
        }
      }
    }
    return event;
  },
});

/**
 * Instrument client-side route transitions (recommended by @sentry/nextjs).
 * Without this export navigations are not traced.
 */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;