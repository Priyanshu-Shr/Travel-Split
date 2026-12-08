'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, MapPin } from 'lucide-react';
import type { StopWithMeta } from './types';

interface Coords {
  lat: number;
  lng: number;
}

export function RouteMap({ stops }: { stops: StopWithMeta[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<unknown>(null);
  const [coordsMap, setCoordsMap] = useState<Record<string, Coords>>({});
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  // Resolve missing stop coordinates via /api/geocode (with cache & graceful fallback)
  useEffect(() => {
    let cancelled = false;
    async function resolveStops() {
      const next: Record<string, Coords> = {};
      let hadFallback = false;

      for (const s of stops) {
        if (typeof s.lat === 'number' && typeof s.lng === 'number') {
          next[s.id] = { lat: s.lat, lng: s.lng };
        } else {
          try {
            const res = await fetch(`/api/geocode?q=${encodeURIComponent(s.name)}`);
            const data = await res.json();
            if (typeof data.lat === 'number' && typeof data.lng === 'number') {
              next[s.id] = { lat: data.lat, lng: data.lng };
            } else {
              hadFallback = true;
            }
          } catch {
            hadFallback = true;
          }
        }
      }

      if (!cancelled) {
        setCoordsMap(next);
        setFallbackNotice(
          hadFallback && Object.keys(next).length === 0
            ? 'Map geocoding unavailable right now — route list above remains fully functional.'
            : hadFallback
              ? 'Some stops could not be geocoded; showing available pins.'
              : null
        );
      }
    }
    resolveStops();
    return () => {
      cancelled = true;
    };
  }, [stops]);

  useEffect(() => {
    const points = stops
      .map((s) => ({ stop: s, coords: coordsMap[s.id] }))
      .filter((p): p is { stop: StopWithMeta; coords: Coords } => Boolean(p.coords));

    if (points.length === 0 || !containerRef.current) return;

    let destroyed = false;
    async function renderMap() {
      const L = (await import('leaflet')).default;
      if (destroyed || !containerRef.current) return;

      // Load Leaflet CSS via CDN link once if not already present
      if (!document.getElementById('leaflet-css')) {
        const link = document.createElement('link');
        link.id = 'leaflet-css';
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }

      if (mapInstanceRef.current) {
        (mapInstanceRef.current as { remove: () => void }).remove();
      }

      const map = L.map(containerRef.current, { scrollWheelZoom: false });
      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const latLngs: [number, number][] = points.map((p) => [p.coords.lat, p.coords.lng]);

      points.forEach((p, idx) => {
        const icon = L.divIcon({
          className: 'custom-stop-pin',
          html: `<div style="width:26px;height:26px;border-radius:9999px;background:#1E1B6B;color:#fff;font-weight:800;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #FF8A2B;box-shadow:0 2px 6px rgba(0,0,0,.35)">${idx + 1}</div>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13],
        });
        L.marker([p.coords.lat, p.coords.lng], { icon })
          .addTo(map)
          .bindPopup(`<strong>${p.stop.name}</strong>${p.stop.notes ? `<br/>${p.stop.notes}` : ''}`);
      });

      if (latLngs.length >= 2) {
        L.polyline(latLngs, { color: '#FF8A2B', weight: 4, opacity: 0.9, dashArray: '8 6' }).addTo(
          map
        );
      }

      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [36, 36] });
    }

    renderMap();

    return () => {
      destroyed = true;
      if (mapInstanceRef.current) {
        (mapInstanceRef.current as { remove: () => void }).remove();
        mapInstanceRef.current = null;
      }
    };
  }, [stops, coordsMap]);

  const pinCount = Object.keys(coordsMap).length;

  return (
    <div className="rounded-2xl bg-card border border-border overflow-hidden shadow-sm">
      {fallbackNotice && (
        <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 text-xs flex items-center gap-2 text-amber-800 dark:text-amber-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{fallbackNotice}</span>
        </div>
      )}
      {pinCount === 0 ? (
        <div className="h-56 flex flex-col items-center justify-center text-center p-6 text-muted-foreground space-y-2">
          <MapPin className="w-6 h-6 text-[var(--accent)]" />
          <p className="text-sm font-medium">
            {fallbackNotice ? 'Map offline — your route list stays active.' : 'Loading route map...'}
          </p>
        </div>
      ) : (
        <div ref={containerRef} className="w-full h-72 sm:h-80 z-0" />
      )}
    </div>
  );
}
