import { createHash, randomBytes } from 'crypto';

export function generateToken(length = 32): string {
  return randomBytes(length).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function verifyToken(plainToken: string, hashedToken: string): boolean {
  return hashToken(plainToken) === hashedToken;
}

export const TOKEN_EXPIRY = {
  EMAIL_VERIFICATION: 24 * 60 * 60 * 1000, // 24 hours
  PASSWORD_RESET: 60 * 60 * 1000, // 1 hour
} as const;

export function isTokenExpired(expires: Date): boolean {
  return new Date() > expires;
}