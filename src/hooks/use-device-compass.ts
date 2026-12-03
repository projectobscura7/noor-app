'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { headingFromAlpha, normalizeDegrees, smoothHeading } from '@/lib/qibla';

export type CompassStatus =
  | 'idle'
  | 'requesting'
  | 'waiting'
  | 'active'
  | 'denied'
  | 'unsupported';

interface CompassSnapshot {
  /** Magnetic heading of the top of the screen, clockwise from magnetic north. */
  heading: number | null;
  /** Native accuracy in degrees when the platform reports it (iOS). */
  accuracy: number | null;
  /** Largest pitch/roll angle; used to suggest holding the phone flat. */
  tilt: number;
}

type CompassEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
};

const INITIAL_SNAPSHOT: CompassSnapshot = { heading: null, accuracy: null, tilt: 0 };

function screenAngleDegrees(): number {
  if (typeof window === 'undefined') return 0;

  const angle = window.screen?.orientation?.angle;
  if (typeof angle === 'number' && Number.isFinite(angle)) {
    return normalizeDegrees(angle);
  }

  // `window.orientation` uses the opposite sign from screen.orientation.angle.
  const legacy = (window as Window & { orientation?: number }).orientation;
  return typeof legacy === 'number' ? normalizeDegrees(-legacy) : 0;
}

function readMagneticHeading(event: CompassEvent): number | null {
  // Safari's CompassHeading is already an absolute magnetic heading and works
  // when the phone is held upright as well as flat.
  const webkitHeading = event.webkitCompassHeading;
  if (
    typeof webkitHeading === 'number' &&
    Number.isFinite(webkitHeading) &&
    webkitHeading >= 0
  ) {
    return normalizeDegrees(webkitHeading);
  }

  // Chrome exposes a world-referenced orientation; relative-only events are
  // ignored because their alpha starts wherever the device happened to boot.
  // Alpha is yaw about the vertical axis, so `360 - alpha` is the compass
  // bearing of the top edge and stays valid when the phone is tilted.
  if (event.absolute && event.alpha !== null) {
    return headingFromAlpha(event.alpha);
  }

  return null;
}

/**
 * Device compass with permission handling, tilt compensation, screen-rotation
 * correction and circular smoothing.
 *
 * Reads are throttled to ~25 Hz: sensor events arrive at 60 Hz and re-rendering
 * the rose on every sample makes the needle visibly jitter.
 */
export function useDeviceCompass() {
  const [status, setStatus] = useState<CompassStatus>('idle');
  const [enabled, setEnabled] = useState(false);
  const [snapshot, setSnapshot] = useState<CompassSnapshot>(INITIAL_SNAPSHOT);
  const enabledRef = useRef(false);

  const enable = useCallback(async () => {
    if (enabledRef.current) return;
    if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
      setStatus('unsupported');
      return;
    }

    setStatus('requesting');
    try {
      const requestPermission = (
        DeviceOrientationEvent as unknown as {
          requestPermission?: () => Promise<string>;
        }
      ).requestPermission;

      // iOS 13+ requires an explicit permission prompt from a user gesture.
      if (typeof requestPermission === 'function') {
        const permission = await requestPermission.call(DeviceOrientationEvent);
        if (permission !== 'granted') {
          setStatus('denied');
          return;
        }
      }

      enabledRef.current = true;
      setSnapshot(INITIAL_SNAPSHOT);
      setStatus('waiting');
      setEnabled(true);
    } catch {
      setStatus('denied');
    }
  }, []);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    let lastHeading: number | null = null;
    let lastPublished = 0;
    let hasReading = false;

    const handleOrientation = (rawEvent: Event) => {
      const event = rawEvent as CompassEvent;
      const magnetic = readMagneticHeading(event);
      if (magnetic === null) return;

      // Orientation values are in the device frame; rotate them into the
      // screen frame so a landscape grip still points at the Kaaba.
      const heading = normalizeDegrees(magnetic + screenAngleDegrees());
      const smoothed = smoothHeading(lastHeading, heading);
      lastHeading = smoothed;

      const rawAccuracy = event.webkitCompassAccuracy;
      const accuracy =
        typeof rawAccuracy === 'number' && Number.isFinite(rawAccuracy) && rawAccuracy >= 0
          ? rawAccuracy
          : null;
      const tilt = Math.max(Math.abs(event.beta ?? 0), Math.abs(event.gamma ?? 0));

      const now = performance.now();
      if (!hasReading) {
        hasReading = true;
        lastPublished = now;
        setStatus('active');
        setSnapshot({ heading: smoothed, accuracy, tilt });
        return;
      }

      if (now - lastPublished >= 40) {
        lastPublished = now;
        setSnapshot({ heading: smoothed, accuracy, tilt });
      }
    };

    const timeout = window.setTimeout(() => {
      if (!hasReading) {
        setStatus((current) => (current === 'waiting' ? 'unsupported' : current));
      }
    }, 7000);

    window.addEventListener('deviceorientationabsolute', handleOrientation);
    window.addEventListener('deviceorientation', handleOrientation);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('deviceorientationabsolute', handleOrientation);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [enabled]);

  return {
    status,
    enabled,
    enable,
    ...snapshot,
  };
}
