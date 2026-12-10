import { describe, expect, it } from 'vitest';
import { isAllowedPushEndpoint } from '@/lib/push-endpoint';

describe('isAllowedPushEndpoint', () => {
  it('accepts the browser push services', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/abc:def')).toBe(true);
    expect(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(
      true
    );
    expect(isAllowedPushEndpoint('https://web.push.apple.com/QGabc')).toBe(true);
    expect(isAllowedPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=abc')).toBe(
      true
    );
  });

  it('rejects arbitrary hosts, ports and credentials', () => {
    expect(isAllowedPushEndpoint('https://evil.example/push')).toBe(false);
    expect(isAllowedPushEndpoint('https://127.0.0.1/push')).toBe(false);
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com:8443/fcm/send/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://user:pass@fcm.googleapis.com/fcm/send/x')).toBe(false);
    expect(isAllowedPushEndpoint('http://fcm.googleapis.com/fcm/send/x')).toBe(false);
  });

  it('does not accept look-alike suffixes', () => {
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com.evil.example/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://evilnotify.windows.com/x')).toBe(false);
    expect(isAllowedPushEndpoint('https://notify.windows.com.evil.example/x')).toBe(false);
  });

  it('rejects malformed, empty and oversized values', () => {
    expect(isAllowedPushEndpoint('not a url')).toBe(false);
    expect(isAllowedPushEndpoint('')).toBe(false);
    expect(isAllowedPushEndpoint(undefined)).toBe(false);
    expect(isAllowedPushEndpoint(42)).toBe(false);
    expect(isAllowedPushEndpoint('https://fcm.googleapis.com/' + 'a'.repeat(2000))).toBe(false);
  });
});
