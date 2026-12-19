import type { AqiCategory } from '../types/api';

export interface AqiStyle {
  category: AqiCategory;
  shortLabel: string;
  badgeClass: string;
  dotColor: string;
  markerHex: string;
  ringClass: string;
  advisory: string;
}

export function getAqiCategory(aqi: number): AqiCategory {
  if (aqi <= 50) return 'Good';
  if (aqi <= 100) return 'Moderate';
  if (aqi <= 150) return 'Unhealthy for Sensitive Groups';
  if (aqi <= 200) return 'Unhealthy';
  if (aqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

export function getAqiStyle(aqi: number): AqiStyle {
  const category = getAqiCategory(aqi);
  switch (category) {
    case 'Good':
      return {
        category,
        shortLabel: 'Good',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        dotColor: 'bg-emerald-500',
        markerHex: '#10b981',
        ringClass: 'ring-emerald-500/20',
        advisory: 'Air quality is satisfactory with minimal health risk.',
      };
    case 'Moderate':
      return {
        category,
        shortLabel: 'Moderate',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        dotColor: 'bg-amber-500',
        markerHex: '#f59e0b',
        ringClass: 'ring-amber-500/20',
        advisory: 'Acceptable air quality; sensitive individuals should limit prolonged outdoor exertion.',
      };
    case 'Unhealthy for Sensitive Groups':
      return {
        category,
        shortLabel: 'Sensitive',
        badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
        dotColor: 'bg-orange-500',
        markerHex: '#f97316',
        ringClass: 'ring-orange-500/20',
        advisory: 'Active children, older adults, and people with respiratory conditions should reduce outdoor activity.',
      };
    case 'Unhealthy':
      return {
        category,
        shortLabel: 'Unhealthy',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        dotColor: 'bg-rose-600',
        markerHex: '#e11d48',
        ringClass: 'ring-rose-500/20',
        advisory: 'Everyone may begin to experience health effects; limit strenuous outdoor exertion.',
      };
    case 'Very Unhealthy':
      return {
        category,
        shortLabel: 'Very Unhealthy',
        badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
        dotColor: 'bg-purple-600',
        markerHex: '#9333ea',
        ringClass: 'ring-purple-500/20',
        advisory: 'Health alert: significant risk for all groups. Avoid outdoor activity.',
      };
    case 'Hazardous':
      return {
        category,
        shortLabel: 'Hazardous',
        badgeClass: 'bg-red-100 text-red-900 border-red-300',
        dotColor: 'bg-red-800',
        markerHex: '#991b1b',
        ringClass: 'ring-red-600/25',
        advisory: 'Emergency conditions: stay indoors with filtered air.',
      };
  }
}

export function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
