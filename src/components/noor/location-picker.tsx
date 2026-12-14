'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { Search, MapPin, Navigation, Check, X, Loader2, Satellite, Map } from 'lucide-react';
import { searchCitiesCached, reverseGeocodeCached } from '@/lib/geocode';
import {
  getCurrentPosition,
  getGeolocationErrorCode,
  LOCATION_ERROR_KEYS,
  type GeolocationErrorCode,
} from '@/lib/geolocation';
import { useT } from '@/lib/i18n';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

// Dynamic import — Leaflet requires browser APIs
const MapView = dynamic<import('./map-view').MapViewProps>(
  () => import('./map-view').then(mod => ({ default: mod.MapView })),
  {
    ssr: false,
    loading: () => <MapLoadingFallback />,
  }
);

function MapLoadingFallback() {
  const t = useT();
  return (
    <div className="flex items-center justify-center bg-muted/30 rounded-xl" style={{ height: 280 }}>
      <div className="flex flex-col items-center gap-2">
        <div className="w-7 h-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        <span className="text-xs text-muted-foreground">{t('location.loadingMap')}</span>
      </div>
    </div>
  );
}

// ─── Types ────────────────────────────────────────────────────────

export interface LocationResult {
  lat: number;
  lon: number;
  displayName: string;
  shortName: string;
}

interface LocationPickerProps {
  latitude: number;
  longitude: number;
  locationName: string;
  onLocationSelect: (location: LocationResult) => void;
  onCancel: () => void;
  isOnline?: boolean;
}

// ─── Shared cached geocoding ──────────────────────────────────────

async function searchLocations(query: string): Promise<LocationResult[]> {
  if (!query || query.length < 2) return [];
  const results = await searchCitiesCached(query);
  return results.map(r => ({ lat: r.lat, lon: r.lon, displayName: r.displayName, shortName: r.shortName }));
}

// ─── Main Component ───────────────────────────────────────────────

export function LocationPicker({ latitude, longitude, locationName, onLocationSelect, onCancel, isOnline = true }: LocationPickerProps) {
  const t = useT();
  const [isLocating, setIsLocating] = useState(false);
  const [gpsError, setGpsError] = useState<GeolocationErrorCode | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedLat, setSelectedLat] = useState(latitude);
  const [selectedLon, setSelectedLon] = useState(longitude);
  const [selectedName, setSelectedName] = useState(locationName);
  const [showResults, setShowResults] = useState(false);
  const [isReverseGeocoding, setIsReverseGeocoding] = useState(false);
  const [isSatellite, setIsSatellite] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Close results on outside click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowResults(false);
      }
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Debounced search
  const handleSearchChange = useCallback((value: string) => {
    setSearchQuery(value);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (value.length < 2) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }
    setIsSearching(true);
    searchTimerRef.current = setTimeout(async () => {
      const results = await searchLocations(value);
      setSearchResults(results);
      setShowResults(results.length > 0);
      setIsSearching(false);
    }, 400);
  }, []);

  // Handle map click
  const handleMapClick = useCallback(async (lat: number, lon: number) => {
    setSelectedLat(lat);
    setSelectedLon(lon);
    setIsReverseGeocoding(true);
    const name = await reverseGeocodeCached(lat, lon);
    setSelectedName(name);
    setIsReverseGeocoding(false);
  }, []);

  // Handle search result selection
  const handleResultSelect = useCallback((result: LocationResult) => {
    setSelectedLat(result.lat);
    setSelectedLon(result.lon);
    setSelectedName(result.shortName);
    setSearchQuery('');
    setShowResults(false);
    setSearchResults([]);
  }, []);

  // Handle GPS detect
  const handleGpsDetect = useCallback(async () => {
    setGpsError(null);
    setIsLocating(true);
    try {
      const pos = await getCurrentPosition({ enableHighAccuracy: true, timeout: 10000 });
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      setSelectedLat(lat);
      setSelectedLon(lon);
      setIsReverseGeocoding(true);
      const name = await reverseGeocodeCached(lat, lon);
      setSelectedName(name);
    } catch (error) {
      setGpsError(getGeolocationErrorCode(error));
    } finally {
      setIsLocating(false);
      setIsReverseGeocoding(false);
    }
  }, []);

  // Confirm selection
  const handleConfirm = useCallback(() => {
    const fallbackName = `${selectedLat.toFixed(2)}°, ${selectedLon.toFixed(2)}°`;
    const name = selectedName.trim() || fallbackName;
    onLocationSelect({
      lat: selectedLat,
      lon: selectedLon,
      displayName: name,
      shortName: name.split(',').slice(0, 2).join(',').trim() || fallbackName,
    });
  }, [selectedLat, selectedLon, selectedName, onLocationSelect]);

  return (
    <div className="space-y-3">
      {/* Search bar — only when online. Keep this layer above the map
          overlays (also `z-[1000]`): the map comes later in the DOM and
          would otherwise paint its location pill over the results. */}
      {isOnline && (
        <div ref={searchRef} className="relative z-[1100]">
          <div className="relative">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowResults(true)}
              placeholder={t('location.searchPlaceholder')}
              className="ps-9 pe-9 h-10 text-sm"
            />
            {isSearching && (
              <Loader2 className="absolute end-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary animate-spin" />
            )}
            {!isSearching && searchQuery && (
              <button
                onClick={() => { setSearchQuery(''); setSearchResults([]); setShowResults(false); }}
                className="absolute end-3 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
              </button>
            )}
          </div>

          {/* Search results dropdown */}
          {showResults && searchResults.length > 0 && (
            <div className="absolute z-[1000] top-full left-0 right-0 mt-1 bg-popover border border-border rounded-xl shadow-lg overflow-hidden">
              <div className="max-h-[240px] overflow-y-auto">
                {searchResults.map((result, i) => (
                  <button
                    key={i}
                    onClick={() => handleResultSelect(result)}
                    className="w-full text-start px-3 py-2.5 hover:bg-muted transition-colors border-b border-border/50 last:border-0 flex items-start gap-2.5"
                  >
                    <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{result.shortName}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{result.displayName}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Map container — only when online. Show coordinates fallback when offline */}
      {isOnline ? (
        <div className="relative isolate rounded-xl overflow-hidden border border-border shadow-sm">
          <MapView lat={selectedLat} lon={selectedLon} onMapClick={handleMapClick} isSatellite={isSatellite} />

          {/* Location name overlay — top left */}
          <div className="absolute top-3 left-3 z-[1000] bg-background/90 backdrop-blur-sm rounded-lg px-2.5 py-1.5 shadow-sm border border-border/50 max-w-[calc(100%-80px)]">
            {isReverseGeocoding ? (
              <div className="flex items-center gap-1.5">
                <Loader2 className="w-3 h-3 text-primary animate-spin" />
                <span className="text-[11px] text-muted-foreground">{t('location.findingLocation')}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <MapPin className="w-3 h-3 text-primary shrink-0" />
                <span className="text-[11px] font-medium truncate">{selectedName}</span>
              </div>
            )}
          </div>

          {/* Satellite toggle — top right */}
          <button
            onClick={() => setIsSatellite(v => !v)}
            className="absolute top-3 right-3 z-[1000] bg-background/90 backdrop-blur-sm rounded-lg px-2.5 py-1.5 shadow-sm border border-border/50 flex items-center gap-1.5 hover:bg-background transition-colors"
            title={isSatellite ? t('location.switchToMap') : t('location.switchToSatellite')}
          >
            {isSatellite ? (
              <>
                <Map className="w-3.5 h-3.5 text-primary" />
                <span className="text-[11px] font-medium">{t('location.map')}</span>
              </>
            ) : (
              <>
                <Satellite className="w-3.5 h-3.5 text-primary" />
                <span className="text-[11px] font-medium">{t('location.satellite')}</span>
              </>
            )}
          </button>

          {/* Coordinates — bottom right */}
          <div className="absolute bottom-3 right-3 z-[1000] bg-background/90 backdrop-blur-sm rounded-lg px-2 py-1 shadow-sm border border-border/50">
            <span className="text-[10px] font-mono text-muted-foreground">
              {selectedLat.toFixed(4)}, {selectedLon.toFixed(4)}
            </span>
          </div>

          {/* Click hint — bottom left */}
          <div className="absolute bottom-3 left-3 z-[1000] bg-background/90 backdrop-blur-sm rounded-lg px-2 py-1 shadow-sm border border-border/50">
            <span className="text-[10px] text-muted-foreground">{t('location.tapToPick')}</span>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span className="text-sm font-medium">{t('location.manualCoordinates')}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-muted-foreground">{t('location.latitude')}</label>
              <Input
                type="number"
                step="0.0001"
                value={selectedLat}
                onChange={(e) => {
                  const value = parseFloat(e.target.value);
                  if (!Number.isFinite(value)) return;
                  setSelectedLat(value);
                  setSelectedName(`${value.toFixed(2)}°, ${selectedLon.toFixed(2)}°`);
                }}
                className="h-9 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground">{t('location.longitude')}</label>
              <Input
                type="number"
                step="0.0001"
                value={selectedLon}
                onChange={(e) => {
                  const value = parseFloat(e.target.value);
                  if (!Number.isFinite(value)) return;
                  setSelectedLon(value);
                  setSelectedName(`${selectedLat.toFixed(2)}°, ${value.toFixed(2)}°`);
                }}
                className="h-9 text-sm font-mono"
              />
            </div>
          </div>
          <p className="text-[10px] text-muted-foreground">{t('location.manualHint')}</p>
        </div>
      )}

      {/* Selected location name */}
      <div className="flex items-center gap-2 px-1">
        <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
        <span className="text-sm font-medium truncate">{selectedName}</span>
      </div>

      {/* Action buttons */}
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleGpsDetect()}
          disabled={isLocating}
          className="flex-1 text-xs"
        >
          {isLocating ? (
            <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
          ) : (
            <Navigation className="w-3.5 h-3.5 mr-1.5" />
          )}
          {t('settings.detectMyLocation')}
        </Button>
        <Button variant="outline" size="sm" onClick={onCancel} className="text-xs">
          {t('common.cancel')}
        </Button>
        <Button size="sm" onClick={handleConfirm} className="flex-1 text-xs">
          <Check className="w-3.5 h-3.5 mr-1.5" />
          {t('location.useThisLocation')}
        </Button>
      </div>
      {gpsError && (
        <p className="text-xs text-destructive">{t(LOCATION_ERROR_KEYS[gpsError])}</p>
      )}
    </div>
  );
}