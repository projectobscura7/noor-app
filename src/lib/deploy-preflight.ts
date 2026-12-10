/**
 * Deploy preflight (pure).
 *
 * Runs the same production validation the server applies at startup, plus the
 * checks that only matter when deploying: a parseable database URL, a
 * complete (or completely absent) VAPID pair, paired Upstash credentials and a
 * strong dispatch secret. Never prints secret values — only variable names.
 */
import { getAppUrl, validateEnv } from './env';

export interface PreflightResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  appUrl: string;
}

function isPostgresUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'postgresql:' || url.protocol === 'postgres:';
  } catch {
    return false;
  }
}

function decodedLength(value: string): number {
  try {
    return Buffer.from(value, 'base64url').length;
  } catch {
    return 0;
  }
}

function present(env: Record<string, string | undefined>, key: string): boolean {
  return Boolean(env[key]?.trim());
}

export function runDeployPreflight(env: Record<string, string | undefined>): PreflightResult {
  const errors = new Set<string>();
  const warnings = new Set<string>();

  // Mirror the startup check exactly (NODE_ENV=production rules).
  const production = validateEnv({ ...env, NODE_ENV: 'production' });
  for (const error of production.errors) errors.add(error);
  for (const warning of production.warnings) warnings.add(warning);

  // Database: the app aborts without it, and a malformed URL surfaces only
  // after the build.
  if (!present(env, 'DATABASE_URL')) {
    errors.add('DATABASE_URL (required)');
  } else if (!isPostgresUrl(env.DATABASE_URL!.trim())) {
    errors.add('DATABASE_URL (must be a postgresql:// URL)');
  }

  // Web Push: all three values or none. A half-configured pair silently
  // disables reminders, so treat it as a deploy error.
  const vapidKeys = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT'];
  const vapidPresent = vapidKeys.filter((key) => present(env, key));
  if (vapidPresent.length === 0) {
    warnings.add('Web Push reminders stay disabled (VAPID_* not set).');
  } else if (vapidPresent.length < vapidKeys.length) {
    const missing = vapidKeys.filter((key) => !present(env, key));
    errors.add(`VAPID (set all three; missing ${missing.join(', ')})`);
  } else {
    const publicBytes = decodedLength(env.VAPID_PUBLIC_KEY!.trim());
    const privateBytes = decodedLength(env.VAPID_PRIVATE_KEY!.trim());
    const subject = env.VAPID_SUBJECT!.trim();
    if (publicBytes !== 65) {
      errors.add('VAPID_PUBLIC_KEY (must decode to a 65-byte P-256 public key)');
    }
    if (privateBytes !== 32) {
      errors.add('VAPID_PRIVATE_KEY (must decode to a 32-byte P-256 scalar)');
    }
    if (!/^(mailto:|https:\/\/)/.test(subject)) {
      errors.add('VAPID_SUBJECT (must start with mailto: or https://)');
    }
  }

  // The manual/cron dispatch endpoint compares this secret; a short value is
  // brute-forceable, so refuse it before it reaches production.
  if (present(env, 'PUSH_DISPATCH_SECRET') && env.PUSH_DISPATCH_SECRET!.trim().length < 32) {
    errors.add('PUSH_DISPATCH_SECRET (must be at least 32 characters)');
  }

  // Shared rate limiting and cache: both values or neither, otherwise the
  // app silently falls back to the in-process limiter/cache.
  const upstashUrl = present(env, 'UPSTASH_REDIS_REST_URL');
  const upstashToken = present(env, 'UPSTASH_REDIS_REST_TOKEN');
  if (upstashUrl !== upstashToken) {
    errors.add('UPSTASH_REDIS_REST_URL/TOKEN (set both or neither)');
  }

  return {
    ok: errors.size === 0,
    errors: [...errors].sort(),
    warnings: [...warnings].sort(),
    appUrl: getAppUrl(env),
  };
}
