import * as Sentry from '@sentry/nextjs';

/**
 * Client-side Sentry init (Next.js `instrumentation-client.ts` convention).
 * Replaces the legacy `sentry.client.config.ts`, which Next 15.5 deprecates
 * and Turbopack will stop supporting.
 *
 * Note: no `debug` option — enabling `debug` in a non-debug (production)
 * bundle makes Sentry refuse to initialize.
 */
Sentry.init({
  dsn: process.env.SENTRY_DSN,
  tracesSampleRate: 1.0,
  replaysOnErrorSampleRate: 1.0,
  replaysSessionSampleRate: 0.1,
  integrations: [
    Sentry.replayIntegration({
      maskAllText: false,
      blockAllMedia: false,
    }),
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