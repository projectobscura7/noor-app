import { getAppUrl, isPlaceholderValue, type Env } from '@/lib/env';
import { extractEmailAddress } from '@/lib/email-config';

/** Email delivery failures the auth routes can distinguish. */
export type EmailFailureCode =
  | 'not_configured'
  | 'provider_rejected'
  | 'testing_mode'
  | 'send_failed';

export class EmailDeliveryError extends Error {
  readonly code: EmailFailureCode;

  constructor(code: EmailFailureCode, message: string) {
    super(message);
    this.name = 'EmailDeliveryError';
    this.code = code;
  }
}

/**
 * True only when both a real Resend key and a verified sender address are
 * configured. Empty strings and `.env.example` placeholders count as unset.
 */
export function isEmailConfigured(env: Env = process.env): boolean {
  return (
    !isPlaceholderValue(env.RESEND_API_KEY) &&
    !isPlaceholderValue(env.EMAIL_FROM)
  );
}

/**
 * Escape user-controlled values before interpolating them into HTML email.
 * Contact-form fields would otherwise inject markup into the operator inbox.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildVerificationUrl(token: string, env: Env = process.env): string {
  return `${getAppUrl(env)}/verify-email?token=${encodeURIComponent(token)}`;
}

export function buildPasswordResetUrl(token: string, env: Env = process.env): string {
  return `${getAppUrl(env)}/reset-password?token=${encodeURIComponent(token)}`;
}

export function buildNewsletterConfirmUrl(
  token: string,
  email: string,
  env: Env = process.env
): string {
  return `${getAppUrl(env)}/newsletter/verify?token=${encodeURIComponent(token)}&email=${encodeURIComponent(email)}`;
}

/**
 * Recipient for contact-form notifications. `CONTACT_EMAIL` wins; otherwise
 * use the verified sender address so messages do not disappear into an
 * unmonitored `noreply@` mailbox unless the operator explicitly relies on it.
 */
export function getContactRecipient(env: Env = process.env): string {
  const explicit = env.CONTACT_EMAIL?.trim();
  if (explicit && !isPlaceholderValue(explicit)) return explicit;

  const from = env.EMAIL_FROM?.trim();
  if (from && !isPlaceholderValue(from)) {
    const address = extractEmailAddress(from);
    if (address) return address;
  }
  return 'noreply@noor.app';
}
