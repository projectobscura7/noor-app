import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  base32Decode,
  base32Encode,
  buildOtpAuthUri,
  decryptTwoFactorPayload,
  encryptTwoFactorPayload,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  hashRecoveryCode,
  matchRecoveryCodeHash,
  normalizeRecoveryCode,
  totpStepAt,
  verifySecondFactor,
  verifyTotpCode,
} from '@/lib/two-factor';

// RFC 6238 test secret: ASCII "12345678901234567890".
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const TEST_KEY = 'unit-test-2fa-secret-0123456789abcdef';

beforeEach(() => {
  vi.stubEnv('NEXTAUTH_SECRET', TEST_KEY);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('base32', () => {
  it('encodes the RFC 6238 secret without padding', () => {
    expect(base32Encode(Buffer.from('12345678901234567890', 'ascii'))).toBe(RFC_SECRET);
  });

  it('round-trips arbitrary bytes and tolerates spaces/lowercase/padding', () => {
    const bytes = Buffer.from([0, 1, 2, 250, 255, 128, 64]);
    const encoded = base32Encode(bytes);
    expect(base32Decode(encoded).equals(bytes)).toBe(true);
    expect(base32Decode(` ${encoded.toLowerCase()}== `).equals(bytes)).toBe(true);
  });

  it('rejects invalid base32', () => {
    expect(() => base32Decode('')).toThrow();
    expect(() => base32Decode('NOT-BASE32!')).toThrow();
    expect(() => base32Decode('01890')).toThrow();
  });
});

describe('TOTP generation and verification', () => {
  it('matches RFC 6238 SHA-1 vectors (6-digit truncation)', () => {
    // RFC 6238 Appendix B: T=59 → 94287082, T=1111111109 → 07081804.
    expect(generateTotpCode(RFC_SECRET, totpStepAt(59_000))).toBe('287082');
    expect(generateTotpCode(RFC_SECRET, totpStepAt(1_111_111_109_000))).toBe('081804');
  });

  it('generates 32-character base32 secrets with 160 bits of entropy', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(secret)).toHaveLength(20);
    expect(generateTotpSecret()).not.toBe(secret);
  });

  it('builds a standard otpauth URI', () => {
    const uri = buildOtpAuthUri({ secret: 'ABCDEF', accountName: 'user+tag@example.com' });
    expect(uri).toBe(
      'otpauth://totp/Noor:user%2Btag%40example.com?secret=ABCDEF&issuer=Noor&algorithm=SHA1&digits=6&period=30'
    );
    expect(buildOtpAuthUri({ secret: 'ABC', accountName: 'a@b.co', issuer: 'My App' })).toContain(
      'issuer=My%20App'
    );
  });

  it('accepts codes within ±1 step and rejects drift beyond the window', () => {
    const code = generateTotpCode(RFC_SECRET, totpStepAt(59_000)); // step 1
    expect(verifyTotpCode(RFC_SECRET, code, { nowMs: 59_000 })).toBe(true);
    expect(verifyTotpCode(RFC_SECRET, code, { nowMs: 59_000 + 30_000 })).toBe(true);
    expect(verifyTotpCode(RFC_SECRET, code, { nowMs: 59_000 + 60_000 })).toBe(false);
    expect(verifyTotpCode(RFC_SECRET, code, { nowMs: 59_000 - 30_000 })).toBe(true);
    expect(verifyTotpCode(RFC_SECRET, code, { nowMs: 59_000 - 60_000 })).toBe(false);
  });

  it('tolerates whitespace in the submitted code and rejects malformed input', () => {
    expect(verifyTotpCode(RFC_SECRET, ' 287 082 ', { nowMs: 59_000 })).toBe(true);
    expect(verifyTotpCode(RFC_SECRET, '28708', { nowMs: 59_000 })).toBe(false);
    expect(verifyTotpCode(RFC_SECRET, 'abcdef', { nowMs: 59_000 })).toBe(false);
    // Wrong code: next step's code must not match step 1's window at T=59s? It is in window (+1), so use a far step.
    expect(verifyTotpCode(RFC_SECRET, generateTotpCode(RFC_SECRET, 100), { nowMs: 59_000 })).toBe(false);
  });
});

describe('recovery codes', () => {
  it('generates 8 unique XXXXX-XXXXX codes from the unambiguous alphabet', () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(8);
    expect(new Set(codes).size).toBe(8);
    for (const code of codes) {
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/);
    }
  });

  it('hashes codes case/punctuation-insensitively', () => {
    expect(normalizeRecoveryCode('abcde-fghjk')).toBe('ABCDEFGHJK');
    expect(hashRecoveryCode('abcde-fghjk')).toBe(hashRecoveryCode('ABCDE FGHJK'));
    expect(hashRecoveryCode('ABCDE-FGHJK')).not.toBe(hashRecoveryCode('ABCDE-FGHJL'));
  });

  it('matches stored hashes and returns null otherwise', () => {
    const [code] = generateRecoveryCodes(1);
    const hash = hashRecoveryCode(code);
    expect(matchRecoveryCodeHash(code.toLowerCase(), [hashRecoveryCode('AAAAA-BBBBB'), hash])).toBe(hash);
    expect(matchRecoveryCodeHash('ZZZZZ-ZZZZZ', [hash])).toBeNull();
  });
});

describe('verifySecondFactor', () => {
  const secret = generateTotpSecret();
  const recoveryCodes = generateRecoveryCodes();
  const payload = {
    secret,
    recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
  };

  it('accepts a valid TOTP code', () => {
    const nowMs = 1_700_000_000_000;
    const code = generateTotpCode(secret, totpStepAt(nowMs));
    expect(verifySecondFactor(payload, code, { nowMs })).toEqual({ ok: true });
  });

  it('accepts a recovery code and reports which hash was used', () => {
    const result = verifySecondFactor(payload, recoveryCodes[2]);
    expect(result).toEqual({ ok: true, usedRecoveryHash: payload.recoveryCodeHashes[2] });
  });

  it('rejects empty, oversized, wrong and malformed codes', () => {
    const nowMs = 1_700_000_000_000;
    const staleTotp = generateTotpCode(secret, totpStepAt(nowMs) + 100);
    expect(verifySecondFactor(payload, '')).toEqual({ ok: false });
    expect(verifySecondFactor(payload, 'x'.repeat(33))).toEqual({ ok: false });
    // Deterministic wrong TOTP: 100 steps away from the frozen clock, so a
    // random secret can never legitimately produce it within the window.
    expect(verifySecondFactor(payload, staleTotp, { nowMs })).toEqual({ ok: false });
    expect(verifySecondFactor(payload, 'ZZZZZ-ZZZZZ')).toEqual({ ok: false });
    expect(verifySecondFactor({ secret: 'not-base32', recoveryCodeHashes: [] }, '123456')).toEqual({
      ok: false,
    });
  });
});

describe('encrypted payload storage', () => {
  const payload = {
    secret: generateTotpSecret(),
    recoveryCodeHashes: [hashRecoveryCode('ABCDE-FGHJK')],
  };

  it('round-trips and never stores the plaintext secret or hashes', () => {
    const stored = encryptTwoFactorPayload(payload);
    expect(stored).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(stored).not.toContain(payload.secret);
    expect(stored).not.toContain(payload.recoveryCodeHashes[0]);
    expect(decryptTwoFactorPayload(stored)).toEqual(payload);
    // Random IV: encrypting twice produces different ciphertexts.
    expect(encryptTwoFactorPayload(payload)).not.toBe(stored);
  });

  it('returns null for tampered, malformed or foreign-key ciphertexts', () => {
    const stored = encryptTwoFactorPayload(payload);
    const parts = stored.split('.');
    const tampered = [parts[0], parts[1], parts[2], `${parts[3]}AAAA`].join('.');
    expect(decryptTwoFactorPayload(tampered)).toBeNull();
    expect(decryptTwoFactorPayload('v1.bad')).toBeNull();
    expect(decryptTwoFactorPayload('v2.a.b.c')).toBeNull();
    expect(decryptTwoFactorPayload(null)).toBeNull();
    expect(decryptTwoFactorPayload('')).toBeNull();

    vi.stubEnv('NEXTAUTH_SECRET', 'a-different-secret-0123456789abcdef');
    expect(decryptTwoFactorPayload(stored)).toBeNull();
  });

  it('fails closed when NEXTAUTH_SECRET is missing or too short', () => {
    vi.stubEnv('NEXTAUTH_SECRET', '');
    expect(() => encryptTwoFactorPayload(payload)).toThrow(/NEXTAUTH_SECRET/);
    vi.stubEnv('NEXTAUTH_SECRET', 'short');
    expect(() => encryptTwoFactorPayload(payload)).toThrow(/NEXTAUTH_SECRET/);
  });
});
