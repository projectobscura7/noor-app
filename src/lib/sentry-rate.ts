/**
 * Parse a Sentry sample rate from an environment value.
 * Invalid or out-of-range values fall back to the provided default so a typo
 * can never disable error reporting or send 100% of traffic unintentionally.
 */
export function sampleRate(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(1, Math.max(0, parsed));
}
