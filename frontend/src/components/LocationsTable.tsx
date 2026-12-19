import { formatShortTime } from '../lib/aqi';
import type { MonitoringLocation } from '../types/api';
import { AqiBadge, LocationStatusBadge, SourceBadge } from './Badge';

interface LocationsTableProps {
  locations: MonitoringLocation[];
  selectedLocationId?: string;
  onSelectLocation?: (locationId: string) => void;
}

export function LocationsTable({
  locations,
  selectedLocationId,
  onSelectLocation,
}: LocationsTableProps) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 id="stations-table-title" className="text-base font-semibold text-slate-900">
            Monitoring Stations Overview
          </h2>
          <p className="text-xs text-slate-500">
            Latest reading per station with explicit data source provenance
          </p>
        </div>
        <span className="text-xs font-medium text-slate-500">
          {locations.length} station(s)
        </span>
      </div>

      <div
        tabIndex={0}
        role="region"
        aria-labelledby="stations-table-title"
        className="ecotrack-table-wrap ecotrack-responsive-table px-2 pb-2 sm:px-0 sm:pb-0"
      >
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Station</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">AQI</th>
              <th className="px-4 py-3">Temp</th>
              <th className="px-4 py-3">Humidity</th>
              <th className="px-4 py-3">Noise</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Updated</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {locations.map((loc) => {
              const r = loc.latestReading;
              const isSelected = selectedLocationId === loc.locationId;
              return (
                <tr
                  key={loc.locationId}
                  onClick={() => onSelectLocation?.(loc.locationId)}
                  className={`cursor-pointer transition-colors hover:bg-slate-50 ${
                    isSelected ? 'bg-emerald-50/50' : ''
                  }`}
                >
                  <th
                    scope="row"
                    className="whitespace-nowrap px-4 py-3 font-medium text-slate-900"
                  >
                    <div className="font-semibold">{loc.name}</div>
                    <div className="text-xs font-normal text-slate-500">
                      {loc.locationId} · {loc.zone}
                    </div>
                  </th>
                  <td data-label="Status" className="px-4 py-3">
                    <LocationStatusBadge status={loc.status} />
                  </td>
                  <td data-label="AQI" className="px-4 py-3">
                    {r ? <AqiBadge aqi={r.aqi} /> : <span className="text-slate-400">—</span>}
                  </td>
                  <td data-label="Temp" className="px-4 py-3 font-medium text-slate-700">
                    {r ? `${r.temperature}°C` : '—'}
                  </td>
                  <td data-label="Humidity" className="px-4 py-3 font-medium text-slate-700">
                    {r ? `${r.humidity}%` : '—'}
                  </td>
                  <td data-label="Noise" className="px-4 py-3 font-medium text-slate-700">
                    {r ? `${r.noise} dB` : '—'}
                  </td>
                  <td data-label="Source" className="px-4 py-3">
                    {r ? <SourceBadge source={r.source} /> : <span className="text-slate-400">—</span>}
                  </td>
                  <td data-label="Updated" className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                    {r ? formatShortTime(r.timestamp) : 'Never'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
