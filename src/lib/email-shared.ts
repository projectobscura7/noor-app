import { getAppUrl, isPlaceholderValue, type Env } from '@/lib/env';

/** Email delivery failures the auth routes can distinguish. */
export type EmailFailureCode = 'not_configured' | 'provider_rejected' | 'send_failed';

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

export function buildVerificationUrl(token: string, env: Env = process.env): string {
  return `${getAppUrl(env)}/verify-email?token=${encodeURIComponent(token)}`;
}

export function buildPasswordResetUrl(token: string, env: Env = process.env): string {
  return `${getAppUrl(env)}/reset-password?token=${encodeURIComponent(token)}`;
}
