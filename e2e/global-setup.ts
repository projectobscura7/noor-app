/**
 * Creates one admin session for the whole E2E run.
 *
 * The admin login endpoint allows 5 attempts/minute/IP. Admin specs used to
 * sign in individually, so adding one more admin test pushed the suite over
 * that limit (the sixth login got a 429). Logging in once and reusing the
 * storage state — the HttpOnly cookie plus the zustand auth flag — keeps the
 * run deterministic and leaves headroom for retries.
 *
 * The state file contains a signed admin token and is gitignored.
 */
import { request } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { ADMIN_STATE } from './auth-state';

const PASSWORD = process.env.ADMIN_PASSWORD ?? 'e2e-admin-password-123';
const BASE_URL =
  process.env.E2E_BASE_URL ?? `http://127.0.0.1:${process.env.E2E_PORT ?? 3100}`;

export default async function globalSetup() {
  const api = await request.newContext({ baseURL: BASE_URL });
  try {
    const response = await api.post('/api/admin/auth', { data: { password: PASSWORD } });
    if (!response.ok()) {
      throw new Error(`Admin E2E login failed with status ${response.status()}`);
    }

    const state = await api.storageState();
    state.origins.push({
      origin: BASE_URL,
      localStorage: [
        {
          name: 'noor-admin-auth',
          value: JSON.stringify({
            state: { isAuthenticated: true, sidebarOpen: true, activeSection: 'dashboard' },
            version: 1,
          }),
        },
      ],
    });

    mkdirSync('e2e/.auth', { recursive: true });
    writeFileSync(ADMIN_STATE, JSON.stringify(state));
  } finally {
    await api.dispose();
  }
}
