import { BellRing, MapPinPlus, Send, ShieldCheck, Sliders, Wrench } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { formatShortTime } from '../lib/aqi';
import type { AdminSession } from '../lib/auth';
import type { AlertRecord, LocationStatus, MonitoringLocation, ReadingSource, ThresholdConfig } from '../types/api';
import { LocationStatusBadge, SeverityBadge, SourceBadge } from '../components/Badge';

interface AdminPageProps {
  adminSession: AdminSession | null;
  locations: MonitoringLocation[];
  onOpenSignIn: () => void;
  onDataChanged: () => void;
}

export function AdminPage({
  adminSession,
  locations,
  onOpenSignIn,
  onDataChanged,
}: AdminPageProps) {
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Submit reading form state
  const [readingLocId, setReadingLocId] = useState(locations[0]?.locationId || '');
  const [aqi, setAqi] = useState('165');
  const [temperature, setTemperature] = useState('31.2');
  const [humidity, setHumidity] = useState('64');
  const [noise, setNoise] = useState('78');
  const [readingSource, setReadingSource] = useState<ReadingSource>('SIMULATED');
  const [submittingReading, setSubmittingReading] = useState(false);

  // Add / edit location form state
  const [editingLocationId, setEditingLocationId] = useState<string | null>(null);
  const [locId, setLocId] = useState('');
  const [locName, setLocName] = useState('');
  const [locZone, setLocZone] = useState('');
  const [locCity, setLocCity] = useState('Bengaluru');
  const [locLat, setLocLat] = useState('12.9716');
  const [locLng, setLocLng] = useState('77.5946');
  const [locStatus, setLocStatus] = useState<LocationStatus>('ACTIVE');
  const [locDesc, setLocDesc] = useState('');
  const [savingLocation, setSavingLocation] = useState(false);

  // Thresholds state
  const [thresholds, setThresholds] = useState<ThresholdConfig | null>(null);
  const [savingThresholds, setSavingThresholds] = useState(false);

  // SNS test + notification history
  const [testMessage, setTestMessage] = useState(
    'EcoTrack Winter League 2026 live SNS verification alert'
  );
  const [sendingTest, setSendingTest] = useState(false);
  const [recentAlerts, setRecentAlerts] = useState<AlertRecord[]>([]);

  useEffect(() => {
    if (!readingLocId && locations.length > 0) {
      setReadingLocId(locations[0].locationId);
    }
  }, [locations, readingLocId]);

  useEffect(() => {
    async function loadAdminData() {
      try {
        const [tRes, aRes] = await Promise.all([api.getThresholds(), api.getAlerts({ limit: 10 })]);
        setThresholds(tRes.thresholds);
        setRecentAlerts(aRes.alerts);
      } catch {
        // Handled cleanly on interaction
      }
    }
    loadAdminData();
  }, []);

  if (!adminSession) {
    return (
      <section className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <ShieldCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-slate-900">Protected Admin Control Panel</h1>
        <p className="mt-2 text-sm text-slate-600">
          Sign in with your EcoTrack Administrator credentials to add or edit monitoring locations,
          submit manual/simulated readings, configure alert thresholds, and dispatch test SNS
          notifications.
        </p>
        <button
          type="button"
          onClick={onOpenSignIn}
          className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Sign In to Admin Panel
        </button>
      </section>
    );
  }

  async function handleSubmitReading(e: FormEvent) {
    e.preventDefault();
    setStatusNotice(null);
    setSubmittingReading(true);
    try {
      const res = await api.submitReading({
        locationId: readingLocId,
        aqi: Number(aqi),
        temperature: Number(temperature),
        humidity: Number(humidity),
        noise: Number(noise),
        source: readingSource,
      });
      setStatusNotice({
        type: 'success',
        text: `${res.message} (${res.reading.locationId} · AQI ${res.reading.aqi}). ${res.alertsTriggered} threshold alert(s) triggered.`,
      });
      const aRes = await api.getAlerts({ limit: 10 });
      setRecentAlerts(aRes.alerts);
      onDataChanged();
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to submit reading',
      });
    } finally {
      setSubmittingReading(false);
    }
  }

  function startEditLocation(loc: MonitoringLocation) {
    setEditingLocationId(loc.locationId);
    setLocId(loc.locationId);
    setLocName(loc.name);
    setLocZone(loc.zone);
    setLocCity(loc.city);
    setLocLat(String(loc.latitude));
    setLocLng(String(loc.longitude));
    setLocStatus(loc.status);
    setLocDesc(loc.description || '');
  }

  function resetLocationForm() {
    setEditingLocationId(null);
    setLocId('');
    setLocName('');
    setLocZone('');
    setLocCity('Bengaluru');
    setLocLat('12.9716');
    setLocLng('77.5946');
    setLocStatus('ACTIVE');
    setLocDesc('');
  }

  async function handleSaveLocation(e: FormEvent) {
    e.preventDefault();
    setStatusNotice(null);
    setSavingLocation(true);
    try {
      if (editingLocationId) {
        const res = await api.updateLocation(editingLocationId, {
          name: locName,
          zone: locZone,
          city: locCity,
          latitude: Number(locLat),
          longitude: Number(locLng),
          status: locStatus,
          description: locDesc,
        });
        setStatusNotice({ type: 'success', text: `Updated station ${res.location.locationId}.` });
      } else {
        const res = await api.createLocation({
          locationId: locId,
          name: locName,
          zone: locZone,
          city: locCity,
          latitude: Number(locLat),
          longitude: Number(locLng),
          status: locStatus,
          description: locDesc || undefined,
        });
        setStatusNotice({ type: 'success', text: `Added station ${res.location.locationId}.` });
      }
      resetLocationForm();
      onDataChanged();
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save location',
      });
    } finally {
      setSavingLocation(false);
    }
  }

  async function handleSaveThresholds(e: FormEvent) {
    e.preventDefault();
    if (!thresholds) return;
    setStatusNotice(null);
    setSavingThresholds(true);
    try {
      const res = await api.updateThresholds({
        aqiWarning: Number(thresholds.aqiWarning),
        aqiCritical: Number(thresholds.aqiCritical),
        tempMax: Number(thresholds.tempMax),
        tempMin: Number(thresholds.tempMin),
        humidityMax: Number(thresholds.humidityMax),
        humidityMin: Number(thresholds.humidityMin),
        noiseMax: Number(thresholds.noiseMax),
      });
      setThresholds(res.thresholds);
      setStatusNotice({ type: 'success', text: 'Alert thresholds saved to DynamoDB.' });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save thresholds',
      });
    } finally {
      setSavingThresholds(false);
    }
  }

  async function handleSendTestAlert() {
    setStatusNotice(null);
    setSendingTest(true);
    try {
      const res = await api.sendTestAlert({ message: testMessage });
      setStatusNotice({
        type: 'success',
        text: `${res.message} (Alert ID: ${res.alert.alertId.slice(0, 8)})`,
      });
      const aRes = await api.getAlerts({ limit: 10 });
      setRecentAlerts(aRes.alerts);
      onDataChanged();
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to send test alert',
      });
    } finally {
      setSendingTest(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            EcoTrack Admin Control Panel
          </h1>
          <p className="text-sm text-slate-600">
            Signed in as <strong>{adminSession.email}</strong> ({adminSession.mode} auth)
          </p>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
            statusNotice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {statusNotice.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Manual / Simulated Reading Submission */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Send className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Submit Environmental Reading (Demo &amp; Alert Trigger)
            </h2>
          </div>

          <form onSubmit={handleSubmitReading} className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="reading-station" className="text-xs font-semibold text-slate-700">
                  Monitoring Station
                </label>
                <select
                  id="reading-station"
                  value={readingLocId}
                  onChange={(e) => setReadingLocId(e.target.value)}
                  required
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  {locations.map((l) => (
                    <option key={l.locationId} value={l.locationId}>
                      {l.name} ({l.locationId})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="reading-source" className="text-xs font-semibold text-slate-700">
                  Data Source Label
                </label>
                <select
                  id="reading-source"
                  value={readingSource}
                  onChange={(e) => setReadingSource(e.target.value as ReadingSource)}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="SIMULATED">SIMULATED (Demo Telemetry)</option>
                  <option value="MANUAL">MANUAL (Admin Entry)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="reading-aqi" className="text-xs font-semibold text-slate-700">
                  AQI (0–500)
                </label>
                <input
                  id="reading-aqi"
                  type="number"
                  min={0}
                  max={500}
                  required
                  value={aqi}
                  onChange={(e) => setAqi(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="reading-temp" className="text-xs font-semibold text-slate-700">
                  Temp (°C)
                </label>
                <input
                  id="reading-temp"
                  type="number"
                  step="0.1"
                  min={-40}
                  max={70}
                  required
                  value={temperature}
                  onChange={(e) => setTemperature(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="reading-hum" className="text-xs font-semibold text-slate-700">
                  Humidity (%)
                </label>
                <input
                  id="reading-hum"
                  type="number"
                  step="0.1"
                  min={0}
                  max={100}
                  required
                  value={humidity}
                  onChange={(e) => setHumidity(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="reading-noise" className="text-xs font-semibold text-slate-700">
                  Noise (dB)
                </label>
                <input
                  id="reading-noise"
                  type="number"
                  step="0.1"
                  min={0}
                  max={160}
                  required
                  value={noise}
                  onChange={(e) => setNoise(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingReading}
              className="min-h-[44px] w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              {submittingReading ? 'Submitting & Evaluating...' : 'Submit Reading & Evaluate Alerts'}
            </button>
          </form>
        </section>

        {/* 2. Threshold Configuration */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Sliders className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Manage Alert Thresholds
            </h2>
          </div>

          {thresholds ? (
            <form onSubmit={handleSaveThresholds} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1">
                  <label htmlFor="t-aqi-warn" className="text-xs font-semibold text-slate-700">
                    AQI Warning
                  </label>
                  <input
                    id="t-aqi-warn"
                    type="number"
                    required
                    value={thresholds.aqiWarning}
                    onChange={(e) =>
                      setThresholds({ ...thresholds, aqiWarning: Number(e.target.value) })
                    }
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="t-aqi-crit" className="text-xs font-semibold text-slate-700">
                    AQI Critical
                  </label>
                  <input
                    id="t-aqi-crit"
                    type="number"
                    required
                    value={thresholds.aqiCritical}
                    onChange={(e) =>
                      setThresholds({ ...thresholds, aqiCritical: Number(e.target.value) })
                    }
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="t-noise-max" className="text-xs font-semibold text-slate-700">
                    Noise Max (dB)
                  </label>
                  <input
                    id="t-noise-max"
                    type="number"
                    required
                    value={thresholds.noiseMax}
                    onChange={(e) =>
                      setThresholds({ ...thresholds, noiseMax: Number(e.target.value) })
                    }
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="t-temp-min" className="text-xs font-semibold text-slate-700">
                    Temp Min (°C)
                  </label>
                  <input
                    id="t-temp-min"
                    type="number"
                    required
                    value={thresholds.tempMin}
                    onChange={(e) =>
                      setThresholds({ ...thresholds, tempMin: Number(e.target.value) })
                    }
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="t-temp-max" className="text-xs font-semibold text-slate-700">
                    Temp Max (°C)
                  </label>
                  <input
                    id="t-temp-max"
                    type="number"
                    required
                    value={thresholds.tempMax}
                    onChange={(e) =>
                      setThresholds({ ...thresholds, tempMax: Number(e.target.value) })
                    }
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label htmlFor="t-hum-max" className="text-xs font-semibold text-slate-700">
                    Humidity Max (%)
                  </label>
                  <input
                    id="t-hum-max"
                    type="number"
                    required
                    value={thresholds.humidityMax}
                    onChange={(e) =>
                      setThresholds({ ...thresholds, humidityMax: Number(e.target.value) })
                    }
                    className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingThresholds}
                className="min-h-[44px] w-full rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingThresholds ? 'Saving Thresholds...' : 'Save Thresholds'}
              </button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Loading thresholds...</p>
          )}
        </section>
      </div>

      {/* 3. Add / Edit Monitoring Locations */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <MapPinPlus className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <h2 className="text-base font-semibold text-slate-900">
                {editingLocationId ? `Edit Station: ${editingLocationId}` : 'Add Monitoring Station'}
              </h2>
            </div>
            {editingLocationId && (
              <button
                type="button"
                onClick={resetLocationForm}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900"
              >
                Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSaveLocation} className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1">
                <label htmlFor="loc-id" className="text-xs font-semibold text-slate-700">
                  Station ID
                </label>
                <input
                  id="loc-id"
                  type="text"
                  required
                  disabled={Boolean(editingLocationId)}
                  placeholder="MARATHAHALLI-01"
                  value={locId}
                  onChange={(e) => setLocId(e.target.value.toUpperCase())}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm disabled:bg-slate-100"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="loc-name" className="text-xs font-semibold text-slate-700">
                  Station Name
                </label>
                <input
                  id="loc-name"
                  type="text"
                  required
                  placeholder="Marathahalli Bridge"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="loc-zone" className="text-xs font-semibold text-slate-700">
                  Zone
                </label>
                <input
                  id="loc-zone"
                  type="text"
                  required
                  placeholder="East Bengaluru"
                  value={locZone}
                  onChange={(e) => setLocZone(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="loc-status" className="text-xs font-semibold text-slate-700">
                  Operational Status
                </label>
                <select
                  id="loc-status"
                  value={locStatus}
                  onChange={(e) => setLocStatus(e.target.value as LocationStatus)}
                  className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="loc-lat" className="text-xs font-semibold text-slate-700">
                  Latitude
                </label>
                <input
                  id="loc-lat"
                  type="number"
                  step="0.0001"
                  required
                  value={locLat}
                  onChange={(e) => setLocLat(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label htmlFor="loc-lng" className="text-xs font-semibold text-slate-700">
                  Longitude
                </label>
                <input
                  id="loc-lng"
                  type="number"
                  step="0.0001"
                  required
                  value={locLng}
                  onChange={(e) => setLocLng(e.target.value)}
                  className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor="loc-desc" className="text-xs font-semibold text-slate-700">
                Description
              </label>
              <input
                id="loc-desc"
                type="text"
                placeholder="Corridor placement and sensor notes"
                value={locDesc}
                onChange={(e) => setLocDesc(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={savingLocation}
              className="min-h-[44px] w-full rounded-xl bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {savingLocation
                ? 'Saving Station...'
                : editingLocationId
                  ? 'Update Station'
                  : 'Create Station'}
            </button>
          </form>

          <div className="mt-4 border-t border-slate-100 pt-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Existing Stations (Click to Edit)
            </p>
            <div className="max-h-44 space-y-1.5 overflow-y-auto">
              {locations.map((loc) => (
                <button
                  key={loc.locationId}
                  type="button"
                  onClick={() => startEditLocation(loc)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-left text-xs hover:bg-slate-50"
                >
                  <span>
                    <strong className="text-slate-900">{loc.name}</strong>{' '}
                    <span className="text-slate-500">({loc.locationId})</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <LocationStatusBadge status={loc.status} />
                    <Wrench className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 4. SNS Test & Notification History */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <BellRing className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">
              Amazon SNS Test &amp; Notification History
            </h2>
          </div>

          <div className="mt-4 space-y-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="sns-test-msg" className="text-xs font-semibold text-slate-700">
                Test SNS Payload Message
              </label>
              <input
                id="sns-test-msg"
                type="text"
                value={testMessage}
                onChange={(e) => setTestMessage(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-300 px-3 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={handleSendTestAlert}
              disabled={sendingTest}
              className="min-h-[44px] w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {sendingTest ? 'Dispatching Test SNS Alert...' : 'Send Test SNS Notification'}
            </button>

            <div className="pt-2">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Recent Notification Dispatches
              </p>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {recentAlerts.map((a) => (
                  <div
                    key={a.alertId}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <SeverityBadge severity={a.severity} />
                        <SourceBadge source={a.source} />
                      </div>
                      <span className="text-slate-500">{formatShortTime(a.timestamp)}</span>
                    </div>
                    <p className="mt-1 font-medium text-slate-800">{a.message}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      SNS Status:{' '}
                      {a.snsPublished
                        ? `Published (${a.snsMessageId || 'OK'})`
                        : `Not published (${a.snsError || 'local seed'})`}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
