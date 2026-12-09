/**
 * Pure email-configuration helpers.
 *
 * Kept separate from `email-shared.ts` so the startup environment validator
 * can use them without importing `getAppUrl` (which lives in `env.ts`) and
 * creating a cycle.
 */

/** Extract the bare address from `user@domain` or `Name <user@domain>`. */
export function extractEmailAddress(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/<([^<>]+)>\s*$/);
  const address = (match ? match[1] : trimmed).trim();
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address) ? address : null;
}

export function emailDomain(value: string | null | undefined): string | null {
  const address = extractEmailAddress(value);
  if (!address) return null;
  return address.split('@').pop()?.toLowerCase() ?? null;
}

/**
 * Resend's test sender (`onboarding@resend.dev`, or any `@resend.dev` address)
 * only delivers to the address that owns the Resend account until a domain is
 * verified. Treat it as misconfiguration in production.
 */
export function isResendTestingSender(value: string | null | undefined): boolean {
  const domain = emailDomain(value);
  if (!domain) return false;
  return domain === 'resend.dev' || domain.endsWith('.resend.dev');
}

/**
 * Detect Resend's testing-mode rejection, e.g.
 * "You can only send testing emails to your own email address".
 */
export function isResendTestingModeError(message: string | null | undefined): boolean {
  if (!message) return false;
  return /testing emails|verify a domain|resend\.com\/domains|only send .*your own email/i.test(
    message
  );
}
