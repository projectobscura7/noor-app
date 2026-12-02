import { describe, expect, it } from 'vitest';
import { safeCallbackUrl } from '@/lib/safe-redirect';

describe('safeCallbackUrl', () => {
  it('keeps same-origin paths, including query and hash', () => {
    expect(safeCallbackUrl('/account')).toBe('/account');
    expect(safeCallbackUrl('/quran?ayah=2:255#top')).toBe('/quran?ayah=2:255#top');
  });

  it('falls back when the value is missing', () => {
    expect(safeCallbackUrl(null)).toBe('/account');
    expect(safeCallbackUrl(undefined, '/login')).toBe('/login');
    expect(safeCallbackUrl('')).toBe('/account');
  });

  it('rejects absolute and protocol-relative URLs', () => {
    expect(safeCallbackUrl('https://evil.example/steal')).toBe('/account');
    expect(safeCallbackUrl('http://noor.invalid/account')).toBe('/account');
    expect(safeCallbackUrl('//evil.example')).toBe('/account');
    expect(safeCallbackUrl('///evil.example')).toBe('/account');
  });

  it('rejects backslash and control-character tricks', () => {
    expect(safeCallbackUrl('/\\evil.example')).toBe('/account');
    expect(safeCallbackUrl('/\r\nLocation: https://evil.example')).toBe('/account');
  });

  it('rejects non-path schemes', () => {
    expect(safeCallbackUrl('javascript:alert(1)')).toBe('/account');
    expect(safeCallbackUrl('data:text/html,<script>alert(1)</script>')).toBe('/account');
  });

  it('honors a custom fallback', () => {
    expect(safeCallbackUrl('https://evil.example', '/login')).toBe('/login');
  });
});
