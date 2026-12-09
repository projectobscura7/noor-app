import { describe, expect, it } from 'vitest';
import {
  emailDomain,
  extractEmailAddress,
  isResendTestingModeError,
  isResendTestingSender,
} from '@/lib/email-config';

describe('extractEmailAddress', () => {
  it('accepts bare and display-name senders', () => {
    expect(extractEmailAddress('noreply@noor.app')).toBe('noreply@noor.app');
    expect(extractEmailAddress('Noor <noreply@noor.app>')).toBe('noreply@noor.app');
    expect(extractEmailAddress('  Noor <noreply@noor.app>  ')).toBe('noreply@noor.app');
  });

  it('rejects missing or malformed addresses', () => {
    expect(extractEmailAddress('')).toBeNull();
    expect(extractEmailAddress(null)).toBeNull();
    expect(extractEmailAddress('Noor')).toBeNull();
    expect(extractEmailAddress('not-an-email@')).toBeNull();
  });
});

describe('emailDomain', () => {
  it('returns the lowercased domain', () => {
    expect(emailDomain('Noor <Noreply@Noor.APP>')).toBe('noor.app');
    expect(emailDomain('broken')).toBeNull();
  });
});

describe('isResendTestingSender', () => {
  it('flags resend.dev senders', () => {
    expect(isResendTestingSender('onboarding@resend.dev')).toBe(true);
    expect(isResendTestingSender('Noor <test@sub.resend.dev>')).toBe(true);
  });

  it('accepts verified-domain senders and ignores invalid values', () => {
    expect(isResendTestingSender('noreply@noor.app')).toBe(false);
    expect(isResendTestingSender('noreply@notresend.dev')).toBe(false);
    expect(isResendTestingSender(undefined)).toBe(false);
  });
});

describe('isResendTestingModeError', () => {
  it('detects Resend testing-mode rejections', () => {
    expect(
      isResendTestingModeError(
        'You can only send testing emails to your own email address (owner@example.com). To send emails to other recipients, please verify a domain at resend.com/domains, and change the `from` address to an email using this domain.'
      )
    ).toBe(true);
    expect(isResendTestingModeError('verify a domain at resend.com/domains')).toBe(true);
  });

  it('does not flag unrelated provider errors', () => {
    expect(isResendTestingModeError('Invalid API key')).toBe(false);
    expect(isResendTestingModeError('')).toBe(false);
    expect(isResendTestingModeError(null)).toBe(false);
  });
});
