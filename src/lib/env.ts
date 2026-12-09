import { z } from 'zod';
import { isResendTestingSender } from './email-config';

/**
 * Production environment validation.
 *
 * The app must fail closed when secrets are missing or left at the values
 * shipped in `.env.example`. Development keeps working (with loud warnings)
 * so local setup does not require production credentials.
 */

/** Minimal environment shape accepted by the validators (test-friendly). */
export type Env = Record<string, string | undefined>;

const PLACEHOLDER_PATTERN =
  /change[-_ ]?me|placeholder|yourdomain\.com|example\.com|noor2024|noor-admin-token/i;

/** True for empty/whitespace and for values copied from `.env.example`. */
export function isPlaceholderValue(value: string | null | undefined): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return true;
  return PLACEHOLDER_PATTERN.test(trimmed);
}

function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local')
  );
}

function isProductionUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !isLocalHost(url.hostname);
  } catch {
    return false;
  }
}

function isAnyUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

/** Accepts `user@domain` and `Display Name <user@domain>` sender formats. */
function isSenderAddress(value: string): boolean {
  const match = value.match(/<([^<>]+)>\s*$/);
  const address = (match ? match[1] : value).trim();
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address);
}

/** Canonical public URL used by metadata, auth, email links and job warming. */
export function getAppUrl(env: Env = process.env): string {
  const raw =
    env.NEXT_PUBLIC_SITE_URL ||
    env.NEXTAUTH_URL ||
    env.APP_URL ||
    (env.VERCEL_URL ? `https://${env.VERCEL_URL}` : '') ||
    'http://localhost:3000';
  return raw.trim().replace(/\/+$/, '');
}

const productionSchema = z.object({
  NEXTAUTH_SECRET: z
    .string()
    .trim()
    .min(32, 'must be at least 32 characters')
    .refine((value) => !isPlaceholderValue(value), 'must not be a template placeholder'),
  ADMIN_SECRET: z
    .string()
    .trim()
    .min(32, 'must be at least 32 characters')
    .refine((value) => !isPlaceholderValue(value), 'must not be a template placeholder'),
  ADMIN_PASSWORD: z
    .string()
    .trim()
    .min(8, 'must be at least 8 characters')
    .refine((value) => !isPlaceholderValue(value), 'must not be a template placeholder'),
  NEXTAUTH_URL: z
    .url('must be an absolute URL')
    .refine((value) => isProductionUrl(value), 'must be an https URL on a public host'),
  NEXT_PUBLIC_SITE_URL: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isProductionUrl(value), 'must be an https URL on a public host'),
  EMAIL_FROM: z
    .string()
    .trim()
    .min(3, 'is required for account verification')
    .refine((value) => !isPlaceholderValue(value), 'must be a verified sender address')
    .refine((value) => isSenderAddress(value), 'must include a valid email address'),
  RESEND_API_KEY: z
    .string()
    .trim()
    .min(1, 'is required for account verification')
    .refine((value) => !isPlaceholderValue(value), 'must not be a template placeholder'),
  CONTACT_EMAIL: z
    .string()
    .trim()
    .optional()
    .refine((value) => !value || isSenderAddress(value), 'must be a valid email address'),
});

export interface EnvValidationResult {
  ok: boolean;
  /** Variable names (never values) that must be fixed before production. */
  errors: string[];
  warnings: string[];
}

function productionErrors(env: Env): string[] {
  const parsed = productionSchema.safeParse(env);
  const errors = new Set<string>();

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const variable = issue.path[0];
      if (typeof variable === 'string') errors.add(variable);
    }
  }

  // Without a trust policy every X-Forwarded-For is ignored and all clients
  // share one rate-limit bucket — a single attacker can lock everyone out.
  // Vercel's edge sanitizes the header and implies one trusted hop; other
  // deployments must declare their proxy chain explicitly.
  if (!env.TRUSTED_PROXY_COUNT?.trim() && !env.VERCEL) {
    errors.add('TRUSTED_PROXY_COUNT');
  }

  // NEXTAUTH_URL is also the fallback for site metadata when
  // NEXT_PUBLIC_SITE_URL is unset.
  if (!env.NEXT_PUBLIC_SITE_URL && env.NEXTAUTH_URL && !isAnyUrl(env.NEXTAUTH_URL)) {
    errors.add('NEXTAUTH_URL');
  }
  return [...errors].sort();
}

/**
 * Validate config without throwing. In production, `ok` is false when any
 * required secret/URL/email setting is missing or still a template value.
 * In development all findings are warnings.
 */
export function validateEnv(env: Env = process.env): EnvValidationResult {
  const nodeEnv = env.NODE_ENV || 'development';
  if (nodeEnv === 'test') {
    return { ok: true, errors: [], warnings: [] };
  }

  if (nodeEnv === 'production') {
    const errors = productionErrors(env);
    const warnings: string[] = [];
    if (isPlaceholderValue(env.ADMIN_PASSWORD) || (env.ADMIN_PASSWORD?.trim().length ?? 0) < 12) {
      warnings.push('ADMIN_PASSWORD should be a long passphrase (12+ characters).');
    }
    if (!env.DATABASE_URL) {
      warnings.push('DATABASE_URL is not set; database-backed features will be unavailable.');
    }
    if (isResendTestingSender(env.EMAIL_FROM)) {
      warnings.push(
        'EMAIL_FROM uses Resend\'s testing sender (resend.dev); it only delivers to the Resend account owner. Verify a domain at https://resend.com/domains and use an address on it.'
      );
    }
    if (Boolean(env.VAPID_PUBLIC_KEY?.trim()) !== Boolean(env.VAPID_PRIVATE_KEY?.trim())) {
      warnings.push(
        'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must both be set; Web Push reminders stay disabled.'
      );
    }
    return { ok: errors.length === 0, errors, warnings };
  }

  const warnings: string[] = [];
  if (isPlaceholderValue(env.NEXTAUTH_SECRET)) {
    warnings.push('NEXTAUTH_SECRET is missing or a placeholder; set a strong value before deploying.');
  }
  if (isPlaceholderValue(env.ADMIN_SECRET) || isPlaceholderValue(env.ADMIN_PASSWORD)) {
    warnings.push('ADMIN_SECRET/ADMIN_PASSWORD are missing or placeholders; admin login is disabled.');
  }
  if (isPlaceholderValue(env.NEXTAUTH_URL) || !isAnyUrl(getAppUrl(env))) {
    warnings.push('NEXTAUTH_URL is missing or invalid; using http://localhost:3000 for links.');
  }
  if (isPlaceholderValue(env.RESEND_API_KEY) || isPlaceholderValue(env.EMAIL_FROM)) {
    warnings.push('Email is not configured; registration/reset will return development links.');
  } else if (isResendTestingSender(env.EMAIL_FROM)) {
    warnings.push(
      'EMAIL_FROM uses Resend\'s testing sender; recipients other than the Resend account owner will not receive mail.'
    );
  }
  if (Boolean(env.VAPID_PUBLIC_KEY?.trim()) !== Boolean(env.VAPID_PRIVATE_KEY?.trim())) {
    warnings.push(
      'VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY must both be set; Web Push reminders stay disabled.'
    );
  }
  return { ok: true, errors: [], warnings };
}

export class EnvValidationError extends Error {
  readonly variables: string[];

  constructor(variables: string[]) {
    super(
      `Production environment is not configured correctly. Fix: ${variables.join(', ')}. ` +
        'See .env.example for the required values and generation commands.'
    );
    this.name = 'EnvValidationError';
    this.variables = variables;
  }
}

/**
 * Called from instrumentation at server startup. Aborts production startup
 * when required secrets are missing/placeholders; logs warnings in dev.
 */
export function assertValidEnv(env: Env = process.env): void {
  const result = validateEnv(env);
  if (!result.ok) {
    throw new EnvValidationError(result.errors);
  }
  if (result.warnings.length > 0 && env.NODE_ENV !== 'test') {
    for (const warning of result.warnings) {
      console.warn(`[env] ${warning}`);
    }
  }
}
