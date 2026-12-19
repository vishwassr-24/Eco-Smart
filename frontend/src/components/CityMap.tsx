import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { formatShortTime, getAqiStyle } from '../lib/aqi';
import type { MonitoringLocation } from '../types/api';

interface CityMapProps {
  locations: MonitoringLocation[];
  selectedLocationId?: string;
  onSelectLocation?: (locationId: string) => void;
  heightClass?: string;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function CityMap({
  locations,
  selectedLocationId,
  onSelectLocation,
  heightClass = 'h-[400px]',
}: CityMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [12.955, 77.635],
      zoom: 11,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const bounds: L.LatLngTuple[] = [];

    for (const loc of locations) {
      const aqi = loc.latestReading?.aqi ?? 0;
      const style = getAqiStyle(aqi);
      const isSelected = selectedLocationId === loc.locationId;
      bounds.push([loc.latitude, loc.longitude]);

      const marker = L.circleMarker([loc.latitude, loc.longitude], {
        radius: isSelected ? 14 : 11,
        color: isSelected ? '#0f172a' : '#ffffff',
        weight: isSelected ? 3 : 2,
        fillColor: loc.latestReading ? style.markerHex : '#64748b',
        fillOpacity: 0.9,
      });

      const reading = loc.latestReading;
      const popupHtml = reading
        ? `<div style="min-width:210px;font-family:Inter,sans-serif">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">
              <strong style="font-size:13px;color:#0f172a">${escapeHtml(loc.name)}</strong>
              <span style="font-size:10px;font-weight:700;padding:2px 6px;border-radius:4px;background:#e0f2fe;color:#075985">${escapeHtml(reading.source)}</span>
            </div>
            <div style="font-size:11px;color:#64748b;margin-bottom:8px">${escapeHtml(loc.locationId)} · ${escapeHtml(loc.zone)}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px">
              <div><strong>AQI:</strong> ${reading.aqi} (${escapeHtml(style.shortLabel)})</div>
              <div><strong>Temp:</strong> ${reading.temperature}°C</div>
              <div><strong>Humidity:</strong> ${reading.humidity}%</div>
              <div><strong>Noise:</strong> ${reading.noise} dB</div>
            </div>
            <div style="margin-top:8px;font-size:11px;color:#64748b">Updated: ${escapeHtml(formatShortTime(reading.timestamp))}</div>
          </div>`
        : `<div style="min-width:180px;font-family:Inter,sans-serif">
            <strong style="font-size:13px">${escapeHtml(loc.name)}</strong>
            <div style="font-size:11px;color:#64748b">${escapeHtml(loc.locationId)}</div>
            <div style="margin-top:6px;font-size:12px;color:#475569">No readings submitted yet</div>
          </div>`;

      marker.bindPopup(popupHtml);
      marker.on('click', () => {
        onSelectLocation?.(loc.locationId);
      });
      marker.addTo(group);
    }

    if (bounds.length > 0 && !selectedLocationId) {
      map.fitBounds(bounds, { padding: [32, 32], maxZoom: 12 });
    }
  }, [locations, selectedLocationId, onSelectLocation]);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div
        ref={containerRef}
        className={`w-full ${heightClass}`}
        aria-label="Interactive Smart City Environmental Map"
      />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <span className="font-medium">Click any station marker to inspect metrics & history</span>
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Good (&le;50)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Moderate (51–100)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-orange-500" /> Sensitive (101–150)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600" /> Unhealthy (&gt;150)
          </span>
        </div>
      </div>
    </div>
  );
}
