import { evaluateReadingThresholds } from '../lib/alerts-engine';
import { classifyAqi, DEFAULT_THRESHOLDS } from '../lib/aqi';
import { DynamoRepository, LocalFileRepository, type EcoTrackRepository } from '../lib/repository';
import type { AlertRecord, EnvironmentalReading, MonitoringLocation, ThresholdConfig } from '../types/domain';
import { randomUUID } from 'node:crypto';

interface SeedLocationSpec {
  locationId: string;
  name: string;
  zone: string;
  city: string;
  latitude: number;
  longitude: number;
  description: string;
  baseAqi: number;
  baseTemp: number;
  baseHumidity: number;
  baseNoise: number;
}

const BENGALURU_LOCATIONS: SeedLocationSpec[] = [
  {
    locationId: 'WHITEFIELD-01',
    name: 'Whitefield ITPL Corridor',
    zone: 'East Bengaluru',
    city: 'Bengaluru',
    latitude: 12.9698,
    longitude: 77.75,
    description: 'Tech corridor arterial junction near ITPL Main Road (SIMULATED node)',
    baseAqi: 128,
    baseTemp: 28.5,
    baseHumidity: 64,
    baseNoise: 71,
  },
  {
    locationId: 'KORAMANGALA-01',
    name: 'Koramangala 4th Block',
    zone: 'South-East Bengaluru',
    city: 'Bengaluru',
    latitude: 12.9352,
    longitude: 77.6245,
    description: 'Mixed commercial and residential hub near Sony World Signal (SIMULATED node)',
    baseAqi: 94,
    baseTemp: 27.8,
    baseHumidity: 62,
    baseNoise: 66,
  },
  {
    locationId: 'INDIRANAGAR-01',
    name: 'Indiranagar 100ft Road',
    zone: 'Central-East Bengaluru',
    city: 'Bengaluru',
    latitude: 12.9784,
    longitude: 77.6408,
    description: 'High-density urban transit and retail avenue (SIMULATED node)',
    baseAqi: 86,
    baseTemp: 27.4,
    baseHumidity: 60,
    baseNoise: 68,
  },
  {
    locationId: 'ECITY-01',
    name: 'Electronic City Phase 1',
    zone: 'South Bengaluru',
    city: 'Bengaluru',
    latitude: 12.8452,
    longitude: 77.6602,
    description: 'Elevated expressway and industrial campus perimeter (SIMULATED node)',
    baseAqi: 112,
    baseTemp: 28.9,
    baseHumidity: 59,
    baseNoise: 69,
  },
  {
    locationId: 'HEBBAL-01',
    name: 'Hebbal Flyover Junction',
    zone: 'North Bengaluru',
    city: 'Bengaluru',
    latitude: 13.0358,
    longitude: 77.597,
    description: 'Outer Ring Road & NH-44 traffic bottleneck monitor (SIMULATED node)',
    baseAqi: 156,
    baseTemp: 29.2,
    baseHumidity: 61,
    baseNoise: 77,
  },
  {
    locationId: 'JAYANAGAR-01',
    name: 'Jayanagar 4th Block Park',
    zone: 'South Bengaluru',
    city: 'Bengaluru',
    latitude: 12.9299,
    longitude: 77.5838,
    description: 'Tree-canopy residential neighborhood baseline station (SIMULATED node)',
    baseAqi: 44,
    baseTemp: 26.2,
    baseHumidity: 67,
    baseNoise: 52,
  },
  {
    locationId: 'MG-ROAD-01',
    name: 'MG Road Metro Corridor',
    zone: 'Central Business District',
    city: 'Bengaluru',
    latitude: 12.9756,
    longitude: 77.6066,
    description: 'Central metro interchange and boulevard monitor (SIMULATED node)',
    baseAqi: 108,
    baseTemp: 28.1,
    baseHumidity: 58,
    baseNoise: 73,
  },
];

/**
 * Deterministic pseudo-noise for repeatable, realistic diurnal sensor curves.
 */
function deterministicWave(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x) - 0.5;
}

export async function seedDatabase(repo: EcoTrackRepository): Promise<{
  locationsSeeded: number;
  readingsSeeded: number;
  alertsSeeded: number;
}> {
  const now = new Date();
  const thresholds: ThresholdConfig = {
    ...DEFAULT_THRESHOLDS,
    updatedAt: now.toISOString(),
    updatedBy: 'simulated-seeder',
  };
  await repo.saveThresholds(thresholds);

  let readingsCount = 0;
  let alertsCount = 0;

  // Generate 7 days of 3-hour interval readings (56 intervals per location)
  const totalPoints = 56;
  const intervalMs = 3 * 60 * 60 * 1000;

  for (let locIndex = 0; locIndex < BENGALURU_LOCATIONS.length; locIndex++) {
    const spec = BENGALURU_LOCATIONS[locIndex];
    const createdAt = new Date(now.getTime() - totalPoints * intervalMs).toISOString();

    const location: MonitoringLocation = {
      locationId: spec.locationId,
      name: spec.name,
      zone: spec.zone,
      city: spec.city,
      latitude: spec.latitude,
      longitude: spec.longitude,
      status: 'ACTIVE',
      description: spec.description,
      createdAt,
      updatedAt: now.toISOString(),
    };

    await repo.saveLocation(location);

    for (let i = totalPoints - 1; i >= 0; i--) {
      const pointTime = new Date(now.getTime() - i * intervalMs);
      const hourUtc = pointTime.getUTCHours();
      // Approximate IST hour (UTC + 5.5)
      const istHour = (hourUtc + 5.5) % 24;

      // Traffic peak bump around 9am and 6pm IST
      const morningPeak = Math.exp(-Math.pow((istHour - 9.5) / 2.2, 2));
      const eveningPeak = Math.exp(-Math.pow((istHour - 18.5) / 2.5, 2));
      const trafficFactor = 0.8 + 0.35 * (morningPeak + eveningPeak);

      const jitter = deterministicWave(locIndex * 100 + i);
      const aqi = Math.max(
        18,
        Math.round(spec.baseAqi * trafficFactor + jitter * 26)
      );

      // Temperature peaks around 14:30 IST, cooler at 05:00 IST
      const tempCycle = Math.sin(((istHour - 8) / 24) * 2 * Math.PI) * 3.8;
      const temperature = Number((spec.baseTemp + tempCycle + jitter * 1.4).toFixed(1));

      // Humidity inversely tracks temperature
      const humidity = Math.min(
        96,
        Math.max(25, Number((spec.baseHumidity - tempCycle * 2.5 + jitter * 4).toFixed(1)))
      );

      const noise = Math.min(
        110,
        Math.max(38, Number((spec.baseNoise + (morningPeak + eveningPeak) * 6 + jitter * 5).toFixed(1)))
      );

      const reading: EnvironmentalReading = {
        locationId: spec.locationId,
        timestamp: pointTime.toISOString(),
        aqi,
        temperature,
        humidity,
        noise,
        source: 'SIMULATED',
        status: classifyAqi(aqi),
        createdAt: pointTime.toISOString(),
      };

      await repo.saveReading(reading);
      readingsCount += 1;

      // Generate alert history for recent simulated threshold crossings (last 24 hours only to keep alert feed crisp)
      if (i <= 8) {
        const violations = evaluateReadingThresholds(reading, thresholds, spec.name);
        for (const v of violations) {
          const alert: AlertRecord = {
            alertId: randomUUID(),
            locationId: spec.locationId,
            locationName: spec.name,
            metric: v.metric,
            value: v.value,
            threshold: v.threshold,
            severity: v.severity,
            message: v.message,
            source: 'SIMULATED',
            snsPublished: false,
            snsError: 'Seeded historical simulated alert (SNS not triggered during bulk seed)',
            timestamp: reading.timestamp,
          };
          await repo.saveAlert(alert);
          alertsCount += 1;
        }
      }
    }
  }

  return {
    locationsSeeded: BENGALURU_LOCATIONS.length,
    readingsSeeded: readingsCount,
    alertsSeeded: alertsCount,
  };
}

// CLI execution entrypoint
const isDirectRun =
  process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');

if (isDirectRun) {
  const useAws = process.argv.includes('--aws');
  const repo: EcoTrackRepository = useAws
    ? new DynamoRepository(process.env.TABLE_NAME)
    : new LocalFileRepository();

  console.log(
    `[EcoTrack Seeder] Starting SIMULATED Bengaluru dataset seed (${useAws ? 'AWS DynamoDB' : 'Local JSON DB'})...`
  );
  seedDatabase(repo)
    .then((summary) => {
      console.log('[EcoTrack Seeder] Complete! Summary:', summary);
      console.log(
        '[EcoTrack Seeder] Notice: Every reading is explicitly tagged source="SIMULATED".'
      );
    })
    .catch((err) => {
      console.error('[EcoTrack Seeder] Failed:', err);
      process.exit(1);
    });
}
