import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { classifyAqi } from '../lib/aqi';
import { jsonResponse } from '../lib/http';
import { getRepository } from '../lib/repository';
import type { AqiCategory, DashboardSummary, EnvironmentalReading } from '../types/domain';

function aggregateRecentTrend(readings: EnvironmentalReading[]) {
  const buckets = new Map<
    string,
    { sumAqi: number; sumTemp: number; sumHum: number; sumNoise: number; count: number }
  >();

  for (const r of readings) {
    // Group by hour (YYYY-MM-DDTHH:00:00Z)
    const hourKey = `${r.timestamp.slice(0, 13)}:00:00Z`;
    const entry = buckets.get(hourKey) || {
      sumAqi: 0,
      sumTemp: 0,
      sumHum: 0,
      sumNoise: 0,
      count: 0,
    };
    entry.sumAqi += r.aqi;
    entry.sumTemp += r.temperature;
    entry.sumHum += r.humidity;
    entry.sumNoise += r.noise;
    entry.count += 1;
    buckets.set(hourKey, entry);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-24)
    .map(([timestamp, b]) => ({
      timestamp,
      avgAqi: Math.round(b.sumAqi / b.count),
      avgTemperature: Number((b.sumTemp / b.count).toFixed(1)),
      avgHumidity: Number((b.sumHum / b.count).toFixed(1)),
      avgNoise: Number((b.sumNoise / b.count).toFixed(1)),
      count: b.count,
    }));
}

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(204, {}, event);
  }

  try {
    const repo = getRepository();
    const [locations, recentAlerts, recentReadings] = await Promise.all([
      repo.getLocations(),
      repo.getAlerts({ limit: 15 }),
      repo.getLatestReadings(200),
    ]);

    const activeLocations = locations.filter((l) => l.status === 'ACTIVE');
    const locationsWithReadings = locations.filter((l) => Boolean(l.latestReading));

    const aqiBreakdown: Record<AqiCategory, number> = {
      Good: 0,
      Moderate: 0,
      'Unhealthy for Sensitive Groups': 0,
      Unhealthy: 0,
      'Very Unhealthy': 0,
      Hazardous: 0,
    };

    let sumAqi = 0;
    let sumTemp = 0;
    let sumHum = 0;
    let sumNoise = 0;
    let simulatedCount = 0;

    for (const loc of locationsWithReadings) {
      const r = loc.latestReading!;
      sumAqi += r.aqi;
      sumTemp += r.temperature;
      sumHum += r.humidity;
      sumNoise += r.noise;
      const cat = r.status || classifyAqi(r.aqi);
      aqiBreakdown[cat] = (aqiBreakdown[cat] || 0) + 1;
      if (r.source === 'SIMULATED') {
        simulatedCount += 1;
      }
    }

    const count = locationsWithReadings.length || 1;
    const avgAqi = locationsWithReadings.length ? Math.round(sumAqi / count) : 0;

    const summary: DashboardSummary = {
      generatedAt: new Date().toISOString(),
      dataDisclaimer:
        simulatedCount > 0
          ? 'Contains clearly labeled SIMULATED environmental readings for demonstration and testing.'
          : 'Displaying active monitoring station readings.',
      totals: {
        locationsCount: locations.length,
        activeLocationsCount: activeLocations.length,
        simulatedLocationsCount: simulatedCount,
        recentAlertsCount: recentAlerts.length,
        criticalAlertsCount: recentAlerts.filter((a) => a.severity === 'CRITICAL').length,
      },
      averages: {
        aqi: avgAqi,
        aqiCategory: classifyAqi(avgAqi),
        temperature: locationsWithReadings.length ? Number((sumTemp / count).toFixed(1)) : 0,
        humidity: locationsWithReadings.length ? Number((sumHum / count).toFixed(1)) : 0,
        noise: locationsWithReadings.length ? Number((sumNoise / count).toFixed(1)) : 0,
      },
      aqiBreakdown,
      locations,
      recentAlerts: recentAlerts.slice(0, 8),
      recentTrend: aggregateRecentTrend(recentReadings),
    };

    return jsonResponse(200, summary, event);
  } catch (err) {
    console.error('Dashboard handler error:', err);
    return jsonResponse(500, { error: 'Failed to load dashboard summary' }, event);
  }
}
