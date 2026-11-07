import createMiddleware from 'next-intl/middleware';
import { NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { proxy } from './proxy';
import { ensureInitialized } from '@/lib/app-init';

const intlMiddleware = createMiddleware(routing);

let initPromise: Promise<void> | null = null;

export default async function middleware(request: NextRequest) {
  // App init (job queue + scheduled tasks) — lazily on first request.
  // Node middleware (15.5 stable) is the only Next 15 place where Prisma and
  // timers are available outside a route handler (F048).
  if (!initPromise) {
    initPromise = ensureInitialized().catch((err) => {
      initPromise = null; // never cache a rejected promise (F055)
      throw err;
    });
  }
  try {
    await initPromise;
  } catch {
    // Init is best-effort; never block traffic on it.
  }

  // Request-id correlation for the API (formerly dead proxy.ts — F048).
  if (request.nextUrl.pathname.startsWith('/api/')) {
    return proxy(request);
  }
  return intlMiddleware(request);
}

export const config = {
  runtime: 'nodejs',
  matcher: ['/((?!_next|_vercel|.*\\..*).*)', '/api/:path*'],
};
