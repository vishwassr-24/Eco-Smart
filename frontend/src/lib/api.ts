import type {
  AlertRecord,
  DashboardSummary,
  EnvironmentalReading,
  LocationStatus,
  MonitoringLocation,
  ReadingSource,
  ThresholdConfig,
} from '../types/api';
import { getSavedAdminSession } from './auth';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

async function request<T>(path: string, options: RequestInit = {}, requireAuth = false): Promise<T> {
  const headers = new Headers(options.headers || {});
  headers.set('Content-Type', 'application/json');

  if (requireAuth) {
    const session = getSavedAdminSession();
    if (!session) {
      throw new Error('Admin sign-in is required for this action.');
    }
    headers.set('Authorization', `Bearer ${session.token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const api = {
  getDashboard(): Promise<DashboardSummary> {
    return request<DashboardSummary>('/dashboard');
  },

  getLocations(): Promise<{ count: number; locations: MonitoringLocation[] }> {
    return request('/locations');
  },

  createLocation(input: {
    locationId: string;
    name: string;
    zone: string;
    city: string;
    latitude: number;
    longitude: number;
    status: LocationStatus;
    description?: string;
  }): Promise<{ message: string; location: MonitoringLocation }> {
    return request('/locations', { method: 'POST', body: JSON.stringify(input) }, true);
  },

  updateLocation(
    locationId: string,
    updates: Partial<{
      name: string;
      zone: string;
      city: string;
      latitude: number;
      longitude: number;
      status: LocationStatus;
      description: string;
    }>
  ): Promise<{ message: string; location: MonitoringLocation }> {
    return request(
      `/locations/${encodeURIComponent(locationId)}`,
      { method: 'PUT', body: JSON.stringify(updates) },
      true
    );
  },

  getReadings(params?: { locationId?: string; limit?: number }): Promise<{
    count: number;
    readings: EnvironmentalReading[];
  }> {
    const qs = new URLSearchParams();
    if (params?.locationId) qs.set('locationId', params.locationId);
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/readings${suffix}`);
  },

  getReadingsHistory(params: {
    locationId?: string;
    from?: string;
    to?: string;
    limit?: number;
  }): Promise<{
    locationId: string;
    count: number;
    readings: EnvironmentalReading[];
  }> {
    const qs = new URLSearchParams();
    if (params.locationId) qs.set('locationId', params.locationId);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.limit) qs.set('limit', String(params.limit));
    return request(`/readings/history?${qs.toString()}`);
  },

  submitReading(input: {
    locationId: string;
    aqi: number;
    temperature: number;
    humidity: number;
    noise: number;
    source: ReadingSource;
    timestamp?: string;
  }): Promise<{
    message: string;
    reading: EnvironmentalReading;
    alertsTriggered: number;
    alerts: AlertRecord[];
  }> {
    return request('/readings', { method: 'POST', body: JSON.stringify(input) }, true);
  },

  getAlerts(params?: {
    limit?: number;
    severity?: string;
    locationId?: string;
  }): Promise<{ count: number; alerts: AlertRecord[] }> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.severity) qs.set('severity', params.severity);
    if (params?.locationId) qs.set('locationId', params.locationId);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/alerts${suffix}`);
  },

  sendTestAlert(input?: { message?: string; locationId?: string }): Promise<{
    message: string;
    alert: AlertRecord;
  }> {
    return request('/alerts/test', { method: 'POST', body: JSON.stringify(input || {}) }, true);
  },

  getThresholds(): Promise<{ thresholds: ThresholdConfig }> {
    return request('/thresholds');
  },

  updateThresholds(input: {
    aqiWarning: number;
    aqiCritical: number;
    tempMax: number;
    tempMin: number;
    humidityMax: number;
    humidityMin: number;
    noiseMax: number;
  }): Promise<{ message: string; thresholds: ThresholdConfig }> {
    return request('/thresholds', { method: 'PUT', body: JSON.stringify(input) }, true);
  },
};
