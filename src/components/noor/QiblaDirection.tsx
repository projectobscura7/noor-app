'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Compass, MapPin, AlertCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNoorStore } from '@/stores/useNoorStore';
import { useAppSettings } from '@/lib/app-settings';
import { LOCATION_ERROR_KEYS } from '@/lib/geolocation';
import { useT } from '@/lib/i18n';

const QIBLA_LAT = 21.4225;
const QIBLA_LON = 39.8262;

function calculateQiblaDirection(lat: number, lon: number): number {
  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;
  const kaabaLatRad = (QIBLA_LAT * Math.PI) / 180;
  const kaabaLonRad = (QIBLA_LON * Math.PI) / 180;

  const dLon = kaabaLonRad - lonRad;
  const x = Math.sin(dLon);
  const y = Math.cos(latRad) * Math.tan(kaabaLatRad) - Math.sin(latRad) * Math.cos(dLon);

  let qibla = (Math.atan2(x, y) * 180) / Math.PI;
  if (qibla < 0) qibla += 360;
  return qibla;
}

export default function QiblaDirection() {
  const t = useT();
  // The live app's single source of truth for location is app-settings.
  const { settings, hydrated, detecting, locationError } = useAppSettings();
  const openSettings = useNoorStore((s) => s.openSettings);

  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [compassError, setCompassError] = useState<string | null>(null);
  const [useCompass, setUseCompass] = useState(false);

  const qiblaAngle = calculateQiblaDirection(settings.latitude, settings.longitude);
  const hasLocation =
    Number.isFinite(settings.latitude) && Number.isFinite(settings.longitude);

  // Device orientation for compass
  useEffect(() => {
    if (!useCompass || typeof window === 'undefined') return;

    const handleOrientation = (e: DeviceOrientationEvent) => {
      // iOS reports an absolute magnetic heading; `alpha` alone is relative to
      // wherever the device happened to start, so it can point anywhere.
      const iosHeading = (e as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      const absolute = typeof iosHeading === 'number'
        ? iosHeading
        : e.absolute && e.alpha !== null
          ? 360 - e.alpha
          : null;
      if (absolute === null) return;

      // Compensate for the screen rotation so the arrow points at the Kaaba
      // regardless of how the phone is held.
      const screenAngle = typeof screen !== 'undefined' && screen.orientation
        ? screen.orientation.angle
        : (window as unknown as { orientation?: number }).orientation ?? 0;
      setDeviceHeading(((absolute + screenAngle) % 360 + 360) % 360);
    };

    // Chrome exposes an explicitly absolute event; iOS only has the relative
    // one with `webkitCompassHeading`.
    window.addEventListener('deviceorientationabsolute', handleOrientation as EventListener);
    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientationabsolute', handleOrientation as EventListener);
      window.removeEventListener('deviceorientation', handleOrientation);
    };
  }, [useCompass]);

  const handleUseCompass = async () => {
    setCompassError(null);
    try {
      const orientationEvent = typeof DeviceOrientationEvent !== 'undefined'
        ? (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
        : null;
      if (typeof orientationEvent?.requestPermission === 'function') {
        const response = await orientationEvent.requestPermission();
        if (response !== 'granted') {
          setCompassError(t('qibla.compassDenied'));
          return;
        }
      }
      setUseCompass(true);
    } catch {
      setCompassError(t('qibla.compassDenied'));
    }
  };

  const displayAngle = deviceHeading !== null ? qiblaAngle - deviceHeading : qiblaAngle;
  const distance = hasLocation
    ? (() => {
        const R = 6371;
        const dLat = ((QIBLA_LAT - settings.latitude) * Math.PI) / 180;
        const dLon = ((QIBLA_LON - settings.longitude) * Math.PI) / 180;
        const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos((settings.latitude * Math.PI) / 180) * Math.cos((QIBLA_LAT * Math.PI) / 180) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(R * c);
      })()
    : 0;

  if (!hydrated) {
    return (
      <div className="flex flex-col h-full">
        <div className="flex-1 overflow-y-auto reader-scroll">
          <div className="px-4 sm:px-6 py-8">
            <div className="max-w-lg mx-auto flex flex-col items-center">
              <Skeleton className="w-64 h-64 rounded-full" />
              <Skeleton className="h-4 w-32 mt-4 rounded" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 overflow-y-auto reader-scroll">
        <div className="px-4 sm:px-6 pb-8">
          <div className="max-w-lg mx-auto">

            {/* Header */}
            <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="pt-6 pb-6">
              <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">{t('qibla.title')}</h1>
              <p className="text-xs text-muted-foreground mt-0.5">{t('qibla.subtitle')}</p>
            </motion.div>

            <>
                {/* Compass */}
                <div className="flex justify-center mb-6">
                  <div className="relative w-64 h-64 sm:w-72 sm:h-72">
                    {/* Outer ring */}
                    <div className="absolute inset-0 rounded-full border-4 border-border/50 bg-card" />
                    <div className="absolute inset-2 rounded-full border border-border/30" />

                    {/* Direction markers */}
                    {(['qibla.north', 'qibla.east', 'qibla.south', 'qibla.west'] as const).map((key, i) => {
                      const angle = i * 90;
                      const dir = t(key);
                      return (
                        <div
                          key={key}
                          className="absolute text-xs font-bold text-muted-foreground"
                          style={{
                            top: '50%', left: '50%',
                            transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-108px) rotate(-${angle}deg)`,
                          }}
                        >
                          {i === 0 ? <span className="text-rose-500">{dir}</span> : dir}
                        </div>
                      );
                    })}

                    {/* Tick marks */}
                    {Array.from({ length: 36 }).map((_, i) => {
                      const angle = i * 10;
                      const isMajor = i % 3 === 0;
                      return (
                        <div
                          key={i}
                          className="absolute bg-muted-foreground/20"
                          style={{
                            top: '50%', left: '50%',
                            width: isMajor ? '2px' : '1px',
                            height: isMajor ? '10px' : '6px',
                            transformOrigin: `center ${-108}px`,
                            transform: `rotate(${angle}deg)`,
                          }}
                        />
                      );
                    })}

                    {/* Qibla Arrow */}
                    <motion.div
                      className="absolute inset-0 flex items-center justify-center"
                      animate={{ rotate: -displayAngle }}
                      transition={{ type: 'spring', damping: 20, stiffness: 100 }}
                    >
                      <div className="relative">
                        {/* Kaaba icon */}
                        <div className="w-12 h-12 rounded-xl bg-amber-500 flex items-center justify-center shadow-lg shadow-amber-200/30 dark:shadow-amber-900/30">
                          <Compass className="h-6 w-6 text-white" />
                        </div>
                        {/* Arrow pointing up */}
                        <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-r-[6px] border-b-[8px] border-l-transparent border-r-transparent border-b-amber-500" />
                      </div>
                    </motion.div>

                    {/* Center dot */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-muted-foreground/30" />
                  </div>
                </div>

                {/* Info */}
                <div className="text-center mb-6">
                  <p className="text-3xl font-bold text-foreground tabular-nums">
                    {`${Math.round(qiblaAngle)}°`}
                  </p>
                  <p className="text-sm text-muted-foreground mt-1">
                    {t('qibla.bearingLine', {
                      angle: Math.round(qiblaAngle),
                      distance: distance.toLocaleString(),
                    })}
                  </p>
                </div>

                {/* Compass toggle */}
                <div className="flex flex-col items-center gap-2 mb-6">
                  {!useCompass ? (
                    <Button variant="outline" size="sm" onClick={handleUseCompass}>
                      <Compass className="h-3.5 w-3.5 me-1.5" /> {t('qibla.useCompass')}
                    </Button>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                      <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      {deviceHeading !== null ? `${Math.round(deviceHeading)}°` : t('qibla.calibrating')}
                    </div>
                  )}
                  {compassError && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5" /> {compassError}
                    </p>
                  )}
                </div>

                {/* Location info */}
                <Card className="border-0 shadow-sm">
                  <div className="p-4">
                    <div className="flex items-center gap-2.5">
                      <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-muted-foreground truncate">
                          {settings.locationName ||
                            `${settings.latitude.toFixed(2)}°, ${settings.longitude.toFixed(2)}°`}
                        </p>
                        {detecting ? (
                          <p className="text-[10px] text-muted-foreground">
                            {t('home.detectingLocation')}
                          </p>
                        ) : !settings.locationDetected ? (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400">
                            {t('location.defaultTitle')}
                          </p>
                        ) : locationError ? (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400">
                            {t(LOCATION_ERROR_KEYS[locationError])}
                          </p>
                        ) : null}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-[10px] shrink-0"
                        onClick={() => openSettings('location')}
                      >
                        {t('settings.changeLocation')}
                      </Button>
                    </div>
                  </div>
                </Card>
              </>

          </div>
        </div>
      </div>
    </div>
  );
}