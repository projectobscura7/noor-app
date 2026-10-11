'use client';

import { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

/**
 * Root error boundary. Replaces the whole app tree when an unrecoverable
 * render error occurs, reports it to Sentry, and offers a retry.
 * (Next.js requires `<html>` + `<body>` here because the root layout is gone.)
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#030208',
          color: '#fff',
          fontFamily: 'system-ui, -apple-system, sans-serif',
        }}
      >
        <div style={{ textAlign: 'center', padding: '24px' }}>
          <h1 style={{ fontSize: '24px', fontWeight: 700, margin: '0 0 8px' }}>
            Something went wrong
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.55)', margin: '0 0 24px', maxWidth: 420 }}>
            An unexpected error occurred. Your data is safe — try again, or come back a little
            later.
            {error.digest ? ` (ref: ${error.digest})` : ''}
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              padding: '10px 24px',
              borderRadius: 12,
              border: 'none',
              background: '#059669',
              color: '#fff',
              fontWeight: 600,
              fontSize: 15,
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}