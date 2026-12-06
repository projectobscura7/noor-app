/**
 * Response-time padding for auth endpoints that must not reveal whether an
 * email address exists (SEC-13).
 *
 * A minimum duration with jitter narrows the timing side channel between the
 * "unknown email" fast path and the token/email path. It is not a complete
 * defence: provider latency can still exceed the floor. Content responses stay
 * identical; this only reduces the timing signal.
 */
export const AUTH_RESPONSE_MIN_MS = 400;
export const AUTH_RESPONSE_JITTER_MS = 200;

export function authResponseDelay(
  startedAt: number,
  now = Date.now(),
  random: () => number = Math.random
): number {
  const target = AUTH_RESPONSE_MIN_MS + Math.floor(random() * AUTH_RESPONSE_JITTER_MS);
  return Math.max(0, target - (now - startedAt));
}

export async function padAuthResponse(startedAt: number): Promise<void> {
  const delay = authResponseDelay(startedAt);
  if (delay > 0) {
    await new Promise((resolve) => setTimeout(resolve, delay));
  }
}
