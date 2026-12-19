import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import { formatShortTime } from '../lib/aqi';
import type { EnvironmentalReading, MonitoringLocation } from '../types/api';
import { SourceBadge } from './Badge';

interface TrendChartsProps {
  locations: MonitoringLocation[];
  selectedLocationId: string;
  onSelectLocationId: (locationId: string) => void;
}

type TimeRange = '24h' | '7d';

export function TrendCharts({
  locations,
  selectedLocationId,
  onSelectLocationId,
}: TrendChartsProps) {
  const [range, setRange] = useState<TimeRange>('7d');
  const [readings, setReadings] = useState<EnvironmentalReading[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadHistory() {
      setLoading(true);
      setError(null);
      try {
        const hours = range === '24h' ? 24 : 7 * 24;
        const from = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
        const to = new Date().toISOString();
        const res = await api.getReadingsHistory({
          locationId: selectedLocationId === 'ALL' ? undefined : selectedLocationId,
          from,
          to,
          limit: 500,
        });
        if (!active) return;
        setReadings(res.readings);
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Failed to load trend history');
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHistory();
    return () => {
      active = false;
    };
  }, [selectedLocationId, range]);

  // Aggregate by timestamp bucket when ALL locations are selected so lines stay smooth
  const chartData = (() => {
    if (selectedLocationId !== 'ALL') {
      return readings.map((r) => ({
        timeLabel: formatShortTime(r.timestamp),
        aqi: r.aqi,
        temperature: r.temperature,
        humidity: r.humidity,
        noise: r.noise,
      }));
    }

    const buckets = new Map<
      string,
      { aqi: number; temp: number; hum: number; noise: number; count: number }
    >();
    for (const r of readings) {
      const key = r.timestamp.slice(0, 13) + ':00:00Z';
      const curr = buckets.get(key) || { aqi: 0, temp: 0, hum: 0, noise: 0, count: 0 };
      curr.aqi += r.aqi;
      curr.temp += r.temperature;
      curr.hum += r.humidity;
      curr.noise += r.noise;
      curr.count += 1;
      buckets.set(key, curr);
    }

    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ts, v]) => ({
        timeLabel: formatShortTime(ts),
        aqi: Math.round(v.aqi / v.count),
        temperature: Number((v.temp / v.count).toFixed(1)),
        humidity: Number((v.hum / v.count).toFixed(1)),
        noise: Number((v.noise / v.count).toFixed(1)),
      }));
  })();

  const hasSimulated = readings.some((r) => r.source === 'SIMULATED');

  return (
    <section
      aria-label="Historical environmental trends"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Historical Telemetry Trends
            </h2>
            {hasSimulated && <SourceBadge source="SIMULATED" />}
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            AQI, temperature, humidity, and noise trends stored in Amazon DynamoDB
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="trend-location-select" className="sr-only">
            Filter trend by station
          </label>
          <select
            id="trend-location-select"
            value={selectedLocationId}
            onChange={(e) => onSelectLocationId(e.target.value)}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            <option value="ALL">All Stations (City Average)</option>
            {locations.map((loc) => (
              <option key={loc.locationId} value={loc.locationId}>
                {loc.name} ({loc.locationId})
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            {(['24h', '7d'] as TimeRange[]).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setRange(opt)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  range === opt
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt === '24h' ? '24 Hours' : '7 Days'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex h-64 items-center justify-center text-sm text-slate-500">
          Loading trend data...
        </div>
      ) : chartData.length === 0 ? (
        <div className="flex h-64 items-center justify-center text-sm text-slate-500">
          No historical readings available for this time window.
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Air Quality Index (AQI) &amp; Noise (dB)
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="aqiGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 11 }} minTickGap={28} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Area
                    type="monotone"
                    dataKey="aqi"
                    name="AQI"
                    stroke="#059669"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#aqiGradient)"
                  />
                  <Line
                    type="monotone"
                    dataKey="noise"
                    name="Noise (dB)"
                    stroke="#7c3aed"
                    strokeWidth={2}
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Temperature (°C) &amp; Humidity (%)
            </h3>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="timeLabel" tick={{ fontSize: 11 }} minTickGap={28} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="temperature"
                    name="Temperature (°C)"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="humidity"
                    name="Humidity (%)"
                    stroke="#0284c7"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
