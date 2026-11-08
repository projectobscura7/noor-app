/**
 * Shared client for admin API calls.
 *
 * Every admin handler returns 401 when the signed admin token is missing or
 * expired (24h TTL). Without a shared helper each view parsed the error body as
 * data or showed a generic message, and an expired session left the panel open
 * with every view silently empty. `adminFetch` attaches the token and throws a
 * typed error carrying the HTTP status; AdminPanel's QueryClient error handlers
 * turn a 401 into a logout.
 */

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export const ADMIN_TOKEN_STORAGE_KEY = 'noor-admin-token';

export function getAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(ADMIN_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function adminFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = getAdminToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const res = await fetch(input, { ...init, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) message = body.error;
    } catch {
      // Non-JSON error body (proxy/gateway page) — keep the status message.
    }
    throw new AdminApiError(message, res.status);
  }
  return res;
}

/** Convenience: call an admin endpoint and parse JSON. */
export async function adminJson<T>(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<T> {
  const res = await adminFetch(input, init);
  return (await res.json()) as T;
}
