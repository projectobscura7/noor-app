'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, Check, Compass, Gauge, MapPin, Navigation } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useNoorStore } from '@/stores/useNoorStore';
import { useAppSettings } from '@/lib/app-settings';
import { LOCATION_ERROR_KEYS } from '@/lib/geolocation';
import { useT } from '@/lib/i18n';
import { useDeviceCompass } from '@/hooks/use-device-compass';
import {
  distanceToKaabaKm,
  magneticDeclination,
  magneticToTrueHeading,
  qiblaBearing,
  shortestAngleDelta,
} from '@/lib/qibla';
import { cn } from '@/lib/utils';

const CARDINAL_KEYS = [
  { key: 'qibla.north', angle: 0 },
  { key: 'qibla.east', angle: 90 },
  { key: 'qibla.south', angle: 180 },
  { key: 'qibla.west', angle: 270 },
] as const;

function KaabaMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <path d="M12 2.8 20.2 7 12 11.2 3.8 7 12 2.8Z" fill="currentColor" opacity="0.5" />
      <path d="M3.8 7 12 11.2v10L3.8 17V7Z" fill="currentColor" opacity="0.82" />
      <path d="M20.2 7 12 11.2v10l8.2-4.2V7Z" fill="currentColor" opacity="0.65" />
      <path d="M7.2 13.2h9.6v1.6H7.2z" fill="white" opacity="0.85" />
      <path d="M13.1 14.8h2.3v4.1h-2.3z" fill="white" opacity="0.7" />
    </svg>
  );
}

/**
 * Qibla finder.
 *
 * The compass rose rotates by the live true-north heading while the Kaaba
 * marker stays fixed on the rose at the great-circle bearing. Turning the
 * phone until the marker sits under the fixed pointer means facing the Qibla.
 */
export default function QiblaDirection() {
  const t = useT();
  // The live app's single source of truth for location is app-settings.
  const { settings, hydrated, detecting, locationError } = useAppSettings();
  const openSettings = useNoorStore((s) => s.openSettings);
  const { status, enabled, enable, heading, accuracy, tilt } = useDeviceCompass();

  const qiblaAngle = useMemo(
    () => qiblaBearing(settings.latitude, settings.longitude),
    [settings.latitude, settings.longitude]
  );
  const distance = useMemo(
    () => distanceToKaabaKm(settings.latitude, settings.longitude),
    [settings.latitude, settings.longitude]
  );
  // Browser compasses report magnetic north. The Qibla bearing is true north,
  // so applying the local WMM declination removes a systematic error that is
  // >6° in Baku and double digits at some latitudes.
  const declination = useMemo(
    () => magneticDeclination(settings.latitude, settings.longitude),
    [settings.latitude, settings.longitude]
  );

  const trueHeading = heading === null ? null : magneticToTrueHeading(heading, declination);
  const delta = trueHeading === null ? null : shortestAngleDelta(trueHeading, qiblaAngle);
  const aligned = delta !== null && Math.abs(delta) <= 5;
  const compassActive = status === 'active' && trueHeading !== null;

  // Keep the rose rotation continuous so crossing north animates the short
  // way instead of spinning almost a full turn.
  const [roseRotation, setRoseRotation] = useState(0);
  useEffect(() => {
    if (trueHeading === null) return;
    setRoseRotation((previous) => previous + shortestAngleDelta(previous, -trueHeading));
  }, [trueHeading]);

  const wasAligned = useRef(false);
  useEffect(() => {
    if (aligned && !wasAligned.current && typeof navigator !== 'undefined') {
      navigator.vibrate?.(35);
    }
    wasAligned.current = aligned;
  }, [aligned]);

  if (!hydrated) {
    return (
      <div className="flex h-full flex-col">
        <div className="reader-scroll flex-1 overflow-y-auto">
          <div className="px-4 py-8 sm:px-6">
            <div className="mx-auto flex max-w-lg flex-col items-center">
              <Skeleton className="h-64 w-64 rounded-full" />
              <Skeleton className="mt-4 h-4 w-32 rounded" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="reader-scroll flex-1 overflow-y-auto">
        <div className="px-4 pb-8 sm:px-6">
          <div className="qibla-layout mx-auto max-w-lg">
            {/* Header */}
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="qibla-header pb-6 pt-6"
            >
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {t('qibla.title')}
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">{t('qibla.subtitle')}</p>
            </motion.div>

            {/* Compass */}
            <div
              data-qibla-compass
              className="qibla-compass relative mx-auto mb-5 flex h-64 w-64 items-center justify-center sm:h-72 sm:w-72 [--compass-label:6.5rem] [--compass-marker:4.6rem] [--compass-tick:7.2rem] sm:[--compass-label:7.35rem] sm:[--compass-marker:5.35rem] sm:[--compass-tick:8.15rem]"
              role="img"
              aria-label={t('qibla.bearingLine', {
                angle: Math.round(qiblaAngle),
                distance: Math.round(distance).toLocaleString(),
              })}
            >
              <div
                className={cn(
                  'absolute inset-0 rounded-full bg-gradient-to-br from-navy-800 via-navy-900 to-navy-950 shadow-2xl shadow-navy-950/30 transition-shadow duration-500',
                  aligned && 'shadow-emerald-500/25'
                )}
              >
                <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_22%,rgba(96,165,250,0.22),transparent_55%)]" />
                <div className="absolute inset-2 rounded-full border border-white/10" />
                <div className="absolute inset-5 rounded-full border border-white/5" />

                <motion.div
                  className="absolute inset-0"
                  aria-hidden="true"
                  animate={{ rotate: roseRotation }}
                  transition={{ type: 'spring', stiffness: 120, damping: 24, mass: 0.6 }}
                >
                  {/* Tick marks — 5° minor, 10° medium, 30° major. */}
                  {Array.from({ length: 72 }).map((_, index) => {
                    const angle = index * 5;
                    const isMajor = index % 6 === 0;
                    const isMedium = index % 2 === 0;
                    return (
                      <div
                        key={angle}
                        className={cn(
                          'absolute left-1/2 top-1/2 rounded-full',
                          isMajor ? 'bg-white/45' : isMedium ? 'bg-white/25' : 'bg-white/10'
                        )}
                        style={{
                          width: isMajor ? 2 : 1,
                          height: isMajor ? 9 : isMedium ? 5 : 3,
                          transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(calc(-1 * var(--compass-tick)))`,
                        }}
                      />
                    );
                  })}

                  {/* Cardinal labels */}
                  {CARDINAL_KEYS.map(({ key, angle }) => (
                    <span
                      key={key}
                      className={cn(
                        'absolute left-1/2 top-1/2 text-[11px] font-semibold',
                        angle === 0 ? 'text-amber-300' : 'text-white/60'
                      )}
                      style={{
                        transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(calc(-1 * var(--compass-label))) rotate(${-angle}deg) rotate(${-roseRotation}deg)`,
                      }}
                    >
                      {t(key)}
                    </span>
                  ))}

                  {/* Kaaba marker on the rose, fixed at the true bearing */}
                  <div
                    className="absolute left-1/2 top-1/2 z-10"
                    style={{
                      transform: `translate(-50%, -50%) rotate(${qiblaAngle}deg) translateY(calc(-1 * var(--compass-marker)))`,
                    }}
                  >
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-orange-500 text-navy-950 shadow-lg shadow-amber-500/30"
                      style={{ transform: `rotate(${-qiblaAngle}deg) rotate(${-roseRotation}deg)` }}
                    >
                      <KaabaMark className="h-5 w-5" />
                    </div>
                  </div>
                </motion.div>

                {/* Fixed pointer: the direction the top of the phone faces. */}
                {compassActive && (
                  <div
                    className="absolute left-1/2 top-0 z-30 -translate-x-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  >
                    <div
                      className={cn(
                        'h-0 w-0 border-x-[7px] border-t-[10px] border-x-transparent drop-shadow',
                        aligned ? 'border-t-emerald-400' : 'border-t-amber-300'
                      )}
                    />
                  </div>
                )}

                {/* Centre read-out */}
                <div className="absolute left-1/2 top-1/2 z-20 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/10 bg-white/5 backdrop-blur-sm">
                  {compassActive && delta !== null ? (
                    aligned ? (
                      <Check className="h-6 w-6 text-emerald-300" />
                    ) : (
                      <span className="text-sm font-bold tabular-nums text-white">
                        {Math.abs(Math.round(delta))}°
                      </span>
                    )
                  ) : (
                    <Compass className="h-6 w-6 text-white/45" />
                  )}
                </div>
              </div>
            </div>

            <div className="qibla-details" data-qibla-details>
            {/* Compass status */}
            <div className="mb-5 flex flex-col items-center gap-2 text-center">
              {/* Announce only the alignment milestone, not every live degree. */}
              <span className="sr-only" role="status">
                {aligned ? t('qibla.aligned') : ''}
              </span>

              {status === 'idle' && (
                <Button variant="outline" size="sm" className="touch-target" onClick={() => void enable()}>
                  <Compass className="h-3.5 w-3.5 me-1.5" /> {t('qibla.useCompass')}
                </Button>
              )}

              {status === 'requesting' && (
                <p className="text-xs font-medium text-muted-foreground">{t('qibla.calibrating')}</p>
              )}

              {status === 'waiting' && (
                <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <div className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  {t('qibla.waiting')}
                </div>
              )}

              {status === 'denied' && (
                <p className="flex items-center gap-1 text-xs text-destructive">
                  <AlertCircle className="h-3.5 w-3.5" /> {t('qibla.compassDenied')}
                </p>
              )}

              {status === 'unsupported' && (
                <p className="flex max-w-sm items-center gap-1.5 text-xs text-muted-foreground">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" /> {t('qibla.unsupported')}
                </p>
              )}

              {compassActive && delta !== null && (
                <>
                  <div
                    className={cn(
                      'inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold',
                      aligned
                        ? 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300'
                        : 'bg-amber-500/10 text-amber-800 dark:bg-amber-400/10 dark:text-amber-300'
                    )}
                  >
                    {aligned ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Navigation className={cn('h-4 w-4', delta < 0 && '-scale-x-100')} />
                    )}
                    {aligned
                      ? t('qibla.aligned')
                      : t(delta > 0 ? 'qibla.turnRight' : 'qibla.turnLeft', {
                          angle: Math.round(Math.abs(delta)),
                        })}
                  </div>

                  <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                    {accuracy !== null && (
                      <span className="inline-flex items-center gap-1">
                        <Gauge className="h-3 w-3" /> {t('qibla.accuracy', { angle: Math.round(accuracy) })}
                      </span>
                    )}
                    <span>{t('qibla.trueNorth')}</span>
                  </div>

                  {accuracy !== null && accuracy > 25 && (
                    <p className="max-w-xs text-[11px] text-amber-700 dark:text-amber-300">
                      {t('qibla.calibrationHint')}
                    </p>
                  )}

                  {tilt > 40 && (
                    <p className="max-w-xs text-[11px] text-amber-700 dark:text-amber-300">
                      {t('qibla.levelHint')}
                    </p>
                  )}
                </>
              )}
            </div>

            {/* Bearings */}
            <div className="mb-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-card p-4 text-center shadow-sm">
                <p className="text-2xl font-bold tabular-nums text-foreground">
                  {Math.round(qiblaAngle)}°
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">{t('qibla.fromNorth')}</p>
              </div>
              <div className="rounded-2xl bg-card p-4 text-center shadow-sm">
                <p className="text-2xl font-bold tabular-nums text-foreground">
                  {Math.round(distance).toLocaleString()}
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {t('qibla.toKaaba')} · km
                </p>
              </div>
            </div>

            {/* Location info */}
            <Card className="border-0 shadow-sm">
              <div className="p-4">
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-muted-foreground">
                      {settings.locationName ||
                        `${settings.latitude.toFixed(2)}°, ${settings.longitude.toFixed(2)}°`}
                    </p>
                    {detecting ? (
                      <p className="text-[10px] text-muted-foreground">
                        {t('home.detectingLocation')}
                      </p>
                    ) : !settings.locationDetected ? (
                      <p className="text-[10px] text-amber-700 dark:text-amber-300">
                        {t('location.defaultTitle')}
                      </p>
                    ) : locationError ? (
                      <p className="text-[10px] text-amber-700 dark:text-amber-300">
                        {t(LOCATION_ERROR_KEYS[locationError])}
                      </p>
                    ) : null}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 shrink-0 px-2 text-[10px] touch-target"
                    onClick={() => openSettings('location')}
                  >
                    {t('settings.changeLocation')}
                  </Button>
                </div>
              </div>
            </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
