'use client';

/**
 * Last-resort boundary: catches errors thrown by the root layout itself.
 * It replaces the root layout, so it must render <html>/<body> and use inline
 * styles (the app stylesheet may not have loaded).
 */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#0c0a09',
          color: '#f5f0e8',
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: '24px',
        }}
      >
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <div
            style={{
              width: 64,
              height: 64,
              margin: '0 auto 24px',
              borderRadius: 16,
              background: 'linear-gradient(135deg, #059669, #047857)',
            }}
          />
          <h1 style={{ margin: '0 0 8px', fontSize: 24 }}>Something went wrong</h1>
          <p style={{ margin: '0 0 24px', color: '#b8b0a8', lineHeight: 1.6 }}>
            Noor hit an unexpected error. Your data is safe — try reloading the
            page.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              border: 0,
              borderRadius: 12,
              padding: '12px 20px',
              background: '#059669',
              color: '#fff',
              fontSize: 14,
              fontWeight: 600,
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
