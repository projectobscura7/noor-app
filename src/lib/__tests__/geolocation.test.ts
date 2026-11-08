import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  GeolocationFailure,
  getCurrentPosition,
  getGeolocationErrorCode,
} from '@/lib/geolocation';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getGeolocationErrorCode', () => {
  it('maps DOM PositionError codes to typed codes', () => {
    expect(getGeolocationErrorCode({ code: 1 })).toBe('denied');
    expect(getGeolocationErrorCode({ code: 2 })).toBe('unavailable');
    expect(getGeolocationErrorCode({ code: 3 })).toBe('timeout');
    expect(getGeolocationErrorCode(new Error('boom'))).toBe('unknown');
    expect(getGeolocationErrorCode(new GeolocationFailure('insecure-origin'))).toBe(
      'insecure-origin'
    );
  });
});

describe('getCurrentPosition', () => {
  it('rejects on insecure origins without calling the API', async () => {
    const getPosition = vi.fn();
    vi.stubGlobal('window', { isSecureContext: false });
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: getPosition } });

    await expect(getCurrentPosition()).rejects.toMatchObject({ code: 'insecure-origin' });
    expect(getPosition).not.toHaveBeenCalled();
  });

  it('rejects when geolocation is unsupported', async () => {
    vi.stubGlobal('window', { isSecureContext: true });
    vi.stubGlobal('navigator', {});

    await expect(getCurrentPosition()).rejects.toMatchObject({ code: 'unsupported' });
  });

  it('resolves with the browser position', async () => {
    const position = { coords: { latitude: 40.4, longitude: 49.8 } };
    vi.stubGlobal('window', { isSecureContext: true });
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (ok: (value: unknown) => void) => ok(position),
      },
    });

    await expect(getCurrentPosition()).resolves.toBe(position);
  });

  it('maps a browser failure to a typed code', async () => {
    vi.stubGlobal('window', { isSecureContext: true });
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (_ok: unknown, fail: (error: { code: number }) => void) =>
          fail({ code: 2 }),
      },
    });

    await expect(getCurrentPosition()).rejects.toMatchObject({ code: 'unavailable' });
  });
});
