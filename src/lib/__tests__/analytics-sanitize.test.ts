import { describe, expect, it } from 'vitest';
import {
  isSensitiveAnalyticsPath,
  sanitizeAnalyticsPath,
} from '@/lib/analytics-sanitize';

describe('analytics URL hygiene', () => {
  it('strips query strings and fragments from page views', () => {
    expect(sanitizeAnalyticsPath('/en/blog?q=private#top')).toBe('/en/blog');
    expect(sanitizeAnalyticsPath('https://noor.app/en/quran?ayah=2:255')).toBe('/en/quran');
    expect(sanitizeAnalyticsPath('/reset-password?token=secret')).toBe('/reset-password');
  });

  it('skips auth, account and admin paths in every locale', () => {
    const paths = [
      '/en/login',
      '/ru/вход',
      '/ar/تسجيل-الدخول',
      '/en/verify-email',
      '/ru/подтвердить-емейл',
      '/ar/تحقق-من-البريد',
      '/en/account',
      '/ru/аккаунт',
      '/admin',
      '/ar/الإدارة',
    ];
    for (const path of paths) {
      expect(isSensitiveAnalyticsPath(path), path).toBe(true);
    }
  });

  it('keeps public content trackable', () => {
    expect(isSensitiveAnalyticsPath('/en/blog')).toBe(false);
    expect(isSensitiveAnalyticsPath('/ar/القرآن')).toBe(false);
    expect(isSensitiveAnalyticsPath('/en/prayer-times')).toBe(false);
  });
});
