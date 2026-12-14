/**
 * TOTP two-factor authentication primitives (RFC 6238) using Node's crypto
 * module only.
 *
 * - Secrets are 160-bit random values encoded as base32 (authenticator apps
 *   expect base32; 32 chars without padding).
 * - Codes are 6 digits with a 30-second step; verification accepts the
 *   previous, current and next step (±1) for clock drift.
 * - Recovery codes are 10-character random codes shown once at enrollment and
 *   stored only as SHA-256 hashes.
 * - The secret + recovery-code hashes are stored encrypted with AES-256-GCM
 *   in `User.twoFactorSecret`. The key is derived from NEXTAUTH_SECRET with
 *   scrypt, so a database dump alone does not reveal TOTP secrets.
 */
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
// 32 symbols without ambiguous 0/O/1/I — 256 % 32 === 0, so byte % 32 is unbiased.
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const TOTP_PERIOD_SEC = 30;
export const TOTP_DIGITS = 6;
export const TOTP_WINDOW = 1;
export const RECOVERY_CODE_COUNT = 8;
const RECOVERY_CODE_LENGTH = 10;
const ENCRYPTION_CONTEXT = 'noor-2fa-v1';
const RECOVERY_HASH_CONTEXT = 'noor-recovery-v1:';

export interface TwoFactorPayload {
  secret: string;
  recoveryCodeHashes: string[];
}

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[=\s]/g, '');
  if (!clean || /[^A-Z2-7]/.test(clean)) {
    throw new Error('Invalid base32 secret');
  }
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** 160-bit random secret, base32 (32 chars). */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

/**
 * Standard key URI consumed by authenticator apps.
 * `otpauth://totp/<issuer>:<account>?secret=…&issuer=…&algorithm=SHA1&digits=6&period=30`
 */
export function buildOtpAuthUri(options: {
  secret: string;
  accountName: string;
  issuer?: string;
}): string {
  const issuer = options.issuer ?? 'Noor';
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(options.accountName)}`;
  return (
    `otpauth://totp/${label}` +
    `?secret=${encodeURIComponent(options.secret)}` +
    `&issuer=${encodeURIComponent(issuer)}` +
    `&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD_SEC}`
  );
}

export function totpStepAt(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / TOTP_PERIOD_SEC);
}

/** RFC 4226 HOTP / RFC 6238 TOTP code for a given counter step. */
export function generateTotpCode(secret: string, step: number): string {
  const key = base32Decode(secret);
  const counter = Buffer.alloc(8);
  // BigInt handles the unsigned 64-bit counter, including negative test steps.
  counter.writeBigUInt64BE(BigInt.asUintN(64, BigInt(Math.trunc(step))));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8');
  const right = Buffer.from(b, 'utf8');
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/** Verify a 6-digit TOTP code within ±window steps of `nowMs`. */
export function verifyTotpCode(
  secret: string,
  code: string,
  options: { nowMs?: number; window?: number } = {}
): boolean {
  const normalized = code.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) return false;
  const window = options.window ?? TOTP_WINDOW;
  try {
    const currentStep = totpStepAt(options.nowMs);
    let matched = false;
    for (let delta = -window; delta <= window; delta++) {
      // Compare every step (no early exit) to keep timing uniform across offsets.
      const candidate = generateTotpCode(secret, currentStep + delta);
      if (constantTimeEquals(candidate, normalized)) matched = true;
    }
    return matched;
  } catch {
    return false;
  }
}

/** Generate `count` unique recovery codes formatted as XXXXX-XXXXX. */
export function generateRecoveryCodes(count: number = RECOVERY_CODE_COUNT): string[] {
  const codes: string[] = [];
  const seen = new Set<string>();
  while (codes.length < count) {
    const bytes = randomBytes(RECOVERY_CODE_LENGTH);
    let raw = '';
    for (let i = 0; i < RECOVERY_CODE_LENGTH; i++) {
      raw += RECOVERY_ALPHABET[bytes[i] % RECOVERY_ALPHABET.length];
    }
    const code = `${raw.slice(0, 5)}-${raw.slice(5)}`;
    if (!seen.has(code)) {
      seen.add(code);
      codes.push(code);
    }
  }
  return codes;
}

export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashRecoveryCode(code: string): string {
  return createHash('sha256')
    .update(`${RECOVERY_HASH_CONTEXT}${normalizeRecoveryCode(code)}`)
    .digest('hex');
}

/** Returns the matching stored hash, or null. */
export function matchRecoveryCodeHash(code: string, hashes: string[]): string | null {
  const hash = hashRecoveryCode(code);
  let match: string | null = null;
  for (const candidate of hashes) {
    if (constantTimeEquals(hash, candidate)) match = candidate;
  }
  return match;
}

export type SecondFactorResult =
  | { ok: true; usedRecoveryHash?: string }
  | { ok: false };

/** Verify either a 6-digit TOTP code or a recovery code. */
export function verifySecondFactor(
  payload: TwoFactorPayload,
  code: string,
  options: { nowMs?: number } = {}
): SecondFactorResult {
  const trimmed = code.trim();
  if (!trimmed || trimmed.length > 32) return { ok: false };
  if (/^\d{6}$/.test(trimmed.replace(/\s+/g, ''))) {
    return verifyTotpCode(payload.secret, trimmed, options) ? { ok: true } : { ok: false };
  }
  const recoveryHash = matchRecoveryCodeHash(trimmed, payload.recoveryCodeHashes);
  return recoveryHash ? { ok: true, usedRecoveryHash: recoveryHash } : { ok: false };
}

function encryptionKey(): Buffer {
  const material = process.env.NEXTAUTH_SECRET;
  if (!material || material.trim().length < 16) {
    throw new Error('Two-factor authentication requires a configured NEXTAUTH_SECRET');
  }
  return scryptSync(material, ENCRYPTION_CONTEXT, 32);
}

/** Encrypt the payload as `v1.<iv>.<tag>.<ciphertext>` (base64url). */
export function encryptTwoFactorPayload(payload: TwoFactorPayload): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(Buffer.from(ENCRYPTION_CONTEXT));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(payload), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return [
    'v1',
    iv.toString('base64url'),
    tag.toString('base64url'),
    ciphertext.toString('base64url'),
  ].join('.');
}

/** Decrypt a stored payload; returns null for corrupt/tampered data. */
export function decryptTwoFactorPayload(stored: string | null | undefined): TwoFactorPayload | null {
  if (!stored) return null;
  try {
    const parts = stored.split('.');
    if (parts.length !== 4 || parts[0] !== 'v1') return null;
    const [, ivB64, tagB64, dataB64] = parts;
    const decipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey(),
      Buffer.from(ivB64, 'base64url')
    );
    decipher.setAAD(Buffer.from(ENCRYPTION_CONTEXT));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
    const parsed = JSON.parse(plaintext) as Partial<TwoFactorPayload>;
    if (typeof parsed.secret !== 'string' || !Array.isArray(parsed.recoveryCodeHashes)) {
      return null;
    }
    return {
      secret: parsed.secret,
      recoveryCodeHashes: parsed.recoveryCodeHashes.filter(
        (hash): hash is string => typeof hash === 'string'
      ),
    };
  } catch {
    return null;
  }
}
