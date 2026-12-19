import { AqiCategory } from '../types/domain';

/**
 * Classifies an AQI value into standard US-EPA color/health categories.
 */
export function classifyAqi(aqi: number): AqiCategory {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Unhealthy for Sensitive Groups';
  if (aqi <= 200) return 'Unhealthy';
  if (aqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

export const DEFAULT_THRESHOLDS = {
  aqiWarning: 100,
  aqiCritical: 150,
  tempMax: 38,
  tempMin: 10,
  humidityMax: 85,
  humidityMin: 20,
  noiseMax: 75,
} as const;
