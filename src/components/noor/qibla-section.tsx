'use client';

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Navigation, RefreshCw } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useT } from '@/lib/i18n';

export function QiblaSection() {
  const t = useT();
  const [qiblaAngle, setQiblaAngle] = useState<number | null>(null);
  const [deviceHeading, setDeviceHeading] = useState(0);
  const [location, setLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const KAABA_LAT = 21.4225;
  const KAABA_LON = 39.8262;

  const calculateQibla = (lat: number, lon: number) => {
    const latR = (lat * Math.PI) / 180;
    const lonR = (lon * Math.PI) / 180;
    const kaabaLatR = (KAABA_LAT * Math.PI) / 180;
    const kaabaLonR = (KAABA_LON * Math.PI) / 180;

    const dLon = kaabaLonR - lonR;
    const x = Math.sin(dLon);
    const y = Math.cos(latR) * Math.tan(kaabaLatR) - Math.sin(latR) * Math.cos(dLon);

    let qibla = (Math.atan2(x, y) * 180) / Math.PI;
    if (qibla < 0) qibla += 360;
    return qibla;
  };

  useEffect(() => {
    const init = async () => {
      try {
        // Get user location
        if ('geolocation' in navigator) {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
          });
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          setLocation({ lat, lon });
          setQiblaAngle(calculateQibla(lat, lon));
        } else {
          // Default: Tbilisi
          const lat = 41.7;
          const lon = 44.8;
          setLocation({ lat, lon });
          setQiblaAngle(calculateQibla(lat, lon));
        }

        // Try to get device orientation
        if ('DeviceOrientationEvent' in window) {
          const handleOrientation = (e: DeviceOrientationEvent) => {
            if (e.alpha !== null) {
              setDeviceHeading(e.alpha);
            }
          };
          window.addEventListener('deviceorientation', handleOrientation);
          return () => window.removeEventListener('deviceorientation', handleOrientation);
        }
      } catch {
        // Fallback to default location
        const lat = 41.7;
        const lon = 44.8;
        setLocation({ lat, lon });
        setQiblaAngle(calculateQibla(lat, lon));
        setError(t('qibla.defaultLocation'));
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  const compassRotation = qiblaAngle !== null ? qiblaAngle - deviceHeading : 0;
  const distance = location
    ? getDistance(location.lat, location.lon, KAABA_LAT, KAABA_LON)
    : null;

  function getDistance(lat1: number, lon1: number, lat2: number, lon2: number): string {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const km = R * c;
    return km > 1000 ? `${(km / 1000).toFixed(0)}K km` : `${km.toFixed(0)} km`;
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold">{t('qibla.title')}</h2>
        <p className="text-xs text-muted-foreground">{t('qibla.subtitle')}</p>
      </div>

      {error && (
        <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded-lg text-center">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-10 h-10 border-3 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {/* Compass */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex justify-center"
          >
            <div className="relative w-64 h-64 sm:w-72 sm:h-72">
              {/* Outer Ring */}
              <div className="absolute inset-0 rounded-full bg-gradient-to-b from-muted to-muted/50 border-2 border-border shadow-inner" />

              {/* Degree Markers */}
              <div className="absolute inset-2 rounded-full bg-background border border-border/50" />

              {/* Cardinal Directions */}
              {[
                { label: 'N', angle: 0 },
                { label: 'E', angle: 90 },
                { label: 'S', angle: 180 },
                { label: 'W', angle: 270 },
              ].map(({ label, angle }) => (
                <div
                  key={label}
                  className="absolute font-bold text-xs"
                  style={{
                    top: '50%',
                    left: '50%',
                    transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-110px)`,
                  }}
                >
                  <span
                    className={label === 'N' ? 'text-rose-500 text-sm' : 'text-muted-foreground'}
                  >
                    {label}
                  </span>
                </div>
              ))}

              {/* Qibla Arrow */}
              {qiblaAngle !== null && (
                <div
                  className="absolute inset-0 flex items-center justify-center compass-needle"
                  style={{ transform: `rotate(${compassRotation}deg)` }}
                >
                  <div className="relative w-1.5 h-24">
                    {/* Arrow top (Qibla direction) */}
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[20px] border-b-primary" />
                    {/* Arrow body */}
                    <div className="absolute top-5 left-1/2 -translate-x-1/2 w-1 h-16 bg-gradient-to-b from-primary to-primary/30 rounded-full" />
                    {/* Kaaba symbol */}
                    <div className="absolute -top-7 left-1/2 -translate-x-1/2 w-5 h-5 rounded-sm bg-primary/10 border border-primary/30 flex items-center justify-center">
                      <span className="text-[8px] text-primary font-bold">K</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Center Dot */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-primary shadow-lg shadow-primary/30" />
            </div>
          </motion.div>

          {/* Info Cards */}
          <div className="grid grid-cols-2 gap-3">
            <Card className="p-4 text-center">
              <Navigation className="w-5 h-5 mx-auto text-primary mb-2" />
              <p className="text-xs text-muted-foreground">{t('qibla.direction')}</p>
              <p className="text-lg font-bold">{qiblaAngle?.toFixed(1)}°</p>
              <p className="text-[10px] text-muted-foreground">{t('qibla.fromNorth')}</p>
            </Card>
            <Card className="p-4 text-center">
              <MapPin className="w-5 h-5 mx-auto text-primary mb-2" />
              <p className="text-xs text-muted-foreground">{t('qibla.distance')}</p>
              <p className="text-lg font-bold">{distance}</p>
              <p className="text-[10px] text-muted-foreground">{t('qibla.toKaaba')}</p>
            </Card>
          </div>

          {location && (
            <Card className="p-3 bg-muted/30">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {t('qibla.yourLocation')} {location.lat.toFixed(2)}°N, {location.lon.toFixed(2)}°E
                </span>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}