'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';

// ─── Tile URLs ─────────────────────────────────────────────────────

const STREET_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const SATELLITE_URL = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const SATELLITE_LABELS_URL = 'https://stamen-tiles-{s}.a.ssl.fastly.net/toner-labels/{z}/{x}/{y}{r}.png';

// ─── Custom marker icon (SVG-based, no external images) ──────────

function createMarkerIcon(): L.DivIcon {
  return L.divIcon({
    html: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42" fill="none">
      <path d="M16 0C7.163 0 0 7.163 0 16c0 12 16 26 16 26s16-14 16-26C32 7.163 24.837 0 16 0z" fill="#10b981" stroke="#fff" stroke-width="2"/>
      <circle cx="16" cy="15" r="6" fill="#fff"/>
    </svg>`,
    className: '',
    iconSize: [32, 42],
    iconAnchor: [16, 42],
    popupAnchor: [0, -42],
  });
}

const markerIcon = createMarkerIcon();

// ─── Map click handler ────────────────────────────────────────────

function MapClickHandler({ onMapClick }: { onMapClick: (lat: number, lon: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// ─── Move map to coords ───────────────────────────────────────────

function MapUpdater({ lat, lon }: { lat: number; lon: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lon], map.getZoom(), { animate: true });
  }, [lat, lon, map]);
  return null;
}

// ─── Layer switcher (manages two tile layers directly) ────────────

function LayerSwitcher({ isSatellite }: { isSatellite: boolean }) {
  const map = useMap();
  const streetRef = useRef<L.TileLayer | null>(null);
  const satRef = useRef<L.TileLayer | null>(null);
  const satLabelsRef = useRef<L.TileLayer | null>(null);
  const satAdded = useRef(false);

  // Create layers once
  useEffect(() => {
    streetRef.current = L.tileLayer(STREET_URL, { maxZoom: 19 }).addTo(map);
    satRef.current = L.tileLayer(SATELLITE_URL, { maxZoom: 19 });
    satLabelsRef.current = L.tileLayer(SATELLITE_LABELS_URL, { maxZoom: 19, opacity: 0.7 });

    return () => {
      streetRef.current?.remove();
      satRef.current?.remove();
      satLabelsRef.current?.remove();
    };
  }, [map]);

  // Toggle between layers
  useEffect(() => {
    if (!streetRef.current || !satRef.current || !satLabelsRef.current) return;

    if (isSatellite) {
      map.removeLayer(streetRef.current);
      if (!satAdded.current) {
        satRef.current.addTo(map);
        satLabelsRef.current?.addTo(map);
        satAdded.current = true;
      }
    } else {
      if (satAdded.current) {
        satRef.current?.remove();
        satLabelsRef.current?.remove();
        satAdded.current = false;
      }
      streetRef.current.addTo(map);
    }
  }, [isSatellite, map]);

  return null;
}

// ─── Exported Map View ────────────────────────────────────────────

export interface MapViewProps {
  lat: number;
  lon: number;
  onMapClick: (lat: number, lon: number) => void;
  isSatellite?: boolean;
}

export function MapView({ lat, lon, onMapClick, isSatellite = false }: MapViewProps) {
  return (
    <MapContainer
      center={[lat, lon]}
      zoom={10}
      style={{ height: '280px', width: '100%' }}
      zoomControl={false}
      attributionControl={false}
      className="z-0"
    >
      <LayerSwitcher isSatellite={isSatellite} />
      <Marker position={[lat, lon]} icon={markerIcon} />
      <MapClickHandler onMapClick={onMapClick} />
      <MapUpdater lat={lat} lon={lon} />
    </MapContainer>
  );
}