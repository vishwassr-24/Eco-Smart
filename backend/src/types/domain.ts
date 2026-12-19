export type ReadingSource = 'SIMULATED' | 'MANUAL' | 'SENSOR';

export type LocationStatus = 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE';

export type AqiCategory =
  | 'Good'
  | 'Moderate'
  | 'Unhealthy for Sensitive Groups'
  | 'Unhealthy'
  | 'Very Unhealthy'
  | 'Hazardous';

export type AlertSeverity = 'WARNING' | 'CRITICAL' | 'TEST';

export type AlertMetric = 'aqi' | 'temperature' | 'humidity' | 'noise' | 'system';

export interface EnvironmentalReading {
  locationId: string;
  timestamp: string;
  aqi: number;
  temperature: number;
  humidity: number;
  noise: number;
  source: ReadingSource;
  status: AqiCategory;
  createdAt?: string;
}

export interface MonitoringLocation {
  locationId: string;
  name: string;
  zone: string;
  city: string;
  latitude: number;
  longitude: number;
  status: LocationStatus;
  description?: string;
  latestReading?: EnvironmentalReading;
  createdAt: string;
  updatedAt: string;
}

export interface AlertRecord {
  alertId: string;
  locationId: string;
  locationName?: string;
  metric: AlertMetric;
  value: number;
  threshold: number;
  severity: AlertSeverity;
  message: string;
  source: ReadingSource | 'SYSTEM_TEST';
  snsPublished: boolean;
  snsMessageId?: string;
  snsError?: string;
  timestamp: string;
}

export interface ThresholdConfig {
  aqiWarning: number;
  aqiCritical: number;
  tempMax: number;
  tempMin: number;
  humidityMax: number;
  humidityMin: number;
  noiseMax: number;
  updatedAt: string;
  updatedBy: string;
}

export interface DashboardSummary {
  generatedAt: string;
  dataDisclaimer: string;
  totals: {
    locationsCount: number;
    activeLocationsCount: number;
    simulatedLocationsCount: number;
    recentAlertsCount: number;
    criticalAlertsCount: number;
  };
  averages: {
    aqi: number;
    aqiCategory: AqiCategory;
    temperature: number;
    humidity: number;
    noise: number;
  };
  aqiBreakdown: Record<AqiCategory, number>;
  locations: MonitoringLocation[];
  recentAlerts: AlertRecord[];
  recentTrend: Array<{
    timestamp: string;
    avgAqi: number;
    avgTemperature: number;
    avgHumidity: number;
    avgNoise: number;
    count: number;
  }>;
}
