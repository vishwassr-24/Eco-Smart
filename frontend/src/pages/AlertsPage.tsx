import { Bell, CheckCircle2, RefreshCw, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatShortTime } from '../lib/aqi';
import type { AlertRecord, MonitoringLocation, ThresholdConfig } from '../types/api';
import { SeverityBadge, SourceBadge } from '../components/Badge';

export function AlertsPage({ locations }: { locations: MonitoringLocation[] }) {
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [thresholds, setThresholds] = useState<ThresholdConfig | null>(null);
  const [severityFilter, setSeverityFilter] = useState<string>('');
  const [locationFilter, setLocationFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [alertsRes, thresholdsRes] = await Promise.all([
        api.getAlerts({
          limit: 150,
          severity: severityFilter || undefined,
          locationId: locationFilter || undefined,
        }),
        api.getThresholds(),
      ]);
      setAlerts(alertsRes.alerts);
      setThresholds(thresholdsRes.thresholds);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load alert history');
    } finally {
      setLoading(false);
    }
  }, [severityFilter, locationFilter]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Smart Alert History &amp; Thresholds
          </h1>
          <p className="text-sm text-slate-600">
            Automatic threshold evaluation on incoming readings with Amazon SNS dispatch tracking
          </p>
        </div>

        <button
          type="button"
          onClick={loadAlerts}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          Refresh Alerts
        </button>
      </div>

      {thresholds && (
        <section
          aria-label="Active alert thresholds"
          className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3 lg:grid-cols-6"
        >
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-500">AQI Warning</p>
            <p className="mt-0.5 text-lg font-bold text-amber-700">&ge; {thresholds.aqiWarning}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-500">AQI Critical</p>
            <p className="mt-0.5 text-lg font-bold text-rose-700">&ge; {thresholds.aqiCritical}</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-500">Temp Range</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">
              {thresholds.tempMin}° – {thresholds.tempMax}°C
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-500">Humidity Range</p>
            <p className="mt-0.5 text-lg font-bold text-slate-900">
              {thresholds.humidityMin}% – {thresholds.humidityMax}%
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-500">Noise Max</p>
            <p className="mt-0.5 text-lg font-bold text-violet-700">&ge; {thresholds.noiseMax} dB</p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase text-slate-500">Updated By</p>
            <p className="mt-0.5 truncate text-xs font-medium text-slate-700">
              {thresholds.updatedBy}
            </p>
          </div>
        </section>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-rose-600" aria-hidden="true" />
            <h2 id="alerts-table-heading" className="text-base font-semibold text-slate-900">
              Alert Event Log ({alerts.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="severity-filter" className="sr-only">
              Filter by severity
            </label>
            <select
              id="severity-filter"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="">All Severities</option>
              <option value="CRITICAL">CRITICAL</option>
              <option value="WARNING">WARNING</option>
              <option value="TEST">TEST</option>
            </select>

            <label htmlFor="alert-location-filter" className="sr-only">
              Filter by station
            </label>
            <select
              id="alert-location-filter"
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="">All Stations</option>
              {locations.map((loc) => (
                <option key={loc.locationId} value={loc.locationId}>
                  {loc.locationId}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div role="alert" className="m-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="alerts-table-heading"
          className="ecotrack-table-wrap ecotrack-responsive-table"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Station</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Metric</th>
                <th className="px-4 py-3">Message</th>
                <th className="px-4 py-3">Source</th>
                <th className="px-4 py-3">SNS Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alerts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    {loading ? 'Loading alert events...' : 'No alerts match your current filters.'}
                  </td>
                </tr>
              ) : (
                alerts.map((alert) => (
                  <tr key={alert.alertId} className="hover:bg-slate-50">
                    <td data-label="Timestamp" className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">
                      {formatShortTime(alert.timestamp)}
                    </td>
                    <th scope="row" className="whitespace-nowrap px-4 py-3 font-medium text-slate-900">
                      {alert.locationId}
                    </th>
                    <td data-label="Severity" className="px-4 py-3">
                      <SeverityBadge severity={alert.severity} />
                    </td>
                    <td data-label="Metric" className="px-4 py-3 uppercase text-xs font-semibold text-slate-700">
                      {alert.metric}
                    </td>
                    <td data-label="Message" className="max-w-md px-4 py-3 text-xs text-slate-700">
                      {alert.message}
                    </td>
                    <td data-label="Source" className="px-4 py-3">
                      <SourceBadge source={alert.source} />
                    </td>
                    <td data-label="SNS Delivery" className="whitespace-nowrap px-4 py-3 text-xs">
                      {alert.snsPublished ? (
                        <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Published
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-slate-500"
                          title={alert.snsError || 'Not published'}
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Logged only
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
