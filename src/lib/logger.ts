/**
 * Structured JSON logger (Phase D4).
 *
 * Emits one JSON object per line so log drains (Vercel, Grafana, Loki, CloudWatch)
 * can parse and filter without regexes. Adds a per-request correlation id, level
 * filtering via LOG_LEVEL, and secret redaction so credentials never reach logs.
 *
 * Usage:
 *   const log = createLogger('ebooks');
 *   log.info('seeded', { count: 18 });
 *   log.error('upstream failed', { url, status });
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

function configuredLevel(): LogLevel {
  const raw = (process.env.LOG_LEVEL || '').toLowerCase();
  return raw === 'debug' || raw === 'warn' || raw === 'error' ? raw : 'info';
}

const MIN_LEVEL = LEVEL_ORDER[configuredLevel()];

/** Keys whose values must never be logged verbatim. */
const REDACT_KEYS = /^(password|passwordhash|token|secret|authorization|cookie|apikey|api_key|nextauth_secret|database_url)$/i;

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[deep]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) return { name: value.name, message: value.message };
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACT_KEYS.test(k) ? '[redacted]' : redact(v, depth + 1);
    }
    return out;
  }
  return String(value);
}

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  /** Derive a logger with extra bound context (e.g. requestId). */
  child(meta: Record<string, unknown>): Logger;
}

function emit(
  level: LogLevel,
  scope: string,
  bound: Record<string, unknown>,
  message: string,
  meta?: Record<string, unknown>
): void {
  if (LEVEL_ORDER[level] < MIN_LEVEL) return;

  const payload = {
    ts: new Date().toISOString(),
    level,
    scope,
    msg: message,
    ...(redact(bound) as Record<string, unknown>),
    ...(meta ? (redact(meta) as Record<string, unknown>) : {}),
  };

  const line = JSON.stringify(payload);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export function createLogger(scope: string, bound: Record<string, unknown> = {}): Logger {
  return {
    debug: (m, meta) => emit('debug', scope, bound, m, meta),
    info: (m, meta) => emit('info', scope, bound, m, meta),
    warn: (m, meta) => emit('warn', scope, bound, m, meta),
    error: (m, meta) => emit('error', scope, bound, m, meta),
    child: (meta) => createLogger(scope, { ...bound, ...meta }),
  };
}

/** Generate a short correlation id for a request/operation. */
export function newRequestId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
