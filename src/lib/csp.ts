/**
 * Content-Security-Policy shared by all deployment targets.
 *
 * This lives in the app (next.config.ts headers) rather than vercel.json so
 * self-hosted/standalone builds get the same policy. `unsafe-eval` is only
 * allowed in development (Turbopack/React refresh need it); production keeps
 * `unsafe-inline` because Next injects inline bootstrap scripts and there is no
 * nonce pipeline. Everything else is locked down.
 */
export interface CspOptions {
  dev?: boolean;
  /** Optional self-hosted PostHog instance. */
  postHogHost?: string;
}

export function buildContentSecurityPolicy(options: CspOptions = {}): string {
  const { dev = false, postHogHost } = options;
  const scriptSources = [
    "'self'",
    "'unsafe-inline'",
    dev ? "'unsafe-eval'" : "'wasm-unsafe-eval'",
    'https://www.googletagmanager.com',
    'https://cdn.mxpnl.com',
    'https://us.i.posthog.com',
    'https://us-assets.i.posthog.com',
    'https://eu.i.posthog.com',
    'https://eu-assets.i.posthog.com',
  ];
  const connectSources = [
    "'self'",
    'https://api.alquran.cloud',
    'https://cdn.islamic.network',
    'https://everyayah.com',
    'https://verses.quran.com',
    'https://the-quran-project.github.io',
    'https://archive.org',
    'https://*.archive.org',
    'https://api.aladhan.com',
    'https://nominatim.openstreetmap.org',
    'https://cdn.jsdelivr.net',
    'https://www.googletagmanager.com',
    'https://www.google-analytics.com',
    'https://region1.google-analytics.com',
    'https://api.mixpanel.com',
    'https://us.i.posthog.com',
    'https://us-assets.i.posthog.com',
    'https://eu.i.posthog.com',
    'https://eu-assets.i.posthog.com',
    'https://*.ingest.sentry.io',
    'https://*.sentry.io',
  ];
  if (dev) {
    connectSources.push('ws:', 'wss:');
  }
  if (postHogHost) {
    connectSources.push(postHogHost);
    // The PostHog SDK also loads its recorder script from the same host.
    scriptSources.push(postHogHost);
  }

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    [
      "media-src 'self' data: blob:",
      'https://cdn.islamic.network',
      'https://everyayah.com',
      'https://verses.quran.com',
      'https://the-quran-project.github.io',
      'https://archive.org',
      'https://*.archive.org',
      'https://*.public.blob.vercel-storage.com',
    ].join(' '),
    `connect-src ${connectSources.join(' ')}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'self'",
    "form-action 'self'",
  ];
  if (!dev) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}
