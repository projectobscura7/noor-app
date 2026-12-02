/**
 * Starts the Next standalone server for Playwright on a dedicated port.
 *
 * `next build` emits `.next/standalone/server.js`, which reads PORT/HOSTNAME
 * from the environment at startup. Playwright's webServer runs this wrapper so
 * E2E never collides with the dev server or the Lighthouse run on port 3000.
 */
import { createRequire } from 'node:module';

process.env.PORT = process.env.E2E_PORT ?? '3100';
process.env.HOSTNAME = process.env.E2E_HOSTNAME ?? '127.0.0.1';

createRequire(import.meta.url)('../.next/standalone/server.js');
