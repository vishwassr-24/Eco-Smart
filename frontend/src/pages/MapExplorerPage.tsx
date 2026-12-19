import { MapPin, Navigation } from 'lucide-react';
import { formatShortTime, getAqiStyle } from '../lib/aqi';
import type { MonitoringLocation } from '../types/api';
import { AqiBadge, LocationStatusBadge, SourceBadge } from '../components/Badge';
import { CityMap } from '../components/CityMap';
import { TrendCharts } from '../components/TrendCharts';

interface MapExplorerPageProps {
  locations: MonitoringLocation[];
  selectedLocationId: string;
  onSelectLocationId: (id: string) => void;
}

export function MapExplorerPage({
  locations,
  selectedLocationId,
  onSelectLocationId,
}: MapExplorerPageProps) {
  const activeLocation =
    locations.find((l) => l.locationId === selectedLocationId) || locations[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Interactive Smart City Map
          </h1>
          <p className="text-sm text-slate-600">
            Geospatial environmental telemetry across Bengaluru monitoring corridors
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <MapPin className="h-4 w-4 text-emerald-600" aria-hidden="true" />
          <span>{locations.length} Geo-tagged Monitoring Nodes</span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CityMap
            locations={locations}
            selectedLocationId={activeLocation?.locationId}
            onSelectLocation={onSelectLocationId}
            heightClass="h-[480px]"
          />
        </div>

        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">
            Station Inspector
          </h2>
          {activeLocation ? (
            <div className="mt-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">{activeLocation.name}</h3>
                  <p className="text-xs text-slate-500">
                    {activeLocation.locationId} · {activeLocation.zone}, {activeLocation.city}
                  </p>
                </div>
                <LocationStatusBadge status={activeLocation.status} />
              </div>

              {activeLocation.description && (
                <p className="text-xs text-slate-600">{activeLocation.description}</p>
              )}

              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activeLocation.latitude.toFixed(4)}, {activeLocation.longitude.toFixed(4)}
                </span>
              </div>

              {activeLocation.latestReading ? (
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <AqiBadge aqi={activeLocation.latestReading.aqi} />
                    <SourceBadge source={activeLocation.latestReading.source} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {getAqiStyle(activeLocation.latestReading.aqi).advisory}
                  </p>
                  <dl className="grid grid-cols-2 gap-3 pt-1 text-sm">
                    <div className="rounded-lg bg-white p-2.5 shadow-sm">
                      <dt className="text-[11px] font-medium text-slate-500">Temperature</dt>
                      <dd className="text-base font-bold text-slate-900">
                        {activeLocation.latestReading.temperature}°C
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white p-2.5 shadow-sm">
                      <dt className="text-[11px] font-medium text-slate-500">Humidity</dt>
                      <dd className="text-base font-bold text-slate-900">
                        {activeLocation.latestReading.humidity}%
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white p-2.5 shadow-sm">
                      <dt className="text-[11px] font-medium text-slate-500">Noise Level</dt>
                      <dd className="text-base font-bold text-slate-900">
                        {activeLocation.latestReading.noise} dB
                      </dd>
                    </div>
                    <div className="rounded-lg bg-white p-2.5 shadow-sm">
                      <dt className="text-[11px] font-medium text-slate-500">Recorded</dt>
                      <dd className="text-xs font-semibold text-slate-900">
                        {formatShortTime(activeLocation.latestReading.timestamp)}
                      </dd>
                    </div>
                  </dl>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                  No readings recorded for this station yet.
                </div>
              )}

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Switch Station
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {locations.map((loc) => (
                    <button
                      key={loc.locationId}
                      type="button"
                      onClick={() => onSelectLocationId(loc.locationId)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                        loc.locationId === activeLocation.locationId
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {loc.locationId}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-6 text-sm text-slate-500">No monitoring locations found.</p>
          )}
        </aside>
      </div>

      {activeLocation && (
        <TrendCharts
          locations={locations}
          selectedLocationId={activeLocation.locationId}
          onSelectLocationId={onSelectLocationId}
        />
      )}
    </div>
  );
}
