import { AlertTriangle, Bell, Info, RefreshCw } from 'lucide-react';
import { formatShortTime } from '../lib/aqi';
import type { DashboardSummary } from '../types/api';
import { SeverityBadge, SourceBadge } from '../components/Badge';
import { CityMap } from '../components/CityMap';
import { LocationsTable } from '../components/LocationsTable';
import { StatusCards } from '../components/StatusCards';
import { TrendCharts } from '../components/TrendCharts';

interface DashboardPageProps {
  summary: DashboardSummary | null;
  loading: boolean;
  error: string | null;
  selectedLocationId: string;
  onSelectLocationId: (id: string) => void;
  onRefresh: () => void;
  onNavigateAlerts: () => void;
}

export function DashboardPage({
  summary,
  loading,
  error,
  selectedLocationId,
  onSelectLocationId,
  onRefresh,
  onNavigateAlerts,
}: DashboardPageProps) {
  if (loading && !summary) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-sm text-slate-500">
        Loading EcoTrack environmental dashboard...
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
        <h2 className="text-base font-semibold">Unable to load dashboard telemetry</h2>
        <p className="mt-1 text-sm">{error}</p>
        <button
          type="button"
          onClick={onRefresh}
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-800"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </button>
      </div>
    );
  }

  if (!summary) return null;

  return (
    <div className="space-y-6">
      {/* Competition-compliant Simulated Data Disclosure Banner */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sky-200 bg-sky-50/90 px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5 sm:items-center">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 sm:mt-0" aria-hidden="true" />
          <p className="text-xs text-sky-950 sm:text-sm">
            <strong>Telemetry Transparency:</strong>{' '}
            {summary.totals.simulatedLocationsCount > 0
              ? `${summary.totals.simulatedLocationsCount} of ${summary.totals.locationsCount} stations currently display SIMULATED environmental data for demonstration. All simulated readings are explicitly badged.`
              : summary.dataDisclaimer}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-sky-800">
            Updated {formatShortTime(summary.generatedAt)}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <StatusCards summary={summary} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <CityMap
            locations={summary.locations}
            selectedLocationId={selectedLocationId === 'ALL' ? undefined : selectedLocationId}
            onSelectLocation={(id) => onSelectLocationId(id)}
            heightClass="h-[380px]"
          />
        </div>

        <aside
          aria-label="Recent threshold alerts"
          className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-rose-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">Recent Alerts</h2>
            </div>
            <button
              type="button"
              onClick={onNavigateAlerts}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            >
              View all &rarr;
            </button>
          </div>

          <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {summary.recentAlerts.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-500">
                No threshold alerts recorded yet.
              </p>
            ) : (
              summary.recentAlerts.slice(0, 5).map((alert) => (
                <div
                  key={alert.alertId}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <SeverityBadge severity={alert.severity} />
                      <SourceBadge source={alert.source} />
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {formatShortTime(alert.timestamp)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-medium text-slate-800">{alert.message}</p>
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                    <span>
                      SNS: {alert.snsPublished ? 'Delivered' : 'Simulated / Logged only'}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      <TrendCharts
        locations={summary.locations}
        selectedLocationId={selectedLocationId}
        onSelectLocationId={onSelectLocationId}
      />

      <LocationsTable
        locations={summary.locations}
        selectedLocationId={selectedLocationId === 'ALL' ? undefined : selectedLocationId}
        onSelectLocation={(id) => onSelectLocationId(id)}
      />
    </div>
  );
}
