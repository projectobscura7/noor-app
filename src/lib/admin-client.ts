/**
 * Shared client for admin API calls.
 *
 * The admin session is an HttpOnly, SameSite=Strict cookie (8h TTL), so this
 * helper only needs to send same-origin credentials. Every admin handler
 * returns 401 when the cookie is missing or expired. `adminFetch` throws a
 * typed error carrying the HTTP status; AdminPanel's QueryClient error
 * handlers turn a 401 into a logout.
 */

export class AdminApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
  }
}

export async function adminFetch(
  input: RequestInfo | URL,
  init: RequestInit = {}
): Promise<Response> {
  const res = await fetch(input, {
    ...init,
    credentials: 'same-origin',
  });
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
