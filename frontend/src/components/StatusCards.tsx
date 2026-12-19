import { Droplets, Thermometer, Volume2, Wind } from 'lucide-react';
import { getAqiStyle } from '../lib/aqi';
import type { DashboardSummary } from '../types/api';
import { AqiBadge } from './Badge';

export function StatusCards({ summary }: { summary: DashboardSummary }) {
  const { averages, totals } = summary;
  const aqiStyle = getAqiStyle(averages.aqi);

  return (
    <section aria-label="City-wide environmental overview" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              City Avg AQI
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {averages.aqi}
            </p>
          </div>
          <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
            <Wind className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <AqiBadge aqi={averages.aqi} />
        </div>
        <p className="mt-2 text-xs text-slate-600">{aqiStyle.advisory}</p>
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Avg Temperature
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {averages.temperature}
              <span className="ml-1 text-lg font-medium text-slate-500">°C</span>
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 p-2.5 text-amber-700">
            <Thermometer className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          Across {totals.activeLocationsCount} active monitoring stations
        </p>
        <p className="mt-1 text-xs font-medium text-slate-500">
          Thermal comfort baseline: 18°C – 32°C
        </p>
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Avg Humidity
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {averages.humidity}
              <span className="ml-1 text-lg font-medium text-slate-500">%</span>
            </p>
          </div>
          <div className="rounded-xl bg-sky-50 p-2.5 text-sky-700">
            <Droplets className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          Relative atmospheric moisture across Bengaluru grid
        </p>
        <p className="mt-1 text-xs font-medium text-slate-500">
          Optimal urban range: 35% – 75%
        </p>
      </article>

      <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Avg Ambient Noise
            </p>
            <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
              {averages.noise}
              <span className="ml-1 text-lg font-medium text-slate-500">dB</span>
            </p>
          </div>
          <div className="rounded-xl bg-violet-50 p-2.5 text-violet-700">
            <Volume2 className="h-5 w-5" aria-hidden="true" />
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-600">
          {totals.criticalAlertsCount > 0
            ? `${totals.criticalAlertsCount} critical threshold alert(s) logged`
            : 'No critical noise or AQI alerts active'}
        </p>
        <p className="mt-1 text-xs font-medium text-slate-500">
          Daytime urban advisory: &lt; 75 dB
        </p>
      </article>
    </section>
  );
}
